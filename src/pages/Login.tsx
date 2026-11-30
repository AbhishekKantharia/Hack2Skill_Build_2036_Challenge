import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, LogIn, FlaskConical, Sparkles, Fingerprint } from 'lucide-react';
import { Button, Card, Badge } from '@/components/ui/core';
import { useAppStore } from '@/store/useAppStore';
import { signIn, applyDemoIdentity, isOidcEnabled } from '@/lib/auth';

export function Login() {
  const navigate = useNavigate();
  const isAuthenticated = useAppStore((s) => s.isAuthenticated());
  const authReady = useAppStore((s) => s.authReady);
  const addToast = useAppStore((s) => s.addToast);

  useEffect(() => {
    if (authReady && isAuthenticated) navigate('/', { replace: true });
  }, [authReady, isAuthenticated, navigate]);

  const enterDemo = () => {
    applyDemoIdentity();
    addToast({
      tone: 'info',
      title: 'Demo mode',
      description: 'Signed in with a simulation identity. All agent activity is a deterministic local engine.',
    });
    navigate('/', { replace: true });
  };

  const sso = () => {
    if (!isOidcEnabled()) {
      enterDemo();
      return;
    }
    signIn().catch(() =>
      addToast({
        tone: 'error',
        title: 'SSO unavailable',
        description: 'The identity provider could not be reached. Use “Continue in demo mode” to proceed.',
      }),
    );
  };

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(59,130,246,0.18),transparent),radial-gradient(50%_40%_at_80%_100%,rgba(139,92,246,0.16),transparent)]" />
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="relative w-full max-w-md"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-blue-500/25 to-violet-500/25 text-blue-300 shadow-[0_10px_40px_-12px_rgba(59,130,246,0.8)]">
            <ShieldCheck size={22} />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-100">AgentGrid</h1>
          <p className="mt-1 text-sm text-slate-400">Multi-agent decision intelligence</p>
        </div>

        <Card className="p-6">
          <div className="mb-5 flex items-center justify-center gap-2">
            <Badge tone="blue">Human-in-the-loop</Badge>
            <Badge tone="violet">Evidence-grounded</Badge>
          </div>

          <p className="mb-6 text-center text-sm leading-relaxed text-slate-400">
            AI does the investigation. Humans own the decision. Every recommendation has evidence.
          </p>

          <div className="space-y-3">
            <Button variant="primary" size="lg" icon={LogIn} className="w-full" onClick={sso}>
              Sign in with SSO
            </Button>
            <Button variant="secondary" size="lg" icon={FlaskConical} className="w-full" onClick={enterDemo}>
              Continue in demo mode
            </Button>
          </div>

          <div className="mt-6 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <Fingerprint size={15} className="mt-0.5 shrink-0 text-slate-500" />
            <p className="text-[11px] leading-relaxed text-slate-500">
              Demo mode uses a clearly-labelled simulation identity and a deterministic local rules + retrieval
              engine — not a live LLM. All cases, applicants and policy instruments are fictional.
            </p>
          </div>
        </Card>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-600">
          <Sparkles size={12} /> Signed decisions are recorded in a tamper-evident audit trail.
        </p>
      </motion.div>
    </div>
  );
}