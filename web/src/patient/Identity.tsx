import { GENDERS, labelOf } from '../../../shared/options.ts';
import type { MatchedClinician } from '../../../shared/types.ts';

const CREDENTIALS: Record<string, string> = {
  LCSW: 'Licensed clinical social worker',
  LPC: 'Licensed professional counselor',
  LMFT: 'Licensed marriage and family therapist',
  PsyD: 'Psychologist',
  'PMHNP-BC': 'Psychiatric nurse practitioner',
  MD: 'Psychiatrist',
};

/** The one line under a clinician's name. The licence letters and languages are in the details. */
export function Identity({ match }: { match: MatchedClinician }) {
  return (
    <p className="identity">
      {labelOf(GENDERS, match.gender)} · {CREDENTIALS[match.credentials] ?? match.credentials}
    </p>
  );
}
