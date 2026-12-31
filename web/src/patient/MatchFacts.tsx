import { CalendarCheck, CalendarClock, CalendarX, Check, CircleHelp, ShieldCheck, Shield } from 'lucide-react';
import { dayIn } from '../format.ts';
import type { MatchedClinician, ScheduleStatus } from '../../../shared/types.ts';

const HOUR_MS = 60 * 60 * 1000;

interface MatchFactsProps {
  match: MatchedClinician;
  scheduleStatus: ScheduleStatus;
  timeZone: string;
  /** Network status means nothing when the patient pays without insurance. */
  selfPay: boolean;
}

export function MatchFacts({ match, scheduleStatus, timeZone, selfPay }: MatchFactsProps) {
  const unknown = scheduleStatus === 'unavailable';
  const wait = match.next_opening === null ? null : Date.parse(match.next_opening) - Date.now();
  const soon = !unknown && wait !== null && wait > 0 && wait <= HOUR_MS;
  const today =
    match.next_opening !== null &&
    wait !== null &&
    wait > 0 &&
    dayIn(match.next_opening, timeZone) === dayIn(new Date().toISOString(), timeZone);
  const Availability = unknown ? CircleHelp : soon ? CalendarClock : match.available ? CalendarCheck : CalendarX;
  const Network = match.in_network ? ShieldCheck : Shield;

  return (
    <ul className="facts">
      <li className={soon ? 'fact fact-soon' : !unknown && match.available ? 'fact fact-good' : 'fact'}>
        <Availability size={18} aria-hidden="true" />
        {unknown
          ? 'Availability not confirmed'
          : soon
            ? 'Available within the hour'
            : today
              ? 'Available today'
              : match.available
                ? 'Available within 3 days'
                : 'Not available within 3 days'}
      </li>
      {!selfPay && (
        <li className="fact">
          <Network size={18} aria-hidden="true" />
          {match.in_network ? 'In network' : 'Not in network'}
        </li>
      )}
    </ul>
  );
}

export function Overlaps({ items }: { items: string[] }) {
  // Availability is already stated on its own line, with an icon.
  const shown = items.filter((item) => !item.startsWith('Available within'));
  if (shown.length === 0) return null;
  return (
    <ul className="overlaps" aria-label="What matches your choices">
      {shown.map((item) => (
        <li key={item}>
          <Check size={14} strokeWidth={3} aria-hidden="true" />
          {item}
        </li>
      ))}
    </ul>
  );
}
