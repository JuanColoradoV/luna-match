import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { MoonScore } from '../components/MoonScore.tsx';
import { Booking } from './Booking.tsx';
import { Identity } from './Identity.tsx';
import { usePatient } from './PatientContext.tsx';
import { MatchFacts, Overlaps } from './MatchFacts.tsx';
import type { MatchProps } from './TopMatch.tsx';

export function MatchRow({ match, matchId, timezone, scheduleStatus, onRefresh, selfPay }: MatchProps) {
  const [open, setOpen] = useState(false);
  const { bookings } = usePatient();
  const bookable = scheduleStatus !== 'unavailable' && !bookings.some((b) => b.match_id === matchId);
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
          <Identity match={match} />
        </div>
        <MoonScore score={match.score} size={40} />
      </div>
      <div className="match-row-body">
        <MatchFacts match={match} scheduleStatus={scheduleStatus} timeZone={timezone} selfPay={selfPay} />
        <p>{match.explanation}</p>
        <Overlaps items={match.overlapping_attributes} />
        <button
          type="button"
          className="button button-secondary disclosure"
          aria-expanded={open}
          aria-controls={`${uid}-more`}
          aria-describedby={`${uid}-name`}
          onClick={() => setOpen(!open)}
        >
          {bookable
            ? open
              ? 'Hide times'
              : 'See times and book'
            : open
              ? 'Hide their profile'
              : 'Read their profile'}
          <ChevronDown size={18} aria-hidden="true" />
        </button>
        <div id={`${uid}-more`} className="match-row-more" hidden={!open}>
          <Booking
            match={match}
            matchId={matchId}
            timezone={timezone}
            scheduleStatus={scheduleStatus}
            onRefresh={onRefresh}
            selfPay={selfPay}
          />
          <p>{match.bio}</p>
        </div>
      </div>
    </li>
  );
}
