import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { CLINICAL_NEEDS, INSURERS, LANGUAGES, STATES, TIME_SLOTS, labelOf } from '../../../shared/options.ts';
import type { MatchedClinician, MatchRequest, RelaxedPreference } from '../../../shared/types.ts';
import { Notice } from '../components/Feedback.tsx';
import { inSentence, listOf } from '../format.ts';
import { MatchRow } from './MatchRow.tsx';
import type { Matches } from './PatientContext.tsx';
import { TopMatch } from './TopMatch.tsx';

interface ResultsProps {
  matches: Matches;
  onRefresh: () => void;
  onRelax: (allow: RelaxedPreference[]) => void;
}

export const selfPayPrice = (request: Pick<MatchRequest, 'appointment_type'>): string =>
  request.appointment_type === 'therapy'
    ? '$150 per session'
    : '$240 for the first visit and $150 for follow-ups';

const languageName = (request: MatchRequest) => labelOf(LANGUAGES, request.language);

/** Completes the sentence "Include ...". */
const widened = (relax: RelaxedPreference[], request: MatchRequest): string => {
  if (relax.length > 1) return `clinicians of any gender, with or without ${languageName(request)}`;
  return relax[0] === 'gender' ? 'clinicians of any gender' : `clinicians who do not offer ${languageName(request)}`;
};

const needsOf = (request: MatchRequest): string =>
  listOf(
    request.clinical_needs.map((need) => inSentence(labelOf(CLINICAL_NEEDS, need))),
    'disjunction',
  );

/** The page title is the answer itself, so nobody has to look for it. */
export function resultsTitle({ response, request }: Matches): string {
  const top = response.results[0];
  if (top) return top.covers_needs ? `We recommend ${top.full_name}` : `No available clinician lists ${needsOf(request)}`;
  return response.relaxation_options.length > 0
    ? 'No available clinician matches all your preferences'
    : 'Nobody is available for these choices';
}

export function Results({ matches, onRefresh, onRelax }: ResultsProps) {
  const { response, request } = matches;
  const { results, relaxed } = response;
  const scheduleDown = response.schedule_status === 'unavailable';
  const grouped = request.insurance_provider !== 'self_pay';

  const [top, ...others] = results;
  const covering = results.filter((match) => match.covers_needs);
  const notCovering = results.filter((match) => !match.covers_needs);

  const noneCovering = results.length > 0 && covering.length === 0;

  // Everyone after the recommendation, in the server's order: covers a need, then in network, then score.
  const fits = others.filter((match) => match.covers_needs);
  const groups = [
    {
      id: 'in',
      title: grouped ? 'Also in your network' : 'Other options',
      note: '',
      items: grouped ? fits.filter((match) => match.in_network) : fits,
    },
    {
      id: 'out',
      title: 'Outside your network',
      note: top?.in_network ? `You would pay ${selfPayPrice(request)}.` : '',
      items: grouped ? fits.filter((match) => !match.in_network) : [],
    },
    {
      id: 'uncovered',
      title: 'Other clinicians',
      note: noneCovering
        ? ''
        : [
            'They do not list the help you asked for.',
            grouped && notCovering.some((match) => !match.in_network)
              ? `Outside your network, you would pay ${selfPayPrice(request)}.`
              : '',
          ]
            .join(' ')
            .trim(),
      items: others.filter((match) => !match.covers_needs),
    },
  ].filter((group) => group.items.length > 0);

  // The "set aside" and "nobody matched" panels and the "Other clinicians" heading already say these,
  // so do not say them twice.
  const notices =
    results.length === 0
      ? []
      : response.notices.filter(
          (n) =>
            !(relaxed.length && n.startsWith('As you agreed')) &&
            !(noneCovering && n.startsWith('None of these clinicians list the help')),
        );

  // A preferred time only changes the order, so say plainly when the recommendation misses it.
  const asked = request.preferred_time_slots;
  const askedTimes = listOf(
    asked.map((slot) => labelOf(TIME_SLOTS, slot).toLowerCase().replace(/s$/, '')),
    'disjunction',
  );
  const withTimes = others.find((match) => match.covers_needs && match.matched_times.length > 0);
  const timeCaution =
    top && !scheduleDown && asked.length > 0 && top.matched_times.length === 0
      ? [
          `${top.full_name.split(' ')[0]} has no ${askedTimes} times this week.${
            withTimes
              ? ` ${withTimes.full_name} does${grouped && !withTimes.in_network ? ', outside your network' : ''}. See below.`
              : ''
          }`,
        ]
      : [];

  const shared = {
    matchId: response.match_id,
    timezone: response.timezone,
    scheduleStatus: response.schedule_status,
    onRefresh,
    cost: (match: MatchedClinician) =>
      grouped && match.in_network
        ? `${labelOf(INSURERS, request.insurance_provider)} is in network. We have not checked your cost. Your plan can tell you.`
        : `Price: ${selfPayPrice(request)}.`,
  };

  const rows = (items: MatchedClinician[]) =>
    items.length > 0 && (
      <ol className="match-list" start={items[0]?.rank}>
        {items.map((match) => (
          <MatchRow key={match.clinician_id} match={match} showNetwork={grouped && !match.covers_needs}
            fits={[
              ...request.clinical_needs.filter((need) => match.specialties.includes(need)).map((need) => labelOf(CLINICAL_NEEDS, need)),
              ...match.matched_times.map((slot) => labelOf(TIME_SLOTS, slot)),
            ]}
            {...shared}
          />
        ))}
      </ol>
    );

  return (
    <>
      {results.length > 0 && !grouped && (
        <p className="results-price">Price: {selfPayPrice(request)}.</p>
      )}

      {relaxed.length > 0 && (
        <p className="set-aside">
          You chose to include {widened(relaxed, request)}.{' '}
          <button type="button" className="text-link" onClick={() => onRelax([])}>
            Undo
          </button>
        </p>
      )}

      {notices.map((notice) => (
        <Notice key={notice}>
          <p>{notice}</p>
        </Notice>
      ))}

      {scheduleDown && results.length > 0 && (
        <div className="schedule-down">
          <p>You can still read about each clinician. Booking returns when times can be confirmed.</p>
          <button type="button" className="button button-secondary" onClick={onRefresh}>
            <RefreshCw size={18} aria-hidden="true" />
            Check times again
          </button>
        </div>
      )}

      {results.length === 0 &&
        (response.relaxation_options.length > 0 ? (
          <Consent key={response.match_id} matches={matches} onRelax={onRelax} />
        ) : (
          <CareNavigation request={request} />
        ))}

      {noneCovering && top && (
        <>
          <p className="lede">A care navigator can look further for you, or you can book the closest fit below.</p>
          <AskNavigator key={response.match_id} primary />
          <h2 className="closest-fit">{top.full_name} is the closest fit</h2>
        </>
      )}

      {top && (
        <TopMatch
          key={top.clinician_id}
          match={top}
          cautions={[
            ...timeCaution,
            ...(grouped && !top.in_network ? [`Outside your network. You would pay ${selfPayPrice(request)}.`] : []),
          ]}
          {...shared}
        />
      )}

      {groups.map((group) => (
        <section className="group" key={group.id} aria-labelledby={`group-${group.id}`}>
          <div className="group-head">
            <h2 id={`group-${group.id}`}>{group.title}</h2>
            {group.note && <p>{group.note}</p>}
          </div>
          {rows(group.items)}
        </section>
      ))}
    </>
  );
}

const NAVIGATOR_CONFIRMATION =
  'Your preferences are unchanged. This is a prototype, so no real request is sent. In the live service, a care navigator would follow up with you.';

/** Offered when nobody listed covers the help the patient asked for. */
function AskNavigator({ primary = false }: { primary?: boolean }) {
  const [asked, setAsked] = useState(false);
  return (
    <div className="ask-navigator">
      <button
        type="button"
        className={`button ${primary ? 'button-primary' : 'button-secondary'}`}
        aria-pressed={asked}
        onClick={() => setAsked(true)}
      >
        Ask a care navigator
      </button>
      <p role="status">{asked && NAVIGATOR_CONFIRMATION}</p>
    </div>
  );
}

/** Nobody meets every preference. The patient decides; nothing is preselected or recommended. */
function Consent({ matches, onRelax }: { matches: Matches; onRelax: ResultsProps['onRelax'] }) {
  const { response, request } = matches;
  const [kept, setKept] = useState(false);
  const options = response.relaxation_options;
  const genderOnly = options.length === 1 && options[0]?.relax.join() === 'gender';

  return (
    <div className="care-navigation">
      <p>
        {genderOnly
          ? `There are openings in ${labelOf(STATES, request.state)}, but none with a clinician of the gender you chose. `
          : `This is about who is open in ${labelOf(STATES, request.state)} right now. `}
        Your preferences stay as they are unless you choose otherwise.
      </p>
      <div className="choices">
        {options.map((option) => (
          <button
            key={option.relax.join('+')}
            type="button"
            className="button button-secondary relax-choice"
            onClick={() => onRelax(option.relax)}
          >
            <span>Include {widened(option.relax, request)}</span>{' '}
            <span className="relax-count">{option.count} available</span>
          </button>
        ))}
        <button type="button" className="button button-secondary" aria-pressed={kept} onClick={() => setKept(true)}>
          Keep my preferences and ask a care navigator
        </button>
      </div>
      <p role="status">{kept && NAVIGATOR_CONFIRMATION}</p>
    </div>
  );
}

function CareNavigation({ request }: { request: MatchRequest }) {
  return (
    <div className="care-navigation">
      <p>
        No clinician in {labelOf(STATES, request.state)} can take new patients for this kind of care with these choices.
        You can also check two things:
      </p>
      <ul>
        <li>Choose the state you will be in during sessions, because clinicians must be licensed there.</li>
        <li>
          Try {request.appointment_type === 'therapy' ? 'medication support' : 'therapy'} if that could also help.
        </li>
      </ul>
      <AskNavigator primary />
    </div>
  );
}
