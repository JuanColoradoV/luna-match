import { ChevronDown, CircleAlert } from 'lucide-react';
import { useCallback, useId, useState } from 'react';
import type { MatchedClinician, ScheduleStatus } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { ErrorState, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { MoonScore } from '../components/MoonScore.tsx';
import { useLoad, useSlow } from '../hooks.ts';
import { Booking } from './Booking.tsx';
import { Identity } from './Identity.tsx';
import { MatchFacts, Overlaps } from './MatchFacts.tsx';

export interface MatchProps {
  match: MatchedClinician;
  matchId: string;
  timezone: string;
  scheduleStatus: ScheduleStatus;
  onRefresh: () => void;
  selfPay: boolean;
}

interface TopMatchProps extends MatchProps {
  label: string;
  /** Set when this clinician covers none of the needs the patient listed. */
  gap: string | null;
  /** h4 when the card sits under a network group heading. */
  heading: 'h3' | 'h4';
}

export function TopMatch({ match, matchId, timezone, scheduleStatus, onRefresh, selfPay, label, gap, heading: Name }: TopMatchProps) {
  const [why, setWhy] = useState(false);
  const uid = useId();

  return (
    <article className="top-match" aria-labelledby={`${uid}-name`}>
      <header className="top-match-header">
        <div className="top-match-identity">
          <p className="top-match-rank">{label}</p>
          <Name id={`${uid}-name`} className="top-match-name">
            {match.full_name}
          </Name>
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
      <MatchFacts match={match} scheduleStatus={scheduleStatus} timeZone={timezone} selfPay={selfPay} />

      <Booking
        match={match}
        matchId={matchId}
        timezone={timezone}
        scheduleStatus={scheduleStatus}
        onRefresh={onRefresh}
        selfPay={selfPay}
      />

      <Overlaps items={match.overlapping_attributes} />

      <div className="about">
        <p className="about-title">About {match.full_name}</p>
        <p>{match.bio}</p>
      </div>

      <button
        type="button"
        className="button button-quiet disclosure"
        aria-expanded={why}
        aria-controls={`${uid}-why`}
        onClick={() => setWhy(!why)}
      >
        {why ? 'Hide why this match' : 'Show why this match'}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id={`${uid}-why`} className="why" hidden={!why}>
        {why && <Why key={matchId} matchId={matchId} />}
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
