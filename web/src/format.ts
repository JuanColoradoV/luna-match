const format = (iso: string, timeZone: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-US', { timeZone, ...options }).format(new Date(iso));

/** "Thu, Dec 31" */
export const dayIn = (iso: string, timeZone: string): string =>
  format(iso, timeZone, { weekday: 'short', month: 'short', day: 'numeric' });

/** "6:00 PM EST" */
export const timeIn = (iso: string, timeZone: string): string =>
  format(iso, timeZone, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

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
