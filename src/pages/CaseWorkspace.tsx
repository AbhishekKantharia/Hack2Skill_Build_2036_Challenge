import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  FileSearch,
  FileText,
  FileWarning,
  FlaskConical,
  Gauge,
  Gavel,
  Layers,
  ListChecks,
  Loader2,
  Lock,
  Network,
  Play,
  Quote,
  Scale,
  ShieldCheck,
  Sparkles,
  Upload,
  UserRound,
  Users,
} from 'lucide-react';
import type { CaseDocument, CaseRecord, FactValue } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { CASE_TYPE_META } from '@/data/policies';
import { AGENTS } from '@/data/agents';
import { analyzeCase } from '@/lib/analysis';
import { parseFile } from '@/lib/documents';
import { KEY_LABEL } from '@/lib/extraction';
import { slaStatus } from '@/lib/metrics';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfidenceMeter,
  CopyButton,
  DecisionBadge,
  EmptyState,
  PanelHeader,
  ProgressBar,
  RiskBadge,
  StatusBadge,
  Tabs,
} from '@/components/ui/core';
import { PageHeader, SimulationCallout, TrustNote } from '@/components/common/PageHeader';
import { RecommendationSummary } from '@/components/recommendation/RecommendationSummary';
import { EvidenceList, PolicySources } from '@/components/recommendation/EvidenceList';
import { RuleChecks, ContradictionsPanel } from '@/components/recommendation/RuleChecks';
import { ApprovalForm, DecisionRecord } from '@/components/recommendation/ApprovalForm';
import { AgentGlyph, AGENT_ACCENT } from '@/components/agents/AgentVisuals';
import {
  cn,
  formatDate,
  formatDateTime,
  formatMs,
  maskName,
  pct,
  redactPII,
  relativeTime,
} from '@/lib/utils';

type Tab = 'overview' | 'evidence' | 'policy' | 'agents' | 'decision';

export function CaseWorkspace() {
  const { caseId } = useParams<{ caseId: string }>();
  const navigate = useNavigate();
  const cases = useAppStore((s) => s.cases);
  const runs = useAppStore((s) => s.runs);
  const audit = useAppStore((s) => s.audit);
  const privacyMode = useAppStore((s) => s.settings.privacyMode);
  const role = useAppStore((s) => s.settings.officer.role);
  const startInvestigation = useAppStore((s) => s.startInvestigation);
  const attachDocuments = useAppStore((s) => s.attachDocuments);
  const activeRunId = useAppStore((s) => s.activeRunId);
  const [tab, setTab] = useState<Tab>('overview');
  const [uploading, setUploading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const caseRecord = cases.find((c) => c.id === caseId) ?? null;
  const analysis = useMemo(() => (caseRecord ? analyzeCase(caseRecord) : null), [caseRecord]);

  if (!caseRecord) {
    return (
      <div>
        <PageHeader eyebrow="Case Investigation Studio" title="Case not found" description="This reference is not in the workspace." />
        <Card>
          <EmptyState
            icon={FileSearch}
            title="No case with that reference"
            description="The case may have been removed from this browser workspace, or the link is incorrect. Your other cases are unaffected."
            action={
              <Button variant="primary" icon={ArrowLeft} onClick={() => navigate('/cases')}>
                Back to Case Studio
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const rec = caseRecord.recommendation;
  const run = runs.find((r) => r.id === caseRecord.runId) ?? null;
  const caseAudit = audit.filter((a) => a.caseId === caseRecord.id).sort((a, b) => a.seq - b.seq);
  const sla = slaStatus(caseRecord);
  const canMutate = role !== 'auditor';
  const canRun = (caseRecord.status === 'queued' || caseRecord.status === 'intake') && !activeRunId && canMutate;
  const canUploadDocs = !caseRecord.decision && caseRecord.status !== 'investigating' && canMutate;
  const isLive = caseRecord.status === 'investigating';

  const handleUploadFiles = async (files: File[]) => {
    if (!files.length || !canUploadDocs) return;
    setUploading(true);
    try {
      const parsed = await Promise.all(files.map((file) => parseFile(file)));
      attachDocuments(caseRecord.id, parsed);
    } finally {
      setUploading(false);
    }
  };

  const primaryAction = () => {
    if (canRun) {
      startInvestigation(caseRecord.id);
      navigate(`/control-room?case=${caseRecord.id}`);
      return;
    }
    if (isLive) {
      navigate(`/control-room?case=${caseRecord.id}`);
      return;
    }
    if (rec && !caseRecord.decision) {
      setTab('decision');
      return;
    }
    navigate('/audit');
  };

  return (
    <div>
      <PageHeader
        eyebrow={`Case file · ${caseRecord.ref}`}
        title={caseRecord.title}
        description={caseRecord.description}
        meta={
          <>
            <StatusBadge status={caseRecord.status} live />
            <Badge tone="slate">{CASE_TYPE_META[caseRecord.type]?.label ?? caseRecord.type}</Badge>
            <Badge
              tone={
                caseRecord.priority === 'critical' ? 'rose' : caseRecord.priority === 'high' ? 'amber' : caseRecord.priority === 'medium' ? 'blue' : 'slate'
              }
            >
              {caseRecord.priority} priority
            </Badge>
            {rec && <RiskBadge level={rec.riskLevel} score={rec.riskScore} />}
            {rec && <DecisionBadge decision={rec.decision} />}
            <span className="text-[10px] text-slate-600">
              <Clock3 size={10} className="mr-1 inline" />
              {sla.label}
            </span>
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate('/cases')}>
              All cases
            </Button>
            {rec && !caseRecord.decision && (
              <Button variant="secondary" icon={Gavel} onClick={() => navigate(`/approvals?case=${caseRecord.id}`)}>
                Approval Studio
              </Button>
            )}
            <Button
              variant="primary"
              icon={canRun ? Play : isLive ? Activity : rec ? Gavel : Network}
              onClick={primaryAction}
              disabled={Boolean(caseRecord.decision) && !rec}
            >
              {canRun ? 'Run investigation' : isLive ? 'Watch live run' : rec && !caseRecord.decision ? 'Record decision' : 'Open audit trail'}
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="flex items-center gap-3 p-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-blue-400/20 bg-blue-500/10 text-blue-300">
            <Users size={15} />
          </span>
          <div className="min-w-0">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Applicant</div>
            <div className="mt-0.5 truncate text-[12px] font-medium text-slate-200">
              {privacyMode ? '••••••••' : caseRecord.applicant.name}
            </div>
            <div className="text-[9px] capitalize text-slate-600">{caseRecord.applicant.entityType}</div>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
            <FileText size={15} />
          </span>
          <div className="min-w-0">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Evidence</div>
            <div className="mt-0.5 text-[12px] font-medium text-slate-200">
              {caseRecord.documents.length} documents · {rec?.evidence.length ?? 0} items
            </div>
            <div className="text-[9px] text-slate-600">
              {caseRecord.documents.filter((d) => d.parseStatus === 'parsed').length} parsed
            </div>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-emerald-400/20 bg-emerald-500/10 text-emerald-300">
            <ShieldCheck size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Citation coverage</div>
            <div className="mt-0.5 text-[12px] font-medium text-slate-200">
              {rec
                ? `${rec.verification.citationsVerified}/${rec.verification.citationsChecked} verified`
                : 'Not investigated'}
            </div>
            {rec && (
              <div className="mt-1">
                <ProgressBar
                  value={(rec.verification.citationsVerified / Math.max(1, rec.verification.citationsChecked)) * 100}
                  tone="emerald"
                  height="h-1"
                />
              </div>
            )}
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-amber-400/20 bg-amber-500/10 text-amber-300">
            <Gauge size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Confidence</div>
            <div className="mt-0.5 text-[12px] font-medium text-slate-200">
              {rec ? pct(rec.confidence) : '—'}
            </div>
            {rec && <div className="mt-1"><ConfidenceMeter value={rec.confidence} size="sm" showLabel={false} /></div>}
          </div>
        </Card>
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'overview', label: 'Overview', icon: Layers },
            { value: 'evidence', label: 'Evidence', icon: Quote, count: rec?.evidence.length },
            { value: 'policy', label: 'Policy checks', icon: ListChecks, count: rec?.rules.length },
            { value: 'agents', label: 'Agents', icon: Cpu },
            { value: 'decision', label: 'Decision', icon: Gavel },
          ]}
        />
        <div className="flex items-center gap-2 text-[9px] text-slate-600">
          <FlaskConical size={11} className="text-violet-300/70" />
          Simulation · deterministic engine {rec?.engine ?? 'rules-v1'}
        </div>
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <div className="min-w-0 space-y-4">
            {rec ? (
              <RecommendationSummary rec={rec} caseRecord={caseRecord} privacyMode={privacyMode} />
            ) : (
              <Card className="overflow-hidden">
                <PanelHeader
                  title={isLive ? 'Investigation in progress' : 'No recommendation yet'}
                  subtitle={
                    isLive
                      ? 'The five agents are working. The recommendation appears here when the verifier completes.'
                      : 'Run the investigation to extract facts, retrieve policy and produce an evidence-linked recommendation.'
                  }
                  icon={Sparkles}
                  action={
                    <Badge tone={isLive ? 'blue' : 'slate'} dot={isLive}>
                      {isLive ? 'live' : 'not started'}
                    </Badge>
                  }
                />
                <div className="p-5">
                  <div className="rounded-xl border border-dashed border-white/[0.09] px-5 py-8 text-center">
                    <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-slate-500">
                      {isLive ? <Activity size={18} className="animate-pulse text-blue-300" /> : <Network size={18} />}
                    </span>
                    <h3 className="mt-3 text-[13px] font-medium text-slate-300">
                      {isLive ? 'Agents are investigating' : 'Ready for investigation'}
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-[10px] leading-relaxed text-slate-500">
                      {isLive
                        ? 'Open the Control Room to watch each task, tool call and hand-off in real time.'
                        : 'The engine will parse the attached documents, extract labelled facts, retrieve in-scope policy sections and verify every citation before drafting advice.'}
                    </p>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={isLive ? Activity : Play}
                      className="mt-3"
                      onClick={() => {
                        if (canRun) startInvestigation(caseRecord.id);
                        navigate(`/control-room?case=${caseRecord.id}`);
                      }}
                      disabled={!canRun && !isLive}
                    >
                      {isLive ? 'Watch live trace' : 'Run investigation'}
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            <Card className="overflow-hidden">
              <PanelHeader title="Case narrative" subtitle="Recorded at intake" icon={FileText} />
              <div className="space-y-3 p-5">
                <p className="text-[12px] leading-relaxed text-slate-400">{caseRecord.description}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <MetaRow label="Jurisdiction" value={caseRecord.jurisdiction} />
                  <MetaRow label="Channel" value={caseRecord.channel} />
                  <MetaRow label="Submitted" value={formatDateTime(caseRecord.submittedAt)} />
                  <MetaRow label="SLA due" value={formatDateTime(caseRecord.dueAt)} />
                  <MetaRow label="Policy scope" value={caseRecord.policyCodes.join(', ')} mono />
                  <MetaRow label="Origin" value={caseRecord.origin === 'sample' ? 'Bundled demo case' : 'Created in this session'} />
                </div>
                {caseRecord.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {caseRecord.tags.map((tag) => (
                      <Badge key={tag.label} tone={tag.tone}>
                        {tag.label}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            <Card className="overflow-hidden">
              <PanelHeader
                title="Documents & extraction"
                subtitle="Files parsed locally. Quotes are taken from exact labelled lines."
                icon={FileText}
                action={
                  <div className="flex items-center gap-2">
                    <Badge tone="slate">{caseRecord.documents.length} attached</Badge>
                    {canUploadDocs && (
                      <>
                        <Button
                          variant="subtle"
                          size="xs"
                          icon={uploading ? Loader2 : Upload}
                          loading={uploading}
                          onClick={() => uploadInputRef.current?.click()}
                        >
                          Upload document
                        </Button>
                        <input
                          ref={uploadInputRef}
                          type="file"
                          multiple
                          accept=".pdf,.docx,.doc,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp"
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadFiles(Array.from(e.target.files ?? []));
                            e.target.value = '';
                          }}
                        />
                      </>
                    )}
                  </div>
                }
              />
              <div className="space-y-2 p-4">
                {caseRecord.documents.map((doc) => (
                  <DocumentRow key={doc.id} doc={doc} privacyMode={privacyMode} />
                ))}
                {caseRecord.documents.length === 0 && (
                  <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-[11px] text-slate-500">
                    No documents attached. Findings will report this as an evidence gap rather than guessing.
                  </div>
                )}
              </div>
            </Card>
          </div>

          <div className="min-w-0 space-y-4">
            <Card className="overflow-hidden">
              <PanelHeader title="Extracted facts" subtitle="Provenance carried per field" icon={Database} />
              <div className="max-h-[360px] space-y-1 overflow-y-auto p-3">
                {analysis ? (
                  Object.entries(analysis.facts)
                    .filter(([, value]) => value !== null && value !== '')
                    .slice(0, 30)
                    .map(([key, value]) => {
                      const prov = analysis.provenance[key];
                      const renderedFact = formatFactDisplay(key, value, privacyMode);
                      return (
                        <div key={key} className="flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-white/[0.025]">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[10px] text-slate-400">{KEY_LABEL(key)}</div>
                            <div className="truncate font-mono text-[9px] text-slate-600">
                              {renderedFact}
                              {prov?.source && (
                                <span className="ml-1.5 text-slate-700">· {prov.source === 'document' ? prov.documentName : prov.source}</span>
                              )}
                            </div>
                          </div>
                          <span
                            className={cn(
                              'mt-0.5 shrink-0 rounded border px-1 py-0.5 text-[8px]',
                              prov?.source === 'document'
                                ? 'border-blue-400/20 bg-blue-500/10 text-blue-300'
                                : prov?.source === 'declared'
                                  ? 'border-amber-400/20 bg-amber-500/10 text-amber-300'
                                  : 'border-white/10 bg-white/[0.03] text-slate-500',
                            )}
                          >
                            {prov?.source ?? 'derived'}
                          </span>
                        </div>
                      );
                    })
                ) : (
                  <div className="px-3 py-8 text-center text-[11px] text-slate-500">Run the investigation to extract fields.</div>
                )}
              </div>
              {caseRecord.declaredFacts && Object.keys(caseRecord.declaredFacts).length > 0 && (
                <div className="border-t border-white/[0.06] px-4 py-2.5 text-[9px] text-slate-600">
                  {Object.keys(caseRecord.declaredFacts).length} declared field(s) supplied at intake. Documents are cross-checked against them.
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <PanelHeader title="Case provenance" subtitle={`${caseAudit.length} hash-chained entries`} icon={Lock} />
              <div className="max-h-[300px] space-y-1 overflow-y-auto p-3">
                {caseAudit.slice(-12).reverse().map((entry) => (
                  <div key={entry.id} className="rounded-lg border border-white/[0.05] bg-white/[0.015] px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[10px] font-medium text-slate-300">{entry.action}</span>
                      <span className="shrink-0 text-[8px] text-slate-600">{relativeTime(entry.ts)}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[9px] text-slate-600">{entry.actorName}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="font-mono text-[8px] text-slate-700">#{entry.seq}</span>
                      <CopyButton value={entry.hash} label="entry hash" />
                    </div>
                  </div>
                ))}
                {caseAudit.length === 0 && <div className="px-3 py-8 text-center text-[10px] text-slate-500">No audit entries for this case.</div>}
              </div>
              <div className="border-t border-white/[0.06] p-3">
                <Button variant="ghost" size="sm" className="w-full" icon={ExternalLink} onClick={() => navigate('/audit')}>
                  Open full audit trail
                </Button>
              </div>
            </Card>

            <SimulationCallout title="Reproducible by design">
              The same inputs produce the same recommendation. A checksum is recorded with every run so a reviewer can confirm
              the evidence set has not changed since the decision was signed.
            </SimulationCallout>
          </div>
        </div>
      )}

      {tab === 'evidence' && (
        <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
          <Card className="min-w-0 p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold text-slate-100">
                  <Quote size={14} className="text-blue-300" /> Evidence bundle
                </h2>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  Each item is linked to its source. Declared facts are labelled and never presented as verified.
                </p>
              </div>
              {rec && <Badge tone="blue">{rec.evidence.length} items</Badge>}
            </div>
            {rec ? (
              <EvidenceList rec={rec} privacyMode={privacyMode} />
            ) : (
              <EmptyState icon={FileWarning} title="No evidence bundle yet" description="Run the investigation to extract and verify evidence." />
            )}
          </Card>
          <div className="min-w-0 space-y-4">
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold text-slate-100">
                  <BookOpen size={14} className="text-violet-300" /> Policy authority
                </h2>
                {rec && <Badge tone="violet">{rec.policyRefs.length} sections</Badge>}
              </div>
              {rec ? <PolicySources refs={rec.policyRefs} /> : <p className="text-[11px] text-slate-500">No retrieval has run.</p>}
            </Card>
            {rec && (
              <Card className="overflow-hidden">
                <PanelHeader title="Verification summary" subtitle="What the verifier checked" icon={BadgeCheck} />
                <div className="grid grid-cols-2 gap-2 p-4">
                  <MiniStat label="Citations checked" value={String(rec.verification.citationsChecked)} />
                  <MiniStat label="Citations verified" value={String(rec.verification.citationsVerified)} />
                  <MiniStat label="Document quotes" value={String(rec.verification.documentQuotes)} />
                  <MiniStat label="Unverified claims" value={String(rec.verification.unverifiedClaims)} />
                </div>
                <div className="border-t border-white/[0.06] px-4 py-2.5">
                  <div className="flex items-center justify-between text-[9px] text-slate-600">
                    <span>Recommendation checksum</span>
                    <CopyButton value={rec.verification.checksum} label="checksum" />
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === 'policy' && (
        <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
          <Card className="min-w-0 p-4">
            <div className="mb-3">
              <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold text-slate-100">
                <ListChecks size={14} className="text-cyan-300" /> Rule evaluation
              </h2>
              <p className="mt-0.5 text-[10px] text-slate-500">
                Every check carries its policy section, evaluated fact and severity. Unknown is not treated as a pass.
              </p>
            </div>
            {rec ? <RuleChecks rec={rec} /> : <EmptyState icon={ListChecks} title="No rule results yet" description="Run the investigation to evaluate policy checks." />}
          </Card>
          <div className="min-w-0 space-y-4">
            {rec ? (
              <Card className="p-4">
                <ContradictionsPanel rec={rec} />
              </Card>
            ) : (
              <Card className="p-4">
                <p className="text-[11px] text-slate-500">Contradictions and evidence gaps appear after the investigation.</p>
              </Card>
            )}
            {rec && (
              <Card className="p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    <Scale size={12} /> Decision rule trace
                  </h3>
                  <Badge tone="slate">deterministic</Badge>
                </div>
                <ul className="space-y-1.5">
                  {rec.rationale.map((item, i) => (
                    <li key={i} className="flex gap-2 text-[10px] leading-relaxed text-slate-400">
                      <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-blue-400/20 bg-blue-500/10 font-mono text-[8px] text-blue-300">
                        {i + 1}
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === 'agents' && (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <PanelHeader
              title="Agent findings"
              subtitle="Specialist conclusions, each backed by the shared evidence bundle"
              icon={Cpu}
              action={
                <Button variant="secondary" size="sm" icon={Network} onClick={() => navigate(`/control-room?case=${caseRecord.id}`)}>
                  {run?.status === 'running' ? 'Watch live run' : 'Open Control Room'}
                </Button>
              }
            />
            <div className="grid gap-2.5 p-4 md:grid-cols-2 xl:grid-cols-5">
              {AGENTS.map((agent) => {
                const finding = rec?.agentFindings.find((f) => f.agent === agent.id);
                const timing = run?.timings[agent.id];
                const events = run?.trace.filter((t) => t.agent === agent.id).length ?? 0;
                const accent = AGENT_ACCENT[agent.id];
                return (
                  <div
                    key={agent.id}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.018] p-3"
                    style={{ borderTopColor: `${accent.color}55`, borderTopWidth: 2 }}
                  >
                    <div className="flex items-center gap-2">
                      <AgentGlyph id={agent.id} size="sm" state={finding ? 'done' : run?.stage === agent.id ? 'active' : 'idle'} />
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-medium text-slate-200">{agent.shortName}</div>
                        <div className="truncate text-[8px] text-slate-600">{agent.role}</div>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-3 text-[9px] leading-relaxed text-slate-500">
                      {finding?.detail ?? agent.description}
                    </p>
                    <div className="mt-2 flex items-center justify-between border-t border-white/[0.05] pt-1.5 text-[8px] text-slate-600">
                      <span>{events} trace events</span>
                      <span className="font-mono">{timing?.durationMs ? formatMs(timing.durationMs) : finding ? 'complete' : '—'}</span>
                    </div>
                    <div className="mt-1.5">
                      <Badge tone={finding?.status === 'blocked' ? 'rose' : finding?.status === 'attention' ? 'amber' : finding ? 'emerald' : 'slate'}>
                        {finding?.status ?? 'pending'}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <Card className="min-w-0 overflow-hidden">
              <PanelHeader title="Run trace" subtitle="Most recent execution for this case" icon={Activity} />
              <div className="max-h-[380px] space-y-1.5 overflow-y-auto p-4">
                {run ? (
                  run.trace.length ? (
                    [...run.trace].reverse().map((event) => (
                      <div key={event.id} className="flex items-start gap-2.5 rounded-lg border border-white/[0.05] bg-white/[0.012] px-2.5 py-2">
                        <span className="mt-0.5 font-mono text-[8px] text-slate-600">{new Date(event.ts).toLocaleTimeString('en-IN', { hour12: false })}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[8px] uppercase tracking-[0.1em]" style={{ color: AGENT_ACCENT[event.agent].color }}>
                              {AGENTS.find((a) => a.id === event.agent)?.shortName}
                            </span>
                            <span className="text-[8px] text-slate-600">{event.type.replace('_', ' ')}</span>
                          </div>
                          <p className="text-[10px] text-slate-300">{event.title}</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="px-3 py-8 text-center text-[11px] text-slate-500">Trace has not started.</p>
                  )
                ) : (
                  <EmptyState icon={Network} title="No run recorded" description="Start an investigation to create a trace." />
                )}
              </div>
            </Card>

            <Card className="min-w-0 p-4">
              <h3 className="flex items-center gap-2 font-display text-[14px] font-semibold text-slate-100">
                <Network size={14} className="text-blue-300" /> How the agents collaborate
              </h3>
              <div className="mt-3 space-y-2.5">
                {[
                  ['Planner', 'Decomposes the case, scopes policy and coordinates hand-offs.'],
                  ['Policy Researcher', 'Retrieves in-scope sections with verbatim excerpts.'],
                  ['Data Analyst', 'Extracts labelled facts and cross-checks records for conflicts.'],
                  ['Risk Assessor', 'Evaluates every rule and scores exceptions by severity.'],
                  ['Verifier', 'Traces claims to source, counts gaps and calibrates confidence.'],
                ].map(([label, detail], i) => (
                  <div key={label} className="flex items-start gap-2.5">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-white/[0.08] bg-white/[0.03] font-mono text-[8px] text-slate-400">
                      {i + 1}
                    </span>
                    <div>
                      <div className="text-[10px] font-medium text-slate-300">{label}</div>
                      <div className="text-[9px] leading-relaxed text-slate-500">{detail}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <TrustNote>
                  Agent labels describe functional stages in a deterministic engine. They are not live LLM sessions, and
                  no claim should be read as a model performing autonomous judgement.
                </TrustNote>
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'decision' && (
        <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
          <div className="min-w-0 space-y-4">
            {caseRecord.decision ? (
              <DecisionRecord decision={caseRecord.decision} />
            ) : rec ? (
              <ApprovalForm caseRecord={caseRecord} recommendation={rec} />
            ) : (
              <Card>
                <EmptyState
                  icon={Gavel}
                  title="No recommendation to decide on"
                  description="Run the investigation first. A human decision can only be recorded against a generated recommendation."
                />
              </Card>
            )}
            {caseRecord.decision && rec && (
              <Card className="overflow-hidden">
                <PanelHeader title="Original AI recommendation" subtitle="Retained unchanged for comparison and audit" icon={FlaskConical} />
                <div className="space-y-2 p-4">
                  <div className="flex flex-wrap gap-1.5">
                    <DecisionBadge decision={rec.decision} />
                    <RiskBadge level={rec.riskLevel} score={rec.riskScore} />
                    <Badge tone="slate">{pct(rec.confidence)} confidence</Badge>
                    <Badge tone={caseRecord.decision.agreedWithAi ? 'emerald' : 'violet'}>
                      {caseRecord.decision.agreedWithAi ? 'Officer agreed' : 'Officer diverged'}
                    </Badge>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-400">{rec.summary}</p>
                  <Button variant="ghost" size="sm" icon={ExternalLink} onClick={() => setTab('evidence')}>
                    Inspect the evidence behind it
                  </Button>
                </div>
              </Card>
            )}
          </div>
          <div className="min-w-0 space-y-4">
            {rec && (
              <Card className="overflow-hidden">
                <PanelHeader title="Decision readiness" subtitle="What an accountable signer sees" icon={ShieldCheck} />
                <div className="space-y-2 p-4">
                  <ReadinessRow
                    ok={rec.verification.citationsVerified === rec.verification.citationsChecked}
                    label="Citations verified"
                    value={`${rec.verification.citationsVerified}/${rec.verification.citationsChecked}`}
                  />
                  <ReadinessRow ok={rec.missing.filter((m) => m.blocking).length === 0} label="Blocking evidence gaps" value={String(rec.missing.filter((m) => m.blocking).length)} />
                  <ReadinessRow ok={rec.contradictions.length === 0} label="Unresolved contradictions" value={String(rec.contradictions.length)} />
                  <ReadinessRow ok={Boolean(rec.conditions.length === 0 || rec.decision === 'approve_with_conditions')} label="Conditions attached" value={String(rec.conditions.length)} />
                  <ReadinessRow ok label="Human sign-off required" value="Always" />
                </div>
              </Card>
            )}
            <Card className="p-4">
              <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                <Lock size={12} /> Decision record policy
              </h3>
              <ul className="mt-2 space-y-2 text-[10px] leading-relaxed text-slate-500">
                <li className="flex gap-2">
                  <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-400/70" />
                  Officer identity, role and timestamp are captured with the decision.
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-400/70" />
                  Officer reasoning is stored verbatim and cannot be edited after signing.
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-400/70" />
                  Edits retain the original AI recommendation for audit comparison.
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-400/70" />
                  Every decision extends the hash-chained audit trail.
                </li>
              </ul>
            </Card>
            {caseRecord.decision && (
              <Card className="overflow-hidden">
                <PanelHeader title="Signed decision trail" subtitle="Entries for this case" icon={Lock} />
                <div className="space-y-1.5 p-3">
                  {caseAudit
                    .filter((a) => a.category === 'human' || a.category === 'feedback')
                    .slice(-6)
                    .reverse()
                    .map((entry) => (
                      <div key={entry.id} className="rounded-lg border border-white/[0.06] bg-white/[0.015] px-2.5 py-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-medium text-slate-300">{entry.action}</span>
                          <span className="text-[8px] text-slate-600">{formatDateTime(entry.ts)}</span>
                        </div>
                        <p className="mt-0.5 text-[9px] leading-relaxed text-slate-500">{entry.detail}</p>
                      </div>
                    ))}
                </div>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function DocumentRow({ doc, privacyMode }: { doc: CaseDocument; privacyMode?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.014]">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03]">
        <FileText size={13} className="shrink-0 text-slate-500" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-mono text-[10px] text-slate-300">{doc.name}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[8px] text-slate-600">
            <span>{doc.sizeKb} KB</span>
            <span>·</span>
            <span>{doc.pageCount} page{doc.pageCount === 1 ? '' : 's'}</span>
            <span>·</span>
            <span className="font-mono">sha {doc.checksum}</span>
            <Badge tone={doc.parseStatus === 'parsed' ? 'emerald' : doc.parseStatus === 'failed' ? 'rose' : 'amber'}>
              {doc.parseStatus}
            </Badge>
          </div>
        </div>
        <ChevronDown size={13} className={cn('shrink-0 text-slate-600 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="border-t border-white/[0.05] bg-[#070C1B]/60 px-3 py-3">
          {doc.note && (
            <p className="mb-2 flex items-start gap-1.5 text-[9px] text-amber-200/75">
              <AlertTriangle size={11} className="mt-0.5 shrink-0" /> {doc.note}
            </p>
          )}
          {doc.text ? (
            <pre className="scrollbar-thin max-h-[260px] overflow-auto whitespace-pre-wrap font-mono text-[9px] leading-relaxed text-slate-500">
              {privacyMode ? redactPII(doc.text) : doc.text}
            </pre>
          ) : (
            <p className="text-[10px] text-slate-600">No text layer available for this document.</p>
          )}
        </div>
      )}
    </div>
  );
}

function MetaRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.05] bg-white/[0.014] px-2.5 py-1.5">
      <span className="text-[9px] text-slate-600">{label}</span>
      <span className={cn('truncate text-right text-[10px] text-slate-400', mono && 'font-mono')}>{value}</span>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5">
      <div className="text-[8px] uppercase tracking-[0.1em] text-slate-600">{label}</div>
      <div className="mt-0.5 font-mono text-[11px] font-medium text-slate-200">{value}</div>
    </div>
  );
}

function ReadinessRow({ ok, label, value }: { ok: boolean; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.05] bg-white/[0.014] px-2.5 py-1.5">
      <span className="flex items-center gap-1.5 text-[10px] text-slate-400">
        {ok ? <CheckCircle2 size={11} className="text-emerald-400" /> : <CircleHelp size={11} className="text-amber-400" />}
        {label}
      </span>
      <span className={cn('font-mono text-[9px]', ok ? 'text-emerald-300' : 'text-amber-300')}>{value}</span>
    </div>
  );
}

function formatFact(value: FactValue): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return new Intl.NumberFormat('en-IN').format(value);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
  return String(value);
}

function formatFactDisplay(key: string, value: FactValue, privacyMode?: boolean): string {
  const base = formatFact(value);
  if (!privacyMode || base === '—') return base;
  if (key === 'applicant_name') return maskName(base);
  if (key.includes('address')) return '••••• [address redacted]';
  return redactPII(base);
}
