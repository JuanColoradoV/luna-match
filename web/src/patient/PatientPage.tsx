import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GENDERS, INSURERS, LANGUAGES, SELF_PAY, STATES, labelOf } from '../../../shared/options.ts';
import type { MatchRequest, RelaxedPreference } from '../../../shared/types.ts';
import { ErrorState, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { plural } from '../format.ts';
import { useMediaQuery, useSlow } from '../hooks.ts';
import { Appointments } from './Appointments.tsx';
import { IntakeForm } from './IntakeForm.tsx';
import { toRequest, type IntakeState } from './intake.ts';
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
  /** Phone-only edit in progress. Nothing reaches the preferences until the patient updates. */
  const [draft, setDraft] = useState<IntakeState | null>(null);
  const slow = useSlow(loading);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusResults = useRef(false);
  const lastSent = useRef(matches ? JSON.stringify(matches.request) : '');

  const request = toRequest(intake);
  const requestKey = request ? JSON.stringify(request) : '';
  const editing = !wide && draft !== null;
  const showForm = !submitted || editing;
  /** True whenever the results on screen were not produced by the preferences on screen. */
  const stale = loading || error !== null || !matches || requestKey !== JSON.stringify(matches.request);

  const run = (next: MatchRequest) => {
    lastSent.current = JSON.stringify(next);
    runMatch(next);
  };

  /** Commits a set of preferences and matches on them at once. */
  const apply = (next: IntakeState) => {
    const nextRequest = toRequest(next);
    if (!nextRequest) return;
    setIntake(next);
    run(nextRequest);
  };

  /** Resends with exactly the preferences the patient agreed to set aside (none undoes it). */
  const relax = (allow: RelaxedPreference[]) => {
    apply({ ...intake, allow_relaxing: allow });
    headingRef.current?.focus();
  };

  const submit = () => {
    setSubmitted(true);
    setDraft(null);
    focusResults.current = true;
    apply(draft ?? intake);
  };

  const closeEdit = () => {
    setDraft(null);
    focusResults.current = true;
  };

  // The wide layout edits the preferences in place, so a half-finished phone draft is dropped.
  useEffect(() => {
    if (wide) setDraft(null);
  }, [wide]);

  // Preferences changed beside the results re-match after a pause, even if the window then narrows.
  useEffect(() => {
    if (!submitted || !requestKey || requestKey === lastSent.current) return;
    const timer = window.setTimeout(() => {
      lastSent.current = requestKey;
      runMatch(JSON.parse(requestKey) as MatchRequest);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [requestKey, submitted, runMatch]);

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

  const allowAgain = (id: string) => {
    const without = (state: IntakeState) => ({ ...state, excluded: state.excluded.filter((c) => c.id !== id) });
    setIntake(without(intake));
    setDraft(draft && without(draft));
    // The button goes away with its note, so focus moves to the heading of whichever view is open.
    headingRef.current?.focus();
  };

  const excludedNotes = intake.excluded.map((clinician) => (
    <div className="excluded-note" key={clinician.id}>
      <p>We will not show you {clinician.name} again during this visit.</p>
      <button type="button" className="button button-secondary" onClick={() => allowAgain(clinician.id)}>
        Undo<span className="sr-only">, show {clinician.name} again</span>
      </button>
    </div>
  ));

  if (showForm) {
    return (
      <div className="intake-page">
        <div className="intake-main">
          <h1 ref={headingRef} tabIndex={-1}>
            Find a clinician who fits
          </h1>
          <p className="lede">
            Clinicians licensed in your state, with the reasons for each match. Only care type, state and insurance are
            required.
          </p>
          <p className="fiction-note">Clinicians are fictional. Please do not enter real health information.</p>
          {excludedNotes}
          <IntakeForm
            value={draft ?? intake}
            onChange={draft ? setDraft : setIntake}
            onSubmit={submit}
            submitLabel={editing ? 'Update matches' : undefined}
            serverErrors={fieldErrors}
          />
          {editing && (
            <button type="button" className="button button-quiet button-wide" onClick={closeEdit}>
              Back to matches without changes
            </button>
          )}
        </div>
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
          <p>{request && summarize(request)}</p>
          <button type="button" className="button button-secondary" onClick={() => setDraft(intake)}>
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
        <Appointments />
        {error && request && (
          <ErrorState
            message={matches ? `${error} The results below are out of date.` : error}
            retryLabel="Retry"
            onRetry={() => run(request)}
          />
        )}
        {loading && !matches && <Skeleton label="Finding matches" />}
        {excludedNotes}
        {matches && (
          <div className={stale ? 'results-body is-stale' : 'results-body'} inert={stale}>
            <Results matches={matches} onRefresh={() => run(matches.request)} onRelax={relax} />
          </div>
        )}
      </section>
    </div>
  );
}
