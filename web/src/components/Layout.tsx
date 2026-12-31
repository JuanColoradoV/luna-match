import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MoonPhase } from './MoonScore.tsx';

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
            <MoonPhase fraction={0.3} size={28} />
            <span>LunaMatch</span>
          </Link>
          {isOps && <span className="internal-label">Internal: not visible to patients</span>}
          <Link to={isOps ? '/' : '/ops'} className="header-link">
            {isOps ? 'Patient view' : 'Ops view'}
          </Link>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="page">
        {children}
      </main>
      <footer className="site-footer">
        <p>
          Prototype built for the LunaJoy product challenge. Clinicians are fictional. Please do not enter real health
          information.
        </p>
      </footer>
    </div>
  );
}
