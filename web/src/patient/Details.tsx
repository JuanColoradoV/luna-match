import { Check } from 'lucide-react';
import { LANGUAGES, labelOf } from '../../../shared/options.ts';
import type { MatchedClinician } from '../../../shared/types.ts';
import { listOf } from '../format.ts';

/** What a patient may want before deciding, shown only when asked for. */
export function Details({ match }: { match: MatchedClinician }) {
  return (
    <div className="details">
      <p>{match.bio}</p>
      <ul className="overlaps" aria-label="What matches your choices">
        {match.overlapping_attributes.map((item) => (
          <li key={item}>
            <Check size={14} strokeWidth={3} aria-hidden="true" />
            {item}
          </li>
        ))}
      </ul>
      <p className="meta">
        {match.credentials} · Speaks {listOf(match.languages.map((language) => labelOf(LANGUAGES, language)))}
      </p>
    </div>
  );
}
