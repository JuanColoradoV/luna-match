import type { TimeSlot } from '../../shared/types.ts';

export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 is Sunday. */
  weekday: number;
}

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

export function localParts(date: Date, timeZone: string): LocalParts {
  const parts: Record<string, number> = {};
  for (const p of formatter(timeZone).formatToParts(date)) parts[p.type] = Number(p.value);
  const { year = 0, month = 0, day = 0, hour = 0, minute = 0 } = parts;
  return { year, month, day, hour, minute, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

/** Wall-clock time in a zone to an instant. `day` may overflow into the next month. */
export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const offsetAt = (instant: number) => {
    const p = localParts(new Date(instant), timeZone);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - instant;
  };
  // Second pass corrects the guess when a DST change sits between the two.
  return new Date(wall - offsetAt(wall - offsetAt(wall)));
}

export function inTimeWindow(start: string, window: TimeSlot, timeZone: string): boolean {
  const { hour, weekday } = localParts(new Date(start), timeZone);
  switch (window) {
    case 'morning': return hour < 12;
    case 'afternoon': return hour >= 12 && hour < 17;
    case 'evening': return hour >= 17;
    case 'weekend': return weekday === 0 || weekday === 6;
  }
}

/** "today at 4:30 PM", "tomorrow at 9:00 AM", "on Tuesday, January 5 at 9:00 AM". */
export function describeTime(start: string, now: Date, timeZone: string): string {
  const date = new Date(start);
  const calendarDay = (d: Date) => {
    const p = localParts(d, timeZone);
    return Date.UTC(p.year, p.month - 1, p.day);
  };
  // ICU puts a narrow no-break space before AM/PM.
  const time = date.toLocaleTimeString('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ');
  const daysAway = Math.round((calendarDay(date) - calendarDay(now)) / DAY_MS);
  if (daysAway === 0) return `today at ${time}`;
  if (daysAway === 1) return `tomorrow at ${time}`;
  const day = date.toLocaleDateString('en-US', { timeZone, weekday: 'long', month: 'long', day: 'numeric' });
  return `on ${day} at ${time}`;
}
