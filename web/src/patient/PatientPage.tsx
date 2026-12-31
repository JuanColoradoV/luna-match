import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GENDERS, INSURERS, LANGUAGES, SELF_PAY, STATES, labelOf } from '../../../shared/options.ts';
import type { MatchRequest, RelaxedPreference } from '../../../shared/types.ts';
import { ErrorState, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { MoonPhase } from '../components/MoonScore.tsx';
import { plural } from '../format.ts';
import { useMediaQuery, useSlow } from '../hooks.ts';
import { IntakeForm } from './IntakeForm.tsx';
import { toRequest } from './intake.ts';
import { usePatient } from './PatientContext.tsx';
import { Results } from './Results.tsx';

const DEBOUNCE_MS = 450;

const summarize = (request: MatchRequest): string =>
  [
    request.appointment_type === 'therapy' ? 'Therapy' : 'Medication',
    labelOf(STATES, request.state),
    labelOf([...INSURERS, SELF_PAY], request.insurance_provider),
    request.language !== 'english' && labelOf(LANGUAGES, request.language),
    request.gender_preference && labelOf(GENDERS, request.gender_preference),
  ]
    .filter(Boolean)
    .join(' · ');

export function PatientPage() {
  const { intake, setIntake, matches, loading, error, fieldErrors, runMatch } = usePatient();
  const wide = useMediaQuery('(min-width: 960px)');
  const [submitted, setSubmitted] = useState(matches !== null);
  const [editing, setEditing] = useState(false);
  const slow = useSlow(loading);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusResults = useRef(false);
  const lastSent = useRef(matches ? JSON.stringify(matches.request) : '');

  const request = toRequest(intake);
  const requestKey = request ? JSON.stringify(request) : '';
  const showForm = !submitted || (editing && !wide);

  const send = () => {
    if (!request) return;
    lastSent.current = requestKey;
    runMatch(request);
  };

  /** Resends at once with exactly the preferences the patient agreed to set aside (none undoes it). */
  const relax = (allow: RelaxedPreference[]) => {
    const next = { ...intake, allow_relaxing: allow };
    const nextRequest = toRequest(next);
    if (!nextRequest) return;
    setIntake(next);
    lastSent.current = JSON.stringify(nextRequest);
    runMatch(nextRequest);
    headingRef.current?.focus();
  };

  const submit = () => {
    setSubmitted(true);
    setEditing(false);
    focusResults.current = true;
    send();
  };

  // On wide screens the preferences stay beside the results and re-match as they change.
  useEffect(() => {
    if (!submitted || !wide || !requestKey || requestKey === lastSent.current) return;
    const timer = window.setTimeout(() => {
      lastSent.current = requestKey;
      runMatch(JSON.parse(requestKey) as MatchRequest);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [requestKey, submitted, wide, runMatch]);

  useEffect(() => {
    if (!showForm && focusResults.current) {
      focusResults.current = false;
      window.scrollTo(0, 0);
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [showForm]);

  const count = matches?.response.results.length ?? 0;
  const announcement = !submitted
    ? ''
    : loading
      ? 'Updating matches'
      : error
        ? ''
        : matches
          ? `${plural(count, 'match', 'matches')} shown`
          : '';

  if (showForm) {
    return (
      <div className="intake-page">
        <div className="intake-main">
          <h1>Find a clinician who fits</h1>
          <p className="lede">A few questions, then clinicians licensed in your state, with the reasons for each match.</p>
          <IntakeForm
            value={intake}
            onChange={setIntake}
            onSubmit={submit}
            submitLabel={editing ? 'Update matches' : undefined}
            serverErrors={fieldErrors}
          />
          {editing && (
            <button type="button" className="button button-quiet button-wide" onClick={() => setEditing(false)}>
              Back to matches without changes
            </button>
          )}
        </div>
        <aside className="moon-key" aria-labelledby="moon-key-title">
          <h2 id="moon-key-title">How to read a match</h2>
          <p>The fuller the moon, the closer the fit. The number is always beside it.</p>
          <ul>
            {[
              [0.35, 'Partial fit'],
              [0.65, 'Good fit'],
              [0.95, 'Very close fit'],
            ].map(([fraction, label]) => (
              <li key={label}>
                <MoonPhase fraction={Number(fraction)} size={40} />
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    );
  }

  return (
    <div className="results-page">
      <h1>Find a clinician who fits</h1>
      {wide ? (
        <aside className="preferences" aria-labelledby="preferences-title">
          <h2 id="preferences-title">Your preferences</h2>
          <p className="preferences-hint">Change anything and your matches update.</p>
          <IntakeForm value={intake} onChange={setIntake} serverErrors={fieldErrors} />
        </aside>
      ) : (
        <div className="summary-bar">
          <p>{matches ? summarize(matches.request) : request && summarize(request)}</p>
          <button type="button" className="button button-secondary" onClick={() => setEditing(true)}>
            <SlidersHorizontal size={18} aria-hidden="true" />
            Edit
          </button>
        </div>
      )}

      <section className="results" aria-labelledby="results-title" aria-busy={loading}>
        <p className="sr-only" role="status">
          {announcement}
        </p>
        <h2 id="results-title" ref={headingRef} tabIndex={-1}>
          Your matches
        </h2>
        <SlowServerNote show={slow} />
        {error && <ErrorState message={error} onRetry={send} />}
        {loading && !matches && <Skeleton label="Finding matches" />}
        {matches && (
          <div className={loading ? 'results-body is-stale' : 'results-body'} inert={loading}>
            <Results matches={matches} onRefresh={() => runMatch(matches.request)} onRelax={relax} />
          </div>
        )}
      </section>
    </div>
  );
}
