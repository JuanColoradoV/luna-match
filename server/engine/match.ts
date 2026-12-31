import { STATES } from '../../shared/options.ts';
import type {
  Clinician, ClinicianLoad, FactorScore, FunnelStep, MatchRequest, RelaxationOption, RelaxedPreference,
  ScheduleStatus, ScoredCandidate, Slot, TimeSlot, Weights,
} from '../../shared/types.ts';
import { BASE_WEIGHTS, THRESHOLDS } from '../config.ts';
import { findEligible } from './eligibility.ts';
import { applyRequestRules, applyScoreRules, insuranceApplies } from './rules.ts';
import { loadValue, matchedNeeds, matchedWindows, normalizeWeights, scoreFactors } from './scoring.ts';
import { HOUR_MS, inTimeWindow } from './time.ts';

export interface EngineInput {
  request: MatchRequest;
  clinicians: Clinician[];
  loads: Record<string, ClinicianLoad>;
  /** null when the schedule source could not be reached. */
  slots: Record<string, Slot[]> | null;
  now: Date;
  weights?: Weights;
}

export interface RankedClinician {
  clinician: Clinician;
  rank: number;
  score: number;
  factors: FactorScore[];
  rules_applied: string[];
  /** All future openings, preferred windows first. */
  openings: Slot[];
  next_opening: string | null;
  available: boolean;
  in_network: boolean;
  covers_needs: boolean;
  matched_needs: string[];
  matched_windows: TimeSlot[];
}

export interface EngineResult {
  request: MatchRequest;
  timezone: string;
  ranked: RankedClinician[];
  funnel: FunnelStep[];
  relaxed: RelaxedPreference[];
  relaxation_options: RelaxationOption[];
  weights: Weights;
  schedule_status: ScheduleStatus;
}

export function timezoneOf(state: string): string {
  const found = STATES.find((s) => s.value === state);
  if (!found) throw new Error(`Unknown state: ${state}`);
  return found.timezone;
}

/** Pure: the same input always gives the same ranking. */
export function runMatch(input: EngineInput): EngineResult {
  const { clinicians, loads, slots, now } = input;
  const request: MatchRequest =
    input.request.appointment_type === 'medication' ? { ...input.request, clinical_needs: [] } : input.request;
  const timeZone = timezoneOf(request.state);
  const live = slots !== null;

  const { eligible, funnel, relaxed, relaxation_options } = findEligible(request, clinicians, loads);
  const adjusted = applyRequestRules(request, input.weights ?? BASE_WEIGHTS);
  const weights = normalizeWeights(adjusted.weights, request, live);
  // Without a live schedule there is no availability weight to boost.
  const requestRules = adjusted.rules.filter((r) => live || r !== 'urgent_boosts_availability');

  const ranked = eligible.map((clinician) => {
    const load = loads[clinician.id]!;
    const open = (slots?.[clinician.id] ?? [])
      .filter((s) => Date.parse(s.start) > now.getTime())
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    const next = open[0]?.start ?? null;
    const available = next !== null && Date.parse(next) - now.getTime() <= THRESHOLDS.availableWithinHours * HOUR_MS;
    const needs = matchedNeeds(request, clinician);
    const factors = scoreFactors(request, { clinician, load, slots: open }, weights, { now, timeZone, scheduleLive: live });
    const total = factors.reduce((sum, f) => sum + f.points, 0);
    const { score, rules } = applyScoreRules(total, request, clinician, {
      live, available, needsMatched: needs.length,
    });
    const preferred = (s: Slot) => request.preferred_time_slots.some((w) => inTimeWindow(s.start, w, timeZone));
    return {
      clinician,
      rank: 0,
      score,
      factors,
      rules_applied: [...requestRules, ...rules],
      openings: [...open.filter(preferred), ...open.filter((s) => !preferred(s))],
      next_opening: next,
      available,
      in_network: clinician.insurance_accepted.includes(request.insurance_provider),
      covers_needs: needs.length > 0 || request.clinical_needs.length === 0,
      matched_needs: needs,
      matched_windows: matchedWindows(request, open, now, timeZone),
    };
  });

  const opening = (r: RankedClinician) => (r.next_opening ? Date.parse(r.next_opening) : Number.MAX_SAFE_INTEGER);
  const networkFirst = insuranceApplies(request);
  ranked.sort(
    (a, b) =>
      Number(b.covers_needs) - Number(a.covers_needs) ||
      (networkFirst ? Number(b.in_network) - Number(a.in_network) : 0) ||
      b.score - a.score ||
      loadValue(loads[a.clinician.id]!) - loadValue(loads[b.clinician.id]!) ||
      opening(a) - opening(b) ||
      a.clinician.id.localeCompare(b.clinician.id),
  );
  ranked.forEach((r, i) => (r.rank = i + 1));

  return { request, timezone: timeZone, ranked, funnel, relaxed, relaxation_options, weights, schedule_status: live ? 'live' : 'unavailable' };
}

export const toScoredCandidate = (r: RankedClinician): ScoredCandidate => ({
  clinician_id: r.clinician.id,
  full_name: r.clinician.full_name,
  rank: r.rank,
  score: r.score,
  factors: r.factors,
  rules_applied: r.rules_applied,
});
