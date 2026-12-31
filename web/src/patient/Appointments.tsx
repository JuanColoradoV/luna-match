import { CircleCheck } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { dateTimeIn } from '../format.ts';
import { usePatient } from './PatientContext.tsx';

/** Confirmed times stay here through later searches, in the time zone they were booked in. */
export function Appointments({ titled = true }: { titled?: boolean }) {
  const { bookings } = usePatient();
  const ref = useRef<HTMLElement>(null);
  const seen = useRef(bookings.length);

  useEffect(() => {
    if (bookings.length > seen.current) ref.current?.focus();
    seen.current = bookings.length;
  }, [bookings.length]);

  if (bookings.length === 0) return null;

  return (
    <section className="booked" ref={ref} tabIndex={-1} aria-labelledby={titled ? 'booked-title' : undefined}>
      <CircleCheck aria-hidden="true" />
      <div>
        {titled && <h2 id="booked-title">{bookings.length === 1 ? 'Your demo booking' : 'Your demo bookings'}</h2>}
        <p>No real appointment was made.</p>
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
              <Link className="text-link" to={`/switch?clinician=${encodeURIComponent(booking.clinician_id)}`}>
                Preview the after-session check-in
              </Link>
            </li>
          ))}
        </ul>
        <p className="meta">
          In the live service you would now add your contact details and
          get a link to join, with a way to reschedule.
        </p>
      </div>
    </section>
  );
}
