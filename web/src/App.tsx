import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout.tsx';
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

  useEffect(() => {
    document.title = `${TITLES[pathname] ?? 'Page not found'} | LunaMatch`;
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
