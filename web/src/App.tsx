import { useEffect, useSyncExternalStore } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout.tsx';
import { activate, chosenLang, subscribeLang, t } from './i18n/index.ts';
import { OpsPage } from './ops/OpsPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { SwitchPage } from './pages/SwitchPage.tsx';
import { PatientPage } from './patient/PatientPage.tsx';
import { PatientProvider } from './patient/PatientContext.tsx';

const TITLES: Record<string, string> = {
  '/': 'Find a clinician who fits',
  '/switch': 'After-session check-in',
  '/ops': 'Ops view',
};

export function App() {
  const { pathname } = useLocation();
  const chosen = useSyncExternalStore(subscribeLang, chosenLang);
  const lang = pathname === '/ops' ? 'en' : chosen;
  activate(lang); // Before the children render, so every text below reads the same language.

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${t(TITLES[pathname] ?? 'Page not found')} | LunaMatch`;
  }, [pathname, lang]);

  // Braces matter: newer browsers return a promise from scrollTo, and an effect may only return a cleanup.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <PatientProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<PatientPage />} />
          <Route path="/switch" element={<SwitchPage />} />
          <Route path="/ops" element={<OpsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Layout>
    </PatientProvider>
  );
}
