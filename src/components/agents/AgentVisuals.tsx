import type { AgentId } from '@/types';
import { AGENT_BY_ID } from '@/data/agents';
import { cn } from '@/lib/utils';
import {
  BarChart3,
  BadgeCheck,
  BookOpen,
  Network,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<AgentId, LucideIcon> = {
  planner: Network,
  policy: BookOpen,
  analyst: BarChart3,
  risk: ShieldAlert,
  verifier: BadgeCheck,
};

export const AGENT_ACCENT: Record<AgentId, { color: string; soft: string; border: string; text: string }> = {
  planner: { color: '#60A5FA', soft: 'bg-blue-500/10', border: 'border-blue-400/25', text: 'text-blue-300' },
  policy: { color: '#A78BFA', soft: 'bg-violet-500/10', border: 'border-violet-400/25', text: 'text-violet-300' },
  analyst: { color: '#22D3EE', soft: 'bg-cyan-500/10', border: 'border-cyan-400/25', text: 'text-cyan-300' },
  risk: { color: '#FBBF24', soft: 'bg-amber-500/10', border: 'border-amber-400/25', text: 'text-amber-300' },
  verifier: { color: '#34D399', soft: 'bg-emerald-500/10', border: 'border-emerald-400/25', text: 'text-emerald-300' },
};

export function AgentGlyph({
  id,
  size = 'md',
  state = 'idle',
  className,
}: {
  id: AgentId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  state?: 'idle' | 'active' | 'done' | 'blocked';
  className?: string;
}) {
  const Icon = ICONS[id];
  const accent = AGENT_ACCENT[id];
  const sizes = {
    xs: 'h-6 w-6 rounded-md',
    sm: 'h-8 w-8 rounded-lg',
    md: 'h-10 w-10 rounded-xl',
    lg: 'h-12 w-12 rounded-2xl',
  };
  const iconSizes = { xs: 12, sm: 14, md: 17, lg: 20 };
  return (
    <span
      className={cn(
        'relative grid shrink-0 place-items-center border',
        sizes[size],
        accent.soft,
        accent.border,
        accent.text,
        state === 'active' && 'shadow-[0_0_0_1px_rgba(96,165,250,0.25),0_0_24px_-4px_rgba(96,165,250,0.5)]',
        className,
      )}
      style={{ color: accent.color }}
      aria-hidden="true"
    >
      <Icon size={iconSizes[size]} />
      {state === 'active' && (
        <span
          className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full ring-2 ring-[#080D1F]"
          style={{ background: accent.color }}
        />
      )}
      {state === 'done' && (
        <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-[8px] font-bold text-[#04120c] ring-2 ring-[#080D1F]">
          ✓
        </span>
      )}
    </span>
  );
}

export function AgentName({ id, className }: { id: AgentId; className?: string }) {
  return <span className={className}>{AGENT_BY_ID[id].shortName}</span>;
}

export function AgentPipeline({
  activeStage,
  completed = [],
  compact = false,
  className,
}: {
  activeStage?: AgentId | null;
  completed?: AgentId[];
  compact?: boolean;
  className?: string;
}) {
  const order: AgentId[] = ['planner', 'policy', 'analyst', 'risk', 'verifier'];
  return (
    <div className={cn('flex min-w-0 items-center', compact ? 'gap-1' : 'gap-1.5 overflow-x-auto pb-1', className)}>
      {order.map((id, index) => {
        const active = activeStage === id;
        const done = completed.includes(id);
        const agent = AGENT_BY_ID[id];
        return (
          <div key={id} className="flex min-w-0 items-center">
            <div
              className={cn(
                'flex items-center gap-2 rounded-xl border px-2 py-1.5 transition-colors',
                active
                  ? 'border-blue-400/30 bg-blue-500/10'
                  : done
                    ? 'border-emerald-400/15 bg-emerald-500/[0.045]'
                    : 'border-white/[0.06] bg-white/[0.018]',
              )}
            >
              <AgentGlyph id={id} size={compact ? 'xs' : 'sm'} state={active ? 'active' : done ? 'done' : 'idle'} />
              <div className={cn('min-w-0', compact ? 'hidden sm:block' : 'block')}>
                <div
                  className={cn(
                    'truncate text-[10px] font-medium leading-tight',
                    active ? 'text-slate-100' : done ? 'text-slate-300' : 'text-slate-500',
                  )}
                >
                  {agent.shortName}
                </div>
                <div className="truncate text-[8px] uppercase tracking-[0.1em] text-slate-600">
                  {active ? 'working' : done ? 'complete' : 'standby'}
                </div>
              </div>
            </div>
            {index < order.length - 1 && (
              <div className={cn('mx-0.5 h-px w-3 shrink-0', compact ? 'bg-white/10' : 'bg-gradient-to-r from-white/20 to-white/5')} />
            )}
          </div>
        );
      })}
    </div>
  );
}
