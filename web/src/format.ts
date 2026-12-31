import { inSentence, isSpanish, locale, t } from './i18n/index.ts';

export { inSentence };

const format = (iso: string, timeZone: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(locale(), { timeZone, ...options }).format(new Date(iso));

/** Spanish weekdays are lowercase, and these always open a line. */
const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "Thu, Dec 31" */
export const dayIn = (iso: string, timeZone: string): string =>
  capitalized(format(iso, timeZone, { weekday: 'short', month: 'short', day: 'numeric' }));

/** "6:00 PM EST" */
export const timeIn = (iso: string, timeZone: string): string =>
  `${clockIn(iso, timeZone)} ${zoneIn(iso, timeZone, 'short')}`;

/** "9:00 AM" */
export const clockIn = (iso: string, timeZone: string): string =>
  format(iso, timeZone, { hour: 'numeric', minute: '2-digit' });

/** "Central Time" with 'longGeneric', "CST" with 'short'. */
export const zoneIn = (iso: string, timeZone: string, style: 'short' | 'longGeneric'): string =>
  new Intl.DateTimeFormat(style === 'short' ? 'en-US' : locale(), { timeZone, timeZoneName: style })
    .formatToParts(new Date(iso))
    .find((part) => part.type === 'timeZoneName')?.value ?? '';

/** "2026-12-31" */
const dateKey = (date: Date, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

/** "Today, Thu, Dec 31", "Tomorrow, Fri, Jan 1", then "Mon, Jan 4", as the calendar reads in that zone. */
export const dayHeading = (iso: string, timeZone: string, now = new Date()): string => {
  const day = dateKey(new Date(iso), timeZone);
  const today = dateKey(now, timeZone);
  // Calendar arithmetic in UTC, so a clock change cannot skip or repeat a day.
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const prefix = day === today ? `${t('Today')}, ` : day === tomorrow ? `${t('Tomorrow')}, ` : '';
  const name = dayIn(iso, timeZone);
  return `${prefix}${prefix && isSpanish() ? name.charAt(0).toLowerCase() + name.slice(1) : name}`;
};

export const dateTimeIn = (iso: string, timeZone: string): string =>
  isSpanish()
    ? `${dayIn(iso, timeZone)} ${spokenTime(iso, timeZone)} ${zoneIn(iso, timeZone, 'short')}`
    : `${dayIn(iso, timeZone)} at ${timeIn(iso, timeZone)}`;

/** Spanish only: "a la 1:00 p. m.", "a las 9:00 a. m." */
export const spokenTime = (iso: string, timeZone: string): string => {
  const time = clockIn(iso, timeZone);
  return `${/^1:/.test(time) ? 'a la' : 'a las'} ${time}`;
};

/** "martes, 5 de enero" */
export const weekdayIn = (iso: string, timeZone: string): string =>
  format(iso, timeZone, { weekday: 'long', month: 'long', day: 'numeric' });

export const dayKey = (iso: string, timeZone: string): string => dateKey(new Date(iso), timeZone);

/** Ops timestamps, in the viewer's own time zone. */
export const localStamp = (iso: string): string =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso));

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

export const listOf = (items: string[], type: Intl.ListFormatType = 'conjunction'): string =>
  new Intl.ListFormat(locale(), { style: 'long', type }).format(items);

/** The clinician has an opening in the next 60 minutes. */
export const withinTheHour = ({ next_opening }: { next_opening: string | null }): boolean => {
  const wait = next_opening === null ? 0 : Date.parse(next_opening) - Date.now();
  return wait > 0 && wait <= 60 * 60 * 1000;
};
