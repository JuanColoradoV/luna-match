import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GENDERS, INSURERS, LANGUAGES, SELF_PAY, STATES, TIME_SLOTS } from '../../../shared/options.ts';
import type { MatchRequest, RelaxedPreference } from '../../../shared/types.ts';
import { ErrorState, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { labelOf, t } from '../i18n/index.ts';
import { useSlow } from '../hooks.ts';
import { Appointments } from './Appointments.tsx';
import { IntakeForm } from './IntakeForm.tsx';
import { toRequest, type IntakeState, type IntakeStep } from './intake.ts';
import { usePatient } from './PatientContext.tsx';
import { Results, resultsTitle } from './Results.tsx';

const STEPS: Record<IntakeStep, { title: string; lede?: string }> = {
  1: {
    title: 'Find a clinician who fits you',
    lede: 'Answer a few questions. We will recommend someone, tell you why, and show times you can book.',
  },
  2: { title: 'Where are you, and how will you pay?', lede: 'We only show clinicians licensed in your state.' },
  3: { title: 'Anything else that matters to you?', lede: 'All optional. Skip anything you like.' },
};

const summarize = (request: MatchRequest, relaxed: RelaxedPreference[] = []): string =>
  [
    t(request.appointment_type === 'therapy' ? 'Therapy' : 'Medication'),
    labelOf(STATES, request.state),
    labelOf([...INSURERS, SELF_PAY], request.insurance_provider),
    request.language !== 'english' && !relaxed.includes('language') && labelOf(LANGUAGES, request.language),
    request.gender_preference && !relaxed.includes('gender') && labelOf(GENDERS, request.gender_preference),
    ...request.preferred_time_slots.map((slot) => labelOf(TIME_SLOTS, slot)),
  ]
    .filter(Boolean)
    .join(' · ');

export function PatientPage() {
  const { intake, setIntake, matches, loading, error, fieldErrors, runMatch, bookings } = usePatient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [submitted, setSubmitted] = useState(matches !== null);
  /** Answers being changed from the results. Nothing is applied until the patient updates. */
  const [draft, setDraft] = useState<IntakeState | null>(null);
  const slow = useSlow(loading);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusResults = useRef(false);
  const lastSent = useRef(matches ? JSON.stringify(matches.request) : '');

  const request = toRequest(intake);
  const requestKey = request ? JSON.stringify(request) : '';
  const editing = draft !== null;
  // The step lives in the URL so the browser's back button works. It never skips required answers.
  const asked = Number(params.get('step'));
  const reachable = !intake.appointment_type ? 1 : request ? 3 : 2;
  const step = Math.min(Math.max(asked || 1, 1), reachable) as IntakeStep;
  const showForm = !submitted || editing || asked > 0;
  /** Once a time is booked from these results, the confirmation replaces them. */
  const booked = !!matches && !loading && bookings.some((b) => b.match_id === matches.response.match_id);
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
    if (asked) navigate('/');
    apply(draft ?? intake);
  };

  const goTo = (next: number) => navigate(`/?step=${next}`);

  const closeEdit = () => {
    setDraft(null);
    focusResults.current = true;
  };

  // Answers can change without a submit: undoing an exclusion, or going back and then forward again.
  useEffect(() => {
    if (showForm || !requestKey || requestKey === lastSent.current) return;
    lastSent.current = requestKey;
    runMatch(JSON.parse(requestKey) as MatchRequest);
  }, [requestKey, showForm, runMatch]);

  // Each step is a new screen, so focus and scroll start at its question.
  const shownStep = useRef(step);
  useEffect(() => {
    if (!showForm || shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [step, showForm]);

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
      ? t('Updating matches')
      : error
        ? ''
        : matches
          ? t(count === 1 ? '{count} match shown' : '{count} matches shown', { count })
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
      <p>{t('We will not show you {name} again during this visit.', { name: clinician.name })}</p>
      <button type="button" className="button button-secondary" onClick={() => allowAgain(clinician.id)}>
        {t('Undo')}
        <span className="sr-only">, {t('show {name} again', { name: clinician.name })}</span>
      </button>
    </div>
  ));

  if (editing) {
    return (
      <div className="intake-page">
        <div className="step-bar">
          <button type="button" className="button button-quiet" onClick={closeEdit}>
            <ArrowLeft size={18} aria-hidden="true" />
            {t('Back to matches without changes')}
          </button>
        </div>
        <h1 ref={headingRef} tabIndex={-1}>
          {t('Change your answers')}
        </h1>
        <IntakeForm
          value={draft}
          onChange={setDraft}
          onSubmit={submit}
          submitLabel="Update matches"
          serverErrors={fieldErrors}
        />
      </div>
    );
  }

  if (showForm) {
    const { title, lede } = STEPS[step];
    return (
      <div className="intake-page">
        <div className="step-bar">
          {step > 1 && (
            <button type="button" className="button button-quiet" onClick={() => goTo(step - 1)}>
              <ArrowLeft size={18} aria-hidden="true" />
              {t('Back')}
            </button>
          )}
          <p>{t('Step {step} of 3', { step })}</p>
        </div>
        <div className="step-head">
          <h1 ref={headingRef} tabIndex={-1}>
            {t(title)}
          </h1>
          {lede && <p className="lede">{t(lede)}</p>}
          {step === 1 && (
            <p className="meta">
              {t(
                'Demo with fictional clinicians. Reviewers can see answers, without names. Please do not enter real health information.',
              )}
            </p>
          )}
        </div>
        {excludedNotes}
        <IntakeForm
          key={step}
          step={step}
          value={intake}
          onChange={setIntake}
          onSubmit={step === 3 ? submit : () => goTo(step + 1)}
          submitLabel={step === 3 ? 'Show my matches' : 'Continue'}
          serverErrors={fieldErrors}
        />
      </div>
    );
  }

  return (
    <div className="results-page">
      <section className="results" aria-labelledby="results-title" aria-busy={loading}>
        <p className="sr-only" role="status">
          {announcement}
        </p>
        <div className="results-head">
          {!booked && (
            <p>
              {t('Based on:')} {request && summarize(request, matches?.response.relaxed)}{' '}
              <button type="button" className="text-link" onClick={() => setDraft(intake)}>
                {t('Change answers')}
              </button>
            </p>
          )}
          <h1 id="results-title" ref={headingRef} tabIndex={-1}>
            {booked
              ? t('Your demo booking is complete')
              : matches && !loading
                ? resultsTitle(matches)
                : t('Finding your matches')}
          </h1>
        </div>
        <SlowServerNote show={slow} />
        <Appointments titled={!booked} />
        {booked && (
          <button type="button" className="button button-quiet disclosure" onClick={() => setDraft(intake)}>
            {t('Look for another clinician')}
          </button>
        )}
        {error && request && (
          <ErrorState
            message={matches ? `${t(error)} ${t('The results below are out of date.')}` : error}
            retryLabel="Retry"
            onRetry={() => run(request)}
          />
        )}
        {loading && !matches && <Skeleton label="Finding matches" />}
        {excludedNotes}
        {matches && !booked && (
          <div className={stale ? 'results-body is-stale' : 'results-body'} inert={stale}>
            <Results matches={matches} onRefresh={() => run(matches.request)} onRelax={relax} />
          </div>
        )}
      </section>
    </div>
  );
}
