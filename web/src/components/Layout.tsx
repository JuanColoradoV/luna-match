import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CrisisLines, CrisisLink } from './CrisisLine.tsx';
import { LogoMark } from './Logo.tsx';

export function Layout({ children }: { children: ReactNode }) {
  const isOps = useLocation().pathname === '/ops';

  return (
    <div className={isOps ? 'app app-ops' : 'app'}>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <Link to="/" className="wordmark">
            <LogoMark size={32} />
            <span>LunaMatch</span>
          </Link>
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
        <p>Prototype built for the LunaJoy product challenge.</p>
        <nav className="footer-links" aria-label="More">
          <Link to="/switch" className="text-link">
            Preview the after-session check-in
          </Link>
          {!isOps && (
            <Link to="/ops" className="text-link">
              For reviewers: internal ops view
            </Link>
          )}
        </nav>
      </footer>
    </div>
  );
}
