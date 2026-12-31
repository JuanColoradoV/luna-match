import { describe, expect, it } from 'vitest';
import { CLINICAL_NEEDS, INSURERS, LANGUAGES, STATES } from '../../shared/options.ts';
import type { Clinician } from '../../shared/types.ts';
import clinicians from '../data/clinicians.json' with { type: 'json' };
import loads from '../data/loads.json' with { type: 'json' };
import schedules from '../data/schedules.json' with { type: 'json' };

const all = clinicians as Clinician[];
const loadOf = new Map(loads.map((l) => [l.clinician_id, l]));
const eligible = all.filter((c) => {
  const load = loadOf.get(c.id)!;
  return c.accepting_new_patients && load.active_patients < load.capacity;
});
const values = (options: { value: string }[]) => options.map((o) => o.value);

describe('mock data', () => {
  it('has 36 clinicians, each with a load and a schedule', () => {
    expect(all).toHaveLength(36);
    expect(new Set(all.map((c) => c.id)).size).toBe(36);
    for (const c of all) {
      expect(loadOf.has(c.id)).toBe(true);
      expect(schedules.some((s) => s.clinician_id === c.id)).toBe(true);
    }
  });

  it('covers every need in every state, except the gap kept in Alaska to demo the notice', () => {
    const gaps = values(STATES).flatMap((state) =>
      values(CLINICAL_NEEDS)
        .filter((need) => !eligible.some((c) => c.appointment_types.includes('therapy') && c.licensed_states.includes(state) && c.specialties.includes(need)))
        .map((need) => `${state} ${need}`));
    expect(gaps).toEqual(['AK ocd', 'AK adhd']);
  });

  it('uses only known option values', () => {
    for (const c of all) {
      for (const s of c.licensed_states) expect(values(STATES)).toContain(s);
      for (const l of c.languages) expect(values(LANGUAGES)).toContain(l);
      for (const i of c.insurance_accepted) expect(values(INSURERS)).toContain(i);
      for (const n of c.specialties) expect(values(CLINICAL_NEEDS)).toContain(n);
      expect(c.licensed_states.length).toBeGreaterThan(0);
    }
  });

  it.each(values(STATES))('covers %s with at least two clinicians for therapy and for medication', (state) => {
    for (const type of ['therapy', 'medication'] as const) {
      const count = eligible.filter((c) => c.licensed_states.includes(state) && c.appointment_types.includes(type)).length;
      expect(count).toBeGreaterThanOrEqual(2);
    }
  });

  it('keeps Alaska without a Mandarin speaker or a man, for the fallback demo', () => {
    const alaska = all.filter((c) => c.licensed_states.includes('AK'));
    expect(alaska.some((c) => c.languages.includes('mandarin') || c.gender === 'male')).toBe(false);
  });

  it('includes full, closed and on-call clinicians', () => {
    expect(loads.some((l) => l.active_patients >= l.capacity)).toBe(true);
    expect(all.some((c) => !c.accepting_new_patients)).toBe(true);
    expect(schedules.some((s) => s.times.length > 20)).toBe(true);
  });
});
