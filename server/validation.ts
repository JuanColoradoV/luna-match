import { z } from 'zod';
import {
  CLINICAL_NEEDS, GENDERS, INSURERS, LANGUAGES, SELF_PAY, STATES, SWITCH_REASONS, TIME_SLOTS,
} from '../shared/options.ts';
import type { AppointmentType, RelaxedPreference, Urgency } from '../shared/types.ts';

function oneOf<T extends string>(options: { value: T }[], message: string) {
  const values = options.map((o) => o.value) as [T, ...T[]];
  return z.preprocess((v) => (typeof v === 'string' ? v.trim() : v), z.enum(values, { error: message }));
}

const manyOf = <T extends string>(options: { value: T }[], message: string) =>
  z.array(oneOf(options, message), { error: message }).default([]).transform((items) => [...new Set(items)]);

const text = (message: string) => z.string({ error: message }).trim().min(1, message).max(100, message);

const gender = oneOf(GENDERS, 'Choose a gender from the list, or leave it empty.');
const state = oneOf(STATES, 'Choose a state we serve.');
const language = oneOf(LANGUAGES, 'Choose a language from the list.');
const APPOINTMENT_TYPES: { value: AppointmentType }[] = [{ value: 'therapy' }, { value: 'medication' }];
const URGENCY_LEVELS: { value: Urgency }[] = [{ value: 'immediate' }, { value: 'flexible' }];
const RELAXABLE: { value: RelaxedPreference }[] = [{ value: 'gender' }, { value: 'language' }];
const appointmentType = oneOf(APPOINTMENT_TYPES, 'Choose therapy or medication.');

export const matchRequestSchema = z.object(
  {
    state,
    language,
    gender_preference: z.preprocess((v) => (v === '' ? null : v), gender.nullish()),
    insurance_provider: oneOf([...INSURERS, SELF_PAY], 'Choose your insurance, or paying without insurance.'),
    appointment_type: appointmentType,
    clinical_needs: manyOf(CLINICAL_NEEDS, 'Choose clinical needs from the list.'),
    preferred_time_slots: manyOf(TIME_SLOTS, 'Choose time slots from the list.'),
    urgency_level: oneOf(URGENCY_LEVELS, 'Choose how soon you need care.'),
    allow_relaxing: manyOf(RELAXABLE, 'Only gender and language can be set aside.'),
    exclude_clinician_ids: z.array(text('Send clinician ids as text.')).max(20).default([]).transform((ids) => [...new Set(ids)]),
    session_id: text('Send a session id of up to 100 characters.').optional(),
  },
  { error: 'Send a JSON object with your preferences.' },
);

const optionalFilter = <S extends z.ZodType>(schema: S) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

export const clinicianFilterSchema = z.object({
  state: optionalFilter(state),
  language: optionalFilter(language),
  gender: optionalFilter(gender),
  specialty: optionalFilter(oneOf(CLINICAL_NEEDS, 'Choose a specialty from the list.')),
  appointment_type: optionalFilter(appointmentType),
});

export const appointmentSchema = z.object(
  {
    match_id: text('A match id is required.'),
    clinician_id: text('A clinician id is required.'),
    slot_start: z.iso.datetime({ offset: true, error: 'Send the slot start as an ISO 8601 date and time.' }),
  },
  { error: 'Send a JSON object with match_id, clinician_id and slot_start.' },
);

export const switchSchema = z.object(
  {
    clinician_id: text('A clinician id is required.'),
    feedback: z
      .array(
        z.object({
          rating: z.literal([1, 2, 3, 4, 5], { error: 'Rate each session from 1 to 5.' }),
          reason: oneOf(SWITCH_REASONS, 'Choose a reason from the list.').optional(),
        }),
        { error: 'Send one feedback entry per completed session.' },
      )
      .max(100, 'Too many feedback entries.'),
  },
  { error: 'Send a JSON object with clinician_id and feedback.' },
);

const weightMessage = 'Each weight must be a number from 0 to 100.';
const weight = z.number({ error: weightMessage }).min(0, weightMessage).max(100, weightMessage);

export const simulateSchema = z.object(
  {
    request: matchRequestSchema,
    weights: z
      .object(
        { availability: weight, insurance: weight, specialty: weight, load: weight, time_fit: weight },
        { error: 'Send all five weights.' },
      )
      .refine((w) => Object.values(w).some((v) => v > 0), 'At least one weight must be above 0.'),
    schedule_outage: z.boolean({ error: 'Set schedule_outage to true or false.' }),
  },
  { error: 'Send a JSON object with request, weights and schedule_outage.' },
);

/** First message per field, keyed by dotted path. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    // Drop array indexes so the key names the form field.
    const key = issue.path.filter((p) => typeof p === 'string').join('.') || 'body';
    fields[key] ??= issue.message;
  }
  return fields;
}
