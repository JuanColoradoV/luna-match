import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SWITCH_REASONS } from '../../../shared/options.ts';
import type { SessionFeedback, SwitchDecision, SwitchReason, SwitchResponse } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { Choice } from '../components/Choice.tsx';
import { ErrorState, FieldError, Skeleton, SlowServerNote } from '../components/Feedback.tsx';
import { messageOf, useLoad, useSlow } from '../hooks.ts';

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
  care_navigation: 'A care navigator will help',
};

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
  const slow = useSlow(sending || list.loading);
  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const clinicians = [...(list.data?.clinicians ?? [])].sort((a, b) => a.full_name.localeCompare(b.full_name));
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

  const send = async () => {
    if (sessions === null) return;
    const feedback: SessionFeedback[] = [];
    for (const { rating, reason } of drafts.slice(0, sessions)) {
      if (rating) feedback.push(reason ? { rating, reason } : { rating });
    }
    setSending(true);
    setFailure(null);
    try {
      setResult(await api.switchCheck({ clinician_id: known, feedback }));
    } catch (error) {
      setFailure(messageOf(error));
    } finally {
      setSending(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!known) found.clinician = 'Choose the clinician you saw.';
    if (sessions === null) found.sessions = 'Choose how many sessions you have had.';
    drafts.slice(0, sessions ?? 0).forEach((draft, i) => {
      if (!draft.rating) found[`rating-${i}`] = `Rate session ${i + 1}.`;
    });
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    void send();
  };

  return (
    <div className="narrow">
      <h1>After-session check-in</h1>
      <p className="lede">
        Not every first match is the right one. Tell us how it went and we will suggest a next step. This is a preview of
        what you would see after a session.
      </p>
      <SlowServerNote show={slow} />

      {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <Skeleton label="Loading clinicians" rows={2} />}

      {list.data && (
        <form ref={formRef} className="intake" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="clinician">Clinician you saw</label>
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
                Choose a clinician
              </option>
              {clinicians.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name}, {c.credentials}
                </option>
              ))}
            </select>
            <FieldError id="clinician-error" message={errors.clinician} />
          </div>

          <fieldset className="field">
            <legend>How many sessions have you completed with them?</legend>
            <div className="segmented">
              {[0, 1, 2, 3].map((n) => (
                <Choice
                  key={n}
                  type="radio"
                  name="sessions"
                  value={String(n)}
                  label={String(n)}
                  checked={sessions === n}
                  onChange={() => {
                    setSessions(n);
                    changed();
                  }}
                  describedBy={errors.sessions ? 'sessions-error' : undefined}
                />
              ))}
            </div>
            <FieldError id="sessions-error" message={errors.sessions} />
          </fieldset>

          {drafts.slice(0, sessions ?? 0).map((draft, i) => (
            <div className="session" key={i}>
              <h2>Session {i + 1}</h2>
              <fieldset className="field">
                <legend>How did it feel?</legend>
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
                    />
                  ))}
                </div>
                <FieldError id={`rating-${i}-error`} message={errors[`rating-${i}`]} />
              </fieldset>
              <div className="field">
                <label htmlFor={`reason-${i}`}>
                  Anything behind that rating? <span className="optional">(optional)</span>
                </label>
                <select
                  id={`reason-${i}`}
                  value={draft.reason}
                  onChange={(event) =>
                    setDraft(i, { reason: SWITCH_REASONS.find((r) => r.value === event.target.value)?.value ?? '' })
                  }
                >
                  <option value="">No reason to add</option>
                  {SWITCH_REASONS.map((reason) => (
                    <option key={reason.value} value={reason.value}>
                      {reason.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}

          <button type="submit" className="button button-primary button-wide" disabled={sending}>
            {sending ? 'Checking…' : 'See my next step'}
          </button>
        </form>
      )}

      {failure && <ErrorState message={failure} onRetry={() => void send()} />}

      {result && (
        <div className="decision" ref={resultRef} tabIndex={-1} aria-labelledby="decision-title">
          <p className="decision-label">Your next step</p>
          <h2 id="decision-title">{NEXT_STEP[result.decision]}</h2>
          <p>{result.message}</p>
          {result.care_navigation_alerted && (
            <p>In the live service, a care navigator would be notified about this check-in now.</p>
          )}
          {(result.decision === 'approved' || result.decision === 'care_navigation') && (
            <p>
              <Link className="text-link" to="/">
                Find a clinician who fits
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
