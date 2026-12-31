import { CircleAlert, CircleCheck } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Slot } from '../../../shared/types.ts';
import { api, ApiFailure } from '../api.ts';
import { SlowServerNote } from '../components/Feedback.tsx';
import { dateTimeIn, dayIn, timeIn } from '../format.ts';
import { messageOf, useSlow } from '../hooks.ts';
import { usePatient } from './PatientContext.tsx';
import type { MatchProps } from './TopMatch.tsx';

type Problem = { message: string; expired: boolean };

export function Booking({ match, matchId, timezone, scheduleStatus, onRefresh }: MatchProps) {
  const { bookings, addBooking } = usePatient();
  const booking = bookings[match.clinician_id];
  const [refreshed, setRefreshed] = useState<{ matchId: string; slots: Slot[] } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** The server's message when these results already have a booking. */
  const [refused, setRefused] = useState<{ matchId: string; message: string } | null>(null);
  const slow = useSlow(sending);
  const successRef = useRef<HTMLDivElement>(null);
  const justBooked = useRef(false);
  const uid = useId();

  const openings = refreshed?.matchId === matchId ? refreshed.slots : match.openings;
  const chosen = openings.some((slot) => slot.start === selected) ? selected : null;

  useEffect(() => {
    if (booking && justBooked.current) {
      justBooked.current = false;
      successRef.current?.focus();
    }
  }, [booking]);

  if (booking) {
    return (
      <div className="booked" ref={successRef} tabIndex={-1}>
        <CircleCheck aria-hidden="true" />
        <div>
          <p className="booked-title">Your time is booked</p>
          <p>
            {dateTimeIn(booking.slot_start, timezone)} with {booking.clinician_name}, {booking.duration_minutes} minutes.
          </p>
          <p>
            Confirmation <strong className="confirmation-id">{booking.confirmation_id}</strong>
          </p>
          <p>
            <Link className="text-link" to={`/switch?clinician=${encodeURIComponent(booking.clinician_id)}`}>
              Preview the after-session check-in
            </Link>
          </p>
        </div>
      </div>
    );
  }

  if (scheduleStatus === 'unavailable') return null;

  if (refused?.matchId === matchId) {
    return (
      <div className="booking-problem" role="alert">
        <CircleAlert size={18} aria-hidden="true" />
        <p>{refused.message}</p>
      </div>
    );
  }

  const elsewhere = Object.values(bookings).find((other) => other.match_id === matchId);
  if (elsewhere) {
    return (
      <p className="no-openings">
        You already booked a time with {elsewhere.clinician_name} from these results.
      </p>
    );
  }

  const confirm = async () => {
    if (!chosen) return;
    setSending(true);
    setProblem(null);
    try {
      const appointment = await api.book({ match_id: matchId, clinician_id: match.clinician_id, slot_start: chosen });
      justBooked.current = true;
      addBooking(matchId, appointment);
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'already_booked') {
        setRefused({ matchId, message: error.message });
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
        <p className="no-openings">No openings are listed right now.</p>
      ) : (
        <fieldset disabled={sending}>
          <legend>
            Next openings <span className="sr-only">with {match.full_name}</span>
          </legend>
          <div className="slots">
            {openings.map((slot) => (
              <label className="slot" key={slot.start}>
                <input
                  type="radio"
                  name={`${uid}-slot`}
                  value={slot.start}
                  checked={chosen === slot.start}
                  onChange={() => {
                    setSelected(slot.start);
                    setProblem(null);
                  }}
                />
                <span className="slot-face">
                  <span className="slot-day">{dayIn(slot.start, timezone)}</span>
                  <span className="slot-time">{timeIn(slot.start, timezone)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {problem && (
        <div className="booking-problem" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <p>{problem.message}</p>
          {problem.expired && (
            <button type="button" className="button button-secondary" onClick={onRefresh}>
              Refresh matches
            </button>
          )}
        </div>
      )}

      {chosen && (
        <div className="confirm-bar">
          <p>
            {dateTimeIn(chosen, timezone)} with {match.full_name}
          </p>
          <button type="button" className="button button-primary" onClick={confirm} disabled={sending}>
            {sending ? 'Booking…' : 'Confirm booking'}
          </button>
        </div>
      )}
      <SlowServerNote show={slow} />
    </div>
  );
}
