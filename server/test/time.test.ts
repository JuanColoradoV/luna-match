import { describe, expect, it } from 'vitest';
import { describeTime, inTimeWindow, localParts, zonedToUtc } from '../engine/time.ts';
import { matchedWindows } from '../engine/scoring.ts';
import { timezoneOf } from '../engine/match.ts';
import { MockScheduleSource } from '../schedule.ts';
import { NOW, request } from './fixtures.ts';

const slot = (start: string) => ({ start, duration_minutes: 50 });

describe('time zones', () => {
  it('converts wall-clock time, including across daylight saving', () => {
    expect(zonedToUtc(2026, 12, 31, 16, 30, 'America/Chicago').toISOString()).toBe('2026-12-31T22:30:00.000Z');
    expect(zonedToUtc(2027, 7, 1, 9, 0, 'America/New_York').toISOString()).toBe('2027-07-01T13:00:00.000Z');
    expect(zonedToUtc(2027, 3, 14, 9, 0, 'America/Chicago').toISOString()).toBe('2027-03-14T14:00:00.000Z');
    expect(zonedToUtc(2026, 12, 32, 9, 0, 'America/New_York').toISOString()).toBe('2027-01-01T14:00:00.000Z');
  });

  it('reads windows in Alaska time', () => {
    const zone = timezoneOf('AK');
    // 02:00 UTC is 5 PM the previous day in Anchorage, but 9 PM in New York.
    expect(localParts(new Date('2027-01-05T02:00:00Z'), zone).hour).toBe(17);
    expect(inTimeWindow('2027-01-05T02:00:00Z', 'evening', zone)).toBe(true);
    expect(inTimeWindow('2027-01-05T01:59:00Z', 'afternoon', zone)).toBe(true);
    expect(inTimeWindow('2027-01-05T20:00:00Z', 'morning', zone)).toBe(true);
    expect(inTimeWindow('2027-01-05T21:00:00Z', 'morning', zone)).toBe(false);
  });

  it('judges the weekend in the patient time zone', () => {
    // Monday 07:00 UTC is still Sunday evening in Alaska.
    expect(inTimeWindow('2027-01-04T07:00:00Z', 'weekend', 'America/Anchorage')).toBe(true);
    expect(inTimeWindow('2027-01-04T07:00:00Z', 'weekend', 'America/New_York')).toBe(false);
    expect(inTimeWindow('2027-01-02T18:00:00Z', 'weekend', 'America/Chicago')).toBe(true);
  });

  it('only counts openings in the next seven days', () => {
    const req = request({ preferred_time_slots: ['weekend', 'morning'] });
    const windows = matchedWindows(req, [slot('2027-01-02T20:00:00Z'), slot('2027-01-11T15:00:00Z')], NOW, 'America/Chicago');
    expect(windows).toEqual(['weekend']);
  });

  it('names the day relative to the patient', () => {
    expect(describeTime('2026-12-31T22:30:00Z', NOW, 'America/Chicago')).toBe('today at 4:30 PM');
    expect(describeTime('2027-01-01T15:00:00Z', NOW, 'America/Chicago')).toBe('tomorrow at 9:00 AM');
    expect(describeTime('2027-01-05T15:00:00Z', NOW, 'America/Chicago')).toBe('on Tuesday, January 5 at 9:00 AM');
  });
});

describe('mock schedule', () => {
  const pattern = {
    clinician_id: 'a', timezone: 'America/Chicago', duration_minutes: 50,
    weekdays: [4, 5], times: ['09:00', '17:00'], first_day: 0,
  };

  it('is deterministic, relative to now and skips past and booked slots', async () => {
    const source = new MockScheduleSource((_id, slot) => slot.start === '2027-01-01T15:00:00.000Z', NOW, [pattern]);
    const { a } = await source.getOpenSlots(['a'], NOW);
    expect(a!.slice(0, 2).map((s) => s.start)).toEqual(['2026-12-31T23:00:00.000Z', '2027-01-01T23:00:00.000Z']);
    expect((await source.getOpenSlots(['a'], NOW)).a).toEqual(a);
  });

  it('keeps a future opening when midnight passes', async () => {
    const source = new MockScheduleSource(() => false, NOW, [{ ...pattern, first_day: 1 }]);
    const opening = '2027-01-01T15:00:00.000Z';
    const starts = async (at: Date) => (await source.getOpenSlots(['a'], at)).a!.map((s) => s.start);
    expect((await starts(NOW))[0]).toBe(opening);
    expect((await starts(new Date('2027-01-01T13:00:00.000Z')))[0]).toBe(opening);
  });

  it('counts skipped days across the end of a month', async () => {
    const started = new Date('2027-01-31T18:00:00.000Z');
    const source = new MockScheduleSource(() => false, started, [{ ...pattern, weekdays: [0, 1, 2, 3, 4, 5, 6], first_day: 1 }]);
    const { a } = await source.getOpenSlots(['a'], new Date('2027-02-01T13:00:00.000Z'));
    expect(a![0]!.start).toBe('2027-02-01T15:00:00.000Z');
  });
});
