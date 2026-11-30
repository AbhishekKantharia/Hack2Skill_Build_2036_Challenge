import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock3,
  Cpu,
  Download,
  FileText,
  Fingerprint,
  Filter,
  Gavel,
  Link2,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import type { AuditCategory, AuditEntry } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { verifyAuditChain } from '@/lib/audit';
import {
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  PanelHeader,
  SearchInput,
  Select,
  Tabs,
} from '@/components/ui/core';
import { PageHeader, SimulationCallout, TrustNote } from '@/components/common/PageHeader';
import { cn, downloadJson, formatDateTime, formatTime, relativeTime } from '@/lib/utils';

type ActorFilter = 'all' | AuditEntry['actorType'];

const CATEGORY_TONE: Record<AuditCategory, 'blue' | 'violet' | 'emerald' | 'amber' | 'rose' | 'slate' | 'cyan'> = {
  case: 'blue',
  agent: 'violet',
  retrieval: 'cyan',
  recommendation: 'emerald',
  human: 'amber',
  privacy: 'rose',
  feedback: 'violet',
  system: 'slate',
};

const ACTOR_ICON = {
  agent: Sparkles,
  human: Gavel,
  system: Cpu,
} as const;

const ACTOR_STYLE = {
  agent: 'border-violet-400/20 bg-violet-500/10 text-violet-300',
  human: 'border-amber-400/20 bg-amber-500/10 text-amber-300',
  system: 'border-white/10 bg-white/[0.03] text-slate-500',
} as const;

const CATEGORY_LABEL: Record<AuditCategory, string> = {
  case: 'Case',
  agent: 'Agent',
  retrieval: 'Retrieval',
  recommendation: 'Recommendation',
  human: 'Human decision',
  privacy: 'Privacy',
  feedback: 'Feedback',
  system: 'System',
};

export function AuditPage() {
  const audit = useAppStore((s) => s.audit);
  const addToast = useAppStore((s) => s.addToast);
  const [actor, setActor] = useState<ActorFilter>('all');
  const [category, setCategory] = useState<AuditCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const chain = useMemo(() => verifyAuditChain(audit), [audit]);
  const sorted = useMemo(() => [...audit].sort((a, b) => b.seq - a.seq), [audit]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted.filter((entry) => {
      if (actor !== 'all' && entry.actorType !== actor) return false;
      if (category !== 'all' && entry.category !== category) return false;
      if (!q) return true;
      return [entry.action, entry.detail, entry.actorName, entry.caseRef ?? '', String(entry.seq), entry.hash]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [sorted, actor, category, query]);

  const counts = useMemo(
    () => ({
      human: audit.filter((a) => a.actorType === 'human').length,
      agent: audit.filter((a) => a.actorType === 'agent').length,
      system: audit.filter((a) => a.actorType === 'system').length,
      decisions: audit.filter((a) => a.category === 'human').length,
    }),
    [audit],
  );

  const verify = () => {
    setVerifying(true);
    // Verification is a real recomputation; give the UI a beat so the result is legible.
    window.setTimeout(() => {
      const result = verifyAuditChain(useAppStore.getState().audit);
      setVerifying(false);
      addToast({
        tone: result.valid ? 'success' : 'error',
        title: result.valid ? 'Audit chain verified' : 'Audit chain broken',
        description: result.message,
      });
    }, 420);
  };

  const exportTrail = () => {
    downloadJson(`agentgrid-audit-${new Date().toISOString().slice(0, 10)}.json`, {
      exportedAt: new Date().toISOString(),
      chain,
      entries: sorted,
    });
    addToast({
      tone: 'success',
      title: 'Audit export prepared',
      description: `${audit.length} entries exported with hash chain metadata.`,
    });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Audit Trail"
        title="Every action, chained to the last."
        description="Agent activity, policy retrieval, human decisions and privacy events are recorded in one continuous hash chain. A single altered character breaks the chain and is reported here."
        meta={
          <>
            {chain.valid ? (
              <Badge tone="emerald" dot>
                <ShieldCheck size={10} /> Chain valid · {chain.checked} entries
              </Badge>
            ) : (
              <Badge tone="rose" dot>
                <ShieldAlert size={10} /> Chain broken at #{chain.brokenAtSeq}
              </Badge>
            )}
            <Badge tone="slate">
              <Fingerprint size={10} /> SHA-style linkage
            </Badge>
            <span className="text-[10px] text-slate-600">
              {counts.human} human · {counts.agent} agent · {counts.system} system
            </span>
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={exportTrail}>
              Export JSON
            </Button>
            <Button variant="primary" icon={ShieldCheck} loading={verifying} onClick={verify}>
              Verify chain
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AuditStat
          label="Entries in chain"
          value={String(audit.length)}
          hint={`Genesis → #${audit.length - 1}`}
          tone="blue"
          icon={Link2}
        />
        <AuditStat
          label="Human signatures"
          value={String(counts.decisions)}
          hint="Identity + reasoning captured"
          tone="amber"
          icon={Gavel}
        />
        <AuditStat
          label="Agent & retrieval events"
          value={String(counts.agent)}
          hint="Computed by the local engine"
          tone="violet"
          icon={Sparkles}
        />
        <AuditStat
          label="Chain status"
          value={chain.valid ? 'Verified' : 'Broken'}
          hint={chain.valid ? 'No mutation detected' : `Entry #${chain.brokenAtSeq} fails the check`}
          tone={chain.valid ? 'emerald' : 'rose'}
          icon={chain.valid ? ShieldCheck : ShieldAlert}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="border-b border-white/[0.06] p-3.5">
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <Tabs
                  value={actor}
                  onChange={setActor}
                  tabs={[
                    { value: 'all', label: 'All actors', count: audit.length },
                    { value: 'human', label: 'Human', count: counts.human },
                    { value: 'agent', label: 'Agent', count: counts.agent },
                    { value: 'system', label: 'System', count: counts.system },
                  ]}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <SearchInput value={query} onChange={setQuery} placeholder="Search action, case, hash…" className="w-full sm:w-[220px]" />
                  <Select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AuditCategory | 'all')}
                    className="h-9 w-[150px] text-[11px]"
                  >
                    <option value="all">All categories</option>
                    {(Object.keys(CATEGORY_LABEL) as AuditCategory[]).map((key) => (
                      <option key={key} value={key}>
                        {CATEGORY_LABEL[key]}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between text-[9px] text-slate-600">
                <span className="flex items-center gap-1.5">
                  <Filter size={10} /> {filtered.length} of {audit.length} entries
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock3 size={10} /> newest first
                </span>
              </div>
            </div>

            <div className="scrollbar-thin max-h-[720px] divide-y divide-white/[0.045] overflow-y-auto">
              {filtered.map((entry) => (
                <AuditRow
                  key={entry.id}
                  entry={entry}
                  open={expanded === entry.id}
                  onToggle={() => setExpanded(expanded === entry.id ? null : entry.id)}
                />
              ))}
              {filtered.length === 0 && (
                <EmptyState
                  icon={Search}
                  title="No entries match"
                  description="Broaden the actor, category or search filter. The chain itself is unaffected."
                />
              )}
            </div>
          </Card>

          <SimulationCallout title="How the chain works">
            Each entry commits to its sequence number, timestamp, action and detail together with the previous entry's hash.
            Verification recomputes every digest in order. This demonstrates tamper-evidence in the browser; production
            deployments persist the same linkage in PostgreSQL and ship entries to an append-only store.
          </SimulationCallout>
        </div>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <PanelHeader title="Chain integrity" subtitle="Continuous linkage from genesis" icon={Lock} />
            <div className="p-4">
              <div
                className={cn(
                  'rounded-xl border px-3.5 py-3',
                  chain.valid ? 'border-emerald-400/20 bg-emerald-500/[0.05]' : 'border-rose-400/25 bg-rose-500/[0.06]',
                )}
              >
                <div className="flex items-center gap-2">
                  {chain.valid ? (
                    <CheckCircle2 size={15} className="text-emerald-300" />
                  ) : (
                    <CircleAlert size={15} className="text-rose-300" />
                  )}
                  <span className={cn('text-[11px] font-medium', chain.valid ? 'text-emerald-200' : 'text-rose-200')}>
                    {chain.valid ? 'Hash chain intact' : 'Hash chain integrity failure'}
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{chain.message}</p>
              </div>

              <div className="mt-3 space-y-1">
                {sorted.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="flex items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.012] px-2.5 py-1.5">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-white/[0.08] font-mono text-[8px] text-slate-500">
                      {entry.seq}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[10px] text-slate-400">{entry.action}</span>
                    <span className="shrink-0 font-mono text-[8px] text-slate-600">{entry.hash.slice(0, 8)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between text-[9px] text-slate-600">
                <span>Genesis</span>
                <Link2 size={10} />
                <span>#{Math.max(0, audit.length - 1)} head</span>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <PanelHeader title="Category mix" subtitle="What gets recorded" icon={FileText} />
            <div className="space-y-2 p-4">
              {(Object.keys(CATEGORY_LABEL) as AuditCategory[])
                .map((key) => ({ key, count: audit.filter((a) => a.category === key).length }))
                .filter((x) => x.count > 0)
                .sort((a, b) => b.count - a.count)
                .map(({ key, count }) => {
                  const total = Math.max(1, audit.length);
                  return (
                    <div key={key}>
                      <div className="mb-1 flex items-center justify-between text-[10px]">
                        <span className="text-slate-400">{CATEGORY_LABEL[key]}</span>
                        <span className="font-mono text-slate-500">{count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500"
                          style={{ width: `${(count / total) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <UserRound size={12} /> Accountability model
            </h3>
            <ul className="mt-2 space-y-2 text-[10px] leading-relaxed text-slate-500">
              <li className="flex gap-2">
                <ArrowRight size={11} className="mt-0.5 shrink-0 text-blue-400/70" />
                Agent entries describe deterministic computation. They never imply a live model made a decision.
              </li>
              <li className="flex gap-2">
                <ArrowRight size={11} className="mt-0.5 shrink-0 text-blue-400/70" />
                Human entries bind an officer identity, role, timestamp and verbatim reasoning to the case.
              </li>
              <li className="flex gap-2">
                <ArrowRight size={11} className="mt-0.5 shrink-0 text-blue-400/70" />
                Privacy events are recorded even when redaction is switched off, so configuration changes are visible.
              </li>
            </ul>
            <div className="mt-3">
              <TrustNote>
                Demo entries are generated in this browser. Export the trail to compare the recomputed chain outside the app.
              </TrustNote>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function AuditRow({
  entry,
  open,
  onToggle,
}: {
  entry: AuditEntry;
  open: boolean;
  onToggle: () => void;
}) {
  const Icon = ACTOR_ICON[entry.actorType];
  return (
    <div className="px-3 py-2.5 transition-colors hover:bg-white/[0.018]">
      <button onClick={onToggle} className="flex w-full items-start gap-3 text-left">
        <span className={cn('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border', ACTOR_STYLE[entry.actorType])}>
          <Icon size={12} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[11px] font-medium text-slate-200">{entry.action}</span>
            <Badge tone={CATEGORY_TONE[entry.category]}>{CATEGORY_LABEL[entry.category]}</Badge>
            {entry.caseRef && <span className="font-mono text-[9px] text-slate-500">{entry.caseRef}</span>}
          </div>
          <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-500">{entry.detail}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[8px] text-slate-600">
            <span className="font-mono">#{String(entry.seq).padStart(4, '0')}</span>
            <span>·</span>
            <span>{entry.actorName}</span>
            <span>·</span>
            <span>{relativeTime(entry.ts)}</span>
            <span>·</span>
            <span className="font-mono">{entry.hash.slice(0, 10)}…</span>
          </div>
        </div>
        <ChevronDown size={13} className={cn('mt-1 shrink-0 text-slate-600 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="mt-2.5 space-y-2 rounded-xl border border-white/[0.06] bg-[#070C1B]/55 p-3">
          <p className="text-[10px] leading-relaxed text-slate-400">{entry.detail}</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            <DetailRow label="Timestamp" value={formatDateTime(entry.ts)} mono />
            <DetailRow label="Recorded at" value={formatTime(entry.ts)} mono />
            <DetailRow label="Actor" value={`${entry.actorName} (${entry.actorId})`} />
            <DetailRow label="Actor type" value={entry.actorType} />
            <DetailRow label="Sequence" value={`#${entry.seq}`} mono />
            <DetailRow label="Category" value={CATEGORY_LABEL[entry.category]} />
          </div>
          <div className="space-y-1.5 rounded-lg border border-white/[0.05] bg-black/20 p-2.5">
            <HashRow label="Entry hash" value={entry.hash} />
            <HashRow label="Previous hash" value={entry.prevHash} />
          </div>
          {entry.caseId && (
            <Link
              to={`/cases/${entry.caseId}`}
              className="inline-flex items-center gap-1 text-[10px] text-blue-300 hover:text-blue-200"
            >
              Open linked case <ArrowRight size={10} />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function HashRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[9px] text-slate-600">{label}</span>
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-mono text-[9px] text-slate-400">{value}</span>
        <CopyButton value={value} label={label} />
      </div>
    </div>
  );
}

function DetailRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded border border-white/[0.04] px-2 py-1">
      <span className="text-[9px] text-slate-600">{label}</span>
      <span className={cn('truncate text-[9px] text-slate-400', mono && 'font-mono')}>{value}</span>
    </div>
  );
}

function AuditStat({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  tone: 'blue' | 'violet' | 'amber' | 'emerald' | 'rose';
  icon: typeof ShieldCheck;
}) {
  const styles = {
    blue: 'text-blue-300 border-blue-400/20 bg-blue-500/10',
    violet: 'text-violet-300 border-violet-400/20 bg-violet-500/10',
    amber: 'text-amber-300 border-amber-400/20 bg-amber-500/10',
    emerald: 'text-emerald-300 border-emerald-400/20 bg-emerald-500/10',
    rose: 'text-rose-300 border-rose-400/20 bg-rose-500/10',
  }[tone];
  return (
    <Card className="flex items-start gap-3 p-3.5">
      <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl border', styles)}>
        <Icon size={15} />
      </span>
      <div className="min-w-0">
        <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">{label}</div>
        <div className="mt-0.5 font-display text-lg font-semibold leading-none text-slate-100">{value}</div>
        <div className="mt-1 text-[9px] text-slate-600">{hint}</div>
      </div>
    </Card>
  );
}
