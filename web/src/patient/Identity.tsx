import { GENDERS } from '../../../shared/options.ts';
import type { MatchedClinician } from '../../../shared/types.ts';
import { labelOf, t } from '../i18n/index.ts';
import { usePatient } from './PatientContext.tsx';

const CREDENTIALS: Record<string, string> = {
  LCSW: 'Clinical social worker',
  LPC: 'Professional counselor',
  LMFT: 'Marriage and family therapist',
  PsyD: 'Psychologist',
  'PMHNP-BC': 'Psychiatric nurse practitioner',
  MD: 'Psychiatrist',
};

/** The one line under a clinician's name. The licence letters and languages are in the details. */
export function Identity({ match }: { match: MatchedClinician }) {
  const { matches } = usePatient();
  // A prescriber in a therapy search looks like a mistake unless the line says why.
  const alsoTherapy = match.credentials === 'PMHNP-BC' && matches?.request.appointment_type === 'therapy';
  return (
    <p className="identity">
      {labelOf(GENDERS, match.gender)} · {t(CREDENTIALS[match.credentials] ?? match.credentials)}
      {alsoTherapy && ` · ${t('Offers therapy')}`}
    </p>
  );
}
