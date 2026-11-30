import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  BookOpen,
  CircleHelp,
  Database,
  FileText,
  Quote,
  Search,
  ShieldQuestion,
  TriangleAlert,
} from 'lucide-react';
import type { EvidenceItem, PolicyReference, Recommendation } from '@/types';
import { Badge, SearchInput, Tabs } from '@/components/ui/core';
import { cn, redactPII } from '@/lib/utils';

type EvidenceFilter = 'all' | 'verified' | 'expressed' | 'unverified';

const KIND_META = {
  document: { icon: FileText, label: 'Document', tone: 'blue' as const },
  policy: { icon: BookOpen, label: 'Policy', tone: 'violet' as const },
  declared: { icon: ShieldQuestion, label: 'Declared', tone: 'amber' as const },
  system: { icon: Database, label: 'System', tone: 'cyan' as const },
};

const SUPPORTS_META = {
  supports: { label: 'Supports', tone: 'emerald' as const },
  contradicts: { label: 'Exception', tone: 'rose' as const },
  neutral: { label: 'Unresolved', tone: 'slate' as const },
};

export function EvidenceList({
  rec,
  privacyMode,
}: {
  rec: Recommendation;
  privacyMode?: boolean;
}) {
  const [filter, setFilter] = useState<EvidenceFilter>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rec.evidence.filter((item) => {
      if (filter === 'verified' && item.verification !== 'verified') return false;
      if (filter === 'expressed' && item.verification !== 'declared') return false;
      if (filter === 'unverified' && item.verification !== 'unverified') return false;
      if (!q) return true;
      return [item.label, item.sourceName, item.quote, item.policyCode, item.location]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [rec.evidence, filter, query]);

  const verified = rec.evidence.filter((e) => e.verification === 'verified').length;
  const declared = rec.evidence.filter((e) => e.verification === 'declared').length;
  const unverified = rec.evidence.filter((e) => e.verification === 'unverified').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={filter}
          onChange={setFilter}
          tabs={[
            { value: 'all', label: 'All', count: rec.evidence.length },
            { value: 'verified', label: 'Verified', count: verified },
            { value: 'expressed', label: 'Declared', count: declared },
            { value: 'unverified', label: 'Gaps', count: unverified },
          ]}
        />
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search evidence or source…"
          className="w-full sm:w-[230px]"
        />
      </div>

      <div className="space-y-2.5">
        {filtered.map((item) => (
          <EvidenceCard key={item.id} item={item} privacyMode={privacyMode} />
        ))}
        {filtered.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/10 px-6 py-10 text-center text-[11px] text-slate-500">
            No evidence items match this filter.
          </div>
        )}
      </div>
    </div>
  );
}

function EvidenceCard({ item, privacyMode }: { item: EvidenceItem; privacyMode?: boolean }) {
  const kind = KIND_META[item.kind];
  const supports = SUPPORTS_META[item.supports];
  const Icon = kind.icon;
  const quote = item.quote ? redactPII(item.quote) : null;
  const source = privacyMode ? redactPII(item.sourceName) : item.sourceName;

  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.018] p-3.5 transition-colors hover:border-white/[0.11]">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border',
            kind.tone === 'blue' && 'border-blue-400/20 bg-blue-500/10 text-blue-300',
            kind.tone === 'violet' && 'border-violet-400/20 bg-violet-500/10 text-violet-300',
            kind.tone === 'amber' && 'border-amber-400/20 bg-amber-500/10 text-amber-300',
            kind.tone === 'cyan' && 'border-cyan-400/20 bg-cyan-500/10 text-cyan-300',
          )}
        >
          <Icon size={13} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[12px] font-medium leading-snug text-slate-200">{item.label}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-slate-500">
                <span className="font-mono">{source}</span>
                <span className="text-slate-700">·</span>
                <span>{item.location}</span>
                {item.policyCode && (
                  <>
                    <span className="text-slate-700">·</span>
                    <span className="font-mono text-slate-400">{item.policyCode}</span>
                  </>
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Badge tone={supports.tone}>{supports.label}</Badge>
              {item.verification === 'verified' ? (
                <Badge tone="emerald">
                  <BadgeCheck size={10} /> Verified
                </Badge>
              ) : item.verification === 'declared' ? (
                <Badge tone="amber">Declared</Badge>
              ) : (
                <Badge tone="rose">
                  <CircleHelp size={10} /> Unverified
                </Badge>
              )}
            </div>
          </div>

          {quote ? (
            <blockquote className="mt-2.5 flex gap-2 rounded-lg border border-white/[0.06] bg-[#070C1B]/80 px-3 py-2">
              <Quote size={12} className="mt-0.5 shrink-0 text-slate-600" />
              <span className="font-mono text-[10px] leading-relaxed text-slate-400">
                {privacyMode ? redactPII(quote) : quote}
              </span>
            </blockquote>
          ) : (
            <p className="mt-2.5 flex items-center gap-1.5 text-[10px] text-slate-600">
              <TriangleAlert size={11} /> No original-document quotation is available for this claim. It is not treated as verified.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function PolicySources({ refs }: { refs: PolicyReference[] }) {
  if (refs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/10 px-6 py-10 text-center text-[11px] text-slate-500">
        No policy sections were retrieved for this case.
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      {refs.map((ref) => (
        <div key={`${ref.code}-${ref.sectionId}`} className="rounded-xl border border-white/[0.07] bg-white/[0.018] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-violet-400/20 bg-violet-500/10 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
                {ref.code} §{ref.sectionId}
              </span>
              <span className="text-[12px] font-medium text-slate-200">{ref.sectionTitle}</span>
            </div>
            <Badge tone="slate">{Math.round(ref.relevance * 100)}% lexical match</Badge>
          </div>
          <p className="mt-1 text-[9px] text-slate-600">{ref.title}</p>
          <blockquote className="mt-2 rounded-lg border border-white/[0.06] bg-[#070C1B]/80 px-3 py-2 font-mono text-[10px] leading-relaxed text-slate-400">
            “{ref.excerpt}”
          </blockquote>
        </div>
      ))}
    </div>
  );
}
