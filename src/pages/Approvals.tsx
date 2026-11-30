import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileSearch,
  FileText,
  FlaskConical,
  Gavel,
  Lock,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import type { CaseRecord } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { CASE_TYPE_META } from '@/data/policies';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfidenceMeter,
  DecisionBadge,
  EmptyState,
  PanelHeader,
  SearchInput,
  StatusBadge,
  Tabs,
} from '@/components/ui/core';
import { PageHeader, SimulationCallout } from '@/components/common/PageHeader';
import { ApprovalForm, ApprovalQueueCard, DecisionRecord, NoApprovalSelection } from '@/components/recommendation/ApprovalForm';
import { RecommendationSummary } from '@/components/recommendation/RecommendationSummary';
import { computeMetrics, slaStatus } from '@/lib/metrics';
import { cn, formatDate, formatDateTime, maskName, pct, redactPII, relativeTime } from '@/lib/utils';

type Mode = 'pending' | 'completed';
type RiskFilter = 'all' | 'high' | 'conditional' | 'escalate';

export function ApprovalsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const cases = useAppStore((s) => s.cases);
  const privacyMode = useAppStore((s) => s.settings.privacyMode);
  const officer = useAppStore((s) => s.settings.officer);
  const [mode, setMode] = useState<Mode>('pending');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(params.get('case'));

  const metrics = useMemo(() => computeMetrics(cases), [cases]);
  const pending = useMemo(
    () =>
      cases
        .filter((c) => c.status === 'awaiting_review' && c.recommendation)
        .sort((a, b) => (b.recommendation?.riskScore ?? 0) - (a.recommendation?.riskScore ?? 0)),
    [cases],
  );
  const completed = useMemo(
    () =>
      cases
        .filter((c) => c.decision && c.recommendation)
        .sort((a, b) => new Date(b.decision!.timestamp).getTime() - new Date(a.decision!.timestamp).getTime()),
    [cases],
  );

  const baseList = mode === 'pending' ? pending : completed;
  const queue = useMemo(() => {
    const q = query.trim().toLowerCase();
    return baseList.filter((c) => {
      if (riskFilter === 'high' && !(c.recommendation?.riskLevel === 'high' || c.recommendation?.riskLevel === 'critical')) return false;
      if (riskFilter === 'conditional' && c.recommendation?.decision !== 'approve_with_conditions') return false;
      if (riskFilter === 'escalate' && c.recommendation?.decision !== 'escalate') return false;
      if (!q) return true;
      return [c.ref, c.title, c.applicant.name, c.department].join(' ').toLowerCase().includes(q);
    });
  }, [baseList, riskFilter, query]);

  const selected =
    cases.find((c) => c.id === selectedId && c.recommendation) ??
    queue[0] ??
    null;

  useEffect(() => {
    const fromParams = params.get('case');
    if (fromParams && fromParams !== selectedId) setSelectedId(fromParams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const select = (c: CaseRecord) => {
    setSelectedId(c.id);
    setParams({ case: c.id }, { replace: true });
  };

  const onSubmitted = () => {
    const next = pending.find((c) => c.id !== selected?.id);
    if (next) select(next);
    else {
      setSelectedId(null);
      setMode('completed');
    }
  };

  const canDecide = officer.role === 'reviewing_officer' || officer.role === 'supervisor';

  return (
    <div>
      <PageHeader
        eyebrow="Human Approval Studio"
        title="The decision stays with you."
        description="Review the recommendation, trace every claim to its source, then accept, modify or escalate. Your identity, reasoning and timestamp are written to the audit chain."
        meta={
          <>
            <Badge tone="amber" dot>
              {pending.length} awaiting decision
            </Badge>
            <Badge tone={metrics.highRiskOpen ? 'rose' : 'slate'}>{metrics.highRiskOpen} high or critical</Badge>
            <Badge tone={canDecide ? 'emerald' : 'slate'}>
              <UserRound size={10} /> {officer.role.replace(/_/g, ' ')}
            </Badge>
            <span className="text-[10px] text-slate-600">
              {canDecide ? 'Consequential authority enabled' : 'Read-only for decisions — switch role in Governance'}
            </span>
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={FileSearch} onClick={() => navigate('/cases')}>
              Case Studio
            </Button>
            <Button variant="secondary" icon={ShieldCheck} onClick={() => navigate('/governance')}>
              Roles
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <QueueStat label="Pending decisions" value={String(pending.length)} hint="No consequential action taken" tone="amber" />
        <QueueStat label="High / critical risk" value={String(metrics.highRiskOpen)} hint="Prioritise these first" tone="rose" />
        <QueueStat label="AI acceptance" value={pct(metrics.aiAgreementRate)} hint={`${metrics.decided} signed decisions`} tone="emerald" />
        <QueueStat label="Median decision time" value={`${metrics.medianProcessingHours.toFixed(1)}h`} hint="Demo baseline where labelled" tone="violet" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[330px_1fr]">
        {/* Queue */}
        <div className="xl:sticky xl:top-[78px] xl:self-start">
          <Card className="overflow-hidden">
            <div className="border-b border-white/[0.06] p-3">
              <Tabs
                value={mode}
                onChange={(m) => {
                  setMode(m);
                  setRiskFilter('all');
                  const first = m === 'pending' ? pending[0] : completed[0];
                  if (first) {
                    setSelectedId(first.id);
                    setParams({ case: first.id }, { replace: true });
                  }
                }}
                tabs={[
                  { value: 'pending', label: 'Pending', count: pending.length },
                  { value: 'completed', label: 'Signed', count: completed.length },
                ]}
                className="w-full"
              />
              <div className="mt-2.5">
                <SearchInput value={query} onChange={setQuery} placeholder="Search queue…" />
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {(['all', 'high', 'conditional', 'escalate'] as RiskFilter[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setRiskFilter(f)}
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[9px] capitalize transition-colors',
                      riskFilter === f
                        ? 'border-blue-400/30 bg-blue-500/10 text-blue-200'
                        : 'border-white/[0.07] text-slate-500 hover:text-slate-300',
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="scrollbar-thin max-h-[620px] space-y-1.5 overflow-y-auto p-2">
              {queue.map((c) => (
                <ApprovalQueueCard
                  key={c.id}
                  caseRecord={c}
                  selected={selected?.id === c.id}
                  privacyMode={privacyMode}
                  onSelect={() => select(c)}
                />
              ))}
              {queue.length === 0 && (
                <div className="px-3 py-10 text-center">
                  <CheckCircle2 size={18} className="mx-auto text-emerald-400/70" />
                  <p className="mt-2 text-[11px] text-slate-400">
                    {mode === 'pending' ? 'No pending work in this filter.' : 'No signed decisions in this filter.'}
                  </p>
                  <p className="mt-1 text-[9px] text-slate-600">
                    {mode === 'pending' ? 'Run an investigation to create a recommendation.' : 'Signed decisions appear here with their reasoning.'}
                  </p>
                </div>
              )}
            </div>
            <div className="border-t border-white/[0.06] px-3 py-2 text-[9px] text-slate-600">
              {queue.length} case{queue.length === 1 ? '' : 's'} · sorted by risk
            </div>
          </Card>

          {mode === 'pending' && (
            <div className="mt-3">
              <SimulationCallout title="Advisory only" tone="amber" icon={AlertTriangle}>
                The engine produces a recommendation, never an outcome. Signing is the only way a case status changes.
              </SimulationCallout>
            </div>
          )}
        </div>

        {/* Detail */}
        <div className="min-w-0 space-y-4">
          {!selected ? (
            <Card>
              <NoApprovalSelection />
            </Card>
          ) : (
            <>
              <Card className="overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-white/[0.06] p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/cases/${selected.id}`} className="font-mono text-[10px] text-blue-300 hover:text-blue-200">
                        {selected.ref}
                      </Link>
                      <StatusBadge status={selected.status} live />
                      <Badge tone="slate">{CASE_TYPE_META[selected.type]?.label ?? selected.type}</Badge>
                      {selected.recommendation && (
                        <Badge tone={selected.recommendation.riskLevel === 'critical' ? 'rose' : selected.recommendation.riskLevel === 'high' ? 'amber' : 'slate'}>
                          {selected.recommendation.riskLevel} risk
                        </Badge>
                      )}
                    </div>
                    <h2 className="mt-1.5 font-display text-[17px] font-semibold leading-snug text-slate-100">{selected.title}</h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Users size={11} /> {privacyMode ? maskName(selected.applicant.name) : selected.applicant.name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FileText size={11} /> {selected.documents.length} documents
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock3 size={11} /> {slaStatus(selected).label}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Sparkles size={11} /> Generated {selected.recommendation ? formatDateTime(selected.recommendation.generatedAt) : '—'}
                      </span>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" icon={ArrowRight} onClick={() => navigate(`/cases/${selected.id}`)}>
                    Full case
                  </Button>
                </div>

                {selected.recommendation && (
                  <div className="grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Compact label="Recommendation" value={<DecisionBadge decision={selected.recommendation.decision} />} />
                    <Compact
                      label="Confidence"
                      value={<span className="font-mono text-[12px] font-semibold text-slate-100">{pct(selected.recommendation.confidence)}</span>}
                      footer={<ConfidenceMeter value={selected.recommendation.confidence} size="sm" showLabel={false} />}
                    />
                    <Compact
                      label="Citations verified"
                      value={
                        <span className="font-mono text-[12px] font-semibold text-slate-100">
                          {selected.recommendation.verification.citationsVerified}/{selected.recommendation.verification.citationsChecked}
                        </span>
                      }
                      footer={<span className="text-[9px] text-slate-600">{selected.recommendation.verification.documentQuotes} document quotes</span>}
                    />
                    <Compact
                      label="Evidence gaps"
                      value={<span className="font-mono text-[12px] font-semibold text-slate-100">{selected.recommendation.missing.length}</span>}
                      footer={
                        <span className="text-[9px] text-slate-600">
                          {selected.recommendation.missing.filter((m) => m.blocking).length} blocking ·{' '}
                          {selected.recommendation.contradictions.length} conflicts
                        </span>
                      }
                    />
                  </div>
                )}
              </Card>

              {selected.decision ? (
                <DecisionRecord decision={selected.decision} />
              ) : (
                selected.recommendation && (
                  <>
                    <RecommendationSummary rec={selected.recommendation} caseRecord={selected} privacyMode={privacyMode} />

                    <Card className="overflow-hidden">
                      <PanelHeader
                        title="Evidence to consider"
                        subtitle="A sample of the citations behind this recommendation. Open the case file for the full bundle."
                        icon={Quote}
                        action={
                          <Button variant="ghost" size="xs" icon={ChevronRight} onClick={() => navigate(`/cases/${selected.id}`)}>
                            All {selected.recommendation.evidence.length}
                          </Button>
                        }
                      />
                      <div className="grid gap-2 p-4 md:grid-cols-2">
                        {selected.recommendation.evidence.slice(0, 4).map((item) => (
                          <div key={item.id} className="rounded-xl border border-white/[0.06] bg-white/[0.014] p-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-[10px] font-medium text-slate-300">{item.label}</span>
                              <Badge tone={item.verification === 'verified' ? 'emerald' : item.verification === 'declared' ? 'amber' : 'rose'}>
                                {item.verification}
                              </Badge>
                            </div>
                            {item.quote && (
                              <p className="mt-1.5 line-clamp-3 border-l border-white/[0.08] pl-2 font-mono text-[9px] leading-relaxed text-slate-500">
                                “{privacyMode ? redactPII(item.quote) : item.quote}”
                              </p>
                            )}
                            <div className="mt-1.5 flex items-center gap-1.5 text-[8px] text-slate-600">
                              <span className="truncate font-mono">{item.sourceName}</span>
                              <span>·</span>
                              <span className="shrink-0">{item.location}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2.5 text-[9px] text-slate-600">
                        <span className="flex items-center gap-1.5">
                          <FlaskConical size={10} /> {selected.recommendation.disclaimer}
                        </span>
                        <Link to={`/cases/${selected.id}`} className="flex items-center gap-1 text-blue-300 hover:text-blue-200">
                          Inspect full evidence <ArrowRight size={10} />
                        </Link>
                      </div>
                    </Card>

                    <ApprovalForm caseRecord={selected} recommendation={selected.recommendation} onSubmitted={onSubmitted} />
                  </>
                )
              )}

              {!selected.decision && !selected.recommendation && (
                <Card>
                  <EmptyState icon={FileSearch} title="No recommendation attached" description="This case is not ready for approval." />
                </Card>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <Card className="p-4">
                  <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    <BadgeCheck size={12} /> Reviewer checklist
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-[10px] leading-relaxed text-slate-500">
                    {[
                      'Check the recommendation against the cited policy sections.',
                      'Read the original document quotations, not just the summary.',
                      'Resolve or acknowledge contradictions and blocking gaps.',
                      'Record reasoning that a citizen or auditor could follow.',
                    ].map((item) => (
                      <li key={item} className="flex gap-2">
                        <CheckCircle2 size={11} className="mt-0.5 shrink-0 text-emerald-400/60" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </Card>
                <Card className="p-4">
                  <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    <Lock size={12} /> Signing authority
                  </h3>
                  <div className="mt-2 flex items-center gap-2.5">
                    <Avatar name={officer.name} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-medium text-slate-200">{officer.name}</div>
                      <div className="text-[9px] capitalize text-slate-500">{officer.role.replace(/_/g, ' ')} · {officer.id}</div>
                    </div>
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                    {canDecide
                      ? 'You may accept, edit or escalate. Each action writes an immutable audit entry with your identity and reasoning.'
                      : 'Your active role is read-only for consequential decisions. You can still inspect every recommendation and evidence item.'}
                  </p>
                  <Link to="/governance" className="mt-2 inline-flex items-center gap-1 text-[10px] text-blue-300 hover:text-blue-200">
                    Manage demo role <ChevronRight size={11} />
                  </Link>
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function QueueStat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: 'amber' | 'rose' | 'emerald' | 'violet';
}) {
  const toneMap = {
    amber: 'text-amber-300 border-amber-400/20 bg-amber-500/[0.075]',
    rose: 'text-rose-300 border-rose-400/20 bg-rose-500/[0.075]',
    emerald: 'text-emerald-300 border-emerald-400/20 bg-emerald-500/[0.075]',
    violet: 'text-violet-300 border-violet-400/20 bg-violet-500/[0.075]',
  }[tone];
  return (
    <Card className="p-4">
      <div className="text-[9px] font-medium uppercase tracking-[0.14em] text-slate-500">{label}</div>
      <div className="mt-1 font-display text-[22px] font-semibold leading-none tracking-tight text-slate-100">{value}</div>
      <div className="mt-1.5 flex items-center gap-1.5 text-[9px] text-slate-600">
        <span className={cn('h-1 w-1 rounded-full', toneMap.split(' ')[0])} />
        {hint}
      </div>
    </Card>
  );
}

function Compact({ label, value, footer }: { label: string; value: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.018] px-3 py-2">
      <div className="text-[8px] uppercase tracking-[0.12em] text-slate-600">{label}</div>
      <div className="mt-1">{value}</div>
      {footer && <div className="mt-1">{footer}</div>}
    </div>
  );
}
