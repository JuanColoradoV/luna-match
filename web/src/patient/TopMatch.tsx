import { ChevronDown, CircleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import type { MatchedClinician, MatchRequest, ScheduleStatus } from '../../../shared/types.ts';
import { MoonScore } from '../components/MoonScore.tsx';
import { withinTheHour } from '../format.ts';
import { reasonOf } from '../i18n/clinician.ts';
import { t } from '../i18n/index.ts';
import { Booking } from './Booking.tsx';
import { Details } from './Details.tsx';
import { Identity } from './Identity.tsx';

export interface MatchProps {
  match: MatchedClinician;
  matchId: string;
  request: MatchRequest;
  timezone: string;
  scheduleStatus: ScheduleStatus;
  onRefresh: () => void;
  /** What the patient would pay, shown again before they confirm. */
  cost: (match: MatchedClinician) => string;
}

interface TopMatchProps extends MatchProps {
  /** What the patient should know before booking, such as a missing specialty or a self-pay price. */
  cautions: string[];
}

export function TopMatch({ match, matchId, timezone, scheduleStatus, onRefresh, cost, request, cautions }: TopMatchProps) {
  const [why, setWhy] = useState(false);
  const uid = useId();
  const firstName = match.full_name.split(' ')[0];

  return (
    <article className="top-match" aria-label={match.full_name}>
      <div className="top-match-who">
        <Identity match={match} />
        <MoonScore score={match.score} />
        {scheduleStatus !== 'unavailable' && withinTheHour(match) && <strong>{t('Available within the hour')}</strong>}
      </div>
      <p className="top-match-reason">{reasonOf(match, request, timezone, scheduleStatus)}</p>
      {cautions.map((caution) => (
        <p className="top-match-caution" key={caution}>
          <CircleAlert size={18} aria-hidden="true" />
          {caution}
        </p>
      ))}

      <Booking
        match={match}
        matchId={matchId}
        timezone={timezone}
        scheduleStatus={scheduleStatus}
        onRefresh={onRefresh}
        cost={cost}
        request={request}
      />

      <button
        type="button"
        className="button button-quiet disclosure"
        aria-expanded={why}
        aria-controls={`${uid}-why`}
        onClick={() => setWhy(!why)}
      >
        {t(why ? 'Hide details about {name}' : 'More about {name}', { name: firstName ?? '' })}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id={`${uid}-why`} className="why" hidden={!why}>
        {why && <Details match={match} />}
      </div>
    </article>
  );
}
