import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import type { MatchedClinician, ScheduleStatus } from '../../../shared/types.ts';
import { MoonScore } from '../components/MoonScore.tsx';
import { dayIn } from '../format.ts';
import { reasonOf } from '../i18n/clinician.ts';
import { t } from '../i18n/index.ts';
import { Booking } from './Booking.tsx';
import { Details } from './Details.tsx';
import { Identity } from './Identity.tsx';
import type { MatchProps } from './TopMatch.tsx';

const HOUR_MS = 60 * 60 * 1000;

const availability = (match: MatchedClinician, status: ScheduleStatus, timeZone: string): string => {
  if (status === 'unavailable') return t('Availability not confirmed');
  const wait = match.next_opening === null ? 0 : Date.parse(match.next_opening) - Date.now();
  if (match.next_opening !== null && wait > 0) {
    if (wait <= HOUR_MS) return t('Available within the hour');
    if (dayIn(match.next_opening, timeZone) === dayIn(new Date().toISOString(), timeZone)) return t('Available today');
  }
  return t(match.available ? 'Available within 3\u00a0days' : 'Not available within 3\u00a0days');
};

interface MatchRowProps extends MatchProps {
  /** Only where the group heading does not already say it. */
  showNetwork: boolean;
  /** What this clinician covers of what the patient asked for. */
  fits: string[];
}

export function MatchRow({ match, matchId, timezone, scheduleStatus, onRefresh, cost, request, showNetwork, fits }: MatchRowProps) {
  const [open, setOpen] = useState(false);
  const uid = useId();

  return (
    <li className="match-row">
      <MoonScore score={match.score} short />
      <div className="match-row-identity">
        <h3 id={`${uid}-name`}>{match.full_name}</h3>
        <Identity match={match} />
        {fits.length > 0 && <p className="match-row-when">{fits.join(' · ')}</p>}
        <p className="match-row-when">
          {availability(match, scheduleStatus, timezone)}
          {showNetwork && ` · ${t(match.in_network ? 'In network' : 'Not in network')}`}
        </p>
      </div>
      <button
        type="button"
        className="button button-quiet disclosure"
        aria-expanded={open}
        aria-controls={`${uid}-more`}
        aria-describedby={`${uid}-name`}
        onClick={() => setOpen(!open)}
      >
        {t(open ? 'Hide' : scheduleStatus === 'unavailable' ? 'See profile' : 'See times')}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id={`${uid}-more`} className="match-row-more" hidden={!open}>
        <p>{reasonOf(match, request, timezone, scheduleStatus)}</p>
        <Booking
          match={match}
          matchId={matchId}
          timezone={timezone}
          scheduleStatus={scheduleStatus}
          onRefresh={onRefresh}
          cost={cost}
          request={request}
        />
        <Details match={match} />
      </div>
    </li>
  );
}
