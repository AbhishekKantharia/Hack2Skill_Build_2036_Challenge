import { NavLink } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, Cpu, FlaskConical, PanelLeftClose, Sparkles, X } from 'lucide-react';
import { NAV_SECTIONS } from '@/components/layout/nav';
import { useAppStore } from '@/store/useAppStore';
import { Avatar } from '@/components/ui/core';
import { cn } from '@/lib/utils';

export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="logo-stroke" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
        <linearGradient id="logo-fill" x1="0" y1="0" x2="64" y2="64">
          <stop stopColor="#1E3A8A" stopOpacity="0.65" />
          <stop offset="1" stopColor="#4C1D95" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="17" fill="#080D1F" stroke="rgba(255,255,255,0.1)" />
      <rect x="5" y="5" width="54" height="54" rx="14" fill="url(#logo-fill)" opacity="0.55" />
      <path d="M18 45 L32 17 L46 45" stroke="url(#logo-stroke)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M23 36.5 H41" stroke="#8B5CF6" strokeWidth="2" opacity="0.5" strokeLinecap="round" />
      <circle cx="18" cy="45" r="3.6" fill="#60A5FA" />
      <circle cx="46" cy="45" r="3.6" fill="#A78BFA" />
      <circle cx="32" cy="17" r="3.6" fill="#22D3EE" />
    </svg>
  );
}

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pending = useAppStore((s) => s.cases.filter((c) => c.status === 'awaiting_review').length);
  const highRisk = useAppStore(
    (s) =>
      s.cases.filter(
        (c) =>
          c.status === 'awaiting_review' &&
          c.recommendation &&
          (c.recommendation.riskLevel === 'high' || c.recommendation.riskLevel === 'critical'),
      ).length,
  );
  const officer = useAppStore((s) => s.settings.officer);
  const role = officer.role;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-5 pt-5">
        <NavLink to="/" onClick={onNavigate} className="flex items-center gap-3">
          <LogoMark />
          <div>
            <div className="font-display text-[17px] font-semibold leading-none tracking-tight text-white">
              Agent<span className="text-blue-300">Grid</span>
            </div>
            <div className="mt-1 text-[9px] font-medium uppercase tracking-[0.22em] text-slate-500">
              Decision intelligence
            </div>
          </div>
        </NavLink>
      </div>

      <div className="mx-4 mb-5 flex items-center gap-2 rounded-xl border border-emerald-400/15 bg-emerald-500/[0.055] px-3 py-2">
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
        </span>
        <span className="text-[10px] font-medium tracking-wide text-emerald-300/90">All systems operational</span>
        <span className="ml-auto font-mono text-[9px] text-emerald-400/60">99.98%</span>
      </div>

      <nav className="scrollbar-thin flex-1 overflow-y-auto px-3">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label} className="mb-6">
            <div className="mb-2 px-3 text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-600">
              {section.label}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const badgeValue =
                  item.badge === 'pending' ? pending : item.badge === 'risk' ? highRisk : 0;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[12px] font-medium transition-all duration-200',
                        isActive
                          ? 'bg-gradient-to-r from-blue-500/[0.13] to-violet-500/[0.06] text-slate-100'
                          : 'text-slate-500 hover:bg-white/[0.035] hover:text-slate-200',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="nav-indicator"
                            className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-gradient-to-b from-blue-400 to-violet-400"
                          />
                        )}
                        <item.icon
                          size={16}
                          className={cn(
                            'shrink-0 transition-colors',
                            isActive ? 'text-blue-300' : 'text-slate-600 group-hover:text-slate-400',
                          )}
                        />
                        <span className="flex-1 truncate">{item.label}</span>
                        {badgeValue > 0 && (
                          <span className="rounded-full border border-amber-400/20 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
                            {badgeValue}
                          </span>
                        )}
                        {isActive && <ChevronRight size={12} className="text-slate-600" />}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-3 px-3 pb-4 pt-2">
        <NavLink
          to="/governance"
          onClick={onNavigate}
          className="block rounded-xl border border-blue-400/[0.14] bg-gradient-to-br from-blue-500/[0.075] to-violet-500/[0.035] p-3 transition-colors hover:border-blue-400/25"
        >
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-blue-300">
            <FlaskConical size={12} />
            Simulation mode
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
            Deterministic local engine. No LLM API is called and no simulated agent is represented as a live model.
          </p>
          <div className="mt-2 flex items-center justify-between">
            <span className="font-mono text-[9px] text-slate-600">engine v1 · rules + lexical RAG</span>
            <Sparkles size={11} className="text-violet-300/70" />
          </div>
        </NavLink>

        <NavLink
          to="/governance"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5 transition-colors hover:bg-white/[0.04]"
        >
          <Avatar name={officer.name} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] font-medium text-slate-200">{officer.name}</div>
            <div className="truncate text-[9px] capitalize text-slate-500">{role.replace(/_/g, ' ')}</div>
          </div>
          <Cpu size={13} className="text-slate-600" />
        </NavLink>
      </div>
    </div>
  );
}

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] border-r border-white/[0.055] bg-[#060A18]/80 backdrop-blur-2xl lg:block">
        <SidebarContent />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-blue-400/20 to-transparent" />
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-[60] lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/65 backdrop-blur-sm"
              onClick={onClose}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="relative h-full w-[268px] border-r border-white/10 bg-[#070B1A] shadow-2xl"
            >
              <button
                onClick={onClose}
                className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-white/5 hover:text-slate-200"
                aria-label="Close navigation"
              >
                <X size={16} />
              </button>
              <SidebarContent onNavigate={onClose} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
