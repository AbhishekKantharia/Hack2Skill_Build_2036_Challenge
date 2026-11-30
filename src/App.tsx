import { useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { Toaster } from '@/components/ui/toaster';
import { useAppStore } from '@/store/useAppStore';
import { initAuth } from '@/lib/auth';
import { CommandCenter } from '@/pages/CommandCenter';
import { ControlRoom } from '@/pages/ControlRoom';
import { CasesPage } from '@/pages/Cases';
import { CaseWorkspace } from '@/pages/CaseWorkspace';
import { ApprovalsPage } from '@/pages/Approvals';
import { AuditPage } from '@/pages/Audit';
import { AnalyticsPage } from '@/pages/Analytics';
import { Login } from '@/pages/Login';
import { OidcCallback } from '@/pages/OidcCallback';
import { GovernancePage } from '@/pages/Governance';
import { NotFoundPage } from '@/pages/NotFound';

function Splash() {
  return (
    <div className="grid min-h-screen place-items-center">
      <div className="flex flex-col items-center gap-3">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-blue-400/30 border-t-blue-400" />
        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">AgentGrid</p>
      </div>
    </div>
  );
}

export function App() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const location = useLocation();
  const recoverInterrupted = useAppStore((s) => s.recoverInterrupted);
  const authReady = useAppStore((s) => s.authReady);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated());

  useEffect(() => {
    initAuth();
    recoverInterrupted();
    // Recovery runs once per app boot; the store guards no-op cases itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!authReady) return <Splash />;

  const isCallback = location.pathname === '/oidc-callback';
  if (!isAuthenticated && !isCallback) {
    return (
      <>
        <Login />
        <Toaster />
      </>
    );
  }

  return (
    <div className="min-h-screen">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="lg:pl-[248px]">
        <Topbar onOpenMenu={() => setMobileOpen(true)} onOpenSearch={() => setPaletteOpen(true)} />
        <main className="mx-auto w-full max-w-[1600px] px-4 pb-16 pt-6 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              <Routes location={location}>
                <Route path="/" element={<CommandCenter />} />
                <Route path="/control-room" element={<ControlRoom />} />
                <Route path="/cases" element={<CasesPage />} />
                <Route path="/cases/:caseId" element={<CaseWorkspace />} />
                <Route path="/approvals" element={<ApprovalsPage />} />
                <Route path="/audit" element={<AuditPage />} />
                <Route path="/oidc-callback" element={<OidcCallback />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/governance" element={<GovernancePage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <Toaster />
    </div>
  );
}