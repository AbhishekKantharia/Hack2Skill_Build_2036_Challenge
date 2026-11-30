import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Gavel,
  PenLine,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  XCircle,
} from 'lucide-react';
import type { CaseRecord, Decision, OfficerDecision, Recommendation } from '@/types';
import { useAppStore, type DecisionInput } from '@/store/useAppStore';
import {
  Avatar,
  Badge,
  Button,
  DecisionBadge,
  Field,
  Input,
  Modal,
  Select,
  Textarea,
} from '@/components/ui/core';
import { cn, formatDateTime, maskName } from '@/lib/utils';

const DECISION_LABELS: Record<Decision, string> = {
  approve: 'Approve',
  approve_with_conditions: 'Approve with conditions',
  request_information: 'Request information',
  escalate: 'Escalate',
  reject: 'Reject',
};

const DECISION_HINTS: Record<Decision, string> = {
  approve: 'Application may proceed as submitted.',
  approve_with_conditions: 'Approval subject to written, enforceable conditions.',
  request_information: 'Return to the applicant with a specific evidence request.',
  escalate: 'Refer outside the delegated authority of first-line review.',
  reject: 'A disqualifying condition prevents approval.',
};

const ACTION_META: Record<
  DecisionInput['action'],
  { label: string; description: string; icon: typeof CheckCircle2; tone: string }
> = {
  approve: {
    label: 'Accept recommendation',
    description: 'Sign the AI recommendation unchanged.',
    icon: CheckCircle2,
    tone: 'emerald',
  },
  edit: {
    label: 'Modify decision',
    description: 'Change the outcome, wording or conditions.',
    icon: PenLine,
    tone: 'blue',
  },
  escalate: {
    label: 'Escalate',
    description: 'Refer to a supervisor or committee.',
    icon: Send,
    tone: 'amber',
  },
};

export function ApprovalForm({
  caseRecord,
  recommendation,
  onSubmitted,
}: {
  caseRecord: CaseRecord;
  recommendation: Recommendation;
  onSubmitted?: () => void;
}) {
  const officer = useAppStore((s) => s.settings.officer);
  const submitDecision = useAppStore((s) => s.submitDecision);
  const canDecide = officer.role === 'reviewing_officer' || officer.role === 'supervisor';
  const [action, setAction] = useState<DecisionInput['action']>(
    recommendation.decision === 'escalate' ? 'escalate' : 'approve',
  );
  const [finalDecision, setFinalDecision] = useState<Decision>(recommendation.decision);
  const [reasoning, setReasoning] = useState('');
  const [editedSummary, setEditedSummary] = useState(recommendation.summary);
  const [conditionsText, setConditionsText] = useState(recommendation.conditions.join('\n'));
  const [escalatedTo, setEscalatedTo] = useState('Senior Reviewing Officer · Supervisor');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveDecision: Decision =
    action === 'approve' ? recommendation.decision : action === 'escalate' ? 'escalate' : finalDecision;

  const suggestedReasoning = useMemo(() => {
    const failed = recommendation.rules.filter((r) => r.status === 'fail');
    const first = failed[0];
    const second = failed[1];
    if (action === 'escalate') {
      return `Escalating ${caseRecord.ref}. ${
        first ? `${first.title}: ${first.detail}` : 'The evidence requires senior review.'
      } ${recommendation.contradictions.length ? `${recommendation.contradictions.length} cross-record conflict(s) are recorded.` : ''}`.trim();
    }
    return [
      first
        ? `Reviewed the evidence for ${caseRecord.ref}. ${first.title}: ${first.detail}`
        : `Reviewed the evidence for ${caseRecord.ref}. All material checks are satisfied on the current record.`,
      second ? `${second.title}: ${second.detail}` : '',
      recommendation.contradictions.length
        ? `${recommendation.contradictions.length} cross-record conflict(s) were considered; the conservative value is used.`
        : '',
      `Final outcome: ${DECISION_LABELS[effectiveDecision].toLowerCase()}.`,
    ]
      .filter(Boolean)
      .join(' ');
  }, [action, caseRecord.ref, effectiveDecision, recommendation]);

  const openConfirm = () => {
    if (action === 'edit') {
      const normalizedConditions = conditionsText
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
      const originalConditions = recommendation.conditions.map((x) => x.trim()).filter(Boolean);
      const decisionChanged = finalDecision !== recommendation.decision;
      const summaryChanged = editedSummary.trim() !== recommendation.summary.trim();
      const conditionsChanged =
        normalizedConditions.length !== originalConditions.length ||
        normalizedConditions.some((c, idx) => c !== originalConditions[idx]);
      if (!decisionChanged && !summaryChanged && !conditionsChanged) {
        setError('Modify the outcome, summary, or conditions before signing an edited decision, or choose Accept recommendation.');
        return;
      }
    }
    if (reasoning.trim().length < 8) {
      setError('Record a short justification before signing the decision.');
      return;
    }
    setError(null);
    setConfirmOpen(true);
  };

  const confirm = () => {
    submitDecision(caseRecord.id, {
      action,
      finalDecision: effectiveDecision,
      reasoning,
      editedSummary: action === 'edit' ? editedSummary : undefined,
      editedConditions: action === 'edit' ? conditionsText.split('\n').filter((x) => x.trim()) : undefined,
      escalatedTo: action === 'escalate' ? escalatedTo : undefined,
    });
    setConfirmOpen(false);
    onSubmitted?.();
  };

  if (!canDecide) {
    return (
      <div className="rounded-2xl border border-amber-400/20 bg-amber-500/[0.055] p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <div>
            <h3 className="text-[13px] font-semibold text-amber-200">Decision authority not available for this role</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-100/65">
              Your active demo role is <span className="font-medium capitalize">{officer.role.replace(/_/g, ' ')}</span>. Only a
              Reviewing Officer or Supervisor can sign a consequential decision. The recommendation and evidence remain fully
              inspectable.
            </p>
            <Link
              to="/governance"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 hover:text-amber-200"
            >
              Switch role in Governance <ChevronRight size={12} />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0A1024]/75">
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-3.5">
          <div>
            <h2 className="flex items-center gap-2 font-display text-[14px] font-semibold tracking-tight text-slate-100">
              <Gavel size={15} className="text-blue-300" /> Human decision
            </h2>
            <p className="mt-0.5 text-[10px] text-slate-500">
              The AI recommendation is advice. Nothing is actioned until you sign.
            </p>
          </div>
          <Badge tone="blue" dot>
            Awaiting officer
          </Badge>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(ACTION_META) as Array<DecisionInput['action']>).map((key) => {
              const meta = ACTION_META[key];
              const Icon = meta.icon;
              const active = action === key;
              return (
                <button
                  key={key}
                  onClick={() => {
                    setAction(key);
                    setError(null);
                  }}
                  className={cn(
                    'rounded-xl border p-3 text-left transition-all',
                    active
                      ? 'border-blue-400/35 bg-blue-500/10 shadow-[0_0_0_1px_rgba(96,165,250,0.12)]'
                      : 'border-white/[0.07] bg-white/[0.018] hover:border-white/[0.14] hover:bg-white/[0.035]',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'grid h-6 w-6 place-items-center rounded-md border',
                        active
                          ? 'border-blue-400/25 bg-blue-500/15 text-blue-300'
                          : 'border-white/[0.08] bg-white/[0.03] text-slate-500',
                      )}
                    >
                      <Icon size={12} />
                    </span>
                    <span className={cn('text-[11px] font-medium', active ? 'text-slate-100' : 'text-slate-300')}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[9px] leading-relaxed text-slate-500">{meta.description}</p>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[10px] uppercase tracking-[0.13em] text-slate-500">Final outcome to be recorded</div>
              <DecisionBadge decision={effectiveDecision} />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              {action === 'approve'
                ? `You are accepting the engine's ${DECISION_LABELS[recommendation.decision].toLowerCase()} recommendation without modification.`
                : action === 'edit'
                  ? DECISION_HINTS[finalDecision]
                  : 'The case will be routed to the named senior authority with the full evidence bundle.'}
            </p>
          </div>

          {action === 'edit' && (
            <div className="space-y-3">
              <Field label="Revised decision" required>
                <Select value={finalDecision} onChange={(e) => setFinalDecision(e.target.value as Decision)}>
                  {(Object.keys(DECISION_LABELS) as Decision[]).map((d) => (
                    <option key={d} value={d}>
                      {DECISION_LABELS[d]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Officer summary" hint="This replaces the AI summary in the case record. The original recommendation is retained in the audit trail.">
                <Textarea value={editedSummary} onChange={(e) => setEditedSummary(e.target.value)} rows={3} />
              </Field>
              <Field label="Conditions (one per line)">
                <Textarea
                  value={conditionsText}
                  onChange={(e) => setConditionsText(e.target.value)}
                  rows={3}
                  placeholder="e.g. Submit a renewed fire NOC within 30 days"
                />
              </Field>
            </div>
          )}

          {action === 'escalate' && (
            <Field label="Escalate to" required hint="Name the receiving authority. The full evidence bundle and audit chain travel with the case.">
              <Input value={escalatedTo} onChange={(e) => setEscalatedTo(e.target.value)} />
            </Field>
          )}

          <Field
            label="Decision reasoning"
            required
            hint="This explanation is stored verbatim with your identity and timestamp. It cannot be edited after signing."
            error={error}
          >
            <Textarea
              value={reasoning}
              onChange={(e) => {
                setReasoning(e.target.value);
                if (error) setError(null);
              }}
              rows={4}
              placeholder="Explain the decision with reference to the evidence and policy sections…"
            />
          </Field>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" size="sm" icon={Sparkles} onClick={() => setReasoning(suggestedReasoning)}>
              Draft reasoning from evidence
            </Button>
            <span className="text-[9px] text-slate-600">{reasoning.trim().length} characters · 8 minimum</span>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
            <Avatar name={officer.name} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-200">{officer.name}</span>
                <Badge tone="slate">{officer.role.replace(/_/g, ' ')}</Badge>
              </div>
              <div className="mt-0.5 text-[9px] text-slate-500">
                {officer.title} · {officer.id} · session identity verified
              </div>
            </div>
            <ShieldCheck size={15} className="text-emerald-300/70" />
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-1.5 text-[9px] text-slate-600">
              <ShieldCheck size={11} /> Writes an immutable, hash-chained audit entry.
            </p>
            <Button variant="primary" icon={Gavel} onClick={openConfirm}>
              Review & sign decision
            </Button>
          </div>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm and sign"
        description="This records a consequential human decision against the case."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Go back
            </Button>
            <Button variant="primary" icon={Gavel} onClick={confirm}>
              Sign decision
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-[0.14em] text-slate-500">Case</span>
              <span className="font-mono text-[10px] text-slate-400">{caseRecord.ref}</span>
            </div>
            <p className="mt-1 text-[12px] font-medium text-slate-200">{caseRecord.title}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <DecisionBadge decision={effectiveDecision} />
              <Badge tone={action === 'edit' ? 'blue' : action === 'escalate' ? 'amber' : 'emerald'}>
                {ACTION_META[action].label}
              </Badge>
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.015] p-4">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Reasoning on record</div>
            <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-300">{reasoning}</p>
          </div>
          {action === 'escalate' && (
            <p className="text-[11px] text-amber-200/75">Escalating to: {escalatedTo}</p>
          )}
          <div className="flex items-start gap-2 rounded-xl border border-blue-400/15 bg-blue-500/[0.05] p-3">
            <UserRound size={14} className="mt-0.5 shrink-0 text-blue-300" />
            <p className="text-[10px] leading-relaxed text-blue-100/70">
              Signed as <span className="font-medium text-blue-100">{officer.name}</span> ({officer.id}) at{' '}
              {formatDateTime(new Date().toISOString())}. Your identity, role, reasoning and timestamp are written to the audit
              chain and cannot be edited after signing.
            </p>
          </div>
        </div>
      </Modal>
    </>
  );
}

export function DecisionRecord({ decision }: { decision: OfficerDecision }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      className="overflow-hidden rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.035] shadow-[0_0_40px_-18px_rgba(52,211,153,0.35)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-400/15 px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="emerald" dot>
              Human decision signed
            </Badge>
            <DecisionBadge decision={decision.finalDecision} />
            <Badge tone={decision.agreedWithAi ? 'blue' : 'violet'}>
              {decision.agreedWithAi ? 'AI recommendation accepted' : 'AI recommendation changed'}
            </Badge>
          </div>
          <h2 className="mt-2 font-display text-[16px] font-semibold tracking-tight text-slate-100">
            {decision.action === 'escalate'
              ? 'Escalated for senior review'
              : decision.action === 'edit'
                ? 'Recommendation modified and signed'
                : 'Recommendation accepted and signed'}
          </h2>
          <p className="mt-0.5 text-[10px] text-slate-500">{formatDateTime(decision.timestamp)}</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
          <Avatar name={decision.officerName} size="sm" />
          <div>
            <div className="text-[10px] font-medium text-slate-200">{decision.officerName}</div>
            <div className="text-[8px] uppercase tracking-[0.1em] text-slate-500">
              {decision.officerId} · {decision.officerRole.replace(/_/g, ' ')}
            </div>
          </div>
        </div>
      </div>
      <div className="space-y-3 px-5 py-4">
        <div>
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Officer reasoning</div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{decision.reasoning}</p>
        </div>
        {decision.editedSummary && (
          <div>
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Officer summary</div>
            <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-300">{decision.editedSummary}</p>
          </div>
        )}
        {decision.editedConditions && decision.editedConditions.length > 0 && (
          <div>
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Conditions</div>
            <ul className="mt-1 space-y-1">
              {decision.editedConditions.map((condition, i) => (
                <li key={i} className="flex gap-2 text-[11px] text-slate-300">
                  <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-400" /> {condition}
                </li>
              ))}
            </ul>
          </div>
        )}
        {decision.escalatedTo && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-500/[0.055] px-3 py-2">
            <ArrowUpRight size={13} className="text-amber-300" />
            <span className="text-[10px] text-amber-100/80">Escalated to {decision.escalatedTo}</span>
          </div>
        )}
        <div className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-white/[0.015] px-3 py-2">
          <ShieldCheck size={13} className="mt-0.5 shrink-0 text-emerald-300/70" />
          <p className="text-[9px] leading-relaxed text-slate-500">{decision.attribution}</p>
        </div>
      </div>
    </motion.div>
  );
}

export function ApprovalQueueCard({
  caseRecord,
  selected,
  privacyMode,
  onSelect,
}: {
  caseRecord: CaseRecord;
  selected?: boolean;
  privacyMode?: boolean;
  onSelect: () => void;
}) {
  const rec = caseRecord.recommendation;
  if (!rec) return null;
  const tone =
    rec.riskLevel === 'critical' ? 'rose' : rec.riskLevel === 'high' ? 'amber' : rec.riskLevel === 'medium' ? 'blue' : 'emerald';
  const applicant = privacyMode ? maskName(caseRecord.applicant.name) : caseRecord.applicant.name;
  return (
    <button
      onClick={onSelect}
      className={cn(
        'w-full rounded-xl border p-3 text-left transition-all',
        selected
          ? 'border-blue-400/30 bg-blue-500/[0.075]'
          : 'border-white/[0.07] bg-white/[0.018] hover:border-white/[0.13] hover:bg-white/[0.035]',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[9px] text-slate-500">{caseRecord.ref}</span>
        <Badge tone={tone as 'rose' | 'amber' | 'blue' | 'emerald'} dot>
          {rec.riskLevel}
        </Badge>
      </div>
      <div className="mt-1 line-clamp-2 text-[11px] font-medium leading-snug text-slate-200">{caseRecord.title}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <DecisionBadge decision={rec.decision} />
        <span className="text-[9px] text-slate-500">{Math.round(rec.confidence * 100)}% confidence</span>
      </div>
      <div className="mt-2 flex items-center justify-between text-[9px] text-slate-600">
        <span className="truncate">{applicant}</span>
        <span className="flex shrink-0 items-center gap-0.5">
          Review <ChevronRight size={10} />
        </span>
      </div>
    </button>
  );
}

export function NoApprovalSelection() {
  return (
    <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 p-8 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-slate-500">
        <Gavel size={19} />
      </span>
      <h3 className="mt-3 text-sm font-medium text-slate-300">Select a case to review</h3>
      <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-500">
        Every case in this queue has a completed investigation and a recommendation. No consequential action has been taken.
      </p>
    </div>
  );
}

export function RejectedDecisionHint() {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/[0.055] px-3 py-2 text-[10px] text-rose-200/80">
      <XCircle size={13} /> This recommendation is a rejection. Accepting it records the rejection as the human decision.
    </div>
  );
}
