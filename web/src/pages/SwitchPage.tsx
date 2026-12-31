import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SWITCH_REASONS } from '../../../shared/options.ts';
import type { SessionFeedback, SwitchDecision, SwitchReason, SwitchResponse } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { Choice } from '../components/Choice.tsx';
import { ErrorState, FieldError, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { messageOf, useLoad, useSlow } from '../hooks.ts';
import { t } from '../i18n/index.ts';
import { usePatient } from '../patient/PatientContext.tsx';

type Rating = SessionFeedback['rating'];
interface Draft {
  rating: Rating | null;
  reason: SwitchReason | '';
}

const RATINGS: { value: Rating; label: string }[] = [
  { value: 1, label: 'Poor' },
  { value: 2, label: 'Not great' },
  { value: 3, label: 'Okay' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Great' },
];

const NEXT_STEP: Record<SwitchDecision, string> = {
  feedback_required: 'Have your first session, then check in',
  try_second_session: 'Try one more session',
  continue: 'Keep going with this clinician',
  approved: 'You can switch clinicians',
  care_navigation: 'Talk with a care navigator',
};

/** In a safety message the numbers must be one tap away. */
const withPhoneLinks = (message: string) =>
  message.split(/\b(911|988)\b/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={`tel:${part}`}>
        {part}
      </a>
    ) : (
      part
    ),
  );

const loadClinicians = (signal: AbortSignal) => api.clinicians(signal);
const emptyDraft: Draft = { rating: null, reason: '' };

export function SwitchPage() {
  const [params] = useSearchParams();
  const list = useLoad(loadClinicians);
  const [clinicianId, setClinicianId] = useState(params.get('clinician') ?? '');
  const [sessions, setSessions] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([emptyDraft, emptyDraft, emptyDraft]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<SwitchResponse | null>(null);
  /** Whether the answered check-in should leave this clinician out of later matching. */
  const [leftOut, setLeftOut] = useState(false);
  const { excludeClinician, matches } = usePatient();
  const lastFeedback = useRef<SessionFeedback[]>([]);
  const slow = useSlow(sending || list.loading);
  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const clinicians = [...(list.data?.clinicians ?? [])].sort((a, b) => a.full_name.localeCompare(b.full_name));
  const unsafe = result?.decision === 'care_navigation' && leftOut;
  const known = clinicians.some((c) => c.id === clinicianId) ? clinicianId : '';

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const changed = () => {
    setResult(null);
    setFailure(null);
    setErrors({});
  };

  const setDraft = (index: number, patch: Partial<Draft>) => {
    setDrafts(drafts.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)));
    changed();
  };

  const send = async (feedback: SessionFeedback[]) => {
    lastFeedback.current = feedback;
    setSending(true);
    setFailure(null);
    setResult(null);
    try {
      const response = await api.switchCheck({ clinician_id: known, feedback });
      const exclude = response.decision === 'approved' || feedback.some((f) => f.reason === 'felt_unsafe');
      const clinician = clinicians.find((c) => c.id === known);
      if (exclude && clinician) excludeClinician(clinician.id, clinician.full_name);
      setLeftOut(exclude);
      setResult(response);
    } catch (error) {
      setFailure(messageOf(error));
    } finally {
      setSending(false);
    }
  };

  const reportUnsafe = () => {
    if (!known) {
      setErrors({ clinician: 'Choose the clinician you saw.' });
      formRef.current?.querySelector<HTMLElement>('[name="clinician"]')?.focus();
      return;
    }
    setErrors({});
    void send([{ rating: 1, reason: 'felt_unsafe' }]);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!known) found.clinician = 'Choose the clinician you saw.';
    if (sessions === null) found.sessions = 'Choose how many sessions you have had.';
    drafts.slice(0, sessions ?? 0).forEach((draft, i) => {
      if (!draft.rating) found[`rating-${i}`] = t('Rate session {n}.', { n: i + 1 });
    });
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const feedback: SessionFeedback[] = [];
    for (const { rating, reason } of drafts.slice(0, sessions ?? 0)) {
      if (rating) feedback.push(reason ? { rating, reason } : { rating });
    }
    void send(feedback);
  };

  return (
    <div className="narrow">
      <h1>{t('After-session check-in')}</h1>
      <p className="lede">{t('Shown after each session: tell us how it went and get a next step. This is a preview.')}</p>
      <SlowServerNote show={slow} />

      {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <Skeleton label="Loading clinicians" rows={2} />}

      {list.data && !unsafe && (
        <form ref={formRef} onSubmit={submit} noValidate>
          <fieldset className="intake" disabled={sending}>
          <div className="field">
            <label htmlFor="clinician">{t('Clinician you saw')}</label>
            <select
              id="clinician"
              name="clinician"
              value={known}
              onChange={(event) => {
                setClinicianId(event.target.value);
                changed();
              }}
              aria-invalid={errors.clinician ? true : undefined}
              aria-describedby={errors.clinician ? 'clinician-error' : undefined}
            >
              <option value="" disabled>
                {t('Choose a clinician')}
              </option>
              {clinicians.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name}, {c.credentials}
                </option>
              ))}
            </select>
            <FieldError id="clinician-error" message={errors.clinician} />
          </div>

          <div className="unsafe">
            <p>{t('Did something feel wrong? You can tell us now, without rating anything.')}</p>
            <button type="button" className="button button-secondary" onClick={reportUnsafe}>
              {t('I felt unsafe or disrespected')}
            </button>
          </div>

          <fieldset className="field">
            <legend>{t('How many sessions have you completed with them?')}</legend>
            <div className="segmented">
              {[0, 1, 2, 3].map((n) => (
                <Choice
                  key={n}
                  type="radio"
                  name="sessions"
                  value={String(n)}
                  label={n === 3 ? '3 or more' : String(n)}
                  checked={sessions === n}
                  onChange={() => {
                    setSessions(n);
                    changed();
                  }}
                  describedBy={errors.sessions ? 'sessions-error' : undefined}
                  invalid={!!errors.sessions}
                />
              ))}
            </div>
            <FieldError id="sessions-error" message={errors.sessions} />
            {sessions === 3 && <p className="meta">{t('Tell us about your three most recent sessions, oldest first.')}</p>}
          </fieldset>

          {drafts.slice(0, sessions ?? 0).map((draft, i) => (
            <div className="session" key={i}>
              <h2>{t('Session {n}', { n: i + 1 })}</h2>
              <fieldset className="field">
                <legend>{t('How did it feel?')}</legend>
                <div className="ratings">
                  {RATINGS.map((rating) => (
                    <Choice
                      key={rating.value}
                      type="radio"
                      name={`rating-${i}`}
                      value={String(rating.value)}
                      label={String(rating.value)}
                      hint={rating.label}
                      checked={draft.rating === rating.value}
                      onChange={() => setDraft(i, { rating: rating.value })}
                      describedBy={errors[`rating-${i}`] ? `rating-${i}-error` : undefined}
                      invalid={!!errors[`rating-${i}`]}
                    />
                  ))}
                </div>
                <FieldError id={`rating-${i}-error`} message={errors[`rating-${i}`]} />
              </fieldset>
              <div className="field">
                <label htmlFor={`reason-${i}`}>
                  {t('Anything behind that rating?')} <span className="optional">{t('(optional)')}</span>
                </label>
                <select
                  id={`reason-${i}`}
                  value={draft.reason}
                  onChange={(event) =>
                    setDraft(i, { reason: SWITCH_REASONS.find((r) => r.value === event.target.value)?.value ?? '' })
                  }
                >
                  <option value="">{t('No reason to add')}</option>
                  {SWITCH_REASONS.map((reason) => (
                    <option key={reason.value} value={reason.value}>
                      {t(reason.label)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}

          <button
            type="submit"
            className={`button button-wide ${result ? 'button-secondary' : 'button-primary'}`}
            disabled={sending}
          >
            {t(sending ? 'Checking…' : 'See my next step')}
          </button>
          </fieldset>
        </form>
      )}

      {failure && <ErrorState message={failure} onRetry={() => void send(lastFeedback.current)} />}

      {result && (
        <div className="decision" ref={resultRef} tabIndex={-1} aria-labelledby="decision-title">
          <p className="decision-label">{t('Your next step')}</p>
          <h2 id="decision-title">{t(unsafe ? 'You can change clinicians now' : NEXT_STEP[result.decision])}</h2>
          <p>{withPhoneLinks(t(result.message))}</p>
          <p>
            <Link className="button decision-next" to="/">
              {t(
                leftOut || result.decision === 'approved'
                  ? 'Find another clinician'
                  : matches
                    ? 'Back to your matches'
                    : 'Find a clinician who fits',
              )}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
