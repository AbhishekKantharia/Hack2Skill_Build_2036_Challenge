import type { ReactNode } from 'react';
import { FlaskConical, Info, ShieldCheck, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/core';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-white/[0.055] pb-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-1.5 flex items-center gap-2">
            <span className="h-1 w-1 rounded-full bg-blue-400" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-300/70">{eyebrow}</span>
          </div>
        )}
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-tight text-white sm:text-[30px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-3xl text-[12px] leading-relaxed text-slate-500">{description}</p>
        )}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'blue',
  trend,
  footer,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: 'blue' | 'violet' | 'emerald' | 'amber' | 'rose' | 'cyan';
  trend?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const toneMap = {
    blue: 'text-blue-300 border-blue-400/20 bg-blue-500/[0.075]',
    violet: 'text-violet-300 border-violet-400/20 bg-violet-500/[0.075]',
    emerald: 'text-emerald-300 border-emerald-400/20 bg-emerald-500/[0.075]',
    amber: 'text-amber-300 border-amber-400/20 bg-amber-500/[0.075]',
    rose: 'text-rose-300 border-rose-400/20 bg-rose-500/[0.075]',
    cyan: 'text-cyan-300 border-cyan-400/20 bg-cyan-500/[0.075]',
  }[tone];

  return (
    <div className={cn('glass relative overflow-hidden p-4', className)}>
      <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/[0.025] blur-2xl" />
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">{label}</span>
        {Icon && (
          <span className={cn('grid h-7 w-7 place-items-center rounded-lg border', toneMap)}>
            <Icon size={13} />
          </span>
        )}
      </div>
      <div className="mt-2 font-display text-[24px] font-semibold leading-none tracking-tight text-slate-100">
        {value}
      </div>
      {hint && <div className="mt-1.5 text-[10px] leading-relaxed text-slate-500">{hint}</div>}
      {trend && <div className="mt-2">{trend}</div>}
      {footer && <div className="mt-2.5 border-t border-white/[0.06] pt-2.5">{footer}</div>}
    </div>
  );
}

export function SimulationCallout({
  title = 'Simulation mode',
  children,
  tone = 'violet',
  icon: Icon = FlaskConical,
}: {
  title?: string;
  children: ReactNode;
  tone?: 'violet' | 'blue' | 'emerald' | 'amber';
  icon?: LucideIcon;
}) {
  const styles = {
    violet: 'border-violet-400/18 bg-violet-500/[0.045] text-violet-300',
    blue: 'border-blue-400/18 bg-blue-500/[0.045] text-blue-300',
    emerald: 'border-emerald-400/18 bg-emerald-500/[0.045] text-emerald-300',
    amber: 'border-amber-400/18 bg-amber-500/[0.045] text-amber-300',
  }[tone];
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border px-3.5 py-3', styles)}>
      <Icon size={15} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em]">
          {title}
          <Badge tone={tone === 'violet' ? 'violet' : tone === 'blue' ? 'blue' : tone === 'emerald' ? 'emerald' : 'amber'}>
            labelled
          </Badge>
        </div>
        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{children}</p>
      </div>
    </div>
  );
}

export function TrustNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-[10px] leading-relaxed text-slate-600">
      <ShieldCheck size={12} className="mt-0.5 shrink-0 text-emerald-400/60" />
      <span>{children}</span>
    </p>
  );
}

export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-[10px] leading-relaxed text-slate-600">
      <Info size={12} className="mt-0.5 shrink-0 text-blue-400/60" />
      <span>{children}</span>
    </p>
  );
}
