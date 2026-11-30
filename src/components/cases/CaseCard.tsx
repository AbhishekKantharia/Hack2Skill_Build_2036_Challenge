import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight, Clock3, FileText, Sparkles, Users } from 'lucide-react';
import type { CaseRecord } from '@/types';
import { Badge, ConfidenceMeter, DecisionBadge, RiskBadge, StatusBadge } from '@/components/ui/core';
import { AgentPipeline } from '@/components/agents/AgentVisuals';
import { cn, formatDate, maskName, relativeTime } from '@/lib/utils';
import { CASE_TYPE_META } from '@/data/policies';
import { slaStatus } from '@/lib/metrics';

export function CaseCard({
  caseRecord,
  privacyMode,
  showRecommendation = true,
}: {
  caseRecord: CaseRecord;
  privacyMode?: boolean;
  showRecommendation?: boolean;
}) {
  const rec = caseRecord.recommendation;
  const sla = slaStatus(caseRecord);
  const applicant = privacyMode ? maskName(caseRecord.applicant.name) : caseRecord.applicant.name;

  return (
    <Link
      to={caseRecord.status === 'awaiting_review' ? `/approvals?case=${caseRecord.id}` : `/cases/${caseRecord.id}`}
      className="group block rounded-2xl border border-white/[0.075] bg-white/[0.022] p-4 transition-all hover:border-white/[0.14] hover:bg-white/[0.04]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[10px] text-slate-500">{caseRecord.ref}</span>
          <StatusBadge status={caseRecord.status} live />
        </div>
        <span
          className={cn(
            'flex shrink-0 items-center gap-1 text-[9px]',
            sla.tone === 'breach' ? 'text-rose-300' : sla.tone === 'warn' ? 'text-amber-300' : 'text-slate-500',
          )}
        >
          <Clock3 size={10} />
          {sla.label}
        </span>
      </div>

      <h3 className="mt-2 line-clamp-2 text-[13px] font-medium leading-snug text-slate-200 group-hover:text-white">
        {caseRecord.title}
      </h3>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Users size={10} /> {applicant}
        </span>
        <span className="text-slate-700">·</span>
        <span>{CASE_TYPE_META[caseRecord.type]?.label ?? caseRecord.type}</span>
        <span className="text-slate-700">·</span>
        <span>{caseRecord.jurisdiction}</span>
      </p>

      {showRecommendation && rec && (
        <div className="mt-3 space-y-2.5 rounded-xl border border-white/[0.06] bg-[#070C1B]/55 p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <DecisionBadge decision={rec.decision} />
            <RiskBadge level={rec.riskLevel} score={rec.riskScore} />
            {caseRecord.decision && (
              <Badge tone={caseRecord.decision.agreedWithAi ? 'emerald' : 'violet'}>
                {caseRecord.decision.agreedWithAi ? 'AI accepted' : 'AI overridden'}
              </Badge>
            )}
          </div>
          <ConfidenceMeter value={rec.confidence} size="sm" />
          <div className="flex items-center justify-between text-[9px] text-slate-600">
            <span>
              {rec.evidence.length} evidence ·{' '}
              {rec.verification.citationsVerified}/{rec.verification.citationsChecked} citations verified
            </span>
            <span className="inline-flex items-center gap-0.5 text-blue-300/80 opacity-0 transition-opacity group-hover:opacity-100">
              Open <ChevronRight size={10} />
            </span>
          </div>
        </div>
      )}

      {!rec && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-white/[0.09] bg-white/[0.012] px-2.5 py-2 text-[10px] text-slate-500">
          <FileText size={11} />
          {caseRecord.status === 'investigating' ? (
            <>
              <span className="inline-flex items-center gap-1 text-blue-300">
                <Sparkles size={10} className="animate-pulse" /> Agents investigating
              </span>
            </>
          ) : (
            <>No recommendation yet · {caseRecord.documents.length} document(s) attached</>
          )}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between">
        <span className="text-[9px] text-slate-600">Updated {relativeTime(caseRecord.lastActivityAt)}</span>
        {caseRecord.status === 'awaiting_review' ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-300">
            Review decision <ArrowRight size={11} />
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
            Open case <ChevronRight size={11} />
          </span>
        )}
      </div>
    </Link>
  );
}

export function AgentStrip({ caseRecord }: { caseRecord: CaseRecord }) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.018] px-3 py-2.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">Agent coverage</span>
        <span className="font-mono text-[9px] text-slate-600">
          {caseRecord.documents.length} doc · {formatDate(caseRecord.submittedAt)}
        </span>
      </div>
      <AgentPipeline compact completed={caseRecord.recommendation ? ['planner', 'policy', 'analyst', 'risk', 'verifier'] : []} />
    </div>
  );
}
