import type { AuditEntry, CaseRecord, OfficerDecision } from '@/types';
import { SAMPLE_CASES, SAMPLE_DECISION_META, OFFICERS } from '@/data/sample';
import { analyzeCase } from '@/lib/analysis';
import { makeAuditEntry } from '@/lib/audit';
import { addHours } from '@/lib/utils';

function minutesAfter(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60000).toISOString();
}

export interface SeedState {
  cases: CaseRecord[];
  audit: AuditEntry[];
}

/**
 * Builds the demo dataset. Recommendations are produced by the same local
 * rules engine used for live runs, so seeded evidence is never hand-waved.
 */
export function buildSeedState(): SeedState {
  const cases: CaseRecord[] = SAMPLE_CASES.map((c) => ({
    ...c,
    declaredFacts: { ...c.declaredFacts },
    documents: c.documents.map((d) => ({ ...d })),
    tags: c.tags.map((t) => ({ ...t })),
  }));

  const audits: Array<Omit<AuditEntry, 'id' | 'seq' | 'hash' | 'prevHash'> & { ts?: string }> = [];

  cases.forEach((c) => {
    audits.push({
      ts: c.createdAt,
      caseId: c.id,
      caseRef: c.ref,
      actorType: 'human',
      actorId: 'OFF-1077',
      actorName: 'Ravi Menon · Intake Officer',
      category: 'case',
      action: 'Case registered',
      detail: `${c.ref} created from ${c.channel}. Priority ${c.priority}. SLA due ${new Date(
        c.dueAt,
      ).toLocaleDateString('en-IN')}.`,
      meta: { caseType: c.type, priority: c.priority },
    });

    c.documents.forEach((d) => {
      audits.push({
        ts: d.uploadedAt,
        caseId: c.id,
        caseRef: c.ref,
        actorType: 'system',
        actorId: 'SYS-INGEST',
        actorName: 'Document ingestion service',
        category: 'case',
        action: 'Document parsed',
        detail: `${d.name} · ${d.sizeKb} KB · parse status ${d.parseStatus} · checksum ${d.checksum}.`,
        meta: { documentId: d.id, kind: d.kind, checksum: d.checksum },
      });
    });

    if (c.status === 'queued' || c.status === 'intake') {
      return;
    }

    const analysis = analyzeCase(c);
    const recAt = minutesAfter(c.submittedAt, 24);
    const recommendation = { ...analysis.recommendation, generatedAt: recAt };
    c.recommendation = recommendation;
    c.runId = `seed-run-${c.id}`;

    const checks = recommendation.rules;
    const passed = checks.filter((x) => x.status === 'pass').length;
    const failed = checks.filter((x) => x.status === 'fail');
    const unknown = checks.filter((x) => x.status === 'unknown');

    audits.push({
      ts: minutesAfter(c.submittedAt, 6),
      caseId: c.id,
      caseRef: c.ref,
      actorType: 'agent',
      actorId: 'planner',
      actorName: 'Planner Agent',
      category: 'agent',
      action: 'Case decomposed',
      detail: `5 workstreams created. Policy scope: ${c.policyCodes.join(', ')}. ${c.documents.length} documents registered for extraction.`,
      meta: { mode: 'simulation', tasks: 5 },
    });
    audits.push({
      ts: minutesAfter(c.submittedAt, 9),
      caseId: c.id,
      caseRef: c.ref,
      actorType: 'agent',
      actorId: 'policy',
      actorName: 'Policy Researcher',
      category: 'retrieval',
      action: 'Policy sections retrieved',
      detail: `${recommendation.policyRefs.length} sections retrieved. Top: ${
        recommendation.policyRefs
          .slice(0, 3)
          .map((r) => `${r.code} §${r.sectionId} (${Math.round(r.relevance * 100)}%)`)
          .join('; ') || 'none'
      }.`,
      meta: { tool: 'rag.search', mode: 'simulation' },
    });
    audits.push({
      ts: minutesAfter(c.submittedAt, 12),
      caseId: c.id,
      caseRef: c.ref,
      actorType: 'agent',
      actorId: 'analyst',
      actorName: 'Data Analyst',
      category: 'agent',
      action: 'Records cross-checked',
      detail: `${analysis.checks.length} rule inputs mapped. ${recommendation.contradictions.length} contradiction(s), ${recommendation.missing.length} evidence gap(s). ${
        recommendation.verification.documentQuotes
      } quotations traced to source documents.`,
      meta: {
        tool: 'records.crosscheck',
        contradictions: recommendation.contradictions.length,
        missing: recommendation.missing.length,
      },
    });
    audits.push({
      ts: minutesAfter(c.submittedAt, 15),
      caseId: c.id,
      caseRef: c.ref,
      actorType: 'agent',
      actorId: 'risk',
      actorName: 'Risk Assessor',
      category: 'agent',
      action: 'Rules evaluated',
      detail: `${passed} passed · ${failed.length} failed · ${unknown.length} unverified. Weighted risk ${recommendation.riskScore}/100 (${recommendation.riskLevel}).`,
      meta: { tool: 'rules.evaluate', riskScore: recommendation.riskScore },
    });
    audits.push({
      ts: recAt,
      caseId: c.id,
      caseRef: c.ref,
      actorType: 'agent',
      actorId: 'verifier',
      actorName: 'Verifier Agent',
      category: 'recommendation',
      action: 'Recommendation generated',
      detail: `${recommendation.headline}. Confidence ${Math.round(
        recommendation.confidence * 100,
      )}%. ${recommendation.verification.citationsVerified}/${
        recommendation.verification.citationsChecked
      } citations verified. Engine ${recommendation.engine} (simulation).`,
      meta: {
        decision: recommendation.decision,
        confidence: recommendation.confidence,
        riskScore: recommendation.riskScore,
        checksum: recommendation.verification.checksum,
        mode: 'simulation',
      },
    });

    const meta = SAMPLE_DECISION_META[c.id];
    if (meta) {
      const decisionTs = new Date(
        new Date(c.submittedAt).getTime() + meta.decidedHoursAfterSubmission * 3600000,
      ).toISOString();
      const decision: OfficerDecision = {
        id: `decision-${c.id}`,
        caseId: c.id,
        recommendationId: recommendation.id,
        action: meta.action,
        finalDecision: meta.finalDecision,
        officerId: OFFICERS.primary.id,
        officerName: OFFICERS.primary.name,
        officerTitle: OFFICERS.primary.title,
        officerRole: OFFICERS.primary.role,
        timestamp: decisionTs,
        reasoning: meta.reasoning,
        editedSummary: meta.editedSummary,
        editedConditions: meta.editedConditions,
        escalatedTo: meta.escalatedTo,
        agreedWithAi: meta.agreedWithAi,
        attribution: `Digitally signed by ${OFFICERS.primary.name} (${OFFICERS.primary.id}) · session verified · immutable audit entry`,
      };
      c.decision = decision;
      c.lastActivityAt = decisionTs;
      audits.push({
        ts: decisionTs,
        caseId: c.id,
        caseRef: c.ref,
        actorType: 'human',
        actorId: decision.officerId,
        actorName: `${decision.officerName} · ${decision.officerTitle}`,
        category: 'human',
        action:
          meta.action === 'escalate'
            ? 'Case escalated'
            : meta.action === 'edit'
              ? 'Recommendation edited and approved'
              : 'Decision confirmed',
        detail: `${meta.reasoning} Final outcome: ${meta.finalDecision}.${
          meta.editedSummary ? ` Edited summary: ${meta.editedSummary}` : ''
        }${meta.escalatedTo ? ` Escalated to ${meta.escalatedTo}.` : ''} AI alignment: ${
          meta.agreedWithAi ? 'accepted as recommended' : 'officer changed the recommendation'
        }.`,
        meta: {
          finalDecision: meta.finalDecision,
          agreedWithAi: meta.agreedWithAi,
          recommendationId: recommendation.id,
        },
      });
    } else {
      c.lastActivityAt = recAt;
    }
  });

  const sorted = audits.sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
  const entries: AuditEntry[] = [];
  sorted.forEach((draft) => {
    entries.push(makeAuditEntry(entries[entries.length - 1], draft));
  });

  return { cases, audit: entries };
}

export const SEED_CREATED_AT = addHours(-1);
