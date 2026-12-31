import type { Clinician, MatchRequest, Weights } from '../../shared/types.ts';
import { THRESHOLDS, type RuleId } from '../config.ts';

export const insuranceApplies = (request: MatchRequest): boolean => request.insurance_provider !== 'self_pay';

/** Request-level rules: they hold for every candidate alike. */
export function applyRequestRules(request: MatchRequest, weights: Weights): { weights: Weights; rules: RuleId[] } {
  const next = { ...weights };
  const rules: RuleId[] = [];
  if (request.appointment_type === 'medication') rules.push('medication_ignores_needs');
  if (request.urgency_level === 'immediate' && next.availability > 0) {
    next.availability *= THRESHOLDS.urgentAvailabilityMultiplier;
    rules.push('urgent_boosts_availability');
  }
  if (request.appointment_type === 'therapy' && request.clinical_needs.length > 0) rules.push('clinical_fit_first');
  if (insuranceApplies(request)) rules.push('in_network_first');
  return { weights: next, rules };
}

/** Candidate-level rules: they adjust one clinician's total. Caps are applied last. */
export function applyScoreRules(
  total: number,
  request: MatchRequest,
  clinician: Clinician,
  facts: { live: boolean; available: boolean; needsMatched: number },
): { score: number; rules: RuleId[] } {
  const rules: RuleId[] = [];
  let score = total;
  if (
    request.appointment_type === 'therapy' &&
    request.clinical_needs.includes('perinatal') &&
    clinician.certifications.includes('PMH-C')
  ) {
    score = Math.min(100, score + THRESHOLDS.perinatalBonus);
    rules.push('perinatal_certified_boost');
  }
  if (
    request.appointment_type === 'therapy' && request.clinical_needs.length > 0 && facts.needsMatched === 0 &&
    score > THRESHOLDS.specialtyMismatchCap
  ) {
    score = THRESHOLDS.specialtyMismatchCap;
    rules.push('specialty_mismatch_cap');
  }
  if (
    request.urgency_level === 'immediate' && facts.live && !facts.available &&
    score > THRESHOLDS.urgentNoOpeningCap
  ) {
    score = THRESHOLDS.urgentNoOpeningCap;
    rules.push('urgent_without_opening_cap');
  }
  return { score: Math.round(score), rules };
}
