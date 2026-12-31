import { CLINICAL_NEEDS, INSURERS, LANGUAGES, STATES } from '../../../shared/options.ts';
import type { MatchedClinician, MatchRequest, ScheduleStatus } from '../../../shared/types.ts';
import { dayKey, listOf, spokenTime, weekdayIn } from '../format.ts';
import { BIOS_ES } from './bios.ts';
import { inSentence, isSpanish, labelOf, languageLabel } from './index.ts';

export const bioOf = (match: MatchedClinician): string => (isSpanish() && BIOS_ES[match.clinician_id]) || match.bio;

const DAY_MS = 86_400_000;

function whenEs(iso: string, timeZone: string): string {
  const days = Math.round((Date.parse(dayKey(iso, timeZone)) - Date.parse(dayKey(new Date().toISOString(), timeZone))) / DAY_MS);
  const day = days === 0 ? 'hoy' : days === 1 ? 'mañana' : `el ${weekdayIn(iso, timeZone)}`;
  return `${day} ${spokenTime(iso, timeZone)}`;
}

/** The engine writes the English reason. In Spanish the same facts are put into words here. */
export function reasonOf(match: MatchedClinician, request: MatchRequest, timeZone: string, status: ScheduleStatus): string {
  if (!isSpanish()) return match.explanation;
  const insurer = labelOf(INSURERS, request.insurance_provider);
  const spoken = match.languages.includes(request.language) ? [request.language] : match.languages;
  const needs = request.clinical_needs.filter((need) => match.specialties.includes(need));
  const parts = [
    `Tiene licencia en ${labelOf(STATES, request.state)}`,
    `habla ${listOf(spoken.map((l) => languageLabel(LANGUAGES, l)))}`,
  ];
  if (match.in_network) parts.push(`acepta ${insurer}`);
  if (needs.length) parts.push(`tiene experiencia en ${listOf(needs.map((n) => inSentence(labelOf(CLINICAL_NEEDS, n))))}`);
  if (request.appointment_type === 'medication') parts.push('ofrece consultas de medicación');
  if (status === 'live') {
    parts.push(match.next_opening ? `tiene una cita ${whenEs(match.next_opening, timeZone)}` : 'aún no tiene horarios publicados');
  }
  const outside = !match.in_network && request.insurance_provider !== 'self_pay' ? ` No está en la red de ${insurer}.` : '';
  return `${listOf(parts).replace(/\.$/, '')}.${outside}`;
}

const WINDOWS_ES = { morning: 'Citas por la mañana', afternoon: 'Citas por la tarde', evening: 'Citas por la noche', weekend: 'Citas en fin de semana' };

export function overlapsOf(match: MatchedClinician, request: MatchRequest): string[] {
  if (!isSpanish()) return match.overlapping_attributes;
  return [
    `Licencia en ${labelOf(STATES, request.state)}`,
    match.languages.includes(request.language) && `Habla ${languageLabel(LANGUAGES, request.language)}`,
    request.gender_preference === match.gender && 'Coincide con el género que prefiere',
    match.in_network && `Acepta ${labelOf(INSURERS, request.insurance_provider)}`,
    ...request.clinical_needs
      .filter((need) => match.specialties.includes(need))
      .map((need) => `Experiencia en ${inSentence(labelOf(CLINICAL_NEEDS, need))}`),
    match.overlapping_attributes.includes('Certified in perinatal mental health') && 'Certificación en salud mental perinatal',
    ...match.matched_times.map((slot) => WINDOWS_ES[slot]),
    match.available && 'Disponible en las próximas 72 horas',
  ].filter((item): item is string => !!item);
}
