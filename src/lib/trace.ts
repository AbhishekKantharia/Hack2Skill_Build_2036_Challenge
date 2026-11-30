import type { AgentId, CaseRecord, TraceEventType } from '@/types';
import type { AnalysisResult } from '@/lib/analysis';
import { CASE_TYPE_META } from '@/data/policies';
import { DECISION_LABEL } from '@/lib/analysis';
import { formatDate, pct } from '@/lib/utils';

export interface TraceStep {
  agent: AgentId;
  stage: AgentId;
  type: TraceEventType;
  title: string;
  detail?: string;
  tool?: string;
  meta?: Record<string, string | number | boolean | undefined>;
  delayMs: number;
  taskIndex: number;
  stageStart?: boolean;
  stageEnd?: boolean;
  final?: boolean;
}

/**
 * Builds a grounded execution script from the analysis result. Every number
 * shown in the trace is taken from the deterministic analysis — the trace is a
 * presentation of real computed work, not fabricated agent chatter.
 */
export function buildTraceSteps(analysis: AnalysisResult, c: CaseRecord): TraceStep[] {
  const rec = analysis.recommendation;
  const checks = rec.rules;
  const passed = checks.filter((x) => x.status === 'pass').length;
  const failed = checks.filter((x) => x.status === 'fail');
  const unknown = checks.filter((x) => x.status === 'unknown');
  const parsed = c.documents.filter((d) => d.parseStatus === 'parsed').length;
  const unreadable = c.documents.length - parsed;
  const policyList =
    rec.policyRefs
      .slice(0, 3)
      .map((p) => `${p.code} §${p.sectionId} · ${Math.round(p.relevance * 100)}%`)
      .join(' | ') || 'No matching sections';
  const firstFail = failed[0];
  const firstContradiction = rec.contradictions[0];
  const blocking = failed.filter((x) => x.severity === 'blocking');
  const unknownBlocking = unknown.filter((x) => x.severity === 'blocking');
  const steps: TraceStep[] = [];
  const push = (step: Omit<TraceStep, 'stage'> & { stage?: AgentId }) => {
    steps.push({ ...step, stage: step.stage ?? step.agent });
  };

  // ── Planner ───────────────────────────────────────────────────────────────
  push({
    agent: 'planner',
    type: 'thought',
    title: 'Case received and triaged',
    detail: `${c.ref} · ${CASE_TYPE_META[c.type]?.label ?? c.type} · ${c.priority.toUpperCase()} priority · SLA ${formatDate(
      c.dueAt,
    )}. ${c.documents.length} document${c.documents.length === 1 ? '' : 's'} registered by ingestion.`,
    delayMs: 220,
    taskIndex: 0,
    stageStart: true,
  });
  push({
    agent: 'planner',
    type: 'tool_call',
    title: 'Decomposing case into verifiable tasks',
    detail: 'Building a work plan with explicit ownership, evidence requirements and policy scope.',
    tool: 'case.decompose',
    delayMs: 540,
    taskIndex: 0,
  });
  push({
    agent: 'planner',
    type: 'tool_result',
    title: 'Investigation plan created',
    detail: `5 workstreams queued · ${c.policyCodes.length} policy instrument${
      c.policyCodes.length === 1 ? '' : 's'
    } in scope · ${c.documents.length} document${c.documents.length === 1 ? '' : 's'} for extraction.`,
    tool: 'case.decompose',
    meta: { tasks: 5, policies: c.policyCodes.length, documents: c.documents.length },
    delayMs: 640,
    taskIndex: 0,
  });
  push({
    agent: 'planner',
    type: 'handoff',
    title: 'Planner → Policy Researcher',
    detail: 'Retrieve the governing sections, preserving verbatim excerpts and section identifiers for citation.',
    delayMs: 480,
    taskIndex: 0,
    stageEnd: true,
  });

  // ── Policy Researcher ────────────────────────────────────────────────────
  push({
    agent: 'policy',
    type: 'thought',
    title: 'Forming retrieval queries',
    detail: `Query built from case narrative, extracted field labels and document names. Scope: ${c.policyCodes.join(
      ', ',
    )}.`,
    delayMs: 420,
    taskIndex: 1,
    stageStart: true,
  });
  push({
    agent: 'policy',
    type: 'tool_call',
    title: 'Searching policy corpus',
    detail: `rag.search("${Object.keys(c.declaredFacts).slice(0, 4).join(' · ')}") · lexical + tag expansion`,
    tool: 'rag.search',
    delayMs: 760,
    taskIndex: 1,
  });
  push({
    agent: 'policy',
    type: 'retrieval',
    title: `${rec.policyRefs.length} policy sections retrieved`,
    detail: policyList,
    tool: 'rag.search',
    meta: {
      sections: rec.policyRefs.length,
      topScore: rec.policyRefs[0]?.relevance ?? 0,
      mode: 'simulation',
    },
    delayMs: 720,
    taskIndex: 1,
  });
  push({
    agent: 'policy',
    type: 'thought',
    title: 'Selecting the governing clause',
    detail: rec.policyRefs[0]
      ? `${rec.policyRefs[0].code} §${rec.policyRefs[0].sectionId} — “${rec.policyRefs[0].sectionTitle}” is the highest-relevance authority for this case. Excerpt retained verbatim; no paraphrased citations.`
      : 'No in-scope policy section matched. This will be surfaced as an evidence gap rather than inferred.',
    delayMs: 620,
    taskIndex: 1,
  });
  push({
    agent: 'policy',
    type: 'tool_result',
    title: 'Citations staged for verification',
    detail: `${rec.verification.policySections} sections staged · ${new Set(
      rec.policyRefs.map((r) => r.code),
    ).size} instrument(s) · exact section references recorded.`,
    tool: 'citation.extract',
    delayMs: 460,
    taskIndex: 1,
  });
  push({
    agent: 'policy',
    type: 'handoff',
    title: 'Policy Researcher → Data Analyst',
    detail: 'Cross-check every declared field against the submitted documents and flag conflicts.',
    delayMs: 430,
    taskIndex: 1,
    stageEnd: true,
  });

  // ── Data Analyst ─────────────────────────────────────────────────────────
  push({
    agent: 'analyst',
    type: 'tool_call',
    title: 'Extracting labelled fields from documents',
    detail: `records.extract(${c.documents.length} document${c.documents.length === 1 ? '' : 's'}) · text layer only`,
    tool: 'records.extract',
    delayMs: 420,
    taskIndex: 2,
    stageStart: true,
  });
  push({
    agent: 'analyst',
    type: 'tool_result',
    title: 'Document extraction complete',
    detail: `${parsed}/${c.documents.length} parsed · ${Object.keys(
      analysis.facts,
    ).length} fields extracted · ${unreadable} unreadable. Unreadable documents are treated as gaps, not guessed.`,
    tool: 'records.extract',
    meta: { parsed, total: c.documents.length, fields: Object.keys(analysis.facts).length },
    delayMs: 680,
    taskIndex: 2,
  });
  push({
    agent: 'analyst',
    type: 'tool_call',
    title: 'Cross-checking records for contradictions',
    detail: 'Comparing overlapping fields across documents; normalising names, addresses and numeric values.',
    tool: 'contradiction.detect',
    delayMs: 640,
    taskIndex: 2,
  });
  if (firstContradiction) {
    push({
      agent: 'analyst',
      type: 'alert',
      title: `${rec.contradictions.length} contradiction${
        rec.contradictions.length === 1 ? '' : 's'
      } detected`,
      detail: `${firstContradiction.label}: “${firstContradiction.valueA}” vs “${firstContradiction.valueB}”. Conservative value carried forward.`,
      meta: { contradictions: rec.contradictions.length, severity: firstContradiction.severity },
      delayMs: 720,
      taskIndex: 2,
    });
  } else {
    push({
      agent: 'analyst',
      type: 'thought',
      title: 'No cross-record contradictions found',
      detail: `Overlapping fields agree across ${parsed} parsed document${parsed === 1 ? '' : 's'}.`,
      delayMs: 560,
      taskIndex: 2,
    });
  }
  push({
    agent: 'analyst',
    type: 'tool_result',
    title: 'Evidence gaps indexed',
    detail: `${rec.missing.length} gap${rec.missing.length === 1 ? '' : 's'} recorded${
      rec.missing.filter((m) => m.blocking).length
        ? ` · ${rec.missing.filter((m) => m.blocking).length} blocking`
        : ''
    }. ${rec.verification.documentQuotes} direct document quotation${
      rec.verification.documentQuotes === 1 ? '' : 's'
    } available.`,
    tool: 'records.crosscheck',
    meta: { missing: rec.missing.length, quotes: rec.verification.documentQuotes },
    delayMs: 580,
    taskIndex: 2,
  });
  push({
    agent: 'analyst',
    type: 'handoff',
    title: 'Data Analyst → Risk Assessor',
    detail: 'Apply the policy rules engine to verified facts and weigh exceptions.',
    delayMs: 430,
    taskIndex: 2,
    stageEnd: true,
  });

  // ── Risk Assessor ────────────────────────────────────────────────────────
  push({
    agent: 'risk',
    type: 'thought',
    title: 'Preparing rule evaluation',
    detail: `${checks.length} checks across ${new Set(checks.map((x) => x.policyCode)).size} instrument(s). Conservative values are used where records conflict.`,
    delayMs: 420,
    taskIndex: 3,
    stageStart: true,
  });
  push({
    agent: 'risk',
    type: 'tool_call',
    title: 'Evaluating policy rules',
    detail: `rules.evaluate(${checks.length} checks) · severity-weighted scoring`,
    tool: 'rules.evaluate',
    delayMs: 700,
    taskIndex: 3,
  });
  push({
    agent: 'risk',
    type: 'tool_result',
    title: 'Rule evaluation complete',
    detail: `${passed} passed · ${failed.length} failed · ${unknown.length} unverified · ${blocking.length} blocking exception${
      blocking.length === 1 ? '' : 's'
    }.`,
    tool: 'rules.evaluate',
    meta: { passed, failed: failed.length, unknown: unknown.length, blocking: blocking.length },
    delayMs: 600,
    taskIndex: 3,
  });
  if (rec.riskLevel === 'high' || rec.riskLevel === 'critical') {
    push({
      agent: 'risk',
      type: 'alert',
      title: `Risk ${rec.riskScore}/100 — ${rec.riskLevel}`,
      detail: firstFail
        ? `${firstFail.title}: ${firstFail.detail}`
        : `${rec.contradictions.length} evidence conflict(s) elevate the case risk.`,
      meta: { riskScore: rec.riskScore, riskLevel: rec.riskLevel },
      delayMs: 700,
      taskIndex: 3,
    });
  } else {
    push({
      agent: 'risk',
      type: 'thought',
      title: `Risk ${rec.riskScore}/100 — ${rec.riskLevel}`,
      detail: 'No blocking exception detected. Risk remains within the delegated review threshold.',
      delayMs: 540,
      taskIndex: 3,
    });
  }
  push({
    agent: 'risk',
    type: 'handoff',
    title: 'Risk Assessor → Verifier Agent',
    detail: 'Independently trace each claim and calibrate confidence before drafting the recommendation.',
    delayMs: 430,
    taskIndex: 3,
    stageEnd: true,
  });

  // ── Verifier ─────────────────────────────────────────────────────────────
  push({
    agent: 'verifier',
    type: 'tool_call',
    title: 'Verifying claims against original evidence',
    detail: `evidence.verify(${checks.length} claims) · comparing extracted values to exact source text`,
    tool: 'evidence.verify',
    delayMs: 430,
    taskIndex: 4,
    stageStart: true,
  });
  push({
    agent: 'verifier',
    type: 'tool_result',
    title: 'Citations checked',
    detail: `${rec.verification.citationsVerified}/${rec.verification.citationsChecked} citations verified · ${
      rec.verification.documentQuotes
    } document quotations · ${rec.verification.unverifiedClaims} unverified claim${
      rec.verification.unverifiedClaims === 1 ? '' : 's'
    }.`,
    tool: 'citation.check',
    meta: {
      checked: rec.verification.citationsChecked,
      verified: rec.verification.citationsVerified,
      quotes: rec.verification.documentQuotes,
    },
    delayMs: 720,
    taskIndex: 4,
  });
  push({
    agent: 'verifier',
    type: 'tool_call',
    title: 'Calibrating confidence',
    detail: 'Coverage, contradictions, unreadable documents and unverified claims are combined into a confidence estimate.',
    tool: 'confidence.calibrate',
    delayMs: 600,
    taskIndex: 4,
  });
  push({
    agent: 'verifier',
    type: 'thought',
    title: `Confidence ${pct(rec.confidence)} · ${rec.confidence >= 0.8 ? 'high' : rec.confidence >= 0.6 ? 'moderate' : 'low'} band`,
    detail:
      unknown.length || rec.contradictions.length
        ? `${unknown.length} unverified claim(s) and ${rec.contradictions.length} contradiction(s) reduce confidence. The recommendation stays within the evidence; gaps are listed for the officer.`
        : 'All material claims are traceable to source text. No confidence penalty remains.',
    delayMs: 640,
    taskIndex: 4,
  });
  push({
    agent: 'verifier',
    type: 'complete',
    title: `Recommendation ready — ${DECISION_LABEL[rec.decision]}`,
    detail: `${rec.headline}. Risk ${rec.riskScore}/100 (${rec.riskLevel}) · confidence ${pct(rec.confidence)} · ${
      rec.verification.citationsVerified
    } verified citations. Awaiting human decision — no consequential action has been taken.`,
    meta: {
      decision: rec.decision,
      confidence: rec.confidence,
      riskScore: rec.riskScore,
      humanApprovalRequired: true,
    },
    delayMs: 780,
    taskIndex: 4,
    stageEnd: true,
    final: true,
  });

  return steps;
}
