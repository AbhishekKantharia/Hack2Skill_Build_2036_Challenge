import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  CircleSlash,
  Database,
  Download,
  Eye,
  EyeOff,
  FileKey2,
  FileText,
  Gavel,
  KeyRound,
  Layers,
  Lock,
  Network,
  RefreshCcw,
  ScrollText,
  Server,
  ShieldCheck,
  ShieldHalf,
  Sparkles,
  Trash2,
  UserCog,
  UserRound,
  Users,
} from 'lucide-react';
import type { Role } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { POLICIES } from '@/data/policies';
import { verifyAuditChain } from '@/lib/audit';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CopyButton,
  Modal,
  PanelHeader,
  ProgressBar,
  Select,
  Toggle,
} from '@/components/ui/core';
import { PageHeader, SimulationCallout, TrustNote } from '@/components/common/PageHeader';
import { cn, downloadJson, formatDate, pct, redactPII } from '@/lib/utils';

const ROLE_META: Record<Role, { label: string; description: string; icon: typeof UserRound; tone: 'blue' | 'amber' | 'violet' | 'slate' }> = {
  intake_officer: {
    label: 'Intake Officer',
    description: 'Registers cases, attaches documents and scopes policy instruments. Cannot sign decisions.',
    icon: FileText,
    tone: 'blue',
  },
  reviewing_officer: {
    label: 'Reviewing Officer',
    description: 'Reviews recommendations and records approve, edit or escalate with written reasoning.',
    icon: Gavel,
    tone: 'amber',
  },
  supervisor: {
    label: 'Supervisor',
    description: 'Full decision authority, including resolving escalated cases and reviewing officer conduct.',
    icon: ShieldHalf,
    tone: 'violet',
  },
  auditor: {
    label: 'Auditor',
    description: 'Read-only across cases, evidence and the audit chain. Cannot create or alter decisions.',
    icon: ScrollText,
    tone: 'slate',
  },
};

const CAPABILITIES: Array<{ label: string; roles: Record<Role, boolean> }> = [
  { label: 'Register a case', roles: { intake_officer: true, reviewing_officer: true, supervisor: true, auditor: false } },
  { label: 'Attach & parse documents', roles: { intake_officer: true, reviewing_officer: true, supervisor: true, auditor: false } },
  { label: 'Run an investigation', roles: { intake_officer: true, reviewing_officer: true, supervisor: true, auditor: false } },
  { label: 'Inspect evidence & policy', roles: { intake_officer: true, reviewing_officer: true, supervisor: true, auditor: true } },
  { label: 'Sign a decision', roles: { intake_officer: false, reviewing_officer: true, supervisor: true, auditor: false } },
  { label: 'Escalate to senior review', roles: { intake_officer: false, reviewing_officer: true, supervisor: true, auditor: false } },
  { label: 'Toggle privacy mode', roles: { intake_officer: false, reviewing_officer: true, supervisor: true, auditor: false } },
  { label: 'Export audit trail', roles: { intake_officer: false, reviewing_officer: true, supervisor: true, auditor: true } },
];

const ROLE_ORDER: Role[] = ['intake_officer', 'reviewing_officer', 'supervisor', 'auditor'];

const SAMPLE_PII =
  'Applicant: Meera Krishnan, Aadhaar 4821 7734 9012, phone +91 98450 11223, email meera.k@example.com, address 14 Lower Tank Bund Road, Bengaluru 560080.';

export function GovernancePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const settings = useAppStore((s) => s.settings);
  const audit = useAppStore((s) => s.audit);
  const cases = useAppStore((s) => s.cases);
  const setRole = useAppStore((s) => s.setRole);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const resetDemo = useAppStore((s) => s.resetDemo);
  const addToast = useAppStore((s) => s.addToast);
  const [resetOpen, setResetOpen] = useState(false);
  const [showRedaction, setShowRedaction] = useState(true);
  const [expandedPolicy, setExpandedPolicy] = useState<string | null>(null);

  useEffect(() => {
    if (!location.hash.startsWith('#policy-')) return;
    const code = location.hash.slice('#policy-'.length);
    setExpandedPolicy(code);
    const timer = window.setTimeout(() => {
      document.getElementById(`policy-${code}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [location.hash]);

  const officer = settings.officer;
  const chain = useMemo(() => verifyAuditChain(audit), [audit]);
  const decisionAuthority = officer.role === 'reviewing_officer' || officer.role === 'supervisor';

  const exportGovernance = () => {
    downloadJson(`agentgrid-governance-${new Date().toISOString().slice(0, 10)}.json`, {
      exportedAt: new Date().toISOString(),
      activeOfficer: officer,
      settings,
      policies: POLICIES.map((p) => ({
        code: p.code,
        title: p.title,
        version: p.version,
        effectiveFrom: p.effectiveFrom,
        sections: p.sections.length,
        rules: p.rules.length,
      })),
      chain,
    });
    addToast({
      tone: 'success',
      title: 'Governance snapshot exported',
      description: 'Officer context, privacy settings, policy register and chain status written to JSON.',
    });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Governance & Privacy"
        title="Authority, privacy and proof."
        description="Demonstrate role-based access, PII handling, policy register control and audit integrity from a single governance surface. Every switch that matters is itself audited."
        meta={
          <>
            <Badge tone={chain.valid ? 'emerald' : 'rose'} dot>
              <ShieldCheck size={10} /> {chain.valid ? 'Audit chain verified' : 'Audit chain broken'}
            </Badge>
            <Badge tone="violet">
              <Sparkles size={10} /> Simulation mode
            </Badge>
            <span className="text-[10px] text-slate-600">{pct(cases.length ? cases.filter((c) => c.decision).length / cases.length : 0)} of cases decided</span>
          </>
        }
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={exportGovernance}>
              Export snapshot
            </Button>
            <Button variant="danger" icon={RefreshCcw} onClick={() => setResetOpen(true)}>
              Reset demo
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <div className="min-w-0 space-y-4">
          {/* Active identity */}
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-4 border-b border-white/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={officer.name} size="lg" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-[16px] font-semibold text-slate-100">{officer.name}</h2>
                    <Badge tone={decisionAuthority ? 'emerald' : 'slate'} dot>
                      {decisionAuthority ? 'decision authority' : 'read-only'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {officer.title} · {officer.department}
                  </p>
                  <p className="mt-0.5 font-mono text-[9px] text-slate-600">
                    {officer.id} · {officer.email}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:w-[220px]">
                <MiniStat label="Active role" value={ROLE_META[officer.role].label} />
                <MiniStat label="Audit entries" value={String(audit.length)} />
              </div>
            </div>
            <div className="p-5">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  <UserCog size={12} /> Switch demo role
                </h3>
                <span className="text-[9px] text-slate-600">RBAC is enforced in the decision workflow</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {ROLE_ORDER.map((role) => {
                  const meta = ROLE_META[role];
                  const Icon = meta.icon;
                  const active = officer.role === role;
                  return (
                    <button
                      key={role}
                      onClick={() => setRole(role)}
                      className={cn(
                        'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all',
                        active
                          ? 'border-blue-400/30 bg-blue-500/[0.08]'
                          : 'border-white/[0.07] bg-white/[0.014] hover:border-white/[0.14] hover:bg-white/[0.035]',
                      )}
                    >
                      <span
                        className={cn(
                          'grid h-7 w-7 shrink-0 place-items-center rounded-lg border',
                          active
                            ? 'border-blue-400/25 bg-blue-500/15 text-blue-300'
                            : 'border-white/[0.08] bg-white/[0.03] text-slate-500',
                        )}
                      >
                        <Icon size={13} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={cn('text-[11px] font-medium', active ? 'text-blue-100' : 'text-slate-200')}>
                            {meta.label}
                          </span>
                          {active && <CheckCircle2 size={11} className="text-blue-300" />}
                        </div>
                        <p className="mt-0.5 text-[9px] leading-relaxed text-slate-500">{meta.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3">
                <SimulationCallout title="Demo identity" tone="blue" icon={UserRound}>
                  This is a locally simulated identity, not an OAuth2 sign-in. The production path validates an OIDC token,
                  resolves group claims to roles and binds the subject identifier to each audit entry.
                </SimulationCallout>
              </div>
            </div>
          </Card>

          {/* Permission matrix */}
          <Card className="overflow-hidden">
            <PanelHeader
              title="Permission matrix"
              subtitle="What the active role can do — tested against the live controls"
              icon={ShieldCheck}
              action={<Badge tone="slate">enforced</Badge>}
            />
            <div className="overflow-x-auto px-4 pb-4 pt-3">
              <table className="w-full min-w-[560px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/[0.07] text-[8px] uppercase tracking-[0.12em] text-slate-600">
                    <th className="py-2 pr-3 font-medium">Capability</th>
                    {ROLE_ORDER.map((role) => (
                      <th
                        key={role}
                        className={cn(
                          'px-2 py-2 text-center font-medium',
                          officer.role === role && 'text-blue-300',
                        )}
                      >
                        {ROLE_META[role].label.replace(' Officer', '')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {CAPABILITIES.map((cap) => (
                    <tr key={cap.label}>
                      <td className="py-2 pr-3 text-[10px] text-slate-400">{cap.label}</td>
                      {ROLE_ORDER.map((role) => (
                        <td key={role} className="px-2 py-2 text-center">
                          {cap.roles[role] ? (
                            <CheckCircle2
                              size={12}
                              className={cn('mx-auto', officer.role === role ? 'text-emerald-300' : 'text-emerald-400/50')}
                            />
                          ) : (
                            <CircleSlash
                              size={12}
                              className={cn('mx-auto', officer.role === role ? 'text-rose-300/80' : 'text-slate-700')}
                            />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2.5 text-[9px] text-slate-600">
              <span className="flex items-center gap-1.5">
                <Lock size={10} /> Consequential actions require decision authority
              </span>
              <Link to="/approvals" className="flex items-center gap-1 text-blue-300 hover:text-blue-200">
                Test in Approval Studio <ArrowRight size={10} />
              </Link>
            </div>
          </Card>

          {/* Privacy */}
          <Card className="overflow-hidden">
            <PanelHeader
              eyebrow="Privacy"
              title="PII redaction & data posture"
              subtitle="Redaction affects the interface only. The underlying case record is unchanged."
              icon={FileKey2}
            />
            <div className="grid gap-4 p-5 lg:grid-cols-[1.15fr_1fr]">
              <div className="space-y-3">
                <Toggle
                  checked={settings.privacyMode}
                  onChange={(v) => updateSettings({ privacyMode: v })}
                  label="Privacy mode"
                  description="Mask names, identifiers, phone numbers and exact addresses across the workspace and document viewer."
                />
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.014] p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                      <Eye size={11} /> Redaction preview
                    </span>
                    <button
                      onClick={() => setShowRedaction((v) => !v)}
                      className="flex items-center gap-1 text-[9px] text-blue-300 hover:text-blue-200"
                    >
                      {showRedaction ? <EyeOff size={10} /> : <Eye size={10} />}
                      {showRedaction ? 'show original' : 'show redacted'}
                    </button>
                  </div>
                  <p className="font-mono text-[9px] leading-relaxed text-slate-400">
                    {showRedaction ? redactPII(SAMPLE_PII) : SAMPLE_PII}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Badge tone="rose">Aadhaar</Badge>
                    <Badge tone="amber">phone</Badge>
                    <Badge tone="blue">email</Badge>
                    <Badge tone="violet">address</Badge>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <SettingRow label="Audit retention" hint="Retention window for demo records">
                    <Select
                      value={String(settings.retentionDays)}
                      onChange={(e) => updateSettings({ retentionDays: Number(e.target.value) })}
                      className="h-8 w-[120px] text-[10px]"
                    >
                      <option value="30">30 days</option>
                      <option value="90">90 days</option>
                      <option value="180">180 days</option>
                      <option value="365">365 days</option>
                    </Select>
                  </SettingRow>
                  <SettingRow label="Store document text" hint="Required for local extraction & quoting">
                    <Badge tone="emerald">in-browser only</Badge>
                  </SettingRow>
                  <SettingRow label="External model calls" hint="No document content leaves the browser">
                    <Badge tone="slate">disabled</Badge>
                  </SettingRow>
                </div>
              </div>
              <div className="space-y-2">
                <div className="rounded-xl border border-emerald-400/15 bg-emerald-500/[0.045] p-3">
                  <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-300">
                    <ShieldCheck size={12} /> Enforced in this build
                  </div>
                  <ul className="mt-2 space-y-1.5 text-[9px] leading-relaxed text-slate-400">
                    <li className="flex gap-1.5">
                      <CheckCircle2 size={10} className="mt-0.5 shrink-0 text-emerald-400/70" /> PII regex redaction across
                      names, Aadhaar, PAN, phone, email and addresses.
                    </li>
                    <li className="flex gap-1.5">
                      <CheckCircle2 size={10} className="mt-0.5 shrink-0 text-emerald-400/70" /> Role checks block decision
                      submission for non-authorised roles.
                    </li>
                    <li className="flex gap-1.5">
                      <CheckCircle2 size={10} className="mt-0.5 shrink-0 text-emerald-400/70" /> Audit entries chain with the
                      previous hash; verification is recomputed locally.
                    </li>
                  </ul>
                </div>
                <div className="rounded-xl border border-amber-400/15 bg-amber-500/[0.04] p-3">
                  <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-300">
                    <AlertTriangle size={12} /> Reference, not production
                  </div>
                  <p className="mt-1.5 text-[9px] leading-relaxed text-slate-400">
                    State is persisted in browser storage for the demo. The included FastAPI reference service describes
                    PostgreSQL row-level security, envelope encryption and OIDC verification, but is not required to run this
                    interface.
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* Policy register */}
          <Card className="overflow-hidden">
            <PanelHeader
              eyebrow="Authority"
              title="Bundled policy corpus"
              subtitle="The only source the retriever may cite. Demo instruments, clearly labelled."
              icon={BookOpen}
              action={<Badge tone="violet">{POLICIES.length} instruments</Badge>}
            />
            <div className="divide-y divide-white/[0.05]">
              {POLICIES.map((policy) => {
                const isOpen = expandedPolicy === policy.code;
                const isHighlighted = location.hash === `#policy-${policy.code}`;
                return (
                  <div
                    key={policy.code}
                    id={`policy-${policy.code}`}
                    className={cn('px-4 py-3 transition-colors', isHighlighted && 'bg-blue-500/[0.04]')}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        onClick={() => setExpandedPolicy(isOpen ? null : policy.code)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] text-blue-300">{policy.code}</span>
                          <span className="rounded border border-white/[0.07] bg-white/[0.025] px-1 py-0.5 font-mono text-[8px] text-slate-500">
                            {policy.version}
                          </span>
                          <Badge tone="slate">{policy.caseTypes.join(', ')}</Badge>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] font-medium text-slate-200">{policy.title}</div>
                        <div className="truncate text-[9px] text-slate-600">{policy.authority}</div>
                      </button>
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="text-right">
                          <div className="font-mono text-[10px] text-slate-300">{policy.sections.length} sections</div>
                          <div className="text-[8px] text-slate-600">{policy.rules.length} rules · effective {formatDate(policy.effectiveFrom)}</div>
                        </div>
                        <CopyButton value={policy.code} label={`${policy.code} code`} />
                        <button
                          onClick={() => setExpandedPolicy(isOpen ? null : policy.code)}
                          className="grid h-7 w-7 place-items-center rounded-lg text-slate-500 hover:bg-white/[0.05] hover:text-slate-300"
                          aria-label={`Toggle ${policy.code} sections`}
                        >
                          <ChevronDown size={13} className={cn('transition-transform', isOpen && 'rotate-180')} />
                        </button>
                      </div>
                    </div>
                    {isOpen && (
                      <div className="mt-3 space-y-2 rounded-xl border border-white/[0.06] bg-[#070C1B]/65 p-3">
                        <p className="text-[10px] leading-relaxed text-slate-400">{policy.summary}</p>
                        <div className="space-y-1.5">
                          {policy.sections.map((section) => (
                            <div key={section.id} className="rounded-lg border border-white/[0.05] bg-white/[0.015] px-2.5 py-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[9px] text-violet-300">§{section.id}</span>
                                <span className="text-[10px] font-medium text-slate-200">{section.heading}</span>
                              </div>
                              <p className="mt-1 font-mono text-[9px] leading-relaxed text-slate-500">{section.text}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="border-t border-white/[0.06] px-4 py-2.5">
              <TrustNote>
                Policies are original demonstration instruments written for AgentGrid. No real statute is quoted or implied.
                In production this register is versioned and every retrieval is pinned to an effective date.
              </TrustNote>
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden">
            <PanelHeader title="Simulation disclosure" subtitle="What is and is not real" icon={Sparkles} />
            <div className="space-y-2.5 p-4">
              <Disclosure
                tone="emerald"
                label="Computed here"
                items={[
                  'Document text extraction for PDF, DOCX and TXT',
                  'Labelled fact extraction with provenance',
                  'Lexical policy retrieval and verbatim excerpts',
                  'Rule outcomes, risk scoring and confidence',
                  'Citation verification and evidence linkage',
                  'Hash-chained audit entries',
                ]}
              />
              <Disclosure
                tone="slate"
                label="Labelled demonstration"
                items={[
                  'Agent throughput and latency baselines',
                  'Named officer identity and department',
                  'Historic processing-time baselines on seeded cases',
                  'Policy corpus contents',
                ]}
              />
              <div className="rounded-xl border border-violet-400/15 bg-violet-500/[0.045] px-3 py-2.5">
                <p className="text-[9px] leading-relaxed text-slate-400">
                  No hosted LLM is called. The five “agents” are deterministic functional stages; the interface labels them as
                  roles for comprehension, not as autonomous model sessions.
                </p>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <PanelHeader title="Audit integrity" subtitle="Current chain state" icon={Lock} />
            <div className="space-y-3 p-4">
              <div
                className={cn(
                  'rounded-xl border px-3 py-2.5',
                  chain.valid ? 'border-emerald-400/20 bg-emerald-500/[0.05]' : 'border-rose-400/25 bg-rose-500/[0.06]',
                )}
              >
                <div className="flex items-center gap-2">
                  {chain.valid ? <ShieldCheck size={13} className="text-emerald-300" /> : <AlertTriangle size={13} className="text-rose-300" />}
                  <span className={cn('text-[10px] font-medium', chain.valid ? 'text-emerald-200' : 'text-rose-200')}>
                    {chain.valid ? `${chain.checked} entries verified` : `Break at #${chain.brokenAtSeq}`}
                  </span>
                </div>
                <p className="mt-1 text-[9px] leading-relaxed text-slate-500">{chain.message}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <MiniStat label="Human actions" value={String(audit.filter((a) => a.actorType === 'human').length)} />
                <MiniStat label="Privacy events" value={String(audit.filter((a) => a.category === 'privacy').length)} />
              </div>
              <Button variant="secondary" size="sm" className="w-full" icon={ScrollText} onClick={() => navigate('/audit')}>
                Open audit trail
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <PanelHeader title="Production blueprint" subtitle="Reference architecture included in the repo" icon={Server} />
            <div className="space-y-2 p-4">
              {[
                { icon: Network, title: 'FastAPI service', detail: 'Async case, document and decision endpoints with Pydantic contracts.' },
                { icon: Database, title: 'PostgreSQL + pgvector', detail: 'Case records, policy embeddings and append-only audit table.' },
                { icon: KeyRound, title: 'OAuth2 / OIDC + RBAC', detail: 'Group claims mapped to roles; decision scopes enforced server-side.' },
                { icon: FileKey2, title: 'Encryption & retention', detail: 'TLS in transit, field-level encryption for identifiers, retention jobs.' },
                { icon: Layers, title: 'Redis queue', detail: 'Investigation jobs with idempotency keys and retry policy.' },
                { icon: ShieldCheck, title: 'OpenTelemetry', detail: 'Span per agent stage, citation counts and evaluation scores.' },
              ].map(({ icon: Icon, title, detail }) => (
                <div key={title} className="flex items-start gap-2.5 rounded-lg border border-white/[0.05] bg-white/[0.012] px-2.5 py-2">
                  <Icon size={12} className="mt-0.5 shrink-0 text-blue-300/80" />
                  <div>
                    <div className="text-[10px] font-medium text-slate-300">{title}</div>
                    <div className="text-[9px] leading-relaxed text-slate-500">{detail}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-white/[0.06] px-4 py-2.5">
              <p className="text-[9px] leading-relaxed text-slate-600">
                The browser demo is self-contained. Start the backend with Docker Compose to exercise the same domain model over
                HTTP.
              </p>
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <Users size={12} /> Session data
            </h3>
            <div className="mt-2.5 space-y-1.5 text-[10px] text-slate-500">
              <div className="flex items-center justify-between">
                <span>Storage</span>
                <span className="font-mono text-[9px] text-slate-400">localStorage · agentgrid-v1</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Cases persisted</span>
                <span className="font-mono text-[9px] text-slate-400">{cases.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Audit entries</span>
                <span className="font-mono text-[9px] text-slate-400">{audit.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Retention window</span>
                <span className="font-mono text-[9px] text-slate-400">{settings.retentionDays} days</span>
              </div>
            </div>
            <div className="mt-3">
              <ProgressBar value={Math.min(100, (audit.length / 250) * 100)} tone="blue" height="h-1" />
              <p className="mt-1 text-[8px] text-slate-600">{audit.length} / 250 demo entries before rotation is suggested</p>
            </div>
            <Button variant="subtle" size="sm" className="mt-3 w-full" icon={Trash2} onClick={() => setResetOpen(true)}>
              Reset workspace
            </Button>
          </Card>
        </div>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset the demo workspace?"
        description="This rebuilds the seeded cases, recommendations and hash chain. Any cases or decisions you created in this browser will be removed."
        size="sm"
        badge={<Badge tone="rose">destructive</Badge>}
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={RefreshCcw}
              onClick={() => {
                resetDemo();
                setResetOpen(false);
                navigate('/');
              }}
            >
              Reset everything
            </Button>
          </>
        }
      >
        <div className="space-y-2 text-[11px] leading-relaxed text-slate-400">
          <p>Resetting will:</p>
          <ul className="space-y-1">
            {[
              'Restore the nine bundled sample cases',
              'Regenerate seeded recommendations from the deterministic engine',
              'Rebuild the audit chain from genesis',
              'Restore the default officer identity and privacy settings',
            ].map((item) => (
              <li key={item} className="flex gap-2">
                <ArrowRight size={11} className="mt-0.5 shrink-0 text-rose-300/70" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </Modal>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.018] px-2.5 py-2">
      <div className="text-[8px] uppercase tracking-[0.12em] text-slate-600">{label}</div>
      <div className="mt-0.5 truncate font-mono text-[10px] font-medium text-slate-200">{value}</div>
    </div>
  );
}

function SettingRow({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.05] bg-white/[0.012] px-2.5 py-1.5">
      <div className="min-w-0">
        <div className="text-[10px] text-slate-300">{label}</div>
        <div className="text-[8px] text-slate-600">{hint}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Disclosure({
  tone,
  label,
  items,
}: {
  tone: 'emerald' | 'slate';
  label: string;
  items: string[];
}) {
  return (
    <div
      className={cn(
        'rounded-xl border px-3 py-2.5',
        tone === 'emerald' ? 'border-emerald-400/15 bg-emerald-500/[0.04]' : 'border-white/[0.07] bg-white/[0.014]',
      )}
    >
      <div
        className={cn(
          'text-[9px] font-semibold uppercase tracking-[0.14em]',
          tone === 'emerald' ? 'text-emerald-300' : 'text-slate-400',
        )}
      >
        {label}
      </div>
      <ul className="mt-1.5 space-y-1">
        {items.map((item) => (
          <li key={item} className="flex gap-1.5 text-[9px] leading-relaxed text-slate-500">
            <span className={cn('mt-1.5 h-1 w-1 shrink-0 rounded-full', tone === 'emerald' ? 'bg-emerald-400/70' : 'bg-slate-600')} />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
