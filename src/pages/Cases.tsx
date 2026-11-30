import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDownUp,
  CheckCircle2,
  FilePlus2,
  FileSearch,
  Filter,
  Gavel,
  Layers,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { CaseStatus, CaseType, Priority } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { CASE_TYPE_META } from '@/data/policies';
import { NewCaseLauncher } from '@/components/cases/NewCaseModal';
import { CaseCard } from '@/components/cases/CaseCard';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
} from '@/components/ui/core';
import { PageHeader, SimulationCallout } from '@/components/common/PageHeader';
import { computeMetrics } from '@/lib/metrics';
import { cn, pct } from '@/lib/utils';

type View = 'all' | 'open' | 'review' | 'decided';
type Sort = 'recent' | 'risk' | 'sla' | 'priority';

const OPEN_STATUSES: CaseStatus[] = ['intake', 'queued', 'investigating'];
const DECIDED_STATUSES: CaseStatus[] = ['approved', 'escalated', 'returned', 'rejected'];

export function CasesPage() {
  const navigate = useNavigate();
  const cases = useAppStore((s) => s.cases);
  const privacyMode = useAppStore((s) => s.settings.privacyMode);
  const [view, setView] = useState<View>('all');
  const [query, setQuery] = useState('');
  const [type, setType] = useState<CaseType | 'all'>('all');
  const [priority, setPriority] = useState<Priority | 'all'>('all');
  const [sort, setSort] = useState<Sort>('recent');
  const metrics = useMemo(() => computeMetrics(cases), [cases]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = cases.filter((c) => {
      if (view === 'open' && ![...OPEN_STATUSES, 'awaiting_review'].includes(c.status)) return false;
      if (view === 'review' && c.status !== 'awaiting_review') return false;
      if (view === 'decided' && !DECIDED_STATUSES.includes(c.status)) return false;
      if (type !== 'all' && c.type !== type) return false;
      if (priority !== 'all' && c.priority !== priority) return false;
      if (!q) return true;
      return [c.ref, c.title, c.applicant.name, c.department, c.jurisdiction, c.type]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    return list.sort((a, b) => {
      if (sort === 'risk') return (b.recommendation?.riskScore ?? -1) - (a.recommendation?.riskScore ?? -1);
      if (sort === 'sla') return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      if (sort === 'priority') {
        const rank: Record<Priority, number> = { critical: 4, high: 3, medium: 2, low: 1 };
        return rank[b.priority] - rank[a.priority];
      }
      return new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime();
    });
  }, [cases, view, query, type, priority, sort]);

  const activeFilters = (type !== 'all' ? 1 : 0) + (priority !== 'all' ? 1 : 0) + (query ? 1 : 0);

  return (
    <div>
      <PageHeader
        eyebrow="Case Investigation Studio"
        title="Every case, every artifact, one record."
        description="Intake, evidence, investigation state and the human decision live together. Filter the portfolio, open a case, or register a new one."
        meta={
          <>
            <Badge tone="blue">{metrics.total} registered</Badge>
            <Badge tone="amber">{metrics.pending} awaiting review</Badge>
            <Badge tone="slate">{metrics.decided} decided</Badge>
            <span className="text-[10px] text-slate-600">{pct(metrics.evidenceCoverage)} citation coverage across recommendations</span>
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={Gavel} onClick={() => navigate('/approvals')}>
              Approval Studio
            </Button>
            <NewCaseLauncher />
          </>
        }
      />

      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <Card className="flex items-center gap-3 p-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-blue-400/20 bg-blue-500/10 text-blue-300">
            <Layers size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Open workload</div>
            <div className="mt-0.5 font-display text-lg font-semibold text-slate-100">
              {metrics.queued + metrics.investigating + metrics.pending}
            </div>
          </div>
          <span className="text-[9px] text-slate-600">
            {metrics.queued} queued · {metrics.investigating} live · {metrics.pending} review
          </span>
        </Card>
        <Card className="flex items-center gap-3 p-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
            <Sparkles size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Recommendations on record</div>
            <div className="mt-0.5 font-display text-lg font-semibold text-slate-100">
              {cases.filter((c) => c.recommendation).length}
            </div>
          </div>
          <span className="text-[9px] text-slate-600">{pct(metrics.avgConfidence)} avg confidence</span>
        </Card>
        <Card className="flex items-center gap-3 p-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-emerald-400/20 bg-emerald-500/10 text-emerald-300">
            <CheckCircle2 size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] uppercase tracking-[0.14em] text-slate-500">Human decisions</div>
            <div className="mt-0.5 font-display text-lg font-semibold text-slate-100">{metrics.decided}</div>
          </div>
          <span className="text-[9px] text-slate-600">{pct(metrics.aiAgreementRate)} accepted AI</span>
        </Card>
      </div>

      <Card className="mb-4 p-3.5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <Tabs
            value={view}
            onChange={(v) => setView(v)}
            tabs={[
              { value: 'all', label: 'All cases', count: cases.length },
              { value: 'open', label: 'Open', count: cases.filter((c) => [...OPEN_STATUSES, 'awaiting_review'].includes(c.status)).length },
              { value: 'review', label: 'Awaiting review', count: metrics.pending },
              { value: 'decided', label: 'Decided', count: metrics.decided },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={query} onChange={setQuery} placeholder="Search ref, applicant, title…" className="w-full sm:w-[240px]" />
            <Select value={type} onChange={(e) => setType(e.target.value as CaseType | 'all')} className="h-9 w-[150px] text-[11px]">
              <option value="all">All types</option>
              {(Object.keys(CASE_TYPE_META) as CaseType[]).map((key) => (
                <option key={key} value={key}>
                  {CASE_TYPE_META[key].label}
                </option>
              ))}
            </Select>
            <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority | 'all')} className="h-9 w-[126px] text-[11px]">
              <option value="all">All priority</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
            <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 w-[150px] text-[11px]">
              <option value="recent">Recently updated</option>
              <option value="risk">Highest risk</option>
              <option value="sla">Nearest SLA</option>
              <option value="priority">Priority</option>
            </Select>
            {activeFilters > 0 && (
              <Button
                variant="ghost"
                size="sm"
                icon={X}
                onClick={() => {
                  setQuery('');
                  setType('all');
                  setPriority('all');
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] pt-2 text-[9px] text-slate-600">
          <span className="flex items-center gap-1.5">
            <Filter size={10} /> {filtered.length} of {cases.length} cases shown
            {activeFilters > 0 && <span className="text-blue-300/70">· {activeFilters} filter(s) active</span>}
          </span>
          <span className="flex items-center gap-1.5">
            <ArrowDownUp size={10} /> sorted by {sort === 'recent' ? 'recent activity' : sort === 'risk' ? 'risk score' : sort === 'sla' ? 'SLA due date' : 'priority'}
          </span>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileSearch}
            title="No cases match this view"
            description="Adjust the filters or register a new case. A case can be created with or without documents; evidence gaps will be reported rather than guessed."
            action={<NewCaseLauncher label="Create a case" />}
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => (
            <CaseCard key={c.id} caseRecord={c} privacyMode={privacyMode} />
          ))}
        </div>
      )}

      <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_auto] lg:items-center">
        <SimulationCallout title="Simulation data">
          Packaged cases are realistic but fictional. Everything is processed locally by a deterministic rules and lexical
          retrieval engine; no live model or external service is used to produce recommendations.
        </SimulationCallout>
        <Button variant="ghost" icon={FilePlus2} onClick={() => navigate('/control-room')}>
          Start an investigation
        </Button>
      </div>
    </div>
  );
}
