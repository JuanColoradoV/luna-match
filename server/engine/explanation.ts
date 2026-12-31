/** Everything a patient reads. It never mentions weights or clinician load. */
import { CLINICAL_NEEDS, GENDERS, INSURERS, LANGUAGES, STATES, labelOf } from '../../shared/options.ts';
import type { Clinician, MatchAudit, MatchedClinician, MatchRequest, Slot, TimeSlot } from '../../shared/types.ts';
import { THRESHOLDS } from '../config.ts';
import type { EngineResult, RankedClinician } from './match.ts';
import { describeTime } from './time.ts';

export const SCHEDULE_NOTICE = 'We cannot confirm appointment times right now.';

const WINDOW_ATTRIBUTE: Record<TimeSlot, string> = {
  morning: 'Morning openings',
  afternoon: 'Afternoon openings',
  evening: 'Evening openings',
  weekend: 'Weekend openings',
};

/** Lower-cases a label for use mid-sentence, keeping acronyms such as OCD. */
const needName = (value: string) => {
  const label = labelOf(CLINICAL_NEEDS, value);
  return label === label.toUpperCase() ? label : label.toLowerCase();
};
const genderNoun = (value: string) => labelOf(GENDERS, value).toLowerCase();
const listOf = (items: string[]) => new Intl.ListFormat('en-US', { type: 'conjunction' }).format(items);
const speaks = (c: Clinician) => listOf(c.languages.map((l) => labelOf(LANGUAGES, l)));

function overlappingAttributes(request: MatchRequest, r: RankedClinician): string[] {
  const c = r.clinician;
  const attributes = [`Licensed in ${labelOf(STATES, request.state)}`];
  if (c.languages.includes(request.language)) attributes.push(`Speaks ${labelOf(LANGUAGES, request.language)}`);
  if (request.gender_preference === c.gender) attributes.push('Matches your gender preference');
  if (r.in_network) attributes.push(`Accepts ${labelOf(INSURERS, request.insurance_provider)}`);
  attributes.push(...r.matched_needs.map((n) => `Specializes in ${needName(n)}`));
  if (r.matched_needs.includes('perinatal') && c.certifications.includes('PMH-C')) {
    attributes.push('Certified in perinatal mental health');
  }
  attributes.push(...r.matched_windows.map((w) => WINDOW_ATTRIBUTE[w]));
  if (r.available) attributes.push(`Available within ${THRESHOLDS.availableWithinHours} hours`);
  return attributes;
}

function resultExplanation(result: EngineResult, r: RankedClinician, now: Date): string {
  const { request } = result;
  const c = r.clinician;
  const speaksPreferred = c.languages.includes(request.language);
  const parts = [`Licensed in ${labelOf(STATES, request.state)}`];
  parts.push(speaksPreferred ? `speaks ${labelOf(LANGUAGES, request.language)}` : `speaks ${speaks(c)}`);
  if (r.in_network) parts.push(`accepts ${labelOf(INSURERS, request.insurance_provider)}`);
  if (r.matched_needs.length) parts.push(`focuses on ${listOf(r.matched_needs.map(needName))}`);
  if (request.appointment_type === 'medication') parts.push('offers medication visits');
  if (result.schedule_status === 'live') {
    parts.push(r.next_opening ? `has an opening ${describeTime(r.next_opening, now, result.timezone)}` : 'has no open times listed yet');
  }
  const sentences = [`${parts.length === 2 ? parts.join(' and ') : listOf(parts)}.`];
  if (!r.in_network && request.insurance_provider !== 'self_pay') {
    sentences.push(`Not in network with ${labelOf(INSURERS, request.insurance_provider)}.`);
  }
  return sentences.join(' ');
}

/** Always offers the soonest opening, since the text mentions it, then fills up with preferred times. */
function openingsToShow(r: RankedClinician): Slot[] {
  const soonest = r.openings.filter((s) => s.start === r.next_opening);
  const others = r.openings.filter((s) => s.start !== r.next_opening);
  return [...soonest, ...others].slice(0, THRESHOLDS.maxOpenings).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

export function toMatchedClinician(result: EngineResult, r: RankedClinician, now: Date): MatchedClinician {
  const c = r.clinician;
  return {
    rank: r.rank,
    clinician_id: c.id,
    full_name: c.full_name,
    credentials: c.credentials,
    gender: c.gender,
    bio: c.bio,
    languages: c.languages,
    specialties: c.specialties,
    score: r.score,
    explanation: resultExplanation(result, r, now),
    available: r.available,
    in_network: r.in_network,
    covers_needs: r.covers_needs,
    matched_times: r.matched_windows,
    next_opening: r.next_opening,
    openings: openingsToShow(r),
    overlapping_attributes: overlappingAttributes(result.request, r),
  };
}

export function buildNotices(result: EngineResult): string[] {
  const { request, relaxed, ranked } = result;
  const notices: string[] = [];
  if (ranked.length === 0) {
    notices.push(
      result.relaxation_options.length
        ? 'No one matches all of your preferences right now. You can choose to widen them, or our care navigation team can help.'
        : 'We could not find a clinician for you right now. Our care navigation team can help you find the right fit.',
    );
  }
  const language = labelOf(LANGUAGES, request.language);
  const gender = request.gender_preference ? genderNoun(request.gender_preference) : '';
  if (relaxed.includes('language') && relaxed.includes('gender')) {
    notices.push(`As you agreed, we widened both your language (${language}) and gender (${gender}) preferences.`);
  } else if (relaxed.includes('language')) {
    notices.push(`As you agreed, we included clinicians who do not speak ${language}.`);
  } else if (relaxed.includes('gender')) {
    notices.push('As you agreed, we included clinicians of other genders.');
  }

  const shown = ranked.slice(0, THRESHOLDS.maxResults);
  if (shown.length > 0 && !shown.some((r) => r.covers_needs)) {
    notices.push('None of these clinicians list the help you asked for. Our care navigation team can help you find someone who does.');
  }
  if (request.insurance_provider !== 'self_pay' && shown.length > 0) {
    const insurer = labelOf(INSURERS, request.insurance_provider);
    const inNetwork = shown.filter((r) => r.in_network && r.covers_needs);
    const outside = shown.filter((r) => !r.in_network && r.covers_needs);
    if (!shown.some((r) => r.in_network)) {
      notices.push(`None of these clinicians are in network with ${insurer}. You can still see them and pay on your own, or ask our care navigation team about your options.`);
    } else if (inNetwork.length === 0 && outside.length > 0) {
      notices.push(`No one in your ${insurer} network lists the help you asked for, so clinicians who do are shown first. You would pay for those visits yourself.`);
    } else if (!inNetwork.some((r) => r.available) && outside.some((r) => r.available)) {
      notices.push(`There is a sooner opening with a clinician outside your ${insurer} network. You would pay for that visit yourself.`);
    }
  }
  if (result.schedule_status === 'unavailable') notices.push(SCHEDULE_NOTICE);
  return notices;
}

/** Two to four sentences about the top match, including what did not line up. */
export function explainTopMatch(audit: MatchAudit, clinician: Clinician | undefined): string {
  const top = audit.candidates[0];
  if (!top || !clinician) {
    return 'We did not find a clinician for this request. Our care navigation team can help you find the right fit.';
  }
  const { request } = audit;
  const live = audit.schedule_status === 'live';
  const factor = (name: string) => top.factors.find((f) => f.factor === name);
  const language = labelOf(LANGUAGES, request.language);
  const insurer = labelOf(INSURERS, request.insurance_provider);
  const insured = clinician.insurance_accepted.includes(request.insurance_provider);
  const needs = request.clinical_needs.filter((n) => clinician.specialties.includes(n));
  const missingNeeds = request.clinical_needs.filter((n) => !clinician.specialties.includes(n));
  // Raw availability tiers: 0.9 and up is within a day, 0.7 and up within three.
  const soonness = live ? (factor('availability')?.raw ?? 0) : 0;

  const firstName = clinician.full_name.split(' ')[0]!;
  const strengths = [`licensed in ${labelOf(STATES, request.state)}`];
  if (clinician.languages.includes(request.language)) strengths.push(`speaks ${language}`);
  if (insured) strengths.push(`accepts ${insurer}`);
  const sentences = [`${clinician.full_name} is your closest match: ${strengths.length === 2 ? strengths.join(' and ') : listOf(strengths)}.`];

  const extras: string[] = [];
  if (needs.length) extras.push(`focuses on ${listOf(needs.map(needName))}`);
  if (request.gender_preference === clinician.gender) extras.push('matches your gender preference');
  if (soonness >= 0.7) {
    extras.push(soonness >= 0.9 ? 'could see you within a day of your search' : 'could see you within three days of your search');
  }
  if (extras.length) sentences.push(`${firstName} also ${extras.length === 2 ? extras.join(', and ') : listOf(extras)}.`);

  const gaps: string[] = [];
  if (!clinician.languages.includes(request.language)) gaps.push(`sessions would not be in ${language}`);
  if (request.gender_preference && request.gender_preference !== clinician.gender) {
    const noun = genderNoun(request.gender_preference);
    gaps.push(`${firstName} is not a ${request.gender_preference === 'non_binary' ? `${noun} clinician` : noun}`);
  }
  if (!insured && request.insurance_provider !== 'self_pay') gaps.push(`${firstName} is not in network with ${insurer}`);
  if (missingNeeds.length) gaps.push(`${listOf(missingNeeds.map(needName))} ${missingNeeds.length === 1 ? 'is' : 'are'} not among the focus areas listed`);
  if (!live) gaps.push('we could not confirm appointment times');
  else if (soonness < 0.7) gaps.push(`there was no opening in the next ${THRESHOLDS.availableWithinHours} hours`);
  const timeFit = factor('time_fit');
  if (live && request.preferred_time_slots.length && timeFit && timeFit.raw < 1) {
    gaps.push('not all of your preferred times had openings this week');
  }
  sentences.push(gaps.length ? `To be upfront, ${listOf(gaps)}.` : 'Everything you asked for lines up.');
  return sentences.join(' ');
}
