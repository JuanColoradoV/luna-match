import type { Clinician, ClinicianLoad, MatchRequest, Slot } from '../../shared/types.ts';
import { runMatch, type EngineInput } from '../engine/match.ts';
import { HOUR_MS } from '../engine/time.ts';

/** Thursday 31 December 2026, 10:00 in Texas. */
export const NOW = new Date('2026-12-31T16:00:00.000Z');

export const clinician = (id: string, over: Partial<Clinician> = {}): Clinician => ({
  id,
  full_name: `Clinician ${id}`,
  credentials: 'LCSW',
  gender: 'female',
  bio: 'Bio.',
  licensed_states: ['TX'],
  languages: ['english'],
  insurance_accepted: ['aetna'],
  appointment_types: ['therapy'],
  specialties: ['anxiety'],
  certifications: [],
  accepting_new_patients: true,
  ...over,
});

export const request = (over: Partial<MatchRequest> = {}): MatchRequest => ({
  state: 'TX',
  language: 'english',
  gender_preference: null,
  insurance_provider: 'aetna',
  appointment_type: 'therapy',
  clinical_needs: ['anxiety'],
  preferred_time_slots: [],
  urgency_level: 'flexible',
  ...over,
});

export const inHours = (...hours: number[]): Slot[] =>
  hours.map((h) => ({ start: new Date(NOW.getTime() + h * HOUR_MS).toISOString(), duration_minutes: 50 }));

export interface Entry {
  clinician: Clinician;
  slots?: Slot[];
  load?: Partial<ClinicianLoad>;
}

export function match(entries: Entry[], req = request(), over: Partial<EngineInput> = {}) {
  return runMatch({
    request: req,
    clinicians: entries.map((e) => e.clinician),
    loads: Object.fromEntries(
      entries.map((e) => [
        e.clinician.id,
        { clinician_id: e.clinician.id, active_patients: 10, capacity: 20, match_count: 0, ...e.load },
      ]),
    ),
    slots: Object.fromEntries(entries.map((e) => [e.clinician.id, e.slots ?? inHours(5)])),
    now: NOW,
    ...over,
  });
}

export const ids = (result: ReturnType<typeof match>) => result.ranked.map((r) => r.clinician.id);
