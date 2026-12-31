import { useId, useRef, useState, type FormEvent } from 'react';
import { CLINICAL_NEEDS, GENDERS, INSURERS, LANGUAGES, SELF_PAY, STATES, TIME_SLOTS } from '../../../shared/options.ts';
import type { AppointmentType, Urgency } from '../../../shared/types.ts';
import { Choice } from '../components/Choice.tsx';
import { FieldError } from '../components/Feedback.tsx';
import { selfPayPrice } from './Results.tsx';
import { t } from '../i18n/index.ts';
import { answer, validate, type IntakeErrors, type IntakeState, type IntakeStep } from './intake.ts';

const CARE_TYPES: { value: AppointmentType; label: string; hint: string }[] = [
  { value: 'therapy', label: 'Therapy', hint: 'Talk with a therapist' },
  { value: 'medication', label: 'Medication', hint: 'Talk with someone who can prescribe medicine' },
];

const URGENCY: { value: Urgency; label: string }[] = [
  { value: 'immediate', label: 'As soon as possible' },
  { value: 'flexible', label: 'I’m flexible' },
];

interface IntakeFormProps {
  value: IntakeState;
  onChange: (value: IntakeState) => void;
  /** Show one step only. Omit to show every question, for changing answers later. */
  step?: IntakeStep;
  onSubmit: () => void;
  submitLabel: string;
  busy?: boolean;
  serverErrors?: Record<string, string>;
}

const toggle = <T,>(list: T[], item: T): T[] =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

export function IntakeForm({ value, onChange, step, onSubmit, submitLabel, busy, serverErrors = {} }: IntakeFormProps) {
  const [errors, setErrors] = useState<IntakeErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const uid = useId();
  const shows = (candidate: IntakeStep) => !step || step === candidate;
  const optional = !step && <span className="optional">{t('(optional)')}</span>;

  const set = <K extends keyof IntakeState>(key: K, next: IntakeState[K]) => {
    onChange(answer(value, key, next));
    if (errors[key]) setErrors({ ...errors, [key]: undefined });
  };

  const errorFor = (key: keyof IntakeState) => errors[key] ?? serverErrors[key];
  const errorId = (key: keyof IntakeState) => `${uid}-${key}-error`;
  const describe = (key: keyof IntakeState) => (errorFor(key) ? errorId(key) : undefined);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = validate(value, step);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${uid}-${first}"]`)?.focus();
      return;
    }
    onSubmit();
  };

  return (
    <form ref={formRef} className="intake" onSubmit={submit} noValidate>
      {shows(1) && (
        <>
          <fieldset className="field">
            <legend>{t('What kind of care are you looking for?')}</legend>
            <div className="choice-pair care-types">
              {CARE_TYPES.map((option) => (
                <Choice
                  key={option.value}
                  type="radio"
                  name={`${uid}-appointment_type`}
                  value={option.value}
                  label={option.label}
                  hint={option.hint}
                  checked={value.appointment_type === option.value}
                  onChange={() => set('appointment_type', option.value)}
                  describedBy={describe('appointment_type')}
                  invalid={!!errorFor('appointment_type')}
                />
              ))}
            </div>
            <FieldError id={errorId('appointment_type')} message={errorFor('appointment_type')} />
            <p className="meta care-hint">{t('Not sure? You can change this later and keep your answers.')}</p>
          </fieldset>

          {value.appointment_type === 'medication' && (
            <p className="meta">{t('You can talk about your symptoms at the visit.')}</p>
          )}

          {value.appointment_type !== 'medication' && (
            <fieldset className="field">
              <legend>
                {t('What would you like help with?')} <span className="optional">{t('(optional)')}</span>
              </legend>
              <div className="options options-many">
                {CLINICAL_NEEDS.map((need) => (
                  <Choice
                    key={need.value}
                    type="checkbox"
                    name={`${uid}-clinical_needs`}
                    value={need.value}
                    label={need.label}
                    checked={value.clinical_needs.includes(need.value)}
                    onChange={() => set('clinical_needs', toggle(value.clinical_needs, need.value))}
                  />
                ))}
              </div>
            </fieldset>
          )}
        </>
      )}

      {shows(2) && (
        <>
        <div className="field-grid">
          <SelectField
            label="State you are in"
            name={`${uid}-state`}
            value={value.state}
            onChange={(next) => set('state', next)}
            placeholder="Choose a state"
            options={STATES}
            error={errorFor('state')}
            errorId={errorId('state')}
          />
          <SelectField
            label="Insurance or self-pay"
            name={`${uid}-insurance_provider`}
            value={value.insurance_provider}
            onChange={(next) => set('insurance_provider', next)}
            placeholder="Choose your insurance"
            options={[...INSURERS, SELF_PAY]}
            error={errorFor('insurance_provider')}
            errorId={errorId('insurance_provider')}
          />
        </div>
        <p className="meta">
          {t('State not listed? This demo covers {count} states and districts, so we cannot match you there yet.', {
            count: STATES.length,
          })}
        </p>
        {value.insurance_provider === 'self_pay' && value.appointment_type && (
          <p>
            <strong>{t('Without insurance: {price}.', { price: selfPayPrice({ appointment_type: value.appointment_type }) })}</strong>
          </p>
        )}
        </>
      )}

      {shows(3) && (
        <>
          <div className="field-grid">
            <SelectField
              label="Language for sessions"
              optional={!step}
              name={`${uid}-language`}
              value={value.language}
              onChange={(next) => set('language', next)}
              options={LANGUAGES}
              error={errorFor('language')}
              errorId={errorId('language')}
            />
            <SelectField
              label="Clinician gender"
              optional={!step}
              name={`${uid}-gender_preference`}
              value={value.gender_preference}
              onChange={(next) => set('gender_preference', GENDERS.find((g) => g.value === next)?.value ?? '')}
              options={[{ value: '', label: 'No preference' }, ...GENDERS]}
              error={errorFor('gender_preference')}
              errorId={errorId('gender_preference')}
            />
          </div>
          <fieldset className="field">
            <legend>{t('When do you prefer to meet?')} {optional}</legend>
            <div className="options options-short">
              {TIME_SLOTS.map((slot) => (
                <Choice
                  key={slot.value}
                  type="checkbox"
                  name={`${uid}-preferred_time_slots`}
                  value={slot.value}
                  label={slot.label}
                  checked={value.preferred_time_slots.includes(slot.value)}
                  onChange={() => set('preferred_time_slots', toggle(value.preferred_time_slots, slot.value))}
                />
              ))}
            </div>
          </fieldset>

          <fieldset className="field">
            <legend>{t('How soon would you like to start?')} {optional}</legend>
            <div className="options options-long">
              {URGENCY.map((option) => (
                <Choice
                  key={option.value}
                  type="radio"
                  name={`${uid}-urgency_level`}
                  value={option.value}
                  label={option.label}
                  checked={value.urgency_level === option.value}
                  onChange={() => set('urgency_level', option.value)}
                />
              ))}
            </div>
          </fieldset>
        </>
      )}

      <div className="form-action">
        <button type="submit" className="button button-primary button-wide" disabled={busy}>
          {t(busy ? 'Finding matches…' : submitLabel)}
        </button>
      </div>
    </form>
  );
}

interface SelectFieldProps {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  optional?: boolean;
  error?: string;
  errorId: string;
}

function SelectField({
  label,
  name,
  value,
  onChange,
  options,
  placeholder,
  optional,
  error,
  errorId,
}: SelectFieldProps) {
  return (
    <div className="field">
      <label htmlFor={name}>
        {t(label)} {optional && <span className="optional">{t('(optional)')}</span>}
      </label>
      <select
        id={name}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      >
        {placeholder && (
          <option value="" disabled>
            {t(placeholder)}
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </select>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
