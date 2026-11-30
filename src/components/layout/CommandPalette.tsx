import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  CornerDownLeft,
  FileSearch,
  Search,
  StickyNote,
  type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { ALL_NAV_ITEMS } from '@/components/layout/nav';
import { POLICIES, CASE_TYPE_META } from '@/data/policies';
import { cn, formatDate, maskName } from '@/lib/utils';
import { Kbd, StatusBadge } from '@/components/ui/core';

interface Result {
  id: string;
  label: string;
  detail: string;
  group: 'Pages' | 'Cases' | 'Policy library';
  icon: LucideIcon;
  onSelect: () => void;
  badge?: React.ReactNode;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const navigate = useNavigate();
  const cases = useAppStore((s) => s.cases);
  const privacyMode = useAppStore((s) => s.settings.privacyMode);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const results = useMemo<Result[]>(() => {
    const q = query.trim().toLowerCase();
    const pages: Result[] = ALL_NAV_ITEMS.filter(
      (item) => !q || item.label.toLowerCase().includes(q) || item.description.toLowerCase().includes(q),
    ).map((item) => ({
      id: `page-${item.to}`,
      label: item.label,
      detail: item.description,
      group: 'Pages',
      icon: item.icon,
      onSelect: () => {
        navigate(item.to);
        onClose();
      },
    }));

    const caseResults: Result[] = cases
      .filter((c) => {
        if (!q) return ['awaiting_review', 'investigating', 'queued'].includes(c.status);
        return [c.ref, c.title, c.applicant.name, c.department, c.type]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 6)
      .map((c) => ({
        id: `case-${c.id}`,
        label: `${c.ref} · ${c.title}`,
        detail: `${privacyMode ? maskName(c.applicant.name) : c.applicant.name} · ${c.department}`,
        group: 'Cases',
        icon: FileSearch,
        badge: <StatusBadge status={c.status} />,
        onSelect: () => {
          navigate(c.status === 'awaiting_review' ? `/approvals?case=${c.id}` : `/cases/${c.id}`);
          onClose();
        },
      }));

    const policyResults: Result[] = POLICIES.flatMap((p) => {
      const sectionHit = p.sections.find(
        (s) =>
          q &&
          (s.heading.toLowerCase().includes(q) || s.text.toLowerCase().includes(q) || s.id.includes(q)),
      );
      if (q && !p.title.toLowerCase().includes(q) && !p.code.toLowerCase().includes(q) && !sectionHit) return [];
      return [
        {
          id: `policy-${p.code}`,
          label: `${p.code} · ${p.title}`,
          detail: sectionHit ? `§${sectionHit.id} ${sectionHit.heading}` : `${p.authority} · ${p.sections.length} sections`,
          group: 'Policy library' as const,
          icon: BookOpen,
          onSelect: () => {
            navigate(`/governance#policy-${p.code}`);
            onClose();
          },
        },
      ];
    }).slice(0, 5);

    return [...(q ? caseResults : pages), ...(q ? pages : caseResults), ...policyResults];
  }, [query, cases, privacyMode, navigate, onClose]);

  useEffect(() => setIndex(0), [query]);

  const orderedResults = useMemo(
    () =>
      (['Pages', 'Cases', 'Policy library'] as const).flatMap((group) =>
        results.filter((r) => r.group === group),
      ),
    [results],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIndex((i) => Math.min(orderedResults.length - 1, i + 1));
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        orderedResults[index]?.onSelect();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, orderedResults, index, onClose]);

  const grouped = ['Pages', 'Cases', 'Policy library'].map((group) => ({
    group,
    items: results.filter((r) => r.group === group),
  }));

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[10vh]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-[#02040c]/75 backdrop-blur-md"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 400, damping: 34 }}
            className="relative w-full max-w-[620px] overflow-hidden rounded-2xl border border-white/[0.11] bg-[#080D1F]/97 shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)] backdrop-blur-2xl"
          >
            <div className="flex items-center gap-3 border-b border-white/[0.08] px-4">
              <Search size={17} className="text-slate-500" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search cases, policies or jump to a page…"
                className="h-14 flex-1 bg-transparent text-[13px] text-slate-200 outline-none placeholder:text-slate-600"
              />
              <Kbd>ESC</Kbd>
            </div>
            <div className="scrollbar-thin max-h-[52vh] overflow-y-auto p-2">
              {results.length === 0 && (
                <div className="px-4 py-10 text-center text-[12px] text-slate-500">
                  No matches for “{query}”. Try a case reference, applicant or policy keyword.
                </div>
              )}
              {grouped.map(
                ({ group, items }) =>
                  items.length > 0 && (
                    <div key={group} className="mb-1">
                      <div className="px-2.5 pb-1 pt-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                        {group}
                      </div>
                      {items.map((result) => {
                        const active = orderedResults[index]?.id === result.id;
                        const Icon = result.icon;
                        return (
                          <button
                            key={result.id}
                            onMouseEnter={() => setIndex(orderedResults.findIndex((r) => r.id === result.id))}
                            onClick={result.onSelect}
                            className={cn(
                              'flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors',
                              active ? 'bg-white/[0.075]' : 'hover:bg-white/[0.035]',
                            )}
                          >
                            <span
                              className={cn(
                                'grid h-8 w-8 shrink-0 place-items-center rounded-lg border',
                                active
                                  ? 'border-blue-400/25 bg-blue-500/10 text-blue-300'
                                  : 'border-white/[0.07] bg-white/[0.025] text-slate-500',
                              )}
                            >
                              <Icon size={14} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-2">
                                <span className="truncate text-[12px] font-medium text-slate-200">{result.label}</span>
                                {result.badge}
                              </span>
                              <span className="mt-0.5 block truncate text-[10px] text-slate-500">{result.detail}</span>
                            </span>
                            {active ? (
                              <CornerDownLeft size={13} className="text-slate-500" />
                            ) : (
                              <ArrowRight size={12} className="text-slate-700" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ),
              )}
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.07] bg-white/[0.015] px-4 py-2 text-[9px] text-slate-600">
              <span className="flex items-center gap-2">
                <span className="flex items-center gap-1">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd> navigate
                </span>
                <span className="flex items-center gap-1">
                  <Kbd>↵</Kbd> open
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                <StickyNote size={10} />
                {cases.length} cases indexed · {POLICIES.length} instruments
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
