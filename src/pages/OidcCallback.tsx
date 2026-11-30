import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { userManager, setTokenInStore } from '@/lib/auth';
import { useAppStore } from '@/store/useAppStore';

export const OidcCallback = () => {
  const navigate = useNavigate();
  const setAuthReady = useAppStore((s) => s.setAuthReady);
  const addToast = useAppStore((s) => s.addToast);

  useEffect(() => {
    userManager
      .signinRedirectCallback()
      .then((user) => {
        setTokenInStore(user ?? undefined);
        setAuthReady(true);
        navigate('/', { replace: true });
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[OIDC] signinRedirectCallback failed:', err);
        setAuthReady(true);
        addToast({
          tone: 'error',
          title: 'Sign-in failed',
          description: `The identity provider did not complete the sign-in (${msg}). You can continue in demo mode.`,
        });
        navigate('/login', { replace: true });
      });
  }, [navigate, setAuthReady, addToast]);

  return (
    <div className="grid min-h-screen place-items-center">
      <div className="flex items-center gap-3 text-sm text-slate-400">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-400/30 border-t-blue-400" />
        Signing in …
      </div>
    </div>
  );
};