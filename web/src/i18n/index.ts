import { labelOf as englishLabel, type Option } from '../../../shared/options.ts';
import { ES, ES_PATTERNS } from './es.ts';

export type Lang = 'en' | 'es';

/** What the patient chose, and what is on screen now: staff pages stay in English. */
let chosen: Lang = 'en';
let active: Lang = 'en';
const listeners = new Set<() => void>();

export const chosenLang = (): Lang => chosen;
export const isSpanish = (): boolean => active === 'es';
export const locale = (): string => (isSpanish() ? 'es-US' : 'en-US');
export const activate = (lang: Lang): void => {
  active = lang;
};
export function chooseLang(lang: Lang): void {
  chosen = lang;
  listeners.forEach((listener) => listener());
}
export function subscribeLang(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const fill = (template: string, vars: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));

/** The English text is the key. Anything without a translation, such as a name, is shown as it is. */
export function t(text: string, vars: Record<string, string | number> = {}): string {
  if (!isSpanish()) return fill(text, vars);
  const exact = ES[text];
  if (exact !== undefined) return fill(exact, vars);
  for (const [pattern, translation] of ES_PATTERNS) {
    if (pattern.test(text)) return text.replace(pattern, translation);
  }
  return fill(text, vars);
}

export const labelOf = (options: Option[], value: string): string => t(englishLabel(options, value));

/** An option label for use mid-sentence, leaving acronyms such as OCD alone. */
export const inSentence = (label: string): string =>
  label === label.toUpperCase() ? label : label.charAt(0).toLowerCase() + label.slice(1);

/** Languages take a capital in English and none in Spanish. */
export const languageLabel = (options: Option[], value: string): string => {
  const label = labelOf(options, value);
  return isSpanish() ? inSentence(label) : label;
};
