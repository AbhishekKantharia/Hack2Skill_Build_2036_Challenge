import type {
  AgentFinding,
  CaseAnalysis,
  CaseRecord,
  Decision,
  EvidenceItem,
  FactValue,
  MissingInfo,
  PolicyRule,
  Recommendation,
  RiskFactor,
  RiskLevel,
  RuleCheck,
} from '@/types';
import { policiesForCase, CASE_TYPE_META } from '@/data/policies';
import { retrievePolicies } from '@/lib/retrieval';
import { KEY_LABEL, extractCaseFacts } from '@/lib/extraction';
import {
  clamp,
  formatDate,
  pct,
  stableHash,
} from '@/lib/utils';

const DECISION_HEADLINE: Record<Decision, string> = {
  approve: 'Approve application',
  approve_with_conditions: 'Approve with conditions',
  request_information: 'Request additional information',
  escalate: 'Escalate for senior review',
  reject: 'Reject application',
};

const DECISION_LABEL: Record<Decision, string> = {
  approve: 'Approve',
  approve_with_conditions: 'Conditional approval',
  request_information: 'Request information',
  escalate: 'Escalate',
  reject: 'Reject',
};

const BASE_RISK: Record<CaseRecord['type'], number> = {
  permit: 12,
  benefits: 10,
  grievance: 8,
  compliance: 24,
  verification: 10,
};

const PRIORITY_POINTS: Record<CaseRecord['priority'], number> = {
  low: 0,
  medium: 2,
  high: 6,
  critical: 10,
};

function isDateLike(value: FactValue): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function formatFact(key: string, value: FactValue): string {
  if (value === null || value === undefined || value === '') return 'not recorded';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    if (key.includes('income') || key.includes('turnover') || key === 'premises_area_sqft') {
      return new Intl.NumberFormat('en-IN').format(value);
    }
    return String(value);
  }
  if (isDateLike(value)) return formatDate(value);
  return String(value);
}

function evaluateRule(rule: PolicyRule, facts: Record<string, FactValue>): 'pass' | 'fail' | 'unknown' {
  const raw = facts[rule.factKey];
  if (raw === undefined || raw === null || raw === '') return 'unknown';

  const today = new Date().toISOString().slice(0, 10);

  switch (rule.op) {
    case 'exists':
      return String(raw).trim().length > 0 ? 'pass' : 'fail';
    case 'eq':
      if (typeof rule.value === 'boolean') return Boolean(raw) === rule.value ? 'pass' : 'fail';
      return String(raw).toLowerCase() === String(rule.value).toLowerCase() ? 'pass' : 'fail';
    case 'neq':
      if (typeof rule.value === 'boolean') return Boolean(raw) !== rule.value ? 'pass' : 'fail';
      return String(raw).toLowerCase() !== String(rule.value).toLowerCase() ? 'pass' : 'fail';
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').match(/-?\d+(\.\d+)?/)?.[0]);
      const target = Number(rule.value);
      if (Number.isNaN(n) || Number.isNaN(target)) return 'unknown';
      if (rule.op === 'gt') return n > target ? 'pass' : 'fail';
      if (rule.op === 'gte') return n >= target ? 'pass' : 'fail';
      if (rule.op === 'lt') return n < target ? 'pass' : 'fail';
      return n <= target ? 'pass' : 'fail';
    }
    case 'valid_after': {
      if (!isDateLike(raw)) return 'unknown';
      return String(raw) > today ? 'pass' : 'fail';
    }
    case 'within_days': {
      if (!isDateLike(raw)) return 'unknown';
      const d = new Date(`${raw}T00:00:00Z`).getTime();
      const now = Date.now();
      const days = Number(rule.value);
      if (Number.isNaN(d)) return 'unknown';
      return d <= now + 86400000 && d >= now - days * 86400000 ? 'pass' : 'fail';
    }
    case 'includes': {
      if (!Array.isArray(raw)) return 'unknown';
      return raw.map(String).includes(String(rule.value)) ? 'pass' : 'fail';
    }
    default:
      return 'unknown';
  }
}

function riskLevelFrom(score: number): RiskLevel {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 30) return 'medium';
  return 'low';
}

export type AnalysisResult = CaseAnalysis & { recommendation: Recommendation };

export function analyzeCase(c: CaseRecord): AnalysisResult {
  const policies = policiesForCase(c.policyCodes);
  const extraction = extractCaseFacts(c);
  const retrieval = retrievePolicies(c, policies);
  const { facts, provenance, contradictions, parsedDocs, unreadableDocs } = extraction;

  const checks: RuleCheck[] = [];
  policies.forEach((policy) => {
    policy.rules.forEach((rule) => {
      const section = policy.sections.find((s) => s.id === rule.sectionId);
      const status = evaluateRule(rule, facts);
      const prov = provenance[rule.factKey];
      const display = prov ? formatFact(rule.factKey, prov.value) : 'not recorded';
      let detail: string;
      if (status === 'pass') {
        detail = prov?.source === 'document'
          ? `${rule.passDetail} Evidence: ${display} (${prov.documentName}, ${prov.location}).`
          : `${rule.passDetail} Recorded value: ${display}.`;
      } else if (status === 'fail') {
        detail = `${rule.failureDetail} Recorded: ${display}${
          prov ? ` (${prov.documentName}${prov.location ? `, ${prov.location}` : ''})` : ''
        }.`;
      } else {
        detail = `No verifiable “${KEY_LABEL(rule.factKey)}” was found in the submitted file. ${
          rule.question ?? 'Additional documentary verification is required.'
        }`;
      }
      checks.push({
        id: rule.id,
        title: rule.title,
        description: rule.description,
        severity: rule.severity,
        status,
        detail,
        factKey: rule.factKey,
        value: facts[rule.factKey] ?? null,
        weight: rule.weight,
        policyCode: policy.code,
        policyTitle: policy.title,
        sectionId: rule.sectionId,
        sectionTitle: section?.heading ?? 'Policy section',
        question: rule.question,
        condition: rule.condition,
        hard: rule.hard,
      });
    });
  });

  const failed = checks.filter((ch) => ch.status === 'fail');
  const unknown = checks.filter((ch) => ch.status === 'unknown');
  const blockingFail = failed.filter((ch) => ch.severity === 'blocking');
  const blockingUnknown = unknown.filter((ch) => ch.severity === 'blocking');
  const materialFail = failed.filter((ch) => ch.severity === 'material');
  const materialUnknown = unknown.filter((ch) => ch.severity === 'material');
  const advisoryFail = failed.filter((ch) => ch.severity === 'advisory');
  const hardFail = failed.filter((ch) => ch.hard);

  const riskFactors: RiskFactor[] = [
    {
      id: 'risk-baseline',
      label: `Inherent ${CASE_TYPE_META[c.type]?.label.toLowerCase() ?? c.type} complexity`,
      points: BASE_RISK[c.type],
      kind: 'baseline',
    },
  ];
  if (PRIORITY_POINTS[c.priority] > 0) {
    riskFactors.push({
      id: 'risk-priority',
      label: `${c.priority[0].toUpperCase()}${c.priority.slice(1)} priority queue`,
      points: PRIORITY_POINTS[c.priority],
      kind: 'priority',
    });
  }
  failed.forEach((ch) => {
    const pts = Math.round(ch.weight * (ch.severity === 'blocking' ? 1 : ch.severity === 'material' ? 0.85 : 0.5));
    riskFactors.push({
      id: `risk-rule-${ch.id}`,
      label: `Policy exception: ${ch.title}`,
      points: pts,
      kind: 'rule',
    });
  });
  if (hardFail.length) {
    riskFactors.push({
      id: 'risk-hard',
      label: 'Disqualifying condition established',
      points: 20,
      kind: 'rule',
    });
  }
  contradictions.forEach((con) => {
    riskFactors.push({
      id: `risk-con-${con.id}`,
      label: `Evidence conflict: ${con.label}`,
      points: con.severity === 'material' ? 9 : 3,
      kind: 'contradiction',
    });
  });
  unknown.forEach((ch) => {
    riskFactors.push({
      id: `risk-unknown-${ch.id}`,
      label: `Unverified condition: ${ch.title}`,
      points: ch.severity === 'blocking' ? 6 : ch.severity === 'material' ? 3 : 1,
      kind: 'missing',
    });
  });
  if (unreadableDocs > 0) {
    riskFactors.push({
      id: 'risk-parse',
      label: `${unreadableDocs} unreadable document${unreadableDocs > 1 ? 's' : ''}`,
      points: Math.min(16, unreadableDocs * 8),
      kind: 'parsing',
    });
  }

  const riskScore = clamp(Math.round(riskFactors.reduce((sum, f) => sum + f.points, 0)), 4, 98);
  const riskLevel = riskLevelFrom(riskScore);

  // ── Decision policy ───────────────────────────────────────────────────────
  let decision: Decision;
  if (hardFail.length > 0) {
    decision = 'reject';
  } else if (blockingFail.length > 0) {
    decision = 'escalate';
  } else if (riskLevel === 'critical') {
    decision = 'escalate';
  } else if (blockingUnknown.length > 0) {
    decision = 'request_information';
  } else if (materialFail.length > 0) {
    decision = 'approve_with_conditions';
  } else if (materialUnknown.length > 0) {
    decision = 'request_information';
  } else if (advisoryFail.some((ch) => ch.condition)) {
    decision = 'approve_with_conditions';
  } else if (unknown.length > 0) {
    decision = 'request_information';
  } else {
    decision = 'approve';
  }

  // ── Missing information ──────────────────────────────────────────────────
  const missing: MissingInfo[] = [];
  unknown.forEach((ch) => {
    if (missing.some((m) => m.id === `missing-${ch.factKey}`)) return;
    missing.push({
      id: `missing-${ch.factKey}`,
      label: ch.title,
      detail: `${ch.question ?? `Verification required for ${KEY_LABEL(ch.factKey)}.`} Cited: ${ch.policyCode} §${ch.sectionId}.`,
      blocking: ch.severity === 'blocking',
      kind: 'verification',
    });
  });
  if (c.documents.length === 0) {
    missing.push({
      id: 'missing-documents',
      label: 'No supporting documents',
      detail: 'No documents are attached to this case. The recommendation is based on declared fields only and cannot be treated as evidence-verified.',
      blocking: true,
      kind: 'document',
    });
  }
  c.documents
    .filter((d) => d.parseStatus !== 'parsed')
    .forEach((d) => {
      missing.push({
        id: `missing-doc-${d.id}`,
        label: `Unreadable document: ${d.name}`,
        detail:
          'The document could not be parsed into text. Upload a text layer or run OCR before relying on it as evidence.',
        blocking: c.documents.every((doc) => doc.parseStatus !== 'parsed'),
        kind: 'document',
      });
    });

  // ── Evidence mapping ─────────────────────────────────────────────────────
  const evidence: EvidenceItem[] = checks.map((ch) => {
    const prov = provenance[ch.factKey];
    const verified = prov?.source === 'document' && !!prov.quote;
    return {
      id: `ev-${ch.id}`,
      kind: prov?.source === 'document' ? 'document' : prov?.source === 'system' ? 'system' : 'declared',
      label: `${ch.title} — ${ch.status === 'pass' ? 'satisfied' : ch.status === 'fail' ? 'exception' : 'unverified'}`,
      quote: prov?.quote ?? null,
      sourceName: prov?.documentName ?? 'No documentary source',
      sourceId: prov?.documentId ?? null,
      location: prov?.location ?? '—',
      policyCode: ch.policyCode,
      supports: ch.status === 'pass' ? 'supports' : ch.status === 'fail' ? 'contradicts' : 'neutral',
      verification: verified ? 'verified' : prov?.source === 'system' ? 'verified' : prov ? 'declared' : 'unverified',
    };
  });

  const policyRefs = retrieval.map((hit) => ({
    code: hit.policyCode,
    title: hit.policyTitle,
    sectionId: hit.sectionId,
    sectionTitle: hit.sectionTitle,
    excerpt: hit.excerpt,
    relevance: hit.score,
  }));

  const documentQuotes = evidence.filter((e) => e.kind === 'document' && e.quote).length;
  const verifiedChecks = checks.filter((ch) => provenance[ch.factKey]);
  const unverifiedClaims = unknown.length + evidence.filter((e) => e.verification === 'unverified').length;

  // ── Confidence ───────────────────────────────────────────────────────────
  const coverage = checks.length ? verifiedChecks.length / checks.length : 0;
  let confidence = 0.56 + coverage * 0.42;
  unknown.forEach((ch) => {
    confidence -= ch.severity === 'blocking' ? 0.08 : ch.severity === 'material' ? 0.045 : 0.02;
  });
  contradictions.forEach((con) => {
    confidence -= con.severity === 'material' ? 0.06 : 0.025;
  });
  confidence -= unreadableDocs * 0.06;
  if (c.documents.length === 0) confidence -= 0.18;
  confidence = Math.round(clamp(confidence, 0.31, 0.97) * 100) / 100;

  // ── Narrative ────────────────────────────────────────────────────────────
  const passed = checks.filter((ch) => ch.status === 'pass').length;
  const typeLabel = CASE_TYPE_META[c.type]?.label ?? c.type;
  const decisionExplanation: Record<Decision, string> = {
    approve:
      'All material and blocking conditions are satisfied on the current evidence, so approval is recommended.',
    approve_with_conditions:
      'The identified exceptions are material but curable under the cited provisions, so a conditional approval is recommended with written conditions.',
    request_information:
      'At least one material condition cannot be verified from the current file. An information request is recommended rather than an uninformed decision.',
    escalate:
      'A blocking exception or critical risk is present. The case is outside the delegated authority of an automated or first-line determination and requires senior review.',
    reject:
      'A disqualifying condition is established on the evidence. Approval is not legally available on the current record.',
  };

  const summary = `${c.ref} · ${c.applicant.name} — ${typeLabel.toLowerCase()} assessed against ${policies.length} policy instrument${policies.length === 1 ? '' : 's'}. ${passed}/${checks.length} checks passed${
    failed.length ? `, ${failed.length} exception${failed.length === 1 ? '' : 's'} identified` : ''
  }${contradictions.length ? `, ${contradictions.length} evidence conflict${contradictions.length === 1 ? '' : 's'} detected` : ''}. ${
    decisionExplanation[decision]
  } Risk is assessed at ${riskScore}/100 (${riskLevel}); evidence-backed confidence is ${pct(confidence)}.`;

  const rationale: string[] = [];
  if (failed.length) {
    failed
      .slice(0, 4)
      .forEach((ch) =>
        rationale.push(
          `${ch.title}: ${ch.detail} Authority: ${ch.policyCode} §${ch.sectionId}.`,
        ),
      );
  }
  if (contradictions.length) {
    contradictions
      .slice(0, 3)
      .forEach((con) =>
        rationale.push(
          `Contradiction in ${con.label}: “${con.valueA}” vs “${con.valueB}”. ${con.detail}`,
        ),
      );
  }
  if (missing.length) {
    rationale.push(
      `${missing.length} information gap${missing.length === 1 ? '' : 's'} recorded, including ${
        missing[0].label.toLowerCase()
      }. Gaps are not inferred away — they reduce confidence and, where blocking, prevent a favourable decision.`,
    );
  }
  if (!failed.length && !contradictions.length && !missing.length) {
    rationale.push(
      `All ${checks.length} policy checks satisfied with documentary or system evidence. No contradictions were found across ${parsedDocs} parsed document${parsedDocs === 1 ? '' : 's'}.`,
    );
  }
  rationale.push(
    `Confidence ${pct(confidence)} derives from ${coverage === 1 ? 'complete' : `${Math.round(coverage * 100)}%`} field-to-source coverage across ${checks.length} checks, ${documentQuotes} document quotations and ${policyRefs.length} policy sections. ${
      contradictions.length || unknown.length
        ? 'Contradictions and unverified claims reduce the confidence score.'
        : 'No unverified material claims remain.'
    }`,
  );

  const conditions: string[] = [];
  if (decision === 'approve_with_conditions') {
    failed.forEach((ch) => {
      if (ch.condition) conditions.push(`${ch.condition} (${ch.policyCode} §${ch.sectionId})`);
    });
    if (!conditions.length) {
      conditions.push('Compliance with all cited policy sections is to be confirmed at the next inspection.');
    }
  }

  const agentFindings: AgentFinding[] = [
    {
      agent: 'planner',
      label: 'Case plan',
      status: unreadableDocs ? 'attention' : 'clear',
      detail: `Decomposed into 5 workstreams · ${policies.length} policy instruments in scope · ${c.documents.length} documents registered.`,
    },
    {
      agent: 'policy',
      label: 'Policy retrieval',
      status: retrieval.length ? 'clear' : 'attention',
      detail: `${retrieval.length} sections retrieved; highest lexical relevance ${pct(
        retrieval[0]?.score ?? 0,
      )}.`,
    },
    {
      agent: 'analyst',
      label: 'Record analysis',
      status: contradictions.some((x) => x.severity === 'material')
        ? 'blocked'
        : missing.length
          ? 'attention'
          : 'clear',
      detail: `${extraction.extractedFields} fields extracted from ${parsedDocs}/${c.documents.length} documents · ${contradictions.length} contradiction(s) · ${missing.length} gap(s).`,
    },
    {
      agent: 'risk',
      label: 'Risk assessment',
      status: riskLevel === 'critical' ? 'blocked' : riskLevel === 'high' ? 'attention' : 'clear',
      detail: `Risk ${riskScore}/100 (${riskLevel}) · ${blockingFail.length} blocking, ${materialFail.length} material exception(s).`,
    },
    {
      agent: 'verifier',
      label: 'Evidence verification',
      status: unverifiedClaims ? 'attention' : 'clear',
      detail: `${verifiedChecks.length}/${checks.length} checks traced to source · ${documentQuotes} document quotes · ${unverifiedClaims} unverified claim(s).`,
    },
  ];

  const verification = {
    citationsChecked: checks.length + policyRefs.length,
    citationsVerified: verifiedChecks.length + policyRefs.length,
    unverifiedClaims,
    policySections: policyRefs.length,
    documentQuotes,
    checksum: stableHash(
      [
        c.id,
        ...policyRefs.map((p) => `${p.code}§${p.sectionId}`),
        ...evidence.map((e) => `${e.id}:${e.quote ?? e.verification}`),
        ...checks.map((ch) => `${ch.id}:${ch.status}:${String(ch.value)}`),
      ].join('|'),
    ),
  };

  const recommendation: Recommendation = {
    id: `rec-${c.id}-${stableHash(`${c.id}${checks.map((x) => x.status).join('')}${contradictions.length}`).slice(0, 6)}`,
    caseId: c.id,
    generatedAt: new Date().toISOString(),
    decision,
    headline: DECISION_HEADLINE[decision],
    summary,
    rationale,
    conditions,
    confidence,
    riskScore,
    riskLevel,
    rules: checks,
    evidence,
    policyRefs,
    contradictions,
    missing,
    riskFactors,
    agentFindings,
    verification,
    mode: 'simulation',
    engine: 'agentgrid-deterministic-rules-v1',
    disclaimer:
      'Demonstration output generated by a deterministic local rules + retrieval engine. No LLM was invoked. Policy corpus and documents are labelled demo data.',
  };

  const analysis: CaseAnalysis = {
    caseRecord: c,
    facts,
    provenance,
    checks,
    retrieval,
    evidence,
    contradictions,
    missing,
    riskFactors,
    riskScore,
    riskLevel,
    confidence,
    decision,
    conditions,
    rationale,
    summary,
    headline: DECISION_HEADLINE[decision],
    agentFindings,
    verification,
  };

  return { ...analysis, recommendation };
}

export { DECISION_HEADLINE, DECISION_LABEL };
