const format = (iso: string, timeZone: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-US', { timeZone, ...options }).format(new Date(iso));

/** "Thu, Dec 31" */
export const dayIn = (iso: string, timeZone: string): string =>
  format(iso, timeZone, { weekday: 'short', month: 'short', day: 'numeric' });

/** "6:00 PM EST" */
export const timeIn = (iso: string, timeZone: string): string =>
  format(iso, timeZone, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

/** "9:00 AM" */
export const clockIn = (iso: string, timeZone: string): string =>
  format(iso, timeZone, { hour: 'numeric', minute: '2-digit' });

/** "Central Time" with 'longGeneric', "CST" with 'short'. */
export const zoneIn = (iso: string, timeZone: string, style: 'short' | 'longGeneric'): string =>
  new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: style })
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
  const prefix = day === today ? 'Today, ' : day === tomorrow ? 'Tomorrow, ' : '';
  return `${prefix}${dayIn(iso, timeZone)}`;
};

export const dateTimeIn = (iso: string, timeZone: string): string =>
  `${dayIn(iso, timeZone)} at ${timeIn(iso, timeZone)}`;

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
  new Intl.ListFormat('en-US', { style: 'long', type }).format(items);

/** Lowercases an option label for use mid-sentence, leaving acronyms such as OCD alone. */
export const inSentence = (label: string): string =>
  label === label.toUpperCase() ? label : label.charAt(0).toLowerCase() + label.slice(1);
