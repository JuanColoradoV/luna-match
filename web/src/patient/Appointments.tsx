import { CircleCheck } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { dateTimeIn } from '../format.ts';
import { usePatient } from './PatientContext.tsx';

/** Confirmed times stay here through later searches, in the time zone they were booked in. */
export function Appointments() {
  const { bookings } = usePatient();
  const ref = useRef<HTMLElement>(null);
  const seen = useRef(bookings.length);

  useEffect(() => {
    if (bookings.length > seen.current) ref.current?.focus();
    seen.current = bookings.length;
  }, [bookings.length]);

  if (bookings.length === 0) return null;

  return (
    <section className="booked" ref={ref} tabIndex={-1} aria-labelledby="booked-title">
      <CircleCheck aria-hidden="true" />
      <div>
        <h3 id="booked-title">{bookings.length === 1 ? 'Your time is booked' : 'Your booked times'}</h3>
        <p>This is a demo, so no real appointment was made.</p>
        <ul>
          {bookings.map((booking) => (
            <li key={booking.confirmation_id}>
              <p>
                {dateTimeIn(booking.slot_start, booking.timezone)} with {booking.clinician_name},{' '}
                {booking.duration_minutes} minutes.
              </p>
              <p>
                Confirmation <strong className="confirmation-id">{booking.confirmation_id}</strong>
              </p>
              <p>Next: check in after your first session.</p>
              <Link className="text-link" to={`/switch?clinician=${encodeURIComponent(booking.clinician_id)}`}>
                Preview the after-session check-in
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
