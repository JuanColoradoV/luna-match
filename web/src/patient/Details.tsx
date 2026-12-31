import { Check } from 'lucide-react';
import { LANGUAGES, labelOf } from '../../../shared/options.ts';
import type { MatchedClinician } from '../../../shared/types.ts';
import { listOf } from '../format.ts';

/** What a patient may want before deciding, shown only when asked for. */
export function Details({ match }: { match: MatchedClinician }) {
  return (
    <div className="details">
      <p>{match.bio}</p>
      <div className="overlaps">
        <p>What matches your answers</p>
        <ul>
          {match.overlapping_attributes.map((item) => (
            <li key={item}>
              <Check size={16} strokeWidth={2.5} aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
        <p className="meta">
          The score combines your answers with insurance, how soon they can see you, and other factors. It does not predict
          how care will go.
        </p>
      </div>
      <p className="meta">
        {match.credentials} · Speaks {listOf(match.languages.map((language) => labelOf(LANGUAGES, language)))}
      </p>
    </div>
  );
}
