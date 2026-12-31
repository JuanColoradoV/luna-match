import { GENDERS, LANGUAGES, labelOf } from '../../../shared/options.ts';
import type { MatchedClinician } from '../../../shared/types.ts';
import { listOf } from '../format.ts';

const CREDENTIALS: Record<string, string> = {
  LCSW: 'Licensed clinical social worker (LCSW)',
  LPC: 'Licensed professional counselor (LPC)',
  LMFT: 'Licensed marriage and family therapist (LMFT)',
  PsyD: 'Psychologist (PsyD)',
  'PMHNP-BC': 'Psychiatric nurse practitioner (PMHNP-BC)',
  MD: 'Psychiatrist (MD)',
};

/** The lines under a clinician's name: what they are, then who they are. */
export function Identity({ match }: { match: MatchedClinician }) {
  const languages = listOf(match.languages.map((language) => labelOf(LANGUAGES, language)));
  return (
    <>
      <p className="credentials">{CREDENTIALS[match.credentials] ?? match.credentials}</p>
      <p className="person">
        {labelOf(GENDERS, match.gender)} · Speaks {languages}
      </p>
    </>
  );
}
