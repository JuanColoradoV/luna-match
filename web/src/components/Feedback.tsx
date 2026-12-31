import { CircleAlert, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '../i18n/index.ts';

export function SlowServerNote({ show }: { show: boolean }) {
  return (
    <p className="slow-note" role="status">
      {show ? t('Waking up the demo server. This can take up to a minute the first time.') : ''}
    </p>
  );
}

export function Skeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div className="skeleton" role="status">
      <span className="sr-only">{t(label)}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div className="skeleton-row" key={i} aria-hidden="true">
          <span className="skeleton-disc" />
          <span className="skeleton-lines">
            <span />
            <span />
            <span />
          </span>
        </div>
      ))}
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry: () => void;
  retryLabel?: string;
}

export function ErrorState({ message, onRetry, retryLabel = 'Try again' }: ErrorStateProps) {
  return (
    <div className="error-state" role="alert">
      <CircleAlert aria-hidden="true" />
      <p>{t(message)}</p>
      <button type="button" className="button button-secondary" onClick={onRetry}>
        {t(retryLabel)}
      </button>
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice">
      <Info aria-hidden="true" size={20} />
      <div>{children}</div>
    </div>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p className="field-error" id={id}>
      <CircleAlert aria-hidden="true" size={16} />
      {t(message)}
    </p>
  );
}
