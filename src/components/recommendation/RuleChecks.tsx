import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  FileWarning,
  ListChecks,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { MissingInfo, Recommendation, RuleCheck } from '@/types';
import { Badge, SearchInput, Tabs, type Tone } from '@/components/ui/core';
import { cn, pct } from '@/lib/utils';

type RuleFilter = 'all' | 'fail' | 'unknown' | 'pass';

const SEVERITY: Record<RuleCheck['severity'], { label: string; tone: Tone }> = {
  blocking: { label: 'Blocking', tone: 'rose' },
  material: { label: 'Material', tone: 'amber' },
  advisory: { label: 'Advisory', tone: 'slate' },
};

function StatusIcon({ status, size = 14 }: { status: RuleCheck['status']; size?: number }) {
  if (status === 'pass') return <CheckCircle2 size={size} className="text-emerald-400" />;
  if (status === 'fail') return <XCircle size={size} className="text-rose-400" />;
  return <CircleHelp size={size} className="text-amber-400" />;
}

export function RuleChecks({ rec }: { rec: Recommendation }) {
  const [filter, setFilter] = useState<RuleFilter>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      pass: rec.rules.filter((r) => r.status === 'pass').length,
      fail: rec.rules.filter((r) => r.status === 'fail').length,
      unknown: rec.rules.filter((r) => r.status === 'unknown').length,
    }),
    [rec.rules],
  );

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rec.rules.filter((rule) => {
      if (filter !== 'all' && rule.status !== filter) return false;
      if (!q) return true;
      return [rule.title, rule.detail, rule.factKey, rule.policyCode, rule.sectionId]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    const map = new Map<string, { policyTitle: string; policyCode: string; rules: RuleCheck[] }>();
    filtered.forEach((rule) => {
      const existing = map.get(rule.policyCode);
      if (existing) existing.rules.push(rule);
      else map.set(rule.policyCode, { policyCode: rule.policyCode, policyTitle: rule.policyTitle, rules: [rule] });
    });
    return [...map.values()];
  }, [rec.rules, filter, query]);

  const total = rec.rules.length;
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={filter}
          onChange={setFilter}
          tabs={[
            { value: 'all', label: 'All checks', count: total },
            { value: 'fail', label: 'Exceptions', count: counts.fail },
            { value: 'unknown', label: 'Unverified', count: counts.unknown },
            { value: 'pass', label: 'Passed', count: counts.pass },
          ]}
        />
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search checks…"
          className="w-full sm:w-[210px]"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Passed', value: counts.pass, tone: 'text-emerald-300', bar: 'bg-emerald-400' },
          { label: 'Failed', value: counts.fail, tone: 'text-rose-300', bar: 'bg-rose-400' },
          { label: 'Unverified', value: counts.unknown, tone: 'text-amber-300', bar: 'bg-amber-400' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] uppercase tracking-[0.12em] text-slate-500">{item.label}</span>
              <span className={cn('font-mono text-[11px] font-semibold', item.tone)}>{item.value}</span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.07]">
              <div className={cn('h-full rounded-full', item.bar)} style={{ width: `${total ? (item.value / total) * 100 : 0}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        {grouped.map((group) => (
          <div key={group.policyCode}>
            <div className="mb-1.5 flex items-center gap-2">
              <span className="font-mono text-[10px] text-violet-300/80">{group.policyCode}</span>
              <span className="truncate text-[10px] text-slate-500">{group.policyTitle}</span>
              <span className="ml-auto text-[9px] text-slate-600">{group.rules.length} checks</span>
            </div>
            <div className="overflow-hidden rounded-xl border border-white/[0.07] divide-y divide-white/[0.05]">
              {group.rules.map((rule) => {
                const open = expanded === rule.id;
                const severity = SEVERITY[rule.severity];
                return (
                  <div key={rule.id} className="bg-white/[0.012]">
                    <button
                      onClick={() => setExpanded(open ? null : rule.id)}
                      className="flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
                    >
                      <span className="mt-0.5 shrink-0">
                        <StatusIcon status={rule.status} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-slate-200">{rule.title}</span>
                          <Badge tone={severity.tone}>{severity.label}</Badge>
                          {rule.condition && <Badge tone="blue">Curable</Badge>}
                        </span>
                        <span className="mt-0.5 block truncate text-[9px] text-slate-500">
                          {rule.policyCode} §{rule.sectionId} · weight {rule.weight} · {rule.status === 'pass' ? 'satisfied' : rule.status === 'fail' ? 'exception' : 'not verifiable'}
                        </span>
                      </span>
                      <ChevronDown
                        size={13}
                        className={cn('mt-1 shrink-0 text-slate-600 transition-transform', open && 'rotate-180')}
                      />
                    </button>
                    {open && (
                      <div className="space-y-2 border-t border-white/[0.05] bg-[#070C1B]/55 px-3 py-3 pl-10">
                        <p className="text-[10px] leading-relaxed text-slate-400">{rule.detail}</p>
                        <div className="grid gap-2 text-[9px] text-slate-500 sm:grid-cols-2">
                          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5">
                            <span className="text-slate-600">Fact evaluated</span>
                            <div className="mt-0.5 font-mono text-slate-400">
                              {rule.factKey} = {rule.value === null || rule.value === '' ? '∅' : String(rule.value)}
                            </div>
                          </div>
                          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5">
                            <span className="text-slate-600">Policy section</span>
                            <div className="mt-0.5 text-slate-400">
                              {rule.policyCode} §{rule.sectionId} — {rule.sectionTitle}
                            </div>
                          </div>
                        </div>
                        {rule.question && rule.status !== 'pass' && (
                          <p className="flex items-start gap-1.5 text-[9px] leading-relaxed text-blue-300/75">
                            <CircleHelp size={11} className="mt-0.5 shrink-0" />
                            {rule.question}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {grouped.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/10 px-6 py-10 text-center text-[11px] text-slate-500">
            No checks match this filter.
          </div>
        )}
      </div>
    </div>
  );
}

export function ContradictionsPanel({
  rec,
}: {
  rec: Recommendation;
}) {
  const blockingMissing = rec.missing.filter((m) => m.blocking);
  const otherMissing = rec.missing.filter((m) => !m.blocking);

  return (
    <div className="space-y-5">
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            <FileWarning size={12} /> Cross-record contradictions
          </h3>
          <Badge tone={rec.contradictions.length ? 'rose' : 'emerald'}>
            {rec.contradictions.length ? `${rec.contradictions.length} found` : 'None'}
          </Badge>
        </div>
        {rec.contradictions.length === 0 ? (
          <div className="rounded-xl border border-emerald-400/15 bg-emerald-500/[0.045] px-4 py-3 text-[11px] text-emerald-200/80">
            Overlapping fields agree across the parsed records. No conservative-value override was required.
          </div>
        ) : (
          <div className="space-y-2.5">
            {rec.contradictions.map((con) => (
              <div key={con.id} className="rounded-xl border border-rose-400/20 bg-rose-500/[0.045] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={13} className="text-rose-300" />
                    <span className="text-[12px] font-medium text-slate-100">{con.label}</span>
                    <Badge tone={con.severity === 'material' ? 'rose' : 'amber'}>{con.severity}</Badge>
                  </div>
                  <span className="font-mono text-[9px] text-slate-600">{con.field}</span>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {[con.valueA, con.valueB].map((value, i) => (
                    <div key={i} className="rounded-lg border border-white/[0.07] bg-[#070C1B]/70 px-2.5 py-2">
                      <div className="text-[8px] uppercase tracking-[0.14em] text-slate-600">Record {i === 0 ? 'A' : 'B'}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-200">{String(value)}</div>
                      <div className="mt-1 truncate text-[9px] text-slate-500">
                        {con.sources[i]?.name} · {con.sources[i]?.location}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-rose-100/70">{con.detail}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            <ListChecks size={12} /> Missing information & verification gaps
          </h3>
          <Badge tone={blockingMissing.length ? 'amber' : 'blue'}>
            {blockingMissing.length ? `${blockingMissing.length} blocking` : 'None blocking'}
          </Badge>
        </div>
        {rec.missing.length === 0 ? (
          <div className="rounded-xl border border-emerald-400/15 bg-emerald-500/[0.045] px-4 py-3 text-[11px] text-emerald-200/80">
            No missing fields or unreadable documents were detected.
          </div>
        ) : (
          <div className="space-y-2">
            {[...blockingMissing, ...otherMissing].map((m) => (
              <MissingRow key={m.id} missing={m} />
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          <ShieldAlert size={12} /> Risk decomposition
        </h3>
        <div className="overflow-hidden rounded-xl border border-white/[0.07] divide-y divide-white/[0.05]">
          {rec.riskFactors.map((factor) => (
            <div key={factor.id} className="flex items-center gap-3 bg-white/[0.012] px-3 py-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
              <span className="min-w-0 flex-1 truncate text-[10px] text-slate-400">{factor.label}</span>
              <span className="text-[8px] uppercase tracking-[0.1em] text-slate-600">{factor.kind}</span>
              <span className="w-9 text-right font-mono text-[10px] text-slate-300">+{factor.points}</span>
            </div>
          ))}
          <div className="flex items-center justify-between bg-white/[0.03] px-3 py-2">
            <span className="text-[10px] font-medium text-slate-300">Weighted risk score</span>
            <span className="font-mono text-[11px] font-semibold text-slate-100">
              {rec.riskScore}/100 · {pct(rec.confidence)} confidence
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

function MissingRow({ missing }: { missing: MissingInfo }) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-xl border px-3 py-2.5',
        missing.blocking
          ? 'border-amber-400/20 bg-amber-500/[0.045]'
          : 'border-white/[0.07] bg-white/[0.018]',
      )}
    >
      <CircleHelp size={13} className={cn('mt-0.5 shrink-0', missing.blocking ? 'text-amber-300' : 'text-blue-300')} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-slate-200">{missing.label}</span>
          <Badge tone={missing.blocking ? 'amber' : 'slate'}>{missing.blocking ? 'Blocking' : missing.kind}</Badge>
        </div>
        <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{missing.detail}</p>
      </div>
    </div>
  );
}
