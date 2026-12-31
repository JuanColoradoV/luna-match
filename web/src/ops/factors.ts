import { CLINICAL_NEEDS, GENDERS, INSURERS, LANGUAGES, SELF_PAY, STATES, TIME_SLOTS, labelOf } from '../../../shared/options.ts';
import type { Factor, MatchRequest } from '../../../shared/types.ts';
import { listOf } from '../format.ts';

/** Fixed order: the colour of a factor never changes between views. */
export const FACTORS: { id: Factor; label: string }[] = [
  { id: 'availability', label: 'Availability' },
  { id: 'insurance', label: 'Insurance' },
  { id: 'specialty', label: 'Specialty' },
  { id: 'load', label: 'Load' },
  { id: 'time_fit', label: 'Time fit' },
];

/** Turns a rule id such as `in_network_first` into words. */
export const ruleName = (id: string): string => {
  const words = id.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const points = (value: number): string => String(Math.round(value * 10) / 10);

export function describeRequest(request: MatchRequest): [string, string][] {
  const rows: [string, string][] = [
    ['Care', request.appointment_type === 'therapy' ? 'Therapy' : 'Medication'],
    ['State', labelOf(STATES, request.state)],
    ['Insurance', labelOf([...INSURERS, SELF_PAY], request.insurance_provider)],
    ['Language', labelOf(LANGUAGES, request.language)],
    ['Gender', request.gender_preference ? labelOf(GENDERS, request.gender_preference) : 'No preference'],
    ['Needs', listOf(request.clinical_needs.map((n) => labelOf(CLINICAL_NEEDS, n))) || 'None'],
    ['Times', listOf(request.preferred_time_slots.map((t) => labelOf(TIME_SLOTS, t))) || 'Any'],
    ['Urgency', request.urgency_level === 'immediate' ? 'As soon as possible' : 'Flexible'],
  ];
  if (request.allow_relaxing?.length) rows.push(['May set aside', listOf(request.allow_relaxing)]);
  return rows;
}
