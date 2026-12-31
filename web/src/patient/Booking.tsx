import { CircleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { Slot } from '../../../shared/types.ts';
import { api, ApiFailure } from '../api.ts';
import { SlowServerNote } from '../components/Feedback.tsx';
import { clockIn, dateTimeIn, dayHeading, zoneIn } from '../format.ts';
import { messageOf, useSlow } from '../hooks.ts';
import { t } from '../i18n/index.ts';
import { usePatient } from './PatientContext.tsx';
import type { MatchProps } from './TopMatch.tsx';

/** Enough to choose from without a wall of buttons; the rest are one tap away. */
const FEW = 3;

type Problem = { message: string; expired: boolean };

export function Booking({ match, matchId, timezone, scheduleStatus, onRefresh, cost }: MatchProps) {
  const { addBooking } = usePatient();
  const [refreshed, setRefreshed] = useState<{ matchId: string; slots: Slot[] } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** The server's message when these results already have a booking. */
  const [refused, setRefused] = useState<{ matchId: string; message: string } | null>(null);
  const slow = useSlow(sending);
  /** A full caseload closes this clinician for good, whatever the match. */
  const [full, setFull] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const uid = useId();

  const openings = refreshed?.matchId === matchId ? refreshed.slots : match.openings;
  const chosen = openings.some((slot) => slot.start === selected) ? selected : null;
  const confirmBar = useRef<HTMLDivElement>(null);

  // On a phone the button that finishes the booking can land below the fold.
  useEffect(() => {
    if (chosen) confirmBar.current?.scrollIntoView({ block: 'nearest' });
  }, [chosen]);

  const days = new Map<string, Slot[]>();
  for (const slot of showAll ? openings : openings.slice(0, FEW)) {
    const day = dayHeading(slot.start, timezone);
    days.set(day, [...(days.get(day) ?? []), slot]);
  }
  // Both sides of a clock change are named if the openings span one.
  const abbreviations = [...new Set(openings.map((slot) => zoneIn(slot.start, timezone, 'short')))];
  const zone = openings[0] && `${zoneIn(openings[0].start, timezone, 'longGeneric')} (${abbreviations.join(', ')})`;

  if (scheduleStatus === 'unavailable') return null;

  const closed = full ?? (refused?.matchId === matchId ? refused.message : null);
  if (closed) {
    return (
      <div className="booking-problem" role="alert">
        <CircleAlert size={18} aria-hidden="true" />
        <p>{t(closed)}</p>
      </div>
    );
  }

  const confirm = async () => {
    if (!chosen) return;
    setSending(true);
    setProblem(null);
    try {
      const appointment = await api.book({ match_id: matchId, clinician_id: match.clinician_id, slot_start: chosen });
      addBooking({ ...appointment, match_id: matchId, timezone });
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'already_booked') {
        setRefused({ matchId, message: error.message });
      } else if (error instanceof ApiFailure && error.code === 'clinician_full') {
        setFull(error.message);
      } else if (error instanceof ApiFailure && error.code === 'slot_unavailable') {
        setSelected(null);
        setProblem({ message: 'That time was just taken. Choose another one.', expired: false });
        try {
          const { slots } = await api.slots(match.clinician_id);
          setRefreshed({ matchId, slots: slots.filter((slot) => slot.start !== chosen).slice(0, 6) });
        } catch {
          setProblem({ message: 'That time was just taken, and we could not load new ones.', expired: true });
        }
      } else if (error instanceof ApiFailure && error.status === 404) {
        setProblem({ message: 'These results are out of date. Refresh your matches to book.', expired: true });
      } else {
        setProblem({ message: messageOf(error), expired: false });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="booking">
      {openings.length === 0 ? (
        <p className="no-openings">{t('No openings right now. Pick another clinician.')}</p>
      ) : (
        <fieldset disabled={sending}>
          <legend>
            <span className="slots-title">{t('Pick a time')}</span> <span className="slots-zone">{zone}</span>
            <span className="sr-only"> {t('with {name}', { name: match.full_name })}</span>
          </legend>
          <div className="days">
            {[...days].map(([day, slots]) => (
              <div className="day" role="group" aria-label={day} key={day}>
                <p className="day-name" aria-hidden="true">
                  {day}
                </p>
                <div className="slots">
                  {slots.map((slot) => (
                    <label className="slot" key={slot.start}>
                      <input
                        type="radio"
                        name={`${uid}-slot`}
                        value={slot.start}
                        aria-label={`${day}, ${clockIn(slot.start, timezone)} ${zoneIn(slot.start, timezone, 'short')}`}
                        checked={chosen === slot.start}
                        onChange={() => {
                          setSelected(slot.start);
                          setProblem(null);
                        }}
                      />
                      <span className="slot-face">
                        {clockIn(slot.start, timezone)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {!showAll && openings.length > FEW && (
            <button type="button" className="button button-quiet more-times" onClick={() => setShowAll(true)}>
              {t('More times')}
            </button>
          )}
        </fieldset>
      )}

      {problem && (
        <div className="booking-problem" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p>{t(problem.message)}</p>
          {problem.expired && (
            <button type="button" className="button button-secondary" onClick={onRefresh}>
              {t('Refresh matches')}
            </button>
          )}
        </div>
      )}

      {chosen && (
        <div className="confirm-bar" ref={confirmBar}>
          <p>
            {t('{when} with {name}', { when: dateTimeIn(chosen, timezone), name: match.full_name })}
            <span className="confirm-cost">
              {t('{count} minutes.', { count: openings.find((slot) => slot.start === chosen)?.duration_minutes ?? '' })}{' '}
              {cost(match)} {t('Nothing is charged in this demo.')}
            </span>
          </p>
          <button type="button" className="button button-primary" onClick={confirm} disabled={sending}>
            {t(sending ? 'Booking…' : 'Confirm booking')}
          </button>
        </div>
      )}
      <SlowServerNote show={slow} />
    </div>
  );
}
