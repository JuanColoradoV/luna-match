import { CLINICAL_NEEDS, INSURERS, TIME_SLOTS, labelOf } from '../../shared/options.ts';
import type { Clinician, ClinicianLoad, Factor, FactorScore, MatchRequest, Slot, TimeSlot, Weights } from '../../shared/types.ts';
import { AVAILABILITY_TIERS, THRESHOLDS } from '../config.ts';
import { DAY_MS, HOUR_MS, inTimeWindow } from './time.ts';

export const FACTORS: Factor[] = ['availability', 'insurance', 'specialty', 'load', 'time_fit'];

/** Why a factor cannot count for this request, or null when it does. */
export function notApplicable(factor: Factor, request: MatchRequest, scheduleLive: boolean): string | null {
  switch (factor) {
    case 'availability':
      return scheduleLive ? null : 'schedule unavailable';
    case 'insurance':
      return request.insurance_provider === 'self_pay' ? 'paying without insurance' : null;
    case 'specialty':
      if (request.appointment_type === 'medication') return 'medication visit';
      return request.clinical_needs.length ? null : 'no needs listed';
    case 'time_fit':
      if (!scheduleLive) return 'schedule unavailable';
      return request.preferred_time_slots.length ? null : 'no preferred times';
    case 'load':
      return null;
  }
}

/** Zeroes what does not apply and rescales the rest to sum to 100. */
export function normalizeWeights(weights: Weights, request: MatchRequest, scheduleLive: boolean): Weights {
  const kept = { ...weights };
  for (const f of FACTORS) if (notApplicable(f, request, scheduleLive)) kept[f] = 0;
  const total = FACTORS.reduce((sum, f) => sum + kept[f], 0);
  if (total > 0) for (const f of FACTORS) kept[f] = (kept[f] / total) * 100;
  return kept;
}

export const loadValue = (load: ClinicianLoad): number =>
  THRESHOLDS.loadCapacityShare * (load.active_patients / load.capacity) +
  THRESHOLDS.loadExposureShare * Math.min(1, load.match_count / THRESHOLDS.exposureSaturation);

export interface CandidateFacts {
  clinician: Clinician;
  load: ClinicianLoad;
  /** Future openings, earliest first. */
  slots: Slot[];
}

export function matchedNeeds(request: MatchRequest, clinician: Clinician): string[] {
  if (request.appointment_type === 'medication') return [];
  return request.clinical_needs.filter((n) => clinician.specialties.includes(n));
}

/** Preferred windows with at least one opening in the coming week, in the patient's time zone. */
export function matchedWindows(request: MatchRequest, slots: Slot[], now: Date, timeZone: string): TimeSlot[] {
  const horizon = now.getTime() + THRESHOLDS.timeFitDays * DAY_MS;
  const soon = slots.filter((s) => Date.parse(s.start) <= horizon);
  return request.preferred_time_slots.filter((w) => soon.some((s) => inTimeWindow(s.start, w, timeZone)));
}

const insured = (request: MatchRequest, clinician: Clinician) =>
  clinician.insurance_accepted.includes(request.insurance_provider);

export function scoreFactors(
  request: MatchRequest,
  { clinician, load, slots }: CandidateFacts,
  weights: Weights,
  context: { now: Date; timeZone: string; scheduleLive: boolean },
): FactorScore[] {
  const { now, timeZone, scheduleLive } = context;
  const next = slots[0];
  const hours = next ? (Date.parse(next.start) - now.getTime()) / HOUR_MS : null;
  const needs = matchedNeeds(request, clinician);
  const windows = matchedWindows(request, slots, now, timeZone);
  const needLabels = (values: string[]) => values.map((v) => labelOf(CLINICAL_NEEDS, v)).join(', ') || 'none';
  const insurer = labelOf(INSURERS, request.insurance_provider);

  const measured: Record<Factor, () => { raw: number; detail: string }> = {
    availability: () =>
      hours === null
        ? { raw: 0, detail: 'No openings listed' }
        : { raw: AVAILABILITY_TIERS.find((t) => hours <= t.maxHours)!.raw, detail: `Next opening in ${hours.toFixed(1)} hours` },
    insurance: () =>
      insured(request, clinician)
        ? { raw: 1, detail: `In network with ${insurer}` }
        : { raw: 0, detail: `Not in network with ${insurer}` },
    specialty: () => ({
      raw: needs.length / request.clinical_needs.length,
      detail: `Matches ${needs.length} of ${request.clinical_needs.length} needs: ${needLabels(needs)}`,
    }),
    load: () => ({
      raw: Math.max(0, 1 - loadValue(load)),
      detail: `${load.active_patients} of ${load.capacity} active patients. In the top ${THRESHOLDS.exposureTopN} of ${load.match_count} searches in the last ${THRESHOLDS.exposureWindowHours} hours`,
    }),
    time_fit: () => ({
      raw: windows.length / request.preferred_time_slots.length,
      detail: `Openings in ${windows.length} of ${request.preferred_time_slots.length} preferred windows: ${windows.map((w) => labelOf(TIME_SLOTS, w)).join(', ') || 'none'}`,
    }),
  };

  return FACTORS.map((factor) => {
    const skip = notApplicable(factor, request, scheduleLive);
    const { raw, detail } = skip ? { raw: 0, detail: `Not applicable: ${skip}` } : measured[factor]();
    return { factor, raw, weight: weights[factor], points: raw * weights[factor], detail };
  });
}
