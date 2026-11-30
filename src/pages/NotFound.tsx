import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass, FileSearch, LayoutDashboard, Network } from 'lucide-react';
import { Button, Card } from '@/components/ui/core';
import { ALL_NAV_ITEMS } from '@/components/layout/nav';

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-3xl flex-col items-center justify-center">
      <div className="relative mb-6">
        <div className="absolute inset-0 -z-10 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="grid h-20 w-20 place-items-center rounded-3xl border border-white/[0.1] bg-white/[0.03]">
          <Compass size={32} className="text-blue-300" />
        </div>
      </div>
      <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-slate-500">404 · route not found</p>
      <h1 className="mt-2 text-center font-display text-[30px] font-semibold tracking-tight text-white sm:text-[36px]">
        This surface doesn't exist.
      </h1>
      <p className="mt-2 max-w-md text-center text-[12px] leading-relaxed text-slate-500">
        The link may be stale, or the case reference may have been removed from this browser workspace. Nothing in your
        audit trail has been affected.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Button variant="primary" icon={LayoutDashboard} onClick={() => navigate('/')}>
          Command Center
        </Button>
        <Button variant="secondary" icon={FileSearch} onClick={() => navigate('/cases')}>
          Case Studio
        </Button>
        <Button variant="ghost" icon={ArrowLeft} onClick={() => navigate(-1)}>
          Go back
        </Button>
      </div>

      <Card className="mt-10 w-full p-4">
        <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          <Network size={12} /> Where you can go
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {ALL_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center gap-2.5 rounded-xl border border-white/[0.05] bg-white/[0.014] px-3 py-2 transition-colors hover:border-white/[0.12] hover:bg-white/[0.04]"
              >
                <Icon size={13} className="shrink-0 text-blue-300/80" />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-200">{item.label}</div>
                  <div className="truncate text-[9px] text-slate-600">{item.description}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
