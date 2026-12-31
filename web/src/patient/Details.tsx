import { Check } from 'lucide-react';
import { LANGUAGES } from '../../../shared/options.ts';
import type { MatchedClinician } from '../../../shared/types.ts';
import { listOf } from '../format.ts';
import { bioOf, overlapsOf } from '../i18n/clinician.ts';
import { languageLabel, t } from '../i18n/index.ts';
import { usePatient } from './PatientContext.tsx';

/** What a patient may want before deciding, shown only when asked for. */
export function Details({ match }: { match: MatchedClinician }) {
  const { matches } = usePatient();
  return (
    <div className="details">
      <p>{bioOf(match)}</p>
      <div className="overlaps">
        <p>{t('What matches your answers')}</p>
        <ul>
          {(matches ? overlapsOf(match, matches.request) : []).map((item) => (
            <li key={item}>
              <Check size={16} strokeWidth={2.5} aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
        <p className="meta">
          {t(
            'The score combines your answers with insurance, how soon they can see you, and other factors. It does not predict how care will go.',
          )}
        </p>
      </div>
      <p className="meta">
        {match.credentials} · {t('Speaks {languages}', {
          languages: listOf(match.languages.map((language) => languageLabel(LANGUAGES, language))),
        })}
      </p>
    </div>
  );
}
