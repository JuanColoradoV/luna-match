import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { MoonScore } from '../components/MoonScore.tsx';
import { Booking } from './Booking.tsx';
import { MatchFacts, Overlaps } from './MatchFacts.tsx';
import type { MatchProps } from './TopMatch.tsx';

export function MatchRow({ match, matchId, timezone, scheduleStatus, onRefresh, selfPay }: MatchProps) {
  const [open, setOpen] = useState(false);
  const uid = useId();

  return (
    <li className="match-row">
      <div className="match-row-head">
        <span className="match-rank">
          <span className="sr-only">Rank </span>
          {match.rank}
        </span>
        <div className="match-row-identity">
          <h4 id={`${uid}-name`}>{match.full_name}</h4>
          <p className="credentials">{match.credentials}</p>
        </div>
        <MoonScore score={match.score} size={40} />
      </div>
      <div className="match-row-body">
        <p>{match.explanation}</p>
        <Overlaps items={match.overlapping_attributes} />
        <MatchFacts match={match} scheduleStatus={scheduleStatus} timeZone={timezone} selfPay={selfPay} />
        <button
          type="button"
          className="button button-quiet disclosure"
          aria-expanded={open}
          aria-controls={`${uid}-more`}
          aria-describedby={`${uid}-name`}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Show less' : scheduleStatus === 'unavailable' ? 'See details' : 'See times and details'}
          <ChevronDown size={18} aria-hidden="true" />
        </button>
        <div id={`${uid}-more`} className="match-row-more" hidden={!open}>
          <p>{match.bio}</p>
          <Booking
            match={match}
            matchId={matchId}
            timezone={timezone}
            scheduleStatus={scheduleStatus}
            onRefresh={onRefresh}
            selfPay={selfPay}
          />
        </div>
      </div>
    </li>
  );
}
