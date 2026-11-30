import type { AgentId, AgentProfile, CaseRecord, InvestigationRun, RiskLevel } from '@/types';
import type { AgentRuntimeStat } from '@/store/useAppStore';
import { CASE_TYPE_META } from '@/data/policies';
import { hoursBetween } from '@/lib/utils';

export interface Metrics {
  total: number;
  pending: number;
  queued: number;
  investigating: number;
  decided: number;
  approved: number;
  escalated: number;
  rejected: number;
  returned: number;
  approvalRate: number;
  escalationRate: number;
  rejectionRate: number;
  aiAgreementRate: number;
  avgConfidence: number;
  evidenceCoverage: number;
  avgProcessingHours: number;
  medianProcessingHours: number;
  risk: Record<RiskLevel, number>;
  highRiskOpen: number;
  contradictions: number;
  missingBlocking: number;
  documents: number;
  parsedDocuments: number;
}

const EMPTY_RISK: Record<RiskLevel, number> = { low: 0, medium: 0, high: 0, critical: 0 };

export function computeMetrics(cases: CaseRecord[]): Metrics {
  const risk = { ...EMPTY_RISK };
  let confidenceSum = 0;
  let confidenceCount = 0;
  let citationVerified = 0;
  let citationChecked = 0;

  cases.forEach((c) => {
    if (c.recommendation) {
      risk[c.recommendation.riskLevel] += 1;
      confidenceSum += c.recommendation.confidence;
      confidenceCount += 1;
      citationVerified += c.recommendation.verification.citationsVerified;
      citationChecked += c.recommendation.verification.citationsChecked;
    }
  });

  const decidedCases = cases.filter((c) => c.decision);
  const processing = decidedCases.map((c) =>
    c.processingHoursBaseline && c.origin === 'sample'
      ? c.processingHoursBaseline
      : c.decision
        ? hoursBetween(c.submittedAt, c.decision.timestamp)
        : 0,
  );
  const sorted = [...processing].sort((a, b) => a - b);
  const median =
    sorted.length === 0
      ? 0
      : sorted.length % 2
        ? sorted[Math.floor(sorted.length / 2)]
        : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;

  const approved = cases.filter((c) => c.status === 'approved').length;
  const escalated = cases.filter((c) => c.status === 'escalated').length;
  const rejected = cases.filter((c) => c.status === 'rejected').length;
  const returned = cases.filter((c) => c.status === 'returned').length;
  const decided = decidedCases.length;

  const agreements = decidedCases.filter((c) => c.decision?.agreedWithAi).length;

  return {
    total: cases.length,
    pending: cases.filter((c) => c.status === 'awaiting_review').length,
    queued: cases.filter((c) => c.status === 'queued' || c.status === 'intake').length,
    investigating: cases.filter((c) => c.status === 'investigating').length,
    decided,
    approved,
    escalated,
    rejected,
    returned,
    approvalRate: decided ? approved / decided : 0,
    escalationRate: decided ? escalated / decided : 0,
    rejectionRate: decided ? rejected / decided : 0,
    aiAgreementRate: decided ? agreements / decided : 0,
    avgConfidence: confidenceCount ? confidenceSum / confidenceCount : 0,
    evidenceCoverage: citationChecked ? citationVerified / citationChecked : 0,
    avgProcessingHours: processing.length ? processing.reduce((a, b) => a + b, 0) / processing.length : 0,
    medianProcessingHours: median,
    risk,
    highRiskOpen: cases.filter(
      (c) =>
        (c.status === 'awaiting_review' || c.status === 'investigating') &&
        c.recommendation &&
        (c.recommendation.riskLevel === 'high' || c.recommendation.riskLevel === 'critical'),
    ).length,
    contradictions: cases.reduce((sum, c) => sum + (c.recommendation?.contradictions.length ?? 0), 0),
    missingBlocking: cases.reduce(
      (sum, c) => sum + (c.recommendation?.missing.filter((m) => m.blocking).length ?? 0),
      0,
    ),
    documents: cases.reduce((sum, c) => sum + c.documents.length, 0),
    parsedDocuments: cases.reduce(
      (sum, c) => sum + c.documents.filter((d) => d.parseStatus === 'parsed').length,
      0,
    ),
  };
}

export function riskChartData(metrics: Metrics) {
  return [
    { name: 'Low', key: 'low', value: metrics.risk.low, color: '#34D399' },
    { name: 'Medium', key: 'medium', value: metrics.risk.medium, color: '#FBBF24' },
    { name: 'High', key: 'high', value: metrics.risk.high, color: '#FB923C' },
    { name: 'Critical', key: 'critical', value: metrics.risk.critical, color: '#FB7185' },
  ];
}

export function workloadByType(cases: CaseRecord[]) {
  const types: CaseRecord['type'][] = ['permit', 'grievance', 'benefits', 'compliance', 'verification'];
  return types.map((type) => ({
    name: CASE_TYPE_META[type].label.replace(' & Licence', '').replace(' Eligibility', '').replace(' Regulatory', ''),
    type,
    open: cases.filter(
      (c) =>
        c.type === type &&
        ['queued', 'intake', 'investigating', 'awaiting_review', 'returned'].includes(c.status),
    ).length,
    total: cases.filter((c) => c.type === type).length,
  }));
}

export function processingByType(cases: CaseRecord[]) {
  const types: CaseRecord['type'][] = ['permit', 'grievance', 'benefits', 'compliance', 'verification'];
  return types
    .map((type) => {
      const group = cases.filter((c) => c.type === type && c.decision);
      const hours = group.map((c) =>
        c.processingHoursBaseline && c.origin === 'sample'
          ? c.processingHoursBaseline
          : c.decision
            ? hoursBetween(c.submittedAt, c.decision.timestamp)
            : 0,
      );
      return {
        name: CASE_TYPE_META[type].label.replace(' & Licence', '').replace(' Eligibility', '').replace(' Regulatory', ''),
        hours: hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : 0,
        cases: group.length,
      };
    })
    .filter((x) => x.cases > 0);
}

export function weeklyVolume(cases: CaseRecord[], audit: { ts: string; category: string }[]) {
  const days = 7;
  const out: Array<{ day: string; submitted: number; decided: number; agentRuns: number }> = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);
    const next = new Date(d);
    next.setDate(next.getDate() + 1);
    const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
    const submitted = cases.filter((c) => {
      const t = new Date(c.submittedAt).getTime();
      return t >= d.getTime() && t < next.getTime();
    }).length;
    const decided = cases.filter((c) => {
      if (!c.decision) return false;
      const t = new Date(c.decision.timestamp).getTime();
      return t >= d.getTime() && t < next.getTime();
    }).length;
    const agentRuns = audit.filter((a) => {
      const t = new Date(a.ts).getTime();
      return t >= d.getTime() && t < next.getTime() && (a.category === 'agent' || a.category === 'retrieval');
    }).length;
    out.push({ day: label, submitted, decided, agentRuns });
  }
  return out;
}

export function evidenceCoverageData(cases: CaseRecord[]) {
  return cases
    .filter((c) => c.recommendation)
    .map((c) => ({
      // Avoid `ref` key: Recharts 3 spreads data entry properties onto shape elements,
      // which triggers React's reserved string-ref runtime error on function components.
      label: c.ref.replace(/^AG-\d{4}-/, ''),
      refFull: c.ref,
      coverage: c.recommendation
        ? Math.round(
            (c.recommendation.verification.citationsVerified /
              Math.max(1, c.recommendation.verification.citationsChecked)) *
              100,
          )
        : 0,
      confidence: Math.round((c.recommendation?.confidence ?? 0) * 100),
      contradictions: c.recommendation?.contradictions.length ?? 0,
      missing: c.recommendation?.missing.length ?? 0,
      type: CASE_TYPE_META[c.type].label,
    }))
    .sort((a, b) => a.refFull.localeCompare(b.refFull));
}

export function decisionDistribution(cases: CaseRecord[]) {
  const groups: Record<string, number> = {
    approve: 0,
    approve_with_conditions: 0,
    request_information: 0,
    escalate: 0,
    reject: 0,
  };
  cases.forEach((c) => {
    if (c.recommendation) groups[c.recommendation.decision] += 1;
  });
  const labels: Record<string, string> = {
    approve: 'Approve',
    approve_with_conditions: 'Conditional',
    request_information: 'Info request',
    escalate: 'Escalate',
    reject: 'Reject',
  };
  const colors: Record<string, string> = {
    approve: '#34D399',
    approve_with_conditions: '#60A5FA',
    request_information: '#A78BFA',
    escalate: '#FBBF24',
    reject: '#FB7185',
  };
  return Object.entries(groups).map(([key, value]) => ({
    key,
    name: labels[key],
    value,
    color: colors[key],
  }));
}

export function agentPerformance(
  agent: AgentProfile,
  stats: AgentRuntimeStat | undefined,
  mode: 'baseline' | 'live',
) {
  const live = stats ?? { runs: 0, totalMs: 0, citationsVerified: 0, failures: 0 };
  if (mode === 'live') {
    return {
      id: agent.id,
      name: agent.shortName,
      runs: live.runs,
      latency: live.runs ? live.totalMs / live.runs : 0,
      success: live.failures === 0 ? (live.runs ? 100 : 0) : Math.max(0, 100 - (live.failures / live.runs) * 100),
      citations: live.citationsVerified,
      source: 'live' as const,
    };
  }
  return {
    id: agent.id,
    name: agent.shortName,
    runs: agent.baseline.runs,
    latency: agent.baseline.avgLatencyMs,
    success: agent.baseline.successRate,
    citations: agent.baseline.citationsVerified,
    source: 'baseline' as const,
  };
}

export function runTelemetry(runs: InvestigationRun[]) {
  const completed = runs.filter((r) => r.status === 'complete');
  const durations = completed.map((r) => r.durationMs ?? 0).filter(Boolean);
  const events = runs.reduce((sum, r) => sum + r.trace.length, 0);
  const decisions: Record<string, number> = {};
  completed.forEach((r) => {
    if (r.decision) decisions[r.decision] = (decisions[r.decision] ?? 0) + 1;
  });
  return {
    started: runs.length,
    completed: completed.length,
    interrupted: runs.filter((r) => r.status === 'interrupted').length,
    accelerated: completed.filter((r) => r.accelerated).length,
    avgDurationMs: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0,
    events,
    decisions,
  };
}

export function slaStatus(c: CaseRecord): { hours: number; tone: 'ok' | 'warn' | 'breach'; label: string } {
  const hours = (new Date(c.dueAt).getTime() - Date.now()) / 3600000;
  if (hours < 0) return { hours, tone: 'breach', label: 'SLA breached' };
  if (hours < 24) return { hours, tone: 'warn', label: `Due in ${Math.max(1, Math.round(hours))}h` };
  return { hours, tone: 'ok', label: `Due ${new Date(c.dueAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}` };
}

export function agentStageAverages(runs: InvestigationRun[]): Record<AgentId, number> {
  const out = {
    planner: 0,
    policy: 0,
    analyst: 0,
    risk: 0,
    verifier: 0,
  } as Record<AgentId, number>;
  const completed = runs.filter((r) => r.status === 'complete');
  (Object.keys(out) as AgentId[]).forEach((id) => {
    const durations = completed
      .map((r) => r.timings[id]?.durationMs)
      .filter((x): x is number => typeof x === 'number' && x > 0);
    out[id] = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
  });
  return out;
}
