import { Link } from 'react-router-dom';
import { t } from '../i18n/index.ts';

export function NotFoundPage() {
  return (
    <div className="narrow">
      <h1>{t('Page not found')}</h1>
      <p>{t('That address does not match a page here.')}</p>
      <p>
        <Link to="/" className="button button-primary">
          {t('Find a clinician who fits')}
        </Link>
      </p>
    </div>
  );
}
