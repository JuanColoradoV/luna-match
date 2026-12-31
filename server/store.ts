import { randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import type {
  Appointment, Clinician, ClinicianLoad, MatchAudit, MatchAuditSummary, Slot, SwitchRequest, SwitchResponse,
} from '../shared/types.ts';
import { THRESHOLDS } from './config.ts';
import { HOUR_MS } from './engine/time.ts';
import clinicianSeed from './data/clinicians.json' with { type: 'json' };
import loadSeed from './data/loads.json' with { type: 'json' };

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS clinicians (id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS clinician_load (
    clinician_id TEXT PRIMARY KEY REFERENCES clinicians(id),
    active_patients INTEGER NOT NULL,
    capacity INTEGER NOT NULL
  );
  -- One row per top-3 appearance, so match_count is a rolling window.
  CREATE TABLE IF NOT EXISTS match_exposure (
    clinician_id TEXT NOT NULL, shown_at INTEGER NOT NULL, session_id TEXT
  );
  CREATE TABLE IF NOT EXISTS match_audit (match_id TEXT PRIMARY KEY, created_at TEXT NOT NULL, data TEXT NOT NULL);
  -- The audit trail is append-only.
  CREATE TRIGGER IF NOT EXISTS match_audit_no_update BEFORE UPDATE ON match_audit
    BEGIN SELECT RAISE(ABORT, 'match_audit is append-only'); END;
  CREATE TRIGGER IF NOT EXISTS match_audit_no_delete BEFORE DELETE ON match_audit
    BEGIN SELECT RAISE(ABORT, 'match_audit is append-only'); END;
  CREATE TABLE IF NOT EXISTS switch_audit (created_at TEXT NOT NULL, clinician_id TEXT NOT NULL, data TEXT NOT NULL);
  CREATE TRIGGER IF NOT EXISTS switch_audit_no_update BEFORE UPDATE ON switch_audit
    BEGIN SELECT RAISE(ABORT, 'switch_audit is append-only'); END;
  CREATE TRIGGER IF NOT EXISTS switch_audit_no_delete BEFORE DELETE ON switch_audit
    BEGIN SELECT RAISE(ABORT, 'switch_audit is append-only'); END;
  CREATE TABLE IF NOT EXISTS appointments (
    confirmation_id TEXT PRIMARY KEY,
    match_id TEXT NOT NULL,
    clinician_id TEXT NOT NULL,
    slot_start TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL,
    UNIQUE (clinician_id, slot_start)
  );
`;

const MINUTE_MS = 60_000;

export class SlotTakenError extends Error {}
export class ClinicianFullError extends Error {}
export class AlreadyBookedError extends Error {}

export class Store {
  private db: Database.Database;

  constructor(path: string, now: Date) {
    this.db = new Database(path);
    this.db.exec(SCHEMA);
    this.seed(now);
  }

  /** Profiles are refreshed on every boot; load is only seeded once, so bookings survive. */
  private seed(now: Date) {
    const profile = this.db.prepare('INSERT INTO clinicians VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data');
    const load = this.db.prepare('INSERT OR IGNORE INTO clinician_load VALUES (?, ?, ?)');
    const exposure = this.db.prepare('INSERT INTO match_exposure VALUES (?, ?, NULL)');
    this.db.transaction(() => {
      for (const c of clinicianSeed) profile.run(c.id, JSON.stringify(c));
      for (const l of loadSeed) {
        if (load.run(l.clinician_id, l.active_patients, l.capacity).changes === 0) continue;
        for (let i = 0; i < l.match_count; i++) exposure.run(l.clinician_id, now.getTime());
      }
    })();
  }

  clinicians(): Clinician[] {
    const rows = this.db.prepare('SELECT data FROM clinicians ORDER BY id').all() as { data: string }[];
    return rows.map((r) => JSON.parse(r.data) as Clinician);
  }

  clinician(id: string): Clinician | undefined {
    const row = this.db.prepare('SELECT data FROM clinicians WHERE id = ?').get(id) as { data: string } | undefined;
    return row && (JSON.parse(row.data) as Clinician);
  }

  loads(now: Date): Record<string, ClinicianLoad> {
    const since = now.getTime() - THRESHOLDS.exposureWindowHours * HOUR_MS;
    const rows = this.db
      .prepare(
        `SELECT l.clinician_id, l.active_patients, l.capacity,
           (SELECT COUNT(*) FROM match_exposure e WHERE e.clinician_id = l.clinician_id AND e.shown_at > ?) AS match_count
         FROM clinician_load l`,
      )
      .all(since) as ClinicianLoad[];
    return Object.fromEntries(rows.map((r) => [r.clinician_id, r]));
  }

  /** Writes the audit row and counts each top clinician once per session, so refining a search does not penalise them. */
  recordMatch(audit: MatchAudit, sessionId?: string) {
    const at = Date.parse(audit.created_at);
    this.db.transaction(() => {
      this.db.prepare('INSERT INTO match_audit VALUES (?, ?, ?)').run(audit.match_id, audit.created_at, JSON.stringify(audit));
      const seen = this.db.prepare('SELECT 1 FROM match_exposure WHERE clinician_id = ? AND session_id = ?');
      const exposure = this.db.prepare('INSERT INTO match_exposure VALUES (?, ?, ?)');
      for (const { clinician_id } of audit.candidates.slice(0, THRESHOLDS.exposureTopN)) {
        if (!sessionId || !seen.get(clinician_id, sessionId)) exposure.run(clinician_id, at, sessionId ?? null);
      }
    })();
  }

  recordSwitch(request: SwitchRequest, outcome: SwitchResponse, now: Date) {
    this.db
      .prepare('INSERT INTO switch_audit VALUES (?, ?, ?)')
      .run(now.toISOString(), request.clinician_id, JSON.stringify({ feedback: request.feedback, outcome }));
  }

  /** The given match, or the latest one when no id is passed. */
  audit(matchId?: string): MatchAudit | undefined {
    const row = (
      matchId === undefined
        ? this.db.prepare('SELECT data FROM match_audit ORDER BY rowid DESC LIMIT 1').get()
        : this.db.prepare('SELECT data FROM match_audit WHERE match_id = ?').get(matchId)
    ) as { data: string } | undefined;
    return row && (JSON.parse(row.data) as MatchAudit);
  }

  auditSummaries(limit = 50): MatchAuditSummary[] {
    const rows = this.db.prepare('SELECT data FROM match_audit ORDER BY rowid DESC LIMIT ?').all(limit) as { data: string }[];
    return rows.map((row) => {
      const a = JSON.parse(row.data) as MatchAudit;
      const top = a.candidates[0];
      return {
        match_id: a.match_id,
        created_at: a.created_at,
        state: a.request.state,
        appointment_type: a.request.appointment_type,
        urgency_level: a.request.urgency_level,
        candidate_count: a.candidates.length,
        top_clinician: top?.full_name ?? null,
        top_score: top?.score ?? null,
        relaxed: a.relaxed,
      };
    });
  }

  /** A check for one request: true when a booked session shares any minute with the slot. Reads bookings once. */
  bookedSlots(): (clinicianId: string, slot: Slot) => boolean {
    const rows = this.db.prepare('SELECT clinician_id, slot_start, duration_minutes FROM appointments').all() as {
      clinician_id: string;
      slot_start: string;
      duration_minutes: number;
    }[];
    const booked = Map.groupBy(rows, (row) => row.clinician_id);
    return (clinicianId, slot) => {
      const start = Date.parse(slot.start);
      const end = start + slot.duration_minutes * MINUTE_MS;
      return (booked.get(clinicianId) ?? []).some((b) => {
        const from = Date.parse(b.slot_start);
        return start < from + b.duration_minutes * MINUTE_MS && from < end;
      });
    };
  }

  /** Atomic: the slot is taken and the caseload grows together, or neither happens. */
  book(matchId: string, clinician: Clinician, slotStart: string, durationMinutes: number): Appointment {
    const confirmationId = `LM-${randomUUID().slice(0, 8).toUpperCase()}`;
    this.db.transaction(() => {
      if (this.db.prepare('SELECT 1 FROM appointments WHERE match_id = ?').get(matchId)) {
        throw new AlreadyBookedError('This match already has an appointment');
      }
      if (this.bookedSlots()(clinician.id, { start: slotStart, duration_minutes: durationMinutes })) {
        throw new SlotTakenError('Overlaps a booked session');
      }
      const room = this.db
        .prepare('UPDATE clinician_load SET active_patients = active_patients + 1 WHERE clinician_id = ? AND active_patients < capacity')
        .run(clinician.id);
      if (room.changes === 0) throw new ClinicianFullError('Clinician is full');
      try {
        this.db
          .prepare('INSERT INTO appointments VALUES (?, ?, ?, ?, ?)')
          .run(confirmationId, matchId, clinician.id, slotStart, durationMinutes);
      } catch (error) {
        if ((error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') throw new SlotTakenError('Slot already booked');
        throw error;
      }
    })();
    return {
      confirmation_id: confirmationId,
      clinician_id: clinician.id,
      clinician_name: clinician.full_name,
      slot_start: slotStart,
      duration_minutes: durationMinutes,
    };
  }

  /** Frees the time and the place in the caseload. False when there is nothing to cancel. */
  cancel(confirmationId: string): boolean {
    return this.db.transaction(() => {
      const row = this.db
        .prepare('DELETE FROM appointments WHERE confirmation_id = ? RETURNING clinician_id')
        .get(confirmationId) as { clinician_id: string } | undefined;
      if (!row) return false;
      this.db
        .prepare('UPDATE clinician_load SET active_patients = active_patients - 1 WHERE clinician_id = ?')
        .run(row.clinician_id);
      return true;
    })();
  }

  close() {
    this.db.close();
  }
}
