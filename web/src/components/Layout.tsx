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
        <nav className="demo-note" aria-label="Prototype">
          <span>Prototype for the LunaJoy product challenge</span>
          <Link to="/switch">After-session check-in</Link>
          {!isOps && <Link to="/ops">Ops view</Link>}
        </nav>
      </footer>
    </div>
  );
}
