import { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bell,
  ChevronDown,
  Clock3,
  Eye,
  EyeOff,
  FlaskConical,
  LogOut,
  Menu,
  Search,
  ShieldAlert,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { signOut, isOidcEnabled } from '@/lib/auth';
import { PAGE_META } from '@/components/layout/nav';
import { Avatar, Badge, Kbd, Tooltip } from '@/components/ui/core';
import { cn, formatHours, relativeTime } from '@/lib/utils';

export function Topbar({
  onOpenMenu,
  onOpenSearch,
}: {
  onOpenMenu: () => void;
  onOpenSearch: () => void;
}) {
  const location = useLocationSafe();
  const navigate = useNavigate();
  const officer = useAppStore((s) => s.settings.officer);
  const privacyMode = useAppStore((s) => s.settings.privacyMode);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const cases = useAppStore((s) => s.cases);
  const setToken = useAppStore((s) => s.setToken);
  const setProfile = useAppStore((s) => s.setProfile);
  const setAuthReady = useAppStore((s) => s.setAuthReady);
  const [notifOpen, setNotifOpen] = useState(false);

  const handleSignOut = () => {
    setToken(undefined);
    setProfile(undefined);
    setAuthReady(true);
    if (isOidcEnabled()) {
      signOut().catch(() => navigate('/login'));
    } else {
      navigate('/login');
    }
  };
  const [read, setRead] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const page = [...PAGE_META].reverse().find((p) => p.match(location.pathname));

  const pending = cases.filter((c) => c.status === 'awaiting_review');
  const risks = pending.filter(
    (c) => c.recommendation && ['high', 'critical'].includes(c.recommendation.riskLevel),
  );
  const slaSoon = cases.filter((c) => {
    if (!['queued', 'investigating', 'awaiting_review'].includes(c.status)) return false;
    const hours = (new Date(c.dueAt).getTime() - Date.now()) / 3600000;
    return hours < 24;
  });
  const notificationCount = (pending.length ? 1 : 0) + risks.length + Math.min(2, slaSoon.length);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.055] bg-[#060A18]/72 backdrop-blur-2xl">
      <div className="flex h-[62px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          onClick={onOpenMenu}
          className="grid h-9 w-9 place-items-center rounded-lg border border-white/[0.08] text-slate-400 hover:bg-white/[0.05] lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={17} />
        </button>

        <div className="hidden min-w-0 items-center gap-2 text-[11px] sm:flex">
          <span className="text-slate-600">AgentGrid</span>
          <span className="text-slate-700">/</span>
          <span className="flex items-center gap-1.5 font-medium text-slate-300">
            {page && <page.icon size={13} className="text-blue-300/80" />}
            {page?.title ?? 'Workspace'}
          </span>
        </div>

        <button
          onClick={onOpenSearch}
          className="group ml-auto flex h-9 w-full max-w-[300px] items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.028] px-3 text-left text-[11px] text-slate-500 transition-all hover:border-white/[0.14] hover:bg-white/[0.045] sm:ml-6"
        >
          <Search size={14} className="text-slate-500 group-hover:text-slate-400" />
          <span className="flex-1 truncate">Search cases, policies, pages…</span>
          <span className="hidden items-center gap-0.5 sm:flex">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Tooltip label="Deterministic simulation — no LLM calls">
            <div className="hidden h-7 items-center gap-1.5 rounded-full border border-violet-400/20 bg-violet-500/[0.08] px-2.5 text-[10px] font-medium text-violet-300 md:flex">
              <FlaskConical size={11} />
              Simulation
            </div>
          </Tooltip>

          <Tooltip label={privacyMode ? 'Privacy mode on — click to disable' : 'Enable PII redaction'}>
            <button
              onClick={() => updateSettings({ privacyMode: !privacyMode })}
              className={cn(
                'grid h-9 w-9 place-items-center rounded-lg border transition-colors',
                privacyMode
                  ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-300'
                  : 'border-transparent text-slate-500 hover:bg-white/[0.05] hover:text-slate-300',
              )}
              aria-label="Toggle privacy mode"
            >
              {privacyMode ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </Tooltip>

          <div className="relative" ref={notifRef}>
            <button
              onClick={() => {
                setNotifOpen((v) => !v);
                setRead(true);
              }}
              className="relative grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.05] hover:text-slate-300"
              aria-label="Notifications"
            >
              <Bell size={16} />
              {notificationCount > 0 && !read && (
                <span className="absolute right-1.5 top-1.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-rose-500 px-0.5 font-mono text-[8px] font-bold text-white ring-2 ring-[#060A18]">
                  {notificationCount}
                </span>
              )}
            </button>
            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  className="absolute right-0 top-11 w-[330px] overflow-hidden rounded-2xl border border-white/10 bg-[#0A1024]/97 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
                >
                  <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
                    <div className="text-[12px] font-medium text-slate-200">Needs attention</div>
                    <Badge tone="amber" dot>
                      {notificationCount} open
                    </Badge>
                  </div>
                  <div className="max-h-[360px] overflow-y-auto p-1.5">
                    {pending.length > 0 && (
                      <NotifRow
                        icon={<ShieldAlert size={14} className="text-amber-300" />}
                        title={`${pending.length} recommendation${pending.length > 1 ? 's' : ''} awaiting human approval`}
                        detail="AI has finished; no action has been taken."
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/approvals');
                        }}
                      />
                    )}
                    {risks.slice(0, 2).map((c) => (
                      <NotifRow
                        key={c.id}
                        icon={<AlertTriangle size={14} className="text-rose-300" />}
                        title={`${c.recommendation?.riskLevel === 'critical' ? 'Critical' : 'High'} risk · ${c.ref}`}
                        detail={c.title}
                        onClick={() => {
                          setNotifOpen(false);
                          navigate(`/cases/${c.id}`);
                        }}
                      />
                    ))}
                    {slaSoon.slice(0, 2).map((c) => (
                      <NotifRow
                        key={c.id}
                        icon={<Clock3 size={14} className="text-blue-300" />}
                        title={`SLA due soon · ${c.ref}`}
                        detail={`${formatHours(Math.max(0, (new Date(c.dueAt).getTime() - Date.now()) / 3600000))} remaining`}
                        onClick={() => {
                          setNotifOpen(false);
                          navigate(`/cases/${c.id}`);
                        }}
                      />
                    ))}
                    {notificationCount === 0 && (
                      <div className="px-3 py-8 text-center text-[11px] text-slate-500">
                        Nothing needs attention. All caught up.
                      </div>
                    )}
                  </div>
                  <div className="border-t border-white/[0.07] px-3 py-2">
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/audit');
                      }}
                      className="text-[10px] text-blue-300 hover:text-blue-200"
                    >
                      Open audit trail →
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="mx-1 hidden h-6 w-px bg-white/[0.08] sm:block" />

          <NavLink
            to="/governance"
            className="flex items-center gap-2 rounded-lg px-1 py-1 transition-colors hover:bg-white/[0.04] sm:pr-2"
            title="Officer profile and role"
          >
            <Avatar name={officer.name} size="sm" />
            <div className="hidden text-left xl:block">
              <div className="max-w-[120px] truncate text-[10px] font-medium text-slate-300">{officer.name}</div>
              <div className="text-[8px] uppercase tracking-[0.1em] text-slate-600">
                {officer.role.replace(/_/g, ' ')}
              </div>
            </div>
            <ChevronDown size={11} className="hidden text-slate-600 xl:block" />
          </NavLink>
          <Tooltip label="Sign out">
            <button
              onClick={handleSignOut}
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
              aria-label="Sign out"
            >
              <LogOut size={14} />
            </button>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}

function NotifRow({
  icon,
  title,
  detail,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
    >
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03]">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-medium text-slate-200">{title}</span>
        <span className="mt-0.5 block truncate text-[10px] text-slate-500">{detail}</span>
      </span>
    </button>
  );
}

// Local wrapper to avoid importing useLocation in a component that is also
// rendered in isolation during tests.
import { useLocation } from 'react-router-dom';
function useLocationSafe() {
  return useLocation();
}
