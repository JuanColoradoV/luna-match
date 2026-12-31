import { z } from 'zod';
import type { Slot } from '../shared/types.ts';
import { localParts, zonedToUtc } from './engine/time.ts';
import schedules from './data/schedules.json' with { type: 'json' };

/** Boundary to the scheduling system. A real integration implements this. */
export interface ScheduleSource {
  /** Open slots per clinician id, earliest first. Rejects when the system is unreachable. */
  getOpenSlots(clinicianIds: string[], now: Date): Promise<Record<string, Slot[]>>;
}

export interface SchedulePattern {
  clinician_id: string;
  timezone: string;
  duration_minutes: number;
  /** 0 is Sunday. */
  weekdays: number[];
  /** Start times, HH:MM in the clinician's time zone. */
  times: string[];
  /** Calendar days to skip before the first opening. */
  first_day: number;
}

const HORIZON_DAYS = 14;

/** Builds slots from a weekly pattern relative to now, so demo data never goes stale. */
export class MockScheduleSource implements ScheduleSource {
  private patterns: Map<string, SchedulePattern>;

  constructor(
    private isTaken: (clinicianId: string, slot: Slot) => boolean = () => false,
    /** `first_day` counts from here, so an opening does not move when midnight passes. */
    private anchor: Date = new Date(),
    patterns: SchedulePattern[] = schedules,
  ) {
    this.patterns = new Map(patterns.map((p) => [p.clinician_id, p]));
  }

  async getOpenSlots(clinicianIds: string[], now: Date): Promise<Record<string, Slot[]>> {
    return Object.fromEntries(clinicianIds.map((id) => [id, this.slotsFor(id, now)]));
  }

  private slotsFor(id: string, now: Date): Slot[] {
    const pattern = this.patterns.get(id);
    if (!pattern) return [];
    const today = localParts(now, pattern.timezone);
    const from = localParts(this.anchor, pattern.timezone);
    const firstDay = Date.UTC(from.year, from.month - 1, from.day + pattern.first_day);
    const slots: Slot[] = [];
    for (let offset = 0; offset < HORIZON_DAYS; offset++) {
      if (Date.UTC(today.year, today.month - 1, today.day + offset) < firstDay) continue;
      const weekday = (today.weekday + offset) % 7;
      if (!pattern.weekdays.includes(weekday)) continue;
      for (const time of pattern.times) {
        const [hour = 0, minute = 0] = time.split(':').map(Number);
        const start = zonedToUtc(today.year, today.month, today.day + offset, hour, minute, pattern.timezone);
        const slot = { start: start.toISOString(), duration_minutes: pattern.duration_minutes };
        if (start > now && !this.isTaken(id, slot)) slots.push(slot);
      }
    }
    return slots;
  }
}

const availabilitySchema = z.object({
  as_of: z.iso.datetime(),
  availability: z.record(
    z.string(),
    z.array(z.object({ start: z.iso.datetime(), duration_minutes: z.number().int().positive() })),
  ),
});

/** Reads live availability from a scheduling API. Any error rejects, and matching carries on without times. */
export class HttpScheduleSource implements ScheduleSource {
  constructor(
    private baseUrl: string,
    private timeoutMs = 1500,
  ) {}

  async getOpenSlots(clinicianIds: string[], now: Date): Promise<Record<string, Slot[]>> {
    if (clinicianIds.length === 0) return {};
    const url = new URL('/v1/availability', this.baseUrl);
    url.searchParams.set('clinician_ids', clinicianIds.join(','));
    url.searchParams.set('from', now.toISOString());
    const response = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
    if (!response.ok) throw new Error(`Scheduling API answered ${response.status}`);
    const { availability } = availabilitySchema.parse(await response.json());
    return Object.fromEntries(
      clinicianIds.map((id) => [
        id,
        (availability[id] ?? [])
          .filter((slot) => new Date(slot.start) > now)
          .sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
      ]),
    );
  }
}

/** Stands in for an unreachable scheduling system (outage simulation). */
export class FailingScheduleSource implements ScheduleSource {
  async getOpenSlots(): Promise<Record<string, Slot[]>> {
    throw new Error('Scheduling system unavailable');
  }
}
