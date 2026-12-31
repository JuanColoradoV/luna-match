import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { CLINICAL_NEEDS, LANGUAGES, STATES, labelOf } from '../../../shared/options.ts';
import type { MatchedClinician, MatchRequest, RelaxedPreference } from '../../../shared/types.ts';
import { Notice } from '../components/Feedback.tsx';
import { inSentence, listOf, plural } from '../format.ts';
import { MatchRow } from './MatchRow.tsx';
import type { Matches } from './PatientContext.tsx';
import { TopMatch } from './TopMatch.tsx';

interface ResultsProps {
  matches: Matches;
  onRefresh: () => void;
  onRelax: (allow: RelaxedPreference[]) => void;
}

const selfPayPrice = (request: MatchRequest): string =>
  request.appointment_type === 'therapy'
    ? 'therapy at $150 per session'
    : 'medication support at $240 for the first visit and $150 for follow-ups';

const languageName = (request: MatchRequest) => labelOf(LANGUAGES, request.language);

/** Completes the sentence "Include ...". */
const widened = (relax: RelaxedPreference[], request: MatchRequest): string => {
  if (relax.length > 1) return `clinicians of any gender, with or without ${languageName(request)}`;
  return relax[0] === 'gender' ? 'clinicians of any gender' : `clinicians who do not offer ${languageName(request)}`;
};

export function Results({ matches, onRefresh, onRelax }: ResultsProps) {
  const { response, request } = matches;
  const { results, relaxed } = response;
  const state = labelOf(STATES, request.state);
  const scheduleDown = response.schedule_status === 'unavailable';
  const grouped = request.insurance_provider !== 'self_pay';

  const needs = listOf(
    request.clinical_needs.map((need) => inSentence(labelOf(CLINICAL_NEEDS, need))),
    'disjunction',
  );
  const covering = results.filter((match) => match.covers_needs);
  const notCovering = results.filter((match) => !match.covers_needs);

  // Same order as the server ranks: covers a need, then in network, then score.
  const groups = [
    ...(grouped
      ? [
          {
            id: 'in',
            title: 'In your network',
            note: null,
            items: covering.filter((match) => match.in_network),
          },
          {
            id: 'out',
            title: 'Outside your network',
            note: `You would pay the self-pay rate. LunaJoy lists ${selfPayPrice(request)}.`,
            items: covering.filter((match) => !match.in_network),
          },
        ]
      : [{ id: 'all', title: null, note: null, items: covering }]),
    {
      id: 'uncovered',
      title: 'Other clinicians',
      note: [
        'They do not list the help you asked for.',
        grouped && notCovering.some((match) => !match.in_network)
          ? `Outside your network you would pay the self-pay rate. LunaJoy lists ${selfPayPrice(request)}.`
          : '',
      ]
        .join(' ')
        .trim(),
      items: notCovering,
    },
  ].filter((group) => group.items.length > 0);

  const noneCovering = results.length > 0 && covering.length === 0;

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

  const shared = {
    matchId: response.match_id,
    timezone: response.timezone,
    scheduleStatus: response.schedule_status,
    onRefresh,
    selfPay: !grouped,
  };

  const rows = (items: MatchedClinician[]) =>
    items.length > 0 && (
      <ol className="match-list" start={items[0]?.rank}>
        {items.map((match) => (
          <MatchRow key={match.clinician_id} match={match} {...shared} />
        ))}
      </ol>
    );

  return (
    <>
      {results.length > 0 && (
        <div className="results-intro">
          <p className="results-count">
            {plural(results.length, 'clinician')} licensed in {state}.
          </p>
          {!grouped && <p>Self-pay: LunaJoy lists {selfPayPrice(request)}.</p>}
        </div>
      )}

      {relaxed.length > 0 && (
        <Notice>
          <div className="set-aside">
            <p>You chose to include {widened(relaxed, request)}.</p>
            <button type="button" className="button button-secondary" onClick={() => onRelax([])}>
              Undo
            </button>
          </div>
        </Notice>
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

      {groups.map((group, index) => {
        const [first, ...rest] = group.items;
        if (!first) return null;
        const isTopGroup = index === 0;
        // The recommendation needs no network heading of its own: the card already says "In network".
        const headed = group.title && !(isTopGroup && group.id === 'in');
        return (
          <div className="group" key={group.id}>
            {headed && (
              <div className="group-head">
                <h3>{group.title}</h3>
                {group.note && <p>{group.note}</p>}
                {noneCovering && group.id === 'uncovered' && <AskNavigator key={response.match_id} />}
              </div>
            )}
            {isTopGroup && (
              <TopMatch
                key={first.clinician_id}
                match={first}
                label={first.covers_needs ? 'Our recommendation' : 'Closest fit'}
                gap={first.covers_needs ? null : `${first.full_name} does not list ${needs}.`}
                heading={headed ? 'h4' : 'h3'}
                {...shared}
              />
            )}
            {isTopGroup && (group.id === 'in' || group.id === 'all') && rest.length > 0 && (
              <h3 className="others-title">Other good options{group.id === 'in' && ' in your network'}</h3>
            )}
            {rows(isTopGroup ? rest : group.items)}
          </div>
        );
      })}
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

  return (
    <div className="care-navigation">
      <h3>Nobody in {labelOf(STATES, request.state)} meets every preference right now</h3>
      <p>Your preferences stay as they are unless you choose otherwise.</p>
      <div className="choices">
        {response.relaxation_options.map((option) => (
          <button
            key={option.relax.join('+')}
            type="button"
            className="button button-secondary relax-choice"
            onClick={() => onRelax(option.relax)}
          >
            <span>Include {widened(option.relax, request)}</span> <span className="relax-count">{option.count} available</span>
          </button>
        ))}
        <button type="button" className="button button-secondary" aria-pressed={kept} onClick={() => setKept(true)}>
          Keep my preferences and ask a care navigator
        </button>
      </div>
      <p role="status">
        {kept && NAVIGATOR_CONFIRMATION}
      </p>
    </div>
  );
}

function CareNavigation({ request }: { request: MatchRequest }) {
  return (
    <div className="care-navigation">
      <h3>A care navigator will help</h3>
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
