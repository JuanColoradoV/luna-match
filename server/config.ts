import type { Weights } from '../shared/types.ts';

/** Every tunable number of the engine lives here. */
export const ENGINE_VERSION = '1.0.0';

export const BASE_WEIGHTS: Weights = { availability: 30, insurance: 25, specialty: 20, load: 15, time_fit: 10 };

/** Raw availability score by hours until the next opening; the first tier that fits wins. */
export const AVAILABILITY_TIERS = [
  { maxHours: 1, raw: 1 },
  { maxHours: 24, raw: 0.9 },
  { maxHours: 72, raw: 0.7 },
  { maxHours: 168, raw: 0.35 },
  { maxHours: Infinity, raw: 0.1 },
];

export const THRESHOLDS = {
  availableWithinHours: 72,
  timeFitDays: 7,
  loadCapacityShare: 0.7,
  loadExposureShare: 0.3,
  exposureSaturation: 20,
  urgentAvailabilityMultiplier: 1.5,
  urgentNoOpeningCap: 50,
  specialtyMismatchCap: 50,
  perinatalBonus: 5,
  maxResults: 10,
  maxOpenings: 6,
  exposureTopN: 3,
  exposureWindowHours: 24,
  scheduleTimeoutMs: 1500,
};

export const RULES = {
  medication_ignores_needs: 'Medication requests ignore clinical needs, both in scoring and in the audit record.',
  urgent_boosts_availability: `Immediate urgency multiplies the availability weight by ${THRESHOLDS.urgentAvailabilityMultiplier} before weights are rescaled.`,
  urgent_without_opening_cap: `Immediate urgency: a clinician with no opening within ${THRESHOLDS.availableWithinHours} hours cannot score above ${THRESHOLDS.urgentNoOpeningCap}.`,
  specialty_mismatch_cap: `Therapy requests: a clinician who covers none of the requested needs cannot score above ${THRESHOLDS.specialtyMismatchCap}, however soon they are available.`,
  clinical_fit_first: 'Therapy requests: clinicians who cover at least one requested need rank above those who cover none, whatever their network or score.',
  in_network_first: 'When insurance applies, in-network clinicians rank above out-of-network ones with the same clinical fit; score orders each group.',
  perinatal_certified_boost: `Therapy requests that include perinatal care add ${THRESHOLDS.perinatalBonus} points to PMH-C certified clinicians.`,
} as const;

export type RuleId = keyof typeof RULES;
