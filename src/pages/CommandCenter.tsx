import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  Cpu,
  FileCheck2,
  FlaskConical,
  Gauge,
  Gavel,
  Layers,
  Network,
  PlayCircle,
  ShieldAlert,
  Sparkles,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import {
  Avatar,
  Badge,
  Button,
  ConfidenceMeter,
  DecisionBadge,
  EmptyState,
  PanelHeader,
  ProgressBar,
  RiskBadge,
  StatusBadge,
} from '@/components/ui/core';
import { RiskDonut, Sparkline, VolumeArea } from '@/components/ui/charts';
import { PageHeader, SimulationCallout, StatCard } from '@/components/common/PageHeader';
import { CaseCard } from '@/components/cases/CaseCard';
import { AgentGlyph } from '@/components/agents/AgentVisuals';
import { NewCaseLauncher } from '@/components/cases/NewCaseModal';
import { AGENTS } from '@/data/agents';
import { computeMetrics, decisionDistribution, riskChartData, slaStatus, weeklyVolume } from '@/lib/metrics';
import { cn, formatDateTime, formatHours, pct, relativeTime } from '@/lib/utils';

const ACTOR_ICON = {
  agent: Sparkles,
  human: Gavel,
  system: Cpu,
};

export function CommandCenter() {
  const navigate = useNavigate();
  const cases = useAppStore((s) => s.cases);
  const audit = useAppStore((s) => s.audit);
  const runs = useAppStore((s) => s.runs);
  const privacyMode = useAppStore((s) => s.settings.privacyMode);
  const officer = useAppStore((s) => s.settings.officer);

  const metrics = useMemo(() => computeMetrics(cases), [cases]);
  const risk = useMemo(() => riskChartData(metrics), [metrics]);
  const volume = useMemo(() => weeklyVolume(cases, audit), [cases, audit]);
  const decisions = useMemo(() => decisionDistribution(cases), [cases]);

  const queue = useMemo(
    () =>
      cases
        .filter((c) => c.status === 'awaiting_review' && c.recommendation)
        .sort((a, b) => (b.recommendation?.riskScore ?? 0) - (a.recommendation?.riskScore ?? 0)),
    [cases],
  );
  const investigating = cases.filter((c) => c.status === 'investigating');
  const queued = cases.filter((c) => c.status === 'queued' || c.status === 'intake');
  const slaWatch = useMemo(
    () =>
      cases
        .filter((c) => ['queued', 'investigating', 'awaiting_review'].includes(c.status))
        .map((c) => ({ c, sla: slaStatus(c) }))
        .sort((a, b) => a.sla.hours - b.sla.hours)
        .slice(0, 4),
    [cases],
  );
  const recent = [...audit].slice(-7).reverse();
  const activeRun = runs.find((r) => r.status === 'running');
  const trend = volume.map((v) => v.agentRuns);
  const avgRun = metrics.avgConfidence;

  return (
    <div>
      <PageHeader
        eyebrow="Command Center"
        title={`Good ${greeting()}, ${officer.name.split(' ')[0]}.`}
        description="A live operational picture of the decision pipeline: what agents are investigating, what is waiting on a human, and which cases carry the most risk."
        meta={
          <>
            <Badge tone="violet">
              <FlaskConical size={10} /> Simulation mode · deterministic engine
            </Badge>
            <span className="text-[10px] text-slate-600">
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
            </span>
            <span className="h-3 w-px bg-white/10" />
            <span className="text-[10px] text-slate-600">Role · {officer.role.replace(/_/g, ' ')}</span>
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={Network} onClick={() => navigate('/control-room')}>
              Control Room
            </Button>
            <NewCaseLauncher />
          </>
        }
      />

      {/* Hero */}
      <section className="relative mb-5 overflow-hidden rounded-2xl border border-white/[0.09] bg-gradient-to-br from-blue-500/[0.1] via-[#0A1024]/80 to-violet-500/[0.08] p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-blue-500/10 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1.45fr_1fr] lg:items-center">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-300/80">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-blue-400" />
              </span>
              Evidence-first decision intelligence
            </div>
            <h2 className="mt-3 max-w-xl font-display text-[28px] font-semibold leading-[1.15] tracking-tight text-white sm:text-[34px]">
              AI does the investigation.{' '}
              <span className="gradient-text">Humans own the decision.</span>
            </h2>
            <p className="mt-2.5 max-w-xl text-[12px] leading-relaxed text-slate-400">
              Five specialist agents decompose the case, retrieve policy, cross-check records and verify every claim. The
              recommendation is advice — nothing is actioned until an accountable officer signs it.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                icon={activeRun ? Activity : PlayCircle}
                onClick={() => navigate(activeRun ? `/control-room?case=${activeRun.caseId}` : '/control-room')}
              >
                {activeRun ? 'Watch live investigation' : 'Start an investigation'}
              </Button>
              <Button variant="secondary" icon={Gavel} onClick={() => navigate('/approvals')}>
                {metrics.pending} awaiting decision
              </Button>
              <span className="flex items-center gap-1.5 text-[10px] text-slate-500">
                <CheckCircle2 size={12} className="text-emerald-400/80" />
                Every recommendation is evidence-linked
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <HeroMetric label="Docs parsed" value={`${metrics.parsedDocuments}/${metrics.documents}`} hint="text layer only" />
            <HeroMetric label="Citation coverage" value={pct(metrics.evidenceCoverage)} hint="verified / checked" />
            <HeroMetric label="Agent events" value={String(volume.reduce((s, v) => s + v.agentRuns, 0))} hint="last 7 days" />
          </div>
        </div>
      </section>

      {/* KPI row */}
      <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open caseload"
          value={metrics.total - metrics.decided}
          icon={Layers}
          tone="blue"
          hint={`${queued.length} queued · ${investigating.length} investigating`}
          footer={
            <div className="flex items-center justify-between text-[9px] text-slate-600">
              <span>{metrics.total} total registered</span>
              <span className="text-slate-500">{pct(metrics.total ? metrics.decided / metrics.total : 0)} decided</span>
            </div>
          }
        />
        <StatCard
          label="Awaiting human decision"
          value={metrics.pending}
          icon={Gavel}
          tone="amber"
          hint="AI finished; no action taken"
          footer={
            <div className="flex items-center justify-between text-[9px]">
              <span className="text-amber-300/80">{metrics.highRiskOpen} high or critical risk</span>
              <Link to="/approvals" className="text-blue-300 hover:text-blue-200">
                Open queue →
              </Link>
            </div>
          }
        />
        <StatCard
          label="Average confidence"
          value={pct(avgRun)}
          icon={Gauge}
          tone="violet"
          hint="Calibrated from coverage and gaps"
          footer={<ConfidenceMeter value={avgRun} size="sm" showLabel={false} />}
        />
        <StatCard
          label="Evidence coverage"
          value={pct(metrics.evidenceCoverage)}
          icon={FileCheck2}
          tone="emerald"
          hint={`${metrics.contradictions} contradictions · ${metrics.missingBlocking} blocking gaps`}
          footer={<ProgressBar value={metrics.evidenceCoverage * 100} tone="emerald" height="h-1" />}
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="min-w-0 space-y-5">
          {/* Decision queue */}
          <section className="glass overflow-hidden">
            <PanelHeader
              eyebrow="Human accountability"
              title="Decision queue"
              subtitle="Ranked by risk. Each case already carries a complete, inspectable evidence bundle."
              icon={Gavel}
              action={
                <Link to="/approvals" className="flex items-center gap-1 text-[11px] text-blue-300 hover:text-blue-200">
                  Full queue <ArrowRight size={12} />
                </Link>
              }
            />
            <div className="p-4">
              {queue.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No recommendations waiting"
                  description="Create a case or run an investigation from the Control Room. Completed recommendations appear here for human sign-off."
                />
              ) : (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {queue.slice(0, 4).map((c) => (
                    <CaseCard key={c.id} caseRecord={c} privacyMode={privacyMode} />
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Live + volume */}
          <section className="grid gap-3 lg:grid-cols-[1.1fr_1fr]">
            <div className="glass overflow-hidden">
              <PanelHeader
                title={activeRun ? 'Live investigation' : 'Agent activity'}
                subtitle={activeRun ? `${activeRun.caseRef} · trace streaming` : 'Runs recorded in this session'}
                icon={Activity}
              />
              <div className="p-4">
                {activeRun ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-slate-400">{activeRun.caseRef}</span>
                      <Badge tone="blue" dot>
                        {activeRun.stage ?? 'finishing'}
                      </Badge>
                    </div>
                    <div className="space-y-1.5">
                      {(['planner', 'policy', 'analyst', 'risk', 'verifier'] as const).map((id) => {
                        const done = activeRun.completedStages.includes(id);
                        const active = activeRun.stage === id;
                        return (
                          <div key={id} className="flex items-center gap-2">
                            <AgentGlyph id={id} size="xs" state={active ? 'active' : done ? 'done' : 'idle'} />
                            <span className={cn('flex-1 text-[10px]', done ? 'text-slate-300' : active ? 'text-blue-200' : 'text-slate-600')}>
                              {AGENTS.find((a) => a.id === id)?.shortName}
                            </span>
                            <span className="font-mono text-[9px] text-slate-600">
                              {activeRun.trace.filter((t) => t.agent === id).length} events
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <Button
                      variant="subtle"
                      size="sm"
                      className="w-full"
                      icon={ArrowUpRight}
                      onClick={() => navigate(`/control-room?case=${activeRun.caseId}`)}
                    >
                      Open live trace
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {AGENTS.map((agent) => (
                      <div key={agent.id} className="flex items-center gap-2.5">
                        <AgentGlyph id={agent.id} size="xs" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[10px] font-medium text-slate-300">{agent.shortName}</div>
                          <div className="truncate text-[8px] text-slate-600">{agent.role}</div>
                        </div>
                        <span className="font-mono text-[9px] text-slate-600">{agent.baseline.successRate}%</span>
                      </div>
                    ))}
                    <div className="pt-1">
                      <Sparkline values={trend.length ? trend : [1, 3, 2, 5, 4, 7, 6]} color="#A78BFA" height={30} />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="glass overflow-hidden">
              <PanelHeader title="Volume · 7 days" subtitle="Case intake, decisions and agent events" icon={BarChart3} />
              <div className="px-2 pb-2 pt-3">
                <VolumeArea data={volume} height={176} />
              </div>
              <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-2 text-[9px] text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-400" /> submitted
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-400" /> decided
                </span>
                <span>{decisions.reduce((s, d) => s + d.value, 0)} recommendations</span>
              </div>
            </div>
          </section>

          {/* Recent activity */}
          <section className="glass overflow-hidden">
            <PanelHeader
              eyebrow="Provenance"
              title="Recent audit activity"
              subtitle="Hash-chained entries. Agent activity and human decisions are recorded the same way."
              icon={BookOpenCheck}
              action={
                <Link to="/audit" className="flex items-center gap-1 text-[11px] text-blue-300 hover:text-blue-200">
                  Audit trail <ArrowRight size={12} />
                </Link>
              }
            />
            <div className="divide-y divide-white/[0.05] px-2 py-2">
              {recent.map((entry) => {
                const Icon = ACTOR_ICON[entry.actorType];
                return (
                  <div key={entry.id} className="flex items-start gap-3 px-2 py-2.5">
                    <span
                      className={cn(
                        'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border',
                        entry.actorType === 'human'
                          ? 'border-amber-400/20 bg-amber-500/10 text-amber-300'
                          : entry.actorType === 'agent'
                            ? 'border-violet-400/20 bg-violet-500/10 text-violet-300'
                            : 'border-white/10 bg-white/[0.03] text-slate-500',
                      )}
                    >
                      <Icon size={12} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-[11px] font-medium text-slate-200">{entry.action}</span>
                        {entry.caseRef && <span className="font-mono text-[9px] text-slate-500">{entry.caseRef}</span>}
                        <Badge tone={entry.actorType === 'human' ? 'amber' : entry.actorType === 'agent' ? 'violet' : 'slate'}>
                          {entry.actorType}
                        </Badge>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-500">{entry.detail}</p>
                    </div>
                    <span className="shrink-0 text-[9px] text-slate-600">{relativeTime(entry.ts)}</span>
                  </div>
                );
              })}
              {recent.length === 0 && <div className="px-4 py-10 text-center text-[11px] text-slate-500">No audit entries yet.</div>}
            </div>
          </section>
        </div>

        {/* Right rail */}
        <div className="min-w-0 space-y-5">
          <section className="glass overflow-hidden">
            <PanelHeader title="Risk distribution" subtitle="All recommendations on record" icon={ShieldAlert} />
            <div className="px-4 pb-2 pt-3">
              <RiskDonut
                data={risk}
                centerValue={risk.reduce((s, r) => s + r.value, 0)}
                centerLabel="recommendations"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 px-4 pb-4">
              {risk.map((r) => (
                <div key={r.name} className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.018] px-2.5 py-1.5">
                  <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: r.color }} />
                    {r.name}
                  </span>
                  <span className="font-mono text-[10px] font-medium text-slate-200">{r.value}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="glass overflow-hidden">
            <PanelHeader title="SLA watchlist" subtitle="Nearest deadlines across open work" icon={Timer} />
            <div className="space-y-1.5 p-3">
              {slaWatch.map(({ c, sla }) => (
                <Link
                  key={c.id}
                  to={c.status === 'awaiting_review' ? `/approvals?case=${c.id}` : `/cases/${c.id}`}
                  className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.018] px-2.5 py-2 transition-colors hover:bg-white/[0.04]"
                >
                  <Clock3
                    size={13}
                    className={cn(
                      sla.tone === 'breach' ? 'text-rose-300' : sla.tone === 'warn' ? 'text-amber-300' : 'text-slate-500',
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[9px] text-slate-500">{c.ref}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-300">{c.title}</div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 font-mono text-[9px]',
                      sla.tone === 'breach' ? 'text-rose-300' : sla.tone === 'warn' ? 'text-amber-300' : 'text-slate-500',
                    )}
                  >
                    {sla.hours < 0 ? `${formatHours(Math.abs(sla.hours))} over` : formatHours(sla.hours)}
                  </span>
                </Link>
              ))}
              {slaWatch.length === 0 && <div className="px-3 py-8 text-center text-[11px] text-slate-500">No open work.</div>}
            </div>
          </section>

          <section className="glass overflow-hidden">
            <PanelHeader title="Decision mix" subtitle="What the engine recommends" icon={TrendingUp} />
            <div className="space-y-2 p-4">
              {decisions.map((d) => {
                const total = Math.max(1, decisions.reduce((s, x) => s + x.value, 0));
                return (
                  <div key={d.key}>
                    <div className="mb-1 flex items-center justify-between text-[10px]">
                      <span className="flex items-center gap-1.5 text-slate-400">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: d.color }} />
                        {d.name}
                      </span>
                      <span className="font-mono text-slate-300">{d.value}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${(d.value / total) * 100}%`, background: d.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="glass p-4">
            <div className="flex items-center gap-2">
              <Avatar name={officer.name} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-medium text-slate-200">{officer.name}</div>
                <div className="truncate text-[9px] text-slate-500">
                  {officer.title} · {officer.department}
                </div>
              </div>
              <Badge tone="emerald" dot>
                verified
              </Badge>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                <div className="text-[8px] uppercase tracking-[0.12em] text-slate-600">AI agreement</div>
                <div className="mt-0.5 font-display text-base font-semibold text-slate-100">{pct(metrics.aiAgreementRate)}</div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                <div className="text-[8px] uppercase tracking-[0.12em] text-slate-600">Median decision</div>
                <div className="mt-0.5 font-display text-base font-semibold text-slate-100">
                  {formatHours(metrics.medianProcessingHours)}
                </div>
              </div>
            </div>
            <div className="mt-3">
              <SimulationCallout title="What is real here">
                Case data, extracted fields, rule checks, citations and the audit hash chain are computed in this browser.
                Baseline throughput stats are labelled demonstration values, not production measurements.
              </SimulationCallout>
            </div>
          </section>

          <div className="flex items-center justify-between text-[9px] text-slate-600">
            <span>Last refresh {formatDateTime(new Date().toISOString())}</span>
            <Link to="/analytics" className="flex items-center gap-1 text-blue-300/80 hover:text-blue-200">
              Analytics <ArrowRight size={10} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function HeroMetric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#070C1B]/55 px-3 py-2.5 backdrop-blur">
      <div className="text-[8px] font-medium uppercase tracking-[0.14em] text-slate-500">{label}</div>
      <div className="mt-1 font-display text-lg font-semibold tracking-tight text-slate-100">{value}</div>
      <div className="mt-0.5 text-[8px] text-slate-600">{hint}</div>
    </div>
  );
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}
