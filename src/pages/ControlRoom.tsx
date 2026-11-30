import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  ClipboardCheck,
  Cpu,
  FastForward,
  FileSearch,
  FileText,
  FlaskConical,
  Gauge,
  Gavel,
  Hand,
  Layers,
  OctagonX,
  Play,
  Search,
  ShieldAlert,
  Sparkles,
  Square,
  Timer,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import type { AgentId, CaseRecord, TraceEvent, TraceEventType } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { AGENTS, AGENT_BY_ID } from '@/data/agents';
import { CASE_TYPE_META } from '@/data/policies';
import {
  Badge,
  Button,
  Card,
  ConfidenceMeter,
  DecisionBadge,
  EmptyState,
  PanelHeader,
  ProgressBar,
  RiskBadge,
  Select,
  StatusBadge,
} from '@/components/ui/core';
import { PageHeader, SimulationCallout, TrustNote } from '@/components/common/PageHeader';
import { AgentGlyph, AgentPipeline, AGENT_ACCENT } from '@/components/agents/AgentVisuals';
import { cn, formatDate, formatMs, formatTime, pct, relativeTime } from '@/lib/utils';
import { slaStatus } from '@/lib/metrics';

const TRACE_META: Record<TraceEventType, { icon: typeof Sparkles; label: string; tone: string }> = {
  thought: { icon: Sparkles, label: 'Reasoning', tone: 'text-slate-400' },
  tool_call: { icon: Wrench, label: 'Tool call', tone: 'text-blue-300' },
  tool_result: { icon: CheckCircle2, label: 'Tool result', tone: 'text-emerald-300' },
  retrieval: { icon: BookOpen, label: 'Retrieval', tone: 'text-violet-300' },
  alert: { icon: AlertTriangle, label: 'Alert', tone: 'text-amber-300' },
  handoff: { icon: ArrowRight, label: 'Handoff', tone: 'text-cyan-300' },
  complete: { icon: ClipboardCheck, label: 'Complete', tone: 'text-emerald-300' },
};

export function ControlRoom() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const cases = useAppStore((s) => s.cases);
  const runs = useAppStore((s) => s.runs);
  const activeRunId = useAppStore((s) => s.activeRunId);
  const startInvestigation = useAppStore((s) => s.startInvestigation);
  const cancelInvestigation = useAppStore((s) => s.cancelInvestigation);
  const accelerateInvestigation = useAppStore((s) => s.accelerateInvestigation);
  const addToast = useAppStore((s) => s.addToast);
  const privacyMode = useAppStore((s) => s.settings.privacyMode);
  const role = useAppStore((s) => s.settings.officer.role);
  const canOperate = role !== 'auditor';

  const actionable = useMemo(
    () =>
      cases.filter((c) => ['queued', 'intake', 'investigating', 'awaiting_review'].includes(c.status)),
    [cases],
  );

  const requestedId = params.get('case');
  const initialId = requestedId ?? actionable[0]?.id ?? cases[0]?.id ?? '';

  const [selectedId, setSelectedId] = useState(initialId);
  useEffect(() => {
    if (requestedId && requestedId !== selectedId) setSelectedId(requestedId);
    // Only react to an explicit external navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedId]);

  const activeRun = runs.find((r) => r.id === activeRunId && r.status === 'running') ?? null;
  const selected =
    cases.find((c) => c.id === selectedId) ??
    (activeRun ? cases.find((c) => c.id === activeRun.caseId) : undefined) ??
    cases[0];

  // If a run is live, follow it.
  useEffect(() => {
    if (activeRun && activeRun.caseId !== selectedId) {
      setSelectedId(activeRun.caseId);
      setParams({ case: activeRun.caseId }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRun?.caseId]);

  const run = selected
    ? runs.find((r) => r.id === (activeRun?.caseId === selected.id ? activeRun?.id : selected.runId)) ?? null
    : null;
  const isRunning = Boolean(run && run.status === 'running');
  const canStart = selected && (selected.status === 'queued' || selected.status === 'intake') && !activeRun && canOperate;
  const trace = run?.trace ?? [];
  const traceEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    traceEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [trace.length, selected?.id]);

  const selectCase = (id: string) => {
    setSelectedId(id);
    setParams({ case: id }, { replace: true });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Multi-Agent Control Room"
        title="Watch the investigation happen."
        description="A transparent run trace: each agent's task, tool calls, retrievals and hand-offs. Numbers come from the same deterministic engine that produces the recommendation."
        meta={
          <>
            <Badge tone={activeRun ? 'blue' : 'slate'} dot={Boolean(activeRun)}>
              {activeRun ? 'Run in progress' : 'Engine idle'}
            </Badge>
            <Badge tone="violet">
              <FlaskConical size={10} /> Deterministic simulation
            </Badge>
            <span className="text-[10px] text-slate-600">One live run at a time · no LLM API invoked</span>
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={Layers} onClick={() => navigate('/cases')}>
              Case Studio
            </Button>
            {isRunning && selected ? (
              <>
                <Button variant="secondary" icon={FastForward} onClick={() => accelerateInvestigation(selected.id)}>
                  Accelerate
                </Button>
                <Button variant="danger" icon={Square} onClick={() => cancelInvestigation(selected.id)}>
                  Cancel run
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                icon={Play}
                disabled={!canStart}
                onClick={() => {
                  if (!selected) return;
                  startInvestigation(selected.id);
                }}
              >
                Run investigation
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="min-w-0 space-y-4">
          {/* Case selector bar */}
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-blue-400/20 bg-blue-500/10 text-blue-300">
                  <FileSearch size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-500">Case under investigation</div>
                  <Select
                    value={selected?.id ?? ''}
                    onChange={(e) => selectCase(e.target.value)}
                    className="mt-1 h-9"
                    disabled={Boolean(activeRun)}
                  >
                    {actionable.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.ref} · {c.title}
                      </option>
                    ))}
                    {selected && !actionable.some((c) => c.id === selected.id) && (
                      <option value={selected.id}>
                        {selected.ref} · {selected.title}
                      </option>
                    )}
                  </Select>
                </div>
              </div>
              {selected && (
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <StatusBadge status={selected.status} live />
                  <Badge tone="slate">{CASE_TYPE_META[selected.type]?.label}</Badge>
                  <Badge tone={selected.priority === 'critical' ? 'rose' : selected.priority === 'high' ? 'amber' : 'slate'}>
                    {selected.priority}
                  </Badge>
                </div>
              )}
            </div>
            {selected && (
              <div className="border-t border-white/[0.06] bg-white/[0.012] px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Hand size={11} /> {privacyMode ? '••••••' : selected.applicant.name}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FileText size={11} /> {selected.documents.length} documents
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen size={11} /> {selected.policyCodes.join(', ')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Timer size={11} /> SLA {formatDate(selected.dueAt)}
                  </span>
                </div>
              </div>
            )}
          </Card>

          {/* Trace */}
          <Card className="overflow-hidden">
            <PanelHeader
              eyebrow="Execution trace"
              title={isRunning ? 'Live agent trace' : run?.status === 'complete' ? 'Completed run trace' : 'Run trace'}
              subtitle={
                run
                  ? `${run.trace.length} events · started ${formatTime(run.startedAt)}${
                      run.durationMs ? ` · ${formatMs(run.durationMs)} elapsed` : ''
                    }${run.accelerated ? ' · accelerated' : ''}`
                  : 'Start a run to stream the deterministic five-agent trace.'
              }
              icon={Activity}
              action={
                run && (
                  <Badge tone={run.status === 'complete' ? 'emerald' : run.status === 'running' ? 'blue' : 'slate'} dot>
                    {run.status}
                  </Badge>
                )
              }
            />

            <div className="px-5 pt-4">
              <AgentPipeline activeStage={run?.stage ?? null} completed={run?.completedStages ?? []} />
            </div>

            <div className="scrollbar-thin mt-4 max-h-[430px] min-h-[260px] overflow-y-auto px-5 pb-5">
              {!run && (
                <div className="flex h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.09] text-center">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-slate-500">
                    <Activity size={18} />
                  </span>
                  <p className="mt-3 text-[12px] font-medium text-slate-300">No trace for this case yet</p>
                  <p className="mt-1 max-w-sm text-[10px] leading-relaxed text-slate-500">
                    {canStart
                      ? 'Run the investigation to watch the planner, policy researcher, analyst, risk assessor and verifier hand off work.'
                      : 'This case already has a recommendation. Open the case workspace to inspect the evidence bundle.'}
                  </p>
                  {canStart ? (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={Play}
                      className="mt-3"
                      onClick={() => selected && startInvestigation(selected.id)}
                    >
                      Run investigation
                    </Button>
                  ) : (
                    selected && (
                      <Button variant="secondary" size="sm" className="mt-3" onClick={() => navigate(`/cases/${selected.id}`)}>
                        Open case workspace
                      </Button>
                    )
                  )}
                </div>
              )}

              {run && trace.length === 0 && (
                <div className="flex h-[240px] flex-col items-center justify-center text-center">
                  <Cpu size={22} className="animate-pulse text-blue-300" />
                  <p className="mt-3 text-[12px] text-slate-300">Planner is preparing the work plan…</p>
                </div>
              )}

              {trace.length > 0 && (
                <div className="relative">
                  <div className="absolute bottom-3 left-[13px] top-2 w-px bg-white/[0.07]" />
                  <div className="space-y-2.5">
                    <AnimatePresence initial={false}>
                      {trace.map((event) => (
                        <TraceRow key={event.id} event={event} />
                      ))}
                    </AnimatePresence>
                  </div>
                  {isRunning && (
                    <div className="relative mt-3 flex items-center gap-2 pl-1">
                      <span className="relative z-10 grid h-[22px] w-[22px] place-items-center rounded-full border border-blue-400/30 bg-blue-500/10">
                        <span className="h-1.5 w-1.5 animate-ping rounded-full bg-blue-400" />
                      </span>
                      <span className="text-[10px] text-blue-300">Agents working…</span>
                    </div>
                  )}
                  <div ref={traceEndRef} />
                </div>
              )}
            </div>

            {run && run.trace.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-white/[0.012] px-5 py-2.5 text-[9px] text-slate-600">
                <span className="flex items-center gap-1.5">
                  <FlaskConical size={10} /> Trace is a presentation of computed analysis, not LLM narration.
                </span>
                <span className="flex items-center gap-3">
                  <span>{run.tasks.filter((t) => t.status === 'done').length}/{run.tasks.length} tasks complete</span>
                  <span className="font-mono">{formatMs(run.trace.length ? (run.durationMs ?? 0) : 0)}</span>
                </span>
              </div>
            )}
          </Card>

          {/* Task board */}
          <Card className="overflow-hidden">
            <PanelHeader title="Work plan" subtitle="Planner-owned tasks and completion state" icon={ClipboardCheck} />
            <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-5">
              {(run?.tasks ?? AGENTS.map((a) => ({ id: a.id, agent: a.id, title: a.role, detail: a.description, status: 'pending' as const }))).map(
                (task) => {
                  const accent = AGENT_ACCENT[task.agent];
                  return (
                    <div
                      key={task.id}
                      className={cn(
                        'rounded-xl border p-3 transition-colors',
                        task.status === 'done'
                          ? 'border-emerald-400/15 bg-emerald-500/[0.04]'
                          : task.status === 'active'
                            ? 'border-blue-400/25 bg-blue-500/[0.07]'
                            : 'border-white/[0.06] bg-white/[0.015]',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <AgentGlyph
                          id={task.agent}
                          size="xs"
                          state={task.status === 'active' ? 'active' : task.status === 'done' ? 'done' : 'idle'}
                        />
                        {task.status === 'done' ? (
                          <CheckCircle2 size={12} className="text-emerald-400" />
                        ) : task.status === 'active' ? (
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-400" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-600" />
                        )}
                      </div>
                      <div className="mt-2 text-[10px] font-medium leading-snug text-slate-200">{task.title}</div>
                      <div className="mt-1 line-clamp-2 text-[8px] leading-relaxed text-slate-600">{task.detail}</div>
                      <div className="mt-2 text-[8px] uppercase tracking-[0.1em]" style={{ color: accent.color }}>
                        {task.agent}
                      </div>
                    </div>
                  );
                },
              )}
            </div>
          </Card>
        </div>

        {/* Right rail */}
        <div className="min-w-0 space-y-4">
          {selected?.recommendation && !isRunning && (
            <Card className="overflow-hidden border-emerald-400/15">
              <div className="border-b border-emerald-400/10 bg-emerald-500/[0.04] px-4 py-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={14} className="text-emerald-300" />
                  <span className="text-[11px] font-medium text-emerald-200">Recommendation complete</span>
                  <Badge tone="emerald" className="ml-auto">
                    awaiting human
                  </Badge>
                </div>
              </div>
              <div className="space-y-3 p-4">
                <div className="flex flex-wrap gap-1.5">
                  <DecisionBadge decision={selected.recommendation.decision} />
                  <RiskBadge level={selected.recommendation.riskLevel} score={selected.recommendation.riskScore} />
                </div>
                <h3 className="font-display text-[14px] font-semibold text-slate-100">{selected.recommendation.headline}</h3>
                <ConfidenceMeter value={selected.recommendation.confidence} size="sm" />
                <div className="grid grid-cols-3 gap-2 text-center">
                  <Mini label="Evidence" value={selected.recommendation.evidence.length} />
                  <Mini label="Citations" value={`${selected.recommendation.verification.citationsVerified}/${selected.recommendation.verification.citationsChecked}`} />
                  <Mini label="Gaps" value={selected.recommendation.missing.length} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" size="sm" onClick={() => navigate(`/cases/${selected.id}`)}>
                    Case file
                  </Button>
                  <Button variant="primary" size="sm" icon={Gavel} onClick={() => navigate(`/approvals?case=${selected.id}`)}>
                    Review
                  </Button>
                </div>
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <PanelHeader title="Agent roster" subtitle="Specialist scope for this run" icon={Cpu} />
            <div className="space-y-1.5 p-3">
              {AGENTS.map((agent) => {
                const active = run?.stage === agent.id;
                const done = run?.completedStages.includes(agent.id as AgentId);
                return (
                  <div
                    key={agent.id}
                    className={cn(
                      'rounded-xl border p-2.5 transition-colors',
                      active
                        ? 'border-blue-400/25 bg-blue-500/[0.06]'
                        : done
                          ? 'border-emerald-400/12 bg-emerald-500/[0.025]'
                          : 'border-white/[0.06] bg-white/[0.012]',
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <AgentGlyph id={agent.id} size="sm" state={active ? 'active' : done ? 'done' : 'idle'} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[11px] font-medium text-slate-200">{agent.shortName}</span>
                          {active && <Badge tone="blue">working</Badge>}
                          {done && !active && <Badge tone="emerald">done</Badge>}
                        </div>
                        <div className="truncate text-[8px] text-slate-600">{agent.model}</div>
                      </div>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[9px] leading-relaxed text-slate-500">{agent.description}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {agent.tools.slice(0, 3).map((tool) => (
                        <span key={tool} className="rounded border border-white/[0.06] bg-white/[0.02] px-1 py-0.5 font-mono text-[8px] text-slate-600">
                          {tool}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {selected && (
            <Card className="overflow-hidden">
              <PanelHeader title="Case context" subtitle="What the agents received" icon={FileText} />
              <div className="space-y-2.5 p-4">
                <p className="text-[11px] leading-relaxed text-slate-400">{selected.description}</p>
                <div className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.06]">
                  <ContextRow label="Application" value={selected.ref} mono />
                  <ContextRow label="Type" value={CASE_TYPE_META[selected.type]?.label ?? selected.type} />
                  <ContextRow label="Jurisdiction" value={selected.jurisdiction} />
                  <ContextRow label="Channel" value={selected.channel} />
                  <ContextRow label="Submitted" value={formatDate(selected.submittedAt)} />
                  <ContextRow label="SLA" value={slaStatus(selected).label} />
                </div>
                <div className="space-y-1.5">
                  {selected.documents.map((doc) => (
                    <div key={doc.id} className="flex items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.015] px-2.5 py-1.5">
                      <FileText size={11} className="shrink-0 text-slate-500" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[9px] text-slate-400">{doc.name}</span>
                      <Badge tone={doc.parseStatus === 'parsed' ? 'emerald' : doc.parseStatus === 'failed' ? 'rose' : 'amber'}>
                        {doc.parseStatus}
                      </Badge>
                    </div>
                  ))}
                </div>
                <TrustNote>
                  Uploaded files are parsed in your browser. No document content is transmitted to an external model in this demo.
                </TrustNote>
              </div>
            </Card>
          )}

          <SimulationCallout title="Reading the trace">
            The trace reflects real computation: policy retrieval scores, extracted field counts, rule outcomes and citation
            checks. It is rendered as an agent workflow for clarity, not as a claim that a hosted LLM was called.
          </SimulationCallout>

          {actionable.length > 1 && (
            <Card className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Switch case</span>
                <span className="text-[9px] text-slate-600">{actionable.length} available</span>
              </div>
              <div className="space-y-1">
                {actionable
                  .filter((c) => c.id !== selected?.id)
                  .slice(0, 4)
                  .map((c) => (
                    <button
                      key={c.id}
                      onClick={() => selectCase(c.id)}
                      disabled={Boolean(activeRun)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04] disabled:opacity-40"
                    >
                      <CircleDot size={10} className="shrink-0 text-slate-600" />
                      <span className="min-w-0 flex-1 truncate text-[10px] text-slate-400">{c.ref} · {c.title}</span>
                      <ChevronRight size={11} className="shrink-0 text-slate-600" />
                    </button>
                  ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function TraceRow({ event }: { event: TraceEvent }) {
  const meta = TRACE_META[event.type];
  const Icon = meta.icon;
  const accent = AGENT_ACCENT[event.agent];
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="relative flex gap-3"
    >
      <span
        className="relative z-10 mt-0.5 grid h-[27px] w-[27px] shrink-0 place-items-center rounded-lg border bg-[#080D1F]"
        style={{ borderColor: `${accent.color}35`, color: accent.color }}
      >
        <Icon size={12} />
      </span>
      <div className="min-w-0 flex-1 rounded-xl border border-white/[0.06] bg-white/[0.018] px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-[9px] text-slate-600">{formatTime(event.ts)}</span>
          <span className="text-[9px] font-medium" style={{ color: accent.color }}>
            {AGENT_BY_ID[event.agent].shortName}
          </span>
          <span className={cn('text-[8px] uppercase tracking-[0.1em]', meta.tone)}>{meta.label}</span>
          {event.tool && (
            <span className="rounded border border-white/[0.07] bg-white/[0.03] px-1 py-0.5 font-mono text-[8px] text-slate-500">
              {event.tool}
            </span>
          )}
          {event.type === 'alert' && <Badge tone="amber">attention</Badge>}
        </div>
        <p className="mt-1 text-[11px] font-medium leading-snug text-slate-200">{event.title}</p>
        {event.detail && <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{event.detail}</p>}
      </div>
    </motion.div>
  );
}

function Mini({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1.5">
      <div className="text-[8px] uppercase tracking-[0.1em] text-slate-600">{label}</div>
      <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-200">{value}</div>
    </div>
  );
}

function ContextRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 px-2.5 py-1.5">
      <span className="text-[9px] text-slate-600">{label}</span>
      <span className={cn('truncate text-right text-[10px] text-slate-400', mono && 'font-mono')}>{value}</span>
    </div>
  );
}
