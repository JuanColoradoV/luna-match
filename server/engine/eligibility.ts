import { GENDERS, LANGUAGES, STATES, labelOf } from '../../shared/options.ts';
import type { Clinician, ClinicianLoad, FunnelStep, MatchRequest, RelaxationOption, RelaxedPreference } from '../../shared/types.ts';

export interface Eligibility {
  eligible: Clinician[];
  funnel: FunnelStep[];
  relaxed: RelaxedPreference[];
  /** Offered only when nobody is eligible and setting a preference aside would help. */
  relaxation_options: RelaxationOption[];
}

/**
 * Hard constraints are never relaxed. Preferences are set aside only when nobody meets them all
 * and the patient agreed to it.
 */
export function findEligible(
  request: MatchRequest,
  clinicians: Clinician[],
  loads: Record<string, ClinicianLoad>,
): Eligibility {
  const funnel: FunnelStep[] = [{ step: 'All clinicians', remaining: clinicians.length }];
  const narrow = (pool: Clinician[], step: string, keep: (c: Clinician) => boolean) => {
    const next = pool.filter(keep);
    funnel.push({ step, remaining: next.length });
    return next;
  };

  let base = narrow(clinicians, `Licensed in ${labelOf(STATES, request.state)}`, (c) => c.licensed_states.includes(request.state));
  base = narrow(base, `Offers ${request.appointment_type}`, (c) => c.appointment_types.includes(request.appointment_type));
  base = narrow(base, 'Accepting new patients', (c) => c.accepting_new_patients);
  base = narrow(base, 'Has room for a new patient', (c) => {
    const load = loads[c.id];
    return !!load && load.active_patients < load.capacity;
  });

  const excluded = request.exclude_clinician_ids ?? [];
  if (excluded.length) base = narrow(base, 'Not excluded by the patient', (c) => !excluded.includes(c.id));

  const gender = request.gender_preference;
  const speaks = (c: Clinician) => c.languages.includes(request.language);
  let eligible = narrow(base, `Speaks ${labelOf(LANGUAGES, request.language)}`, speaks);
  if (gender) {
    eligible = narrow(eligible, `Gender preference: ${labelOf(GENDERS, gender)}`, (c) => c.gender === gender);
  }

  // Smallest changes first: one preference at a time, both only when neither is enough.
  const poolWithout = (relax: RelaxedPreference[]) =>
    base.filter(
      (c) => (relax.includes('language') || speaks(c)) && (relax.includes('gender') || !gender || c.gender === gender),
    );
  const candidates: RelaxedPreference[][] = gender ? [['gender'], ['language'], ['gender', 'language']] : [['language']];
  const helpful = eligible.length ? [] : candidates.filter((relax) => poolWithout(relax).length > 0);

  let relaxed: RelaxedPreference[] = [];
  const allowed = helpful.find((relax) => relax.every((p) => request.allow_relaxing?.includes(p)));
  if (allowed) {
    relaxed = allowed;
    eligible = narrow(base, `Patient agreed to relax: ${allowed.join(' and ')}`, (c) => poolWithout(allowed).includes(c));
  }

  const singles = helpful.filter((relax) => relax.length === 1);
  const relaxation_options = eligible.length
    ? []
    : (singles.length ? singles : helpful).map((relax) => ({ relax, count: poolWithout(relax).length }));

  return { eligible, funnel, relaxed, relaxation_options };
}
