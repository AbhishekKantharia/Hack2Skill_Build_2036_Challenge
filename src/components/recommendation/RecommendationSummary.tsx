import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  FileCheck2,
  FlaskConical,
  Gavel,
  ScrollText,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { CaseRecord, Recommendation } from '@/types';
import {
  Badge,
  ConfidenceMeter,
  CopyButton,
  DecisionBadge,
  RiskBadge,
  ProgressBar,
} from '@/components/ui/core';
import { cn, formatDateTime, pct } from '@/lib/utils';

function Stat({
  label,
  value,
  hint,
  tone = 'slate',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'slate' | 'emerald' | 'amber' | 'rose' | 'blue' | 'violet';
}) {
  const toneClass = {
    slate: 'text-slate-100',
    emerald: 'text-emerald-300',
    amber: 'text-amber-300',
    rose: 'text-rose-300',
    blue: 'text-blue-300',
    violet: 'text-violet-300',
  }[tone];
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
      <div className="text-[9px] font-medium uppercase tracking-[0.14em] text-slate-500">{label}</div>
      <div className={cn('mt-1 font-display text-[17px] font-semibold tracking-tight', toneClass)}>{value}</div>
      {hint && <div className="mt-0.5 truncate text-[9px] text-slate-600">{hint}</div>}
    </div>
  );
}

export function RecommendationSummary({
  rec,
  caseRecord,
  privacyMode,
  className,
  dense,
}: {
  rec: Recommendation;
  caseRecord: CaseRecord;
  privacyMode?: boolean;
  className?: string;
  dense?: boolean;
}) {
  const [showAllRationale, setShowAllRationale] = useState(false);
  const passed = rec.rules.filter((r) => r.status === 'pass').length;
  const failed = rec.rules.filter((r) => r.status === 'fail').length;
  const unknown = rec.rules.filter((r) => r.status === 'unknown').length;
  const rationale = showAllRationale ? rec.rationale : rec.rationale.slice(0, 3);
  const coverage = rec.verification.citationsChecked
    ? rec.verification.citationsVerified / rec.verification.citationsChecked
    : 0;

  return (
    <div className={cn('overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0A1024]/70', className)}>
      <div className="relative border-b border-white/[0.07] px-5 py-4">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/40 to-transparent" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <DecisionBadge decision={rec.decision} />
              <RiskBadge level={rec.riskLevel} score={rec.riskScore} />
              <Badge tone="violet">
                <FlaskConical size={10} /> Simulation
              </Badge>
            </div>
            <h2 className="mt-2.5 font-display text-xl font-semibold tracking-tight text-slate-100">{rec.headline}</h2>
            <p className="mt-1 text-[11px] text-slate-500">
              {caseRecord.ref} · generated {formatDateTime(rec.generatedAt)} · engine {rec.engine}
            </p>
          </div>
          <div className="w-full max-w-[190px] shrink-0">
            <ConfidenceMeter value={rec.confidence} size="md" />
            <div className="mt-1 flex items-center justify-between text-[9px] text-slate-600">
              <span>{pct(coverage)} citation coverage</span>
              <span>{rec.verification.documentQuotes} quotes</span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4 px-5 py-4">
        <p className="text-[12px] leading-relaxed text-slate-400">{rec.summary}</p>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat
            label="Rules passed"
            value={`${passed}/${rec.rules.length}`}
            hint={failed ? `${failed} exception${failed === 1 ? '' : 's'}` : 'No exceptions'}
            tone={failed ? 'amber' : 'emerald'}
          />
          <Stat
            label="Unverified"
            value={String(unknown)}
            hint={unknown ? 'Reduces confidence' : 'All checks resolved'}
            tone={unknown ? 'rose' : 'emerald'}
          />
          <Stat
            label="Conflicts"
            value={String(rec.contradictions.length)}
            hint={rec.contradictions.length ? 'Cross-record conflict' : 'Records agree'}
            tone={rec.contradictions.length ? 'rose' : 'emerald'}
          />
          <Stat
            label="Evidence gaps"
            value={String(rec.missing.length)}
            hint={`${rec.missing.filter((m) => m.blocking).length} blocking`}
            tone={rec.missing.some((m) => m.blocking) ? 'amber' : 'blue'}
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <Gavel size={12} /> Why this recommendation
            </h3>
            {rec.rationale.length > 3 && (
              <button
                onClick={() => setShowAllRationale((v) => !v)}
                className="flex items-center gap-1 text-[10px] text-blue-300 hover:text-blue-200"
              >
                {showAllRationale ? 'Show less' : `Show all ${rec.rationale.length}`}
                <ChevronDown size={11} className={cn('transition-transform', showAllRationale && 'rotate-180')} />
              </button>
            )}
          </div>
          <ul className="space-y-2">
            {rationale.map((item, i) => (
              <li key={i} className="flex gap-2.5 text-[11px] leading-relaxed text-slate-400">
                <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-blue-400/20 bg-blue-500/10 font-mono text-[8px] text-blue-300">
                  {i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {rec.conditions.length > 0 && (
          <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.055] p-3.5">
            <h3 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300">
              <AlertTriangle size={12} /> Conditions attached to approval
            </h3>
            <ul className="mt-2 space-y-1.5">
              {rec.conditions.map((condition, i) => (
                <li key={i} className="flex gap-2 text-[11px] leading-relaxed text-amber-100/75">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-300/70" />
                  {condition}
                </li>
              ))}
            </ul>
          </div>
        )}

        {!dense && (
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <ScrollText size={12} /> Policy authority
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {rec.policyRefs.slice(0, 6).map((ref) => (
                <span
                  key={`${ref.code}-${ref.sectionId}`}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[10px] text-slate-400"
                  title={ref.excerpt}
                >
                  <span className="font-mono text-blue-300/80">{ref.code}</span>
                  <span className="text-slate-600">§{ref.sectionId}</span>
                  <span className="truncate">{ref.sectionTitle}</span>
                </span>
              ))}
              {rec.policyRefs.length === 0 && (
                <span className="text-[11px] text-slate-500">No matching policy sections were retrieved.</span>
              )}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-white/[0.06] bg-white/[0.015] px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[10px] text-slate-500">
              <ShieldCheck size={12} className="text-emerald-300/80" />
              {rec.verification.citationsVerified}/{rec.verification.citationsChecked} citations verified ·{' '}
              {rec.verification.unverifiedClaims} unverified claim
              {rec.verification.unverifiedClaims === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[9px] uppercase tracking-[0.1em] text-slate-600">checksum</span>
              <CopyButton value={rec.verification.checksum} label="checksum" />
            </div>
          </div>
          <div className="mt-2">
            <ProgressBar value={coverage * 100} tone={coverage >= 0.9 ? 'emerald' : coverage >= 0.7 ? 'amber' : 'rose'} height="h-1" />
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-[9px] leading-relaxed text-slate-600">
            <FlaskConical size={10} className="mt-0.5 shrink-0" />
            {rec.disclaimer}
            {privacyMode ? ' Privacy mode is on: identifiers are masked on screen; the underlying record is unchanged.' : ''}
          </p>
        </div>
      </div>
    </div>
  );
}

export function RecommendationStatusStrip({ rec }: { rec: Recommendation }) {
  const items = [
    {
      icon: rec.rules.some((r) => r.status === 'fail') ? XCircle : CheckCircle2,
      label: rec.rules.some((r) => r.status === 'fail')
        ? `${rec.rules.filter((r) => r.status === 'fail').length} policy exception(s)`
        : 'All policy checks pass',
      tone: rec.rules.some((r) => r.status === 'fail') ? 'text-amber-300' : 'text-emerald-300',
    },
    {
      icon: rec.contradictions.length ? AlertTriangle : FileCheck2,
      label: rec.contradictions.length
        ? `${rec.contradictions.length} cross-record conflict(s)`
        : 'No record conflicts',
      tone: rec.contradictions.length ? 'text-rose-300' : 'text-emerald-300',
    },
    {
      icon: rec.missing.length ? CircleHelp : Sparkles,
      label: rec.missing.length ? `${rec.missing.length} evidence gap(s)` : 'Evidence complete',
      tone: rec.missing.length ? 'text-blue-300' : 'text-emerald-300',
    },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {items.map((item, i) => (
        <span key={i} className={cn('flex items-center gap-1.5 text-[10px]', item.tone)}>
          <item.icon size={12} />
          {item.label}
        </span>
      ))}
    </div>
  );
}
