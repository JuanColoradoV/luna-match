import { usePatient } from '../patient/PatientContext.tsx';
import { chooseLang, chosenLang, t } from '../i18n/index.ts';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CrisisLines, CrisisLink } from './CrisisLine.tsx';
import { LogoMark } from './Logo.tsx';

export function Layout({ children }: { children: ReactNode }) {
  const isOps = useLocation().pathname === '/ops';

  return (
    <div className={isOps ? 'app app-ops' : 'app'}>
      <a className="skip-link" href="#main">
        {t('Skip to main content')}
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <Link to="/" className="wordmark">
            <LogoMark size={32} />
            <span>LunaMatch</span>
          </Link>
          {!isOps && <LanguageSwitch />}
          {!isOps && <CrisisLink />}
          {isOps && (
            <>
              <span className="internal-label">Internal: not visible to patients</span>
              <Link to="/" className="header-link">
                Patient view
              </Link>
            </>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1} className="page">
        {children}
      </main>
      <footer className="site-footer">
        {!isOps && <CrisisLines />}
        <nav className="demo-note" aria-label={t('Prototype')}>
          <span>© 2026 Juan David Colorado. {t('Prototype for the LunaJoy product challenge')}</span>
          <Link to="/switch">{t('Check in or change clinician')}</Link>
          {!isOps && <Link to="/ops">{t('For reviewers: ops view')}</Link>}
        </nav>
      </footer>
    </div>
  );
}

/** Named in the language it switches to, so the person who needs it can read it. */
function LanguageSwitch() {
  const { onLanguage } = usePatient();
  const next = chosenLang() === 'es' ? 'en' : 'es';
  return (
    <button
      type="button"
      className="text-link language-switch"
      lang={next}
      onClick={() => {
        chooseLang(next);
        onLanguage(next);
      }}
    >
      {next === 'es' ? 'Español' : 'English'}
    </button>
  );
}
