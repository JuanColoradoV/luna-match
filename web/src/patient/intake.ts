import type { AppointmentType, Gender, MatchRequest, RelaxedPreference, TimeSlot, Urgency } from '../../../shared/types.ts';

export interface IntakeState {
  appointment_type: AppointmentType | '';
  clinical_needs: string[];
  state: string;
  insurance_provider: string;
  language: string;
  gender_preference: Gender | '';
  preferred_time_slots: TimeSlot[];
  urgency_level: Urgency;
  /** Set only by an explicit choice on the empty results screen. */
  allow_relaxing: RelaxedPreference[];
  /** Clinicians left out for the rest of the visit, after a safety report or an approved switch. */
  excluded: { id: string; name: string }[];
}

export const initialIntake: IntakeState = {
  appointment_type: '',
  clinical_needs: [],
  state: '',
  insurance_provider: '',
  language: 'english',
  gender_preference: '',
  preferred_time_slots: [],
  urgency_level: 'flexible',
  allow_relaxing: [],
  excluded: [],
};

/** Consent to set a preference aside lapses when any of these answers change. */
const RESETS_CONSENT = ['gender_preference', 'language', 'state', 'appointment_type'] as const;

export function answer<K extends keyof IntakeState>(intake: IntakeState, key: K, value: IntakeState[K]): IntakeState {
  const next = { ...intake, [key]: value };
  if ((RESETS_CONSENT as readonly string[]).includes(key) && intake[key] !== value) next.allow_relaxing = [];
  return next;
}

export type IntakeErrors = Partial<Record<keyof IntakeState, string>>;

export type IntakeStep = 1 | 2 | 3;

/** Required fields with their step, in the order they appear. */
const REQUIRED = [
  [1, 'appointment_type', 'Choose therapy or medication support.'],
  [2, 'state', 'Choose the state you are in.'],
  [2, 'insurance_provider', 'Choose your insurance, or paying without insurance.'],
] as const;

/** Checks one step, or everything when no step is given. */
export function validate(intake: IntakeState, step?: IntakeStep): IntakeErrors {
  const errors: IntakeErrors = {};
  for (const [at, field, message] of REQUIRED) {
    if ((!step || at === step) && !intake[field]) errors[field] = message;
  }
  return errors;
}

/** Returns null until the required answers are in. Needs are kept in state but never sent for medication. */
export function toRequest(intake: IntakeState): MatchRequest | null {
  const { appointment_type, state, insurance_provider } = intake;
  if (!appointment_type || !state || !insurance_provider) return null;
  return {
    appointment_type,
    state,
    insurance_provider,
    language: intake.language,
    gender_preference: intake.gender_preference || null,
    clinical_needs: appointment_type === 'medication' ? [] : intake.clinical_needs,
    preferred_time_slots: intake.preferred_time_slots,
    urgency_level: intake.urgency_level,
    ...(intake.allow_relaxing.length > 0 && { allow_relaxing: intake.allow_relaxing }),
    ...(intake.excluded.length > 0 && { exclude_clinician_ids: intake.excluded.map((c) => c.id) }),
  };
}
