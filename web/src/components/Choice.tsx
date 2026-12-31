import { Check } from 'lucide-react';
import { t } from '../i18n/index.ts';

interface ChoiceProps {
  type: 'radio' | 'checkbox';
  name: string;
  value: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: () => void;
  describedBy?: string;
  invalid?: boolean;
  disabled?: boolean;
}

/** A real radio or checkbox with a larger styled target. */
export function Choice({ label, hint, describedBy, invalid, ...input }: ChoiceProps) {
  return (
    <label className={`choice choice-${input.type}`}>
      <input {...input} aria-describedby={describedBy} aria-invalid={invalid || undefined} />
      <span className="choice-face">
        <span className="choice-mark" aria-hidden="true">
          {input.type === 'checkbox' && <Check size={14} strokeWidth={3} />}
        </span>
        <span className="choice-text">
          <span>{t(label)}</span>
          {hint && <span className="choice-hint">{t(hint)}</span>}
        </span>
      </span>
    </label>
  );
}
