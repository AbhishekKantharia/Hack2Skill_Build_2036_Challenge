import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  Cpu,
  Database,
  Download,
  FileCheck2,
  FlaskConical,
  Gauge,
  Layers,
  LineChart,
  ShieldAlert,
  Sparkles,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { AGENTS } from '@/data/agents';
import {
  agentPerformance,
  agentStageAverages,
  computeMetrics,
  decisionDistribution,
  evidenceCoverageData,
  processingByType,
  riskChartData,
  runTelemetry,
  weeklyVolume,
  workloadByType,
} from '@/lib/metrics';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PanelHeader,
  ProgressBar,
  Tabs,
} from '@/components/ui/core';
import {
  AgentLatencyBars,
  CoverageChart,
  ProcessingBars,
  RiskDonut,
  Sparkline,
  VolumeArea,
  WorkloadBars,
} from '@/components/ui/charts';
import { PageHeader, SimulationCallout, StatCard, TrustNote } from '@/components/common/PageHeader';
import { AgentGlyph } from '@/components/agents/AgentVisuals';
import { cn, downloadJson, formatHours, formatMs, pct } from '@/lib/utils';

type Scope = 'portfolio' | 'session';
type AgentSource = 'baseline' | 'live';

export function AnalyticsPage() {
  const cases = useAppStore((s) => s.cases);
  const audit = useAppStore((s) => s.audit);
  const runs = useAppStore((s) => s.runs);
  const agentStats = useAppStore((s) => s.agentStats);
  const addToast = useAppStore((s) => s.addToast);
  const [scope, setScope] = useState<Scope>('portfolio');
  const [agentSource, setAgentSource] = useState<AgentSource>('baseline');

  const metrics = useMemo(() => computeMetrics(cases), [cases]);
  const volume = useMemo(() => weeklyVolume(cases, audit), [cases, audit]);
  const risk = useMemo(() => riskChartData(metrics), [metrics]);
  const workload = useMemo(() => workloadByType(cases), [cases]);
  const processing = useMemo(() => processingByType(cases), [cases]);
  const coverage = useMemo(() => evidenceCoverageData(cases), [cases]);
  const decisions = useMemo(() => decisionDistribution(cases), [cases]);
  const telemetry = useMemo(() => runTelemetry(runs), [runs]);
  const stageAverages = useMemo(() => agentStageAverages(runs), [runs]);
  const agentRows = useMemo(
    () => AGENTS.map((a) => agentPerformance(a, agentStats[a.id], agentSource)),
    [agentStats, agentSource],
  );

  const liveScope = scope === 'session';
  const totalDecisions = decisions.reduce((sum, d) => sum + d.value, 0);
  const sessionRuns = runs.length;

  const exportReport = () => {
    downloadJson(`agentgrid-analytics-${new Date().toISOString().slice(0, 10)}.json`, {
      exportedAt: new Date().toISOString(),
      scope,
      metrics,
      risk,
      volume,
      workload,
      processing,
      coverage,
      decisions,
      telemetry,
      agentRows,
    });
    addToast({
      tone: 'success',
      title: 'Analytics export prepared',
      description: 'Metrics, chart series and run telemetry exported as JSON.',
    });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Operational Analytics"
        title="Measure the system, not the story."
        description="Portfolio metrics are computed from the cases in this workspace. Agent throughput and latency baselines are clearly separated demonstration values; session telemetry reflects only runs you actually started."
        meta={
          <>
            <Badge tone="blue">{metrics.total} cases in scope</Badge>
            <Badge tone="violet">
              <FlaskConical size={10} /> Simulation telemetry
            </Badge>
            <span className="text-[10px] text-slate-600">
              {sessionRuns} run{sessionRuns === 1 ? '' : 's'} recorded in this session
            </span>
          </>
        }
        actions={
          <>
            <Tabs
              value={scope}
              onChange={setScope}
              tabs={[
                { value: 'portfolio', label: 'Portfolio' },
                { value: 'session', label: 'This session' },
              ]}
            />
            <Button variant="primary" icon={Download} onClick={exportReport}>
              Export report
            </Button>
          </>
        }
      />

      {liveScope && (
        <div className="mb-4">
          <SimulationCallout title="Session scope" tone="blue" icon={Activity}>
            Session scope foregrounds run telemetry and measured agent statistics. Portfolio case counts remain visible
            because every run belongs to a real case in this workspace; seeded history is never presented as session activity.
          </SimulationCallout>
        </div>
      )}

      <section className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={liveScope ? 'Runs started' : 'Cases registered'}
          value={liveScope ? telemetry.started : metrics.total}
          icon={Layers}
          tone="blue"
          hint={liveScope ? `${telemetry.completed} completed · ${telemetry.interrupted} interrupted` : `${metrics.queued} queued · ${metrics.investigating} investigating`}
          footer={
            <ProgressBar
              value={liveScope ? (telemetry.started ? (telemetry.completed / telemetry.started) * 100 : 0) : metrics.total ? (metrics.decided / metrics.total) * 100 : 0}
              tone="blue"
              height="h-1"
            />
          }
        />
        <StatCard
          label={liveScope ? 'Agent events' : 'Decisions signed'}
          value={liveScope ? telemetry.events : metrics.decided}
          icon={liveScope ? Cpu : CheckCircle2}
          tone="emerald"
          hint={liveScope ? 'Trace events emitted by the local engine' : `${pct(metrics.aiAgreementRate)} agreed with the recommendation`}
          footer={
            <div className="flex items-center justify-between text-[9px] text-slate-600">
              <span>{liveScope ? `${telemetry.accelerated} accelerated` : `${metrics.approved} approve · ${metrics.escalated} escalate`}</span>
              <span>{liveScope ? 'deterministic' : `${metrics.rejected} reject`}</span>
            </div>
          }
        />
        <StatCard
          label="Average confidence"
          value={pct(metrics.avgConfidence)}
          icon={Gauge}
          tone="violet"
          hint="Calibrated from evidence coverage and known gaps"
          footer={<ProgressBar value={metrics.avgConfidence * 100} tone="violet" height="h-1" />}
        />
        <StatCard
          label={liveScope ? 'Mean run duration' : 'Citation coverage'}
          value={liveScope ? (telemetry.avgDurationMs ? formatMs(telemetry.avgDurationMs) : '—') : pct(metrics.evidenceCoverage)}
          icon={liveScope ? Timer : FileCheck2}
          tone="amber"
          hint={liveScope ? 'Measured from start to verifier completion' : `${metrics.documents} documents · ${metrics.parsedDocuments} parsed`}
          footer={
            liveScope ? (
              <span className="text-[9px] text-slate-600">{telemetry.completed} completed run(s) contribute to this mean</span>
            ) : (
              <ProgressBar value={metrics.evidenceCoverage * 100} tone="emerald" height="h-1" />
            )
          }
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden">
            <PanelHeader
              eyebrow="Volume"
              title={liveScope ? 'Session activity' : 'Intake and decisions · 7 days'}
              subtitle={liveScope ? 'Case submissions and decisions recorded in this workspace' : 'Seeded cases carry historic timestamps; user-created cases appear from session start.'}
              icon={BarChart3}
              action={<Badge tone="slate">measured</Badge>}
            />
            <div className="px-2 pb-3 pt-3">
              <VolumeArea data={volume} height={228} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2 text-[9px] text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-400" /> submitted
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-violet-400" /> decided
              </span>
              <span>{volume.reduce((s, v) => s + v.submitted, 0)} intake events</span>
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <PanelHeader title="Evidence coverage" subtitle="Verified citations per recommendation" icon={FileCheck2} action={<Badge tone="emerald">measured</Badge>} />
              <div className="px-2 pb-3 pt-3">
                {coverage.length ? (
                  <CoverageChart data={coverage} height={236} />
                ) : (
                  <EmptyState icon={FileCheck2} title="No recommendations yet" description="Run an investigation to populate coverage." />
                )}
              </div>
            </Card>
            <Card className="overflow-hidden">
              <PanelHeader title="Risk distribution" subtitle="Across all recommendations" icon={ShieldAlert} action={<Badge tone="slate">measured</Badge>} />
              <div className="px-4 pb-2 pt-3">
                <RiskDonut data={risk} centerValue={totalDecisions} centerLabel="recommendations" />
              </div>
              <div className="grid grid-cols-2 gap-2 px-4 pb-4">
                {risk.map((r) => (
                  <div key={r.name} className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.018] px-2.5 py-1.5">
                    <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: r.color }} />
                      {r.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-200">{r.value}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <PanelHeader
              title="Workload by case type"
              subtitle="Open work versus total registered"
              icon={Layers}
              action={<Badge tone="blue">measured</Badge>}
            />
            <div className="px-2 pb-3 pt-3">
              <WorkloadBars data={workload} height={216} />
            </div>
            <div className="grid grid-cols-5 divide-x divide-white/[0.05] border-t border-white/[0.06]">
              {workload.map((w) => (
                <div key={w.type} className="px-2 py-2 text-center">
                  <div className="font-mono text-[11px] font-medium text-slate-200">{w.open}</div>
                  <div className="truncate text-[8px] uppercase tracking-[0.08em] text-slate-600">{w.name}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <PanelHeader
              title="Agent performance"
              subtitle={
                agentSource === 'baseline'
                  ? 'Demonstration baselines shipped with the demo dataset'
                  : 'Measured from runs started in this browser session'
              }
              icon={Cpu}
              action={
                <Tabs
                  value={agentSource}
                  onChange={setAgentSource}
                  tabs={[
                    { value: 'baseline', label: 'Baseline' },
                    { value: 'live', label: 'This session' },
                  ]}
                />
              }
            />
            <div className="px-2 pb-1 pt-3">
              <AgentLatencyBars data={agentRows} height={210} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left">
                <thead>
                  <tr className="border-y border-white/[0.05] text-[8px] uppercase tracking-[0.12em] text-slate-600">
                    <th className="px-4 py-2 font-medium">Agent</th>
                    <th className="px-3 py-2 font-medium">Runs</th>
                    <th className="px-3 py-2 font-medium">Avg latency</th>
                    <th className="px-3 py-2 font-medium">Success</th>
                    <th className="px-3 py-2 font-medium">Citations</th>
                    <th className="px-4 py-2 font-medium text-right">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {agentRows.map((row) => (
                    <tr key={row.id} className="text-[10px]">
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-2">
                          <AgentGlyph id={row.id} size="xs" />
                          <span className="text-slate-300">{row.name}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-400">{row.runs}</td>
                      <td className="px-3 py-2 font-mono text-slate-400">{row.latency ? `${Math.round(row.latency)} ms` : '—'}</td>
                      <td className="px-3 py-2">
                        <span className={cn('font-mono', row.success >= 98 ? 'text-emerald-300' : row.success > 0 ? 'text-amber-300' : 'text-slate-500')}>
                          {row.runs ? `${row.success.toFixed(1)}%` : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-400">{row.citations}</td>
                      <td className="px-4 py-2 text-right">
                        <Badge tone={row.source === 'live' ? 'emerald' : 'slate'}>{row.source === 'live' ? 'measured' : 'demo baseline'}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {agentSource === 'baseline' && (
              <div className="border-t border-white/[0.06] px-4 py-2.5">
                <TrustNote>
                  Baseline values are fixed demonstration data used for interface design. Switching to “This session” shows only
                  runs actually executed here.
                </TrustNote>
              </div>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden">
            <PanelHeader title="Decision mix" subtitle="What the engine recommends" icon={TrendingUp} action={<Badge tone="violet">measured</Badge>} />
            <div className="space-y-2.5 p-4">
              {decisions.map((d) => {
                const total = Math.max(1, totalDecisions);
                return (
                  <div key={d.key}>
                    <div className="mb-1 flex items-center justify-between text-[10px]">
                      <span className="flex items-center gap-1.5 text-slate-400">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: d.color }} />
                        {d.name}
                      </span>
                      <span className="font-mono text-slate-300">
                        {d.value} <span className="text-slate-600">· {pct(d.value / total)}</span>
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                      <div className="h-full rounded-full" style={{ width: `${(d.value / total) * 100}%`, background: d.color }} />
                    </div>
                  </div>
                );
              })}
              {totalDecisions === 0 && (
                <p className="py-6 text-center text-[11px] text-slate-500">No recommendations on record.</p>
              )}
            </div>
            <div className="border-t border-white/[0.06] px-4 py-2 text-[9px] text-slate-600">
              Human agreement · {pct(metrics.aiAgreementRate)} across {metrics.decided} signed decision(s)
            </div>
          </Card>

          <Card className="overflow-hidden">
            <PanelHeader
              title="Processing time"
              subtitle="Seeded cases use labelled baselines; new cases use real elapsed time"
              icon={Clock3}
              action={<Badge tone="amber">mixed</Badge>}
            />
            <div className="px-2 pb-3 pt-3">
              {processing.length ? (
                <ProcessingBars data={processing} height={200} />
              ) : (
                <EmptyState icon={Clock3} title="No signed decisions" description="Processing time appears once cases are decided." />
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] p-3">
              <MiniMetric label="Mean" value={`${metrics.avgProcessingHours.toFixed(1)}h`} />
              <MiniMetric label="Median" value={`${metrics.medianProcessingHours.toFixed(1)}h`} />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <PanelHeader
              title="Run telemetry"
              subtitle="Real measurements from this session"
              icon={Activity}
              action={<Badge tone={telemetry.started ? 'emerald' : 'slate'} dot={Boolean(telemetry.started)}>{telemetry.started ? 'live' : 'idle'}</Badge>}
            />
            <div className="grid grid-cols-2 gap-2 p-4">
              <MiniMetric label="Runs started" value={String(telemetry.started)} />
              <MiniMetric label="Completed" value={String(telemetry.completed)} />
              <MiniMetric label="Events emitted" value={String(telemetry.events)} />
              <MiniMetric label="Avg duration" value={telemetry.avgDurationMs ? formatMs(telemetry.avgDurationMs) : '—'} />
            </div>
            <div className="border-t border-white/[0.06] px-4 py-3">
              <div className="mb-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">Stage averages</div>
              <div className="space-y-1.5">
                {AGENTS.map((agent) => (
                  <div key={agent.id} className="flex items-center gap-2">
                    <AgentGlyph id={agent.id} size="xs" />
                    <span className="flex-1 text-[10px] text-slate-400">{agent.shortName}</span>
                    <span className="font-mono text-[9px] text-slate-500">
                      {stageAverages[agent.id] ? formatMs(stageAverages[agent.id]) : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="border-t border-white/[0.06] px-4 py-2.5">
              <Link to="/control-room" className="flex items-center gap-1 text-[10px] text-blue-300 hover:text-blue-200">
                Start a run <ArrowRight size={10} />
              </Link>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2">
              <Database size={13} className="text-slate-400" />
              <span className="text-[11px] font-medium text-slate-300">Measurement provenance</span>
            </div>
            <div className="mt-2.5 space-y-2 text-[10px] leading-relaxed text-slate-500">
              <p className="flex gap-2">
                <Badge tone="emerald">measured</Badge>
                Case counts, decisions, citations, confidence, risk, coverage and session run telemetry are recomputed from
                workspace data on every render.
              </p>
              <p className="flex gap-2">
                <Badge tone="slate">demo baseline</Badge>
                Agent throughput, latency and success rates ship as fixed design baselines until a run produces session
                measurements.
              </p>
            </div>
            <div className="mt-3">
              <ProgressBar value={metrics.evidenceCoverage * 100} tone="emerald" />
            </div>
            <p className="mt-1.5 text-[9px] text-slate-600">
              {pct(metrics.evidenceCoverage)} of all citations checked are verified against the policy corpus.
            </p>
          </Card>

          <div className="flex items-center justify-between text-[9px] text-slate-600">
            <span className="flex items-center gap-1.5">
              <Sparkles size={10} /> deterministic engine · {formatHours(metrics.medianProcessingHours)} median
            </span>
            <Link to="/audit" className="flex items-center gap-1 text-blue-300/80 hover:text-blue-200">
              Provenance <ArrowRight size={10} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.018] px-2.5 py-2">
      <div className="text-[8px] uppercase tracking-[0.12em] text-slate-600">{label}</div>
      <div className="mt-0.5 font-mono text-[12px] font-medium text-slate-200">{value}</div>
    </div>
  );
}
