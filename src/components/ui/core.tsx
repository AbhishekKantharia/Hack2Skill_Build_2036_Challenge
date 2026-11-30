import {
  forwardRef,
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Clipboard,
  Loader2,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { CaseStatus, Decision, RiskLevel } from '@/types';
import { cn, initials } from '@/lib/utils';

// ── Button ──────────────────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'subtle' | 'outline';
type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'icon';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-blue-500 via-blue-500 to-violet-500 text-white shadow-[0_10px_30px_-12px_rgba(59,130,246,0.85)] hover:from-blue-400 hover:to-violet-400 border border-blue-400/30',
  secondary:
    'bg-white/[0.055] text-slate-200 border border-white/10 hover:bg-white/[0.09] hover:border-white/20',
  ghost: 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] border border-transparent',
  danger:
    'bg-rose-500/15 text-rose-300 border border-rose-400/25 hover:bg-rose-500/25 hover:text-rose-200',
  success:
    'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25 hover:bg-emerald-500/25 hover:text-emerald-200',
  subtle: 'bg-blue-500/10 text-blue-300 border border-blue-400/20 hover:bg-blue-500/20',
  outline: 'bg-transparent text-slate-300 border border-white/15 hover:bg-white/[0.06] hover:border-white/25',
};

const buttonSizes: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-[11px] gap-1.5 rounded-lg',
  sm: 'h-8.5 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-[13px] gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl',
  icon: 'h-9 w-9 rounded-lg justify-center',
};

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex items-center justify-center font-medium transition-all duration-200 focus-ring disabled:pointer-events-none disabled:opacity-45 whitespace-nowrap',
    buttonVariants[variant],
    buttonSizes[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'secondary', size = 'md', loading, icon: Icon, iconRight: IconRight, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={buttonClass(variant, size, className)}
      {...props}
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : Icon ? <Icon size={size === 'xs' ? 13 : 15} /> : null}
      {children}
      {IconRight ? <IconRight size={size === 'xs' ? 13 : 15} /> : null}
    </button>
  );
});

// ── Card & section pieces ───────────────────────────────────────────────────

export function Card({
  className,
  children,
  hover,
  ...props
}: HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return (
    <div className={cn('glass', hover && 'panel-hover', className)} {...props}>
      {children}
    </div>
  );
}

export function PanelHeader({
  title,
  subtitle,
  eyebrow,
  icon: Icon,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  eyebrow?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 px-5 pt-5', className)}>
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">{eyebrow}</p>
        )}
        <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold tracking-tight text-slate-100">
          {Icon && (
            <span className="grid h-6 w-6 place-items-center rounded-md border border-white/10 bg-white/[0.04] text-slate-400">
              <Icon size={13} />
            </span>
          )}
          {title}
        </h2>
        {subtitle && <p className="mt-1 text-xs leading-relaxed text-slate-500">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-300/70">{eyebrow}</p>
        )}
        <h2 className="font-display text-lg font-semibold tracking-tight text-slate-100">{title}</h2>
        {description && <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

// ── Badges ──────────────────────────────────────────────────────────────────

export type Tone = 'blue' | 'violet' | 'emerald' | 'amber' | 'rose' | 'slate' | 'cyan';

const tones: Record<Tone, string> = {
  blue: 'bg-blue-500/10 text-blue-300 border-blue-400/20',
  violet: 'bg-violet-500/10 text-violet-300 border-violet-400/20',
  emerald: 'bg-emerald-500/10 text-emerald-300 border-emerald-400/20',
  amber: 'bg-amber-500/10 text-amber-300 border-amber-400/20',
  rose: 'bg-rose-500/10 text-rose-300 border-rose-400/20',
  slate: 'bg-white/[0.05] text-slate-400 border-white/10',
  cyan: 'bg-cyan-500/10 text-cyan-300 border-cyan-400/20',
};

const dotTones: Record<Tone, string> = {
  blue: 'bg-blue-400',
  violet: 'bg-violet-400',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  slate: 'bg-slate-400',
  cyan: 'bg-cyan-400',
};

export function Badge({
  children,
  tone = 'slate',
  dot,
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium leading-4',
        tones[tone],
        className,
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dotTones[tone])} />}
      {children}
    </span>
  );
}

const STATUS_META: Record<CaseStatus, { label: string; tone: Tone }> = {
  intake: { label: 'Intake', tone: 'slate' },
  queued: { label: 'Queued', tone: 'slate' },
  investigating: { label: 'Investigating', tone: 'blue' },
  awaiting_review: { label: 'Awaiting review', tone: 'amber' },
  approved: { label: 'Approved', tone: 'emerald' },
  escalated: { label: 'Escalated', tone: 'violet' },
  returned: { label: 'Info requested', tone: 'cyan' },
  rejected: { label: 'Rejected', tone: 'rose' },
};

export function StatusBadge({ status, live }: { status: CaseStatus; live?: boolean }) {
  const meta = STATUS_META[status];
  return (
    <Badge tone={meta.tone} dot>
      {live && (status === 'investigating' || status === 'queued') && (
        <span className="mr-0.5 inline-flex h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
      )}
      {meta.label}
    </Badge>
  );
}

export function statusLabel(status: CaseStatus): string {
  return STATUS_META[status].label;
}

const RISK_META: Record<RiskLevel, { label: string; tone: Tone; text: string }> = {
  low: { label: 'Low risk', tone: 'emerald', text: 'text-emerald-300' },
  medium: { label: 'Medium risk', tone: 'amber', text: 'text-amber-300' },
  high: { label: 'High risk', tone: 'rose', text: 'text-orange-300' },
  critical: { label: 'Critical risk', tone: 'rose', text: 'text-rose-300' },
};

export function RiskBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const meta = RISK_META[level];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
      {score !== undefined && <span className="ml-0.5 opacity-70">· {score}</span>}
    </Badge>
  );
}

const DECISION_META: Record<Decision, { label: string; tone: Tone }> = {
  approve: { label: 'Approve', tone: 'emerald' },
  approve_with_conditions: { label: 'Conditional approval', tone: 'blue' },
  request_information: { label: 'Request information', tone: 'cyan' },
  escalate: { label: 'Escalate', tone: 'amber' },
  reject: { label: 'Reject', tone: 'rose' },
};

export function DecisionBadge({ decision }: { decision: Decision }) {
  const meta = DECISION_META[decision];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function decisionLabel(decision: Decision): string {
  return DECISION_META[decision].label;
}

// ── Progress & confidence ───────────────────────────────────────────────────

export function ProgressBar({
  value,
  tone = 'blue',
  className,
  height = 'h-1.5',
  label,
}: {
  value: number;
  tone?: 'blue' | 'emerald' | 'amber' | 'rose' | 'violet';
  className?: string;
  height?: string;
  label?: string;
}) {
  const colors = {
    blue: 'from-blue-500 to-cyan-400',
    emerald: 'from-emerald-500 to-teal-400',
    amber: 'from-amber-500 to-orange-400',
    rose: 'from-rose-500 to-orange-400',
    violet: 'from-violet-500 to-fuchsia-400',
  };
  return (
    <div className={cn('w-full', className)} aria-label={label} role="progressbar" aria-valuenow={Math.round(value)}>
      <div className={cn('w-full overflow-hidden rounded-full bg-white/[0.07]', height)}>
        <div
          className={cn('h-full rounded-full bg-gradient-to-r transition-all duration-700', colors[tone])}
          style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}

export function ConfidenceMeter({
  value,
  label = 'Confidence',
  size = 'md',
  showLabel = true,
}: {
  value: number;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
}) {
  const percent = Math.round(value * 100);
  const tone = value >= 0.8 ? 'emerald' : value >= 0.6 ? 'amber' : 'rose';
  const text = value >= 0.8 ? 'text-emerald-300' : value >= 0.6 ? 'text-amber-300' : 'text-rose-300';
  return (
    <div className="w-full">
      {showLabel && (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">{label}</span>
          <span className={cn('font-mono text-xs font-semibold', text)}>{percent}%</span>
        </div>
      )}
      <ProgressBar value={percent} tone={tone} height={size === 'lg' ? 'h-2' : size === 'md' ? 'h-1.5' : 'h-1'} />
    </div>
  );
}

export function RadialGauge({
  value,
  label,
  sublabel,
  tone = 'blue',
  size = 132,
}: {
  value: number;
  label: string;
  sublabel?: string;
  tone?: 'blue' | 'emerald' | 'amber' | 'rose' | 'violet';
  size?: number;
}) {
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = Math.PI * radius * 1.5;
  const clamped = Math.max(0, Math.min(100, value));
  const colors = {
    blue: '#60A5FA',
    emerald: '#34D399',
    amber: '#FBBF24',
    rose: '#FB7185',
    violet: '#A78BFA',
  };
  const dash = (clamped / 100) * circumference;
  return (
    <div className="relative inline-flex flex-col items-center" style={{ width: size }}>
      <svg width={size} height={size * 0.76} viewBox={`0 0 ${size} ${size * 0.76}`} className="-mb-2">
        <path
          d={`M ${stroke / 2 + 6} ${size * 0.66} A ${radius - 3} ${radius - 3} 0 0 1 ${size - stroke / 2 - 6} ${size * 0.66}`}
          fill="none"
          stroke="rgba(148,163,184,0.13)"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        <path
          d={`M ${stroke / 2 + 6} ${size * 0.66} A ${radius - 3} ${radius - 3} 0 0 1 ${size - stroke / 2 - 6} ${size * 0.66}`}
          fill="none"
          stroke={colors[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          style={{ filter: `drop-shadow(0 0 7px ${colors[tone]}55)`, transition: 'stroke-dasharray 800ms ease' }}
        />
      </svg>
      <div className="-mt-8 text-center">
        <div className="font-display text-2xl font-semibold tracking-tight text-slate-100">{label}</div>
        {sublabel && <div className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-slate-500">{sublabel}</div>}
      </div>
    </div>
  );
}

// ── Inputs ──────────────────────────────────────────────────────────────────

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('block', className)}>
      {label && (
        <span className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-slate-400">
          {label}
          {required && <span className="text-rose-400">*</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1 block text-[10px] leading-relaxed text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-[10px] text-rose-400">{error}</span>}
    </label>
  );
}

const inputBase =
  'w-full rounded-xl border border-white/10 bg-[#080D1F]/80 px-3 text-[13px] text-slate-200 placeholder:text-slate-600 transition-colors focus:border-blue-400/50 focus:outline-none focus:ring-2 focus:ring-blue-500/15 disabled:opacity-50';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(inputBase, 'h-10', className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(inputBase, 'min-h-[92px] py-2.5 leading-relaxed', className)} {...props} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  return (
    <div className="relative">
      <select
        ref={ref}
        className={cn(inputBase, 'h-10 appearance-none pr-9', className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
    </div>
  );
});

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn('relative', className)}>
      <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(inputBase, 'h-9 pl-9 text-xs')}
      />
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      {(label || description) && (
        <div className="min-w-0">
          {label && <div className="text-[13px] font-medium text-slate-200">{label}</div>}
          {description && <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{description}</div>}
        </div>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full border transition-all duration-300 focus-ring',
          checked
            ? 'border-blue-400/40 bg-gradient-to-r from-blue-500 to-violet-500'
            : 'border-white/10 bg-white/[0.08]',
          disabled && 'opacity-40',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-all duration-300',
            checked ? 'left-[21px]' : 'left-0.5',
          )}
        />
      </button>
    </div>
  );
}

// ── Tabs ────────────────────────────────────────────────────────────────────

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: Array<{ value: T; label: string; count?: number; icon?: LucideIcon }>;
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.025] p-1',
        className,
      )}
      role="tablist"
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn(
              'relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium transition-all',
              active ? 'bg-white/[0.09] text-slate-100 shadow-sm' : 'text-slate-500 hover:text-slate-300',
            )}
          >
            {Icon && <Icon size={12} />}
            {tab.label}
            {tab.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 text-[9px]',
                  active ? 'bg-blue-500/20 text-blue-200' : 'bg-white/[0.06] text-slate-500',
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── Modal ───────────────────────────────────────────────────────────────────

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  badge,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  badge?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const widths = {
    sm: 'max-w-md',
    md: 'max-w-2xl',
    lg: 'max-w-4xl',
    xl: 'max-w-5xl',
    '2xl': 'max-w-6xl',
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 bg-[#02040c]/75 backdrop-blur-md"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            role="dialog"
            aria-modal="true"
            className={cn(
              'relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-white/[0.1] bg-[#080D1F]/95 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.95)] backdrop-blur-2xl sm:rounded-2xl',
              widths[size],
            )}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/40 to-transparent" />
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-semibold tracking-tight text-slate-100">{title}</h2>
                  {badge}
                </div>
                {description && <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>}
              </div>
              <button
                onClick={onClose}
                aria-label="Close dialog"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
              >
                <X size={16} />
              </button>
            </div>
            <div className="scrollbar-thin flex-1 overflow-y-auto p-5">{children}</div>
            {footer && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.07] bg-white/[0.015] px-5 py-3.5">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ── Misc ────────────────────────────────────────────────────────────────────

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {Icon && (
        <div className="mb-3 grid h-11 w-11 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-slate-500">
          <Icon size={19} />
        </div>
      )}
      <h3 className="text-sm font-medium text-slate-300">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const sizes = { xs: 'h-6 w-6 text-[9px]', sm: 'h-7 w-7 text-[10px]', md: 'h-9 w-9 text-xs', lg: 'h-11 w-11 text-sm' };
  const gradients = [
    'from-blue-500/80 to-violet-500/80',
    'from-cyan-500/80 to-blue-500/80',
    'from-violet-500/80 to-fuchsia-500/80',
    'from-emerald-500/80 to-cyan-500/80',
    'from-amber-500/80 to-rose-500/80',
  ];
  const idx = name.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % gradients.length;
  return (
    <div
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-gradient-to-br font-semibold text-white ring-1 ring-white/10',
        gradients[idx],
        sizes[size],
        className,
      )}
      title={name}
    >
      {initials(name)}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-white/10 bg-white/[0.06] px-1 font-sans text-[9px] font-medium text-slate-400">
      {children}
    </kbd>
  );
}

export function Tooltip({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-[#0B1126] px-2 py-1 text-[10px] text-slate-300 opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
        {label}
      </span>
    </span>
  );
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          setCopied(false);
        }
      }}
      className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9px] text-slate-500 transition-colors hover:text-slate-300"
      title={`Copy ${label}`}
    >
      {copied ? <Check size={10} className="text-emerald-400" /> : <Clipboard size={10} />}
      {value.length > 18 ? `${value.slice(0, 14)}…` : value}
    </button>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'animate-shimmer rounded-lg bg-[linear-gradient(90deg,rgba(255,255,255,0.03),rgba(255,255,255,0.08),rgba(255,255,255,0.03))] bg-[length:600px_100%]',
        className,
      )}
    />
  );
}

export function InlineStat({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">{label}</div>
      <div className="mt-1 font-display text-lg font-semibold tracking-tight text-slate-100">{value}</div>
      {hint && <div className="mt-0.5 text-[10px] text-slate-500">{hint}</div>}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px w-full bg-white/[0.07]', className)} />;
}
