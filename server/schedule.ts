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
    private isBooked: (clinicianId: string, start: string) => boolean = () => false,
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
    const slots: Slot[] = [];
    for (let offset = pattern.first_day; offset < HORIZON_DAYS; offset++) {
      const weekday = (today.weekday + offset) % 7;
      if (!pattern.weekdays.includes(weekday)) continue;
      for (const time of pattern.times) {
        const [hour = 0, minute = 0] = time.split(':').map(Number);
        const start = zonedToUtc(today.year, today.month, today.day + offset, hour, minute, pattern.timezone);
        const iso = start.toISOString();
        if (start > now && !this.isBooked(id, iso)) slots.push({ start: iso, duration_minutes: pattern.duration_minutes });
      }
    }
    return slots;
  }
}

/** Stands in for an unreachable scheduling system (outage simulation). */
export class FailingScheduleSource implements ScheduleSource {
  async getOpenSlots(): Promise<Record<string, Slot[]>> {
    throw new Error('Scheduling system unavailable');
  }
}
