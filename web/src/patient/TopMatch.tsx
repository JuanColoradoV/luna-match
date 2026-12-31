import { ChevronDown, CircleAlert } from 'lucide-react';
import { useCallback, useId, useState } from 'react';
import type { MatchedClinician, ScheduleStatus } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { ErrorState, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { MoonScore } from '../components/MoonScore.tsx';
import { useLoad, useSlow } from '../hooks.ts';
import { Booking } from './Booking.tsx';
import { Details } from './Details.tsx';
import { Identity } from './Identity.tsx';

export interface MatchProps {
  match: MatchedClinician;
  matchId: string;
  timezone: string;
  scheduleStatus: ScheduleStatus;
  onRefresh: () => void;
}

interface TopMatchProps extends MatchProps {
  label: string;
  /** Set when this clinician covers none of the needs the patient listed. */
  gap: string | null;
}

export function TopMatch({ match, matchId, timezone, scheduleStatus, onRefresh, label, gap }: TopMatchProps) {
  const [why, setWhy] = useState(false);
  const uid = useId();
  const firstName = match.full_name.split(' ')[0];

  return (
    <article className="top-match" aria-labelledby={`${uid}-name`}>
      <header className="top-match-header">
        <div className="top-match-identity">
          <p className="top-match-rank">{label}</p>
          <h2 id={`${uid}-name`} className="top-match-name">
            {match.full_name}
          </h2>
          <Identity match={match} />
        </div>
        <MoonScore score={match.score} size={72} />
      </header>

      {gap && (
        <p className="top-match-gap">
          <CircleAlert size={18} aria-hidden="true" />
          {gap}
        </p>
      )}
      <p className="top-match-reason">{match.explanation}</p>

      <Booking
        match={match}
        matchId={matchId}
        timezone={timezone}
        scheduleStatus={scheduleStatus}
        onRefresh={onRefresh}
      />

      <button
        type="button"
        className="button button-quiet disclosure"
        aria-expanded={why}
        aria-controls={`${uid}-why`}
        onClick={() => setWhy(!why)}
      >
        {why ? `Hide details about ${firstName}` : `Why ${firstName}?`}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id={`${uid}-why`} className="why" hidden={!why}>
        {why && (
          <>
            <Why key={matchId} matchId={matchId} />
            <Details match={match} />
          </>
        )}
      </div>
    </article>
  );
}

function Why({ matchId }: { matchId: string }) {
  const load = useCallback((signal: AbortSignal) => api.explain(matchId, signal), [matchId]);
  const { data, error, loading, reload } = useLoad(load);
  const slow = useSlow(loading);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) {
    return (
      <>
        <Skeleton label="Loading the explanation" rows={1} />
        <SlowServerNote show={slow} />
      </>
    );
  }
  return <p>{data.explanation}</p>;
}
