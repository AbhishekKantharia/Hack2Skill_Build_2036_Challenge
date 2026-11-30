import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AgentId,
  AuditEntry,
  CaseDocument,
  CaseDraft,
  CaseRecord,
  Decision,
  InvestigationRun,
  Officer,
  OfficerDecision,
  Role,
  Settings,
  ToastMessage,
  TraceEvent,
} from '@/types';
import { AGENTS, buildTasks } from '@/data/agents';
import { buildSeedState } from '@/data/seed';
import { OFFICERS } from '@/data/sample';
import { analyzeCase } from '@/lib/analysis';
import { buildTraceSteps, type TraceStep } from '@/lib/trace';
import { makeAuditEntry, type AuditDraft } from '@/lib/audit';
import { addHours, isoNow, uid } from '@/lib/utils';

const ROLES: Role[] = ['intake_officer', 'reviewing_officer', 'supervisor', 'auditor'];

export function normalizeRole(raw?: string | null): Role {
  if (!raw) return 'reviewing_officer';
  const v = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const hit = ROLES.find((r) => r === v || r.replace(/_officer$/, '') === v);
  return hit ?? 'reviewing_officer';
}

export interface DecisionInput {
  action: 'approve' | 'edit' | 'escalate';
  finalDecision: Decision;
  reasoning: string;
  editedSummary?: string;
  editedConditions?: string[];
  escalatedTo?: string;
}

export interface AgentRuntimeStat {
  runs: number;
  totalMs: number;
  citationsVerified: number;
  failures: number;
  lastActiveAt?: string;
}

interface AppState {
  auth: {
    token?: string;
    profile?: { sub: string; name: string; email: string; role: string };
  };
  setToken: (t?: string) => void;
  setProfile: (p?: { sub: string; name: string; email: string; role: string }) => void;
  isAuthenticated: () => boolean;
  authReady: boolean;
  setAuthReady: (v: boolean) => void;
  cases: CaseRecord[];
  runs: InvestigationRun[];
  audit: AuditEntry[];
  agentStats: Record<AgentId, AgentRuntimeStat>;
  settings: Settings;
  toasts: ToastMessage[];
  activeRunId: string | null;
  createCase: (draft: CaseDraft) => string;
  attachDocuments: (caseId: string, docs: CaseDocument[]) => void;
  startInvestigation: (caseId: string) => void;
  cancelInvestigation: (caseId: string) => void;
  accelerateInvestigation: (caseId: string) => void;
  submitDecision: (caseId: string, input: DecisionInput) => void;
  updateSettings: (partial: Partial<Settings>) => void;
  setRole: (role: Role) => void;
  recoverInterrupted: () => void;
  resetDemo: () => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => string;
  removeToast: (id: string) => void;
}

const DEFAULT_SETTINGS: Settings = {
  officer: { ...OFFICERS.primary },
  privacyMode: false,
  traceSpeed: 1,
  reduceMotion: false,
  showConfidenceDetails: true,
  retentionDays: 90,
  simulationMode: true,
};

const DEFAULT_AGENT_STATS: Record<AgentId, AgentRuntimeStat> = AGENTS.reduce(
  (acc, agent) => ({
    ...acc,
    [agent.id]: {
      runs: 0,
      totalMs: 0,
      citationsVerified: 0,
      failures: 0,
      lastActiveAt: undefined,
    },
  }),
  {} as Record<AgentId, AgentRuntimeStat>,
);

const seed = buildSeedState();

interface ActiveProcess {
  caseId: string;
  runId: string;
  analysis: ReturnType<typeof analyzeCase>;
  steps: TraceStep[];
  index: number;
  speed: number;
  startedAtMs: number;
  timer: ReturnType<typeof setTimeout> | null;
  stageStartMs: Partial<Record<AgentId, number>>;
  accelerated: boolean;
}

const activeProcesses = new Map<string, ActiveProcess>();

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      cases: seed.cases,
      runs: [],
      audit: seed.audit,
      agentStats: DEFAULT_AGENT_STATS,
      settings: DEFAULT_SETTINGS,
      toasts: [],
      activeRunId: null,
      auth: { token: undefined, profile: undefined },
      authReady: false,

      setAuthReady: (v) => set({ authReady: v }),

      setToken: (t) => set((s) => ({ auth: { ...s.auth, token: t } })),

      setProfile: (p) =>
        set((s) => ({
          auth: { ...s.auth, profile: p },
          settings: p
            ? {
                ...s.settings,
                officer: {
                  ...s.settings.officer,
                  name: p.name || s.settings.officer.name,
                  email: p.email || s.settings.officer.email,
                  role: normalizeRole(p.role),
                },
              }
            : s.settings,
        })),

      isAuthenticated: () => Boolean(get().auth.token),

      addToast: (toast) => {
        const id = uid('toast');
        set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
        setTimeout(() => get().removeToast(id), 5600);
        return id;
      },

      removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      createCase: (draft) => {
        const state = get();
        if (state.settings.officer.role === 'auditor') {
          state.addToast({
            tone: 'error',
            title: 'Read-only role',
            description: 'Auditors cannot register new cases. Switch to Intake, Reviewing Officer, or Supervisor in Governance.',
          });
          return '';
        }
        const existingNumbers = state.cases
          .map((c) => Number(c.ref.split('-')[2]))
          .filter((n) => !Number.isNaN(n));
        const nextNumber = Math.max(142, ...existingNumbers) + 1;
        const ref = `AG-${new Date().getFullYear()}-${String(nextNumber).padStart(4, '0')}`;
        const id = uid('case');
        const now = isoNow();
        const slaHours =
          draft.priority === 'critical' ? 24 : draft.priority === 'high' ? 48 : draft.priority === 'medium' ? 72 : 120;

        const record: CaseRecord = {
          id,
          ref,
          title: draft.title,
          type: draft.type,
          department: draft.department,
          applicant: {
            name: draft.applicantName,
            entityType: draft.entityType,
            contact: draft.contact,
            location: draft.location,
          },
          description: draft.description,
          priority: draft.priority,
          status: 'queued',
          origin: 'user',
          createdAt: now,
          submittedAt: now,
          dueAt: addHours(slaHours),
          slaHours,
          jurisdiction: draft.jurisdiction,
          channel: 'AgentGrid intake',
          tags: [{ label: 'New intake', tone: 'blue' }],
          declaredFacts: draft.declaredFacts,
          documents: draft.documents,
          policyCodes: draft.policyCodes,
          lastActivityAt: now,
        };

        set((s) => ({ cases: [record, ...s.cases] }));
        appendAudit({
          caseId: id,
          caseRef: ref,
          actorType: 'human',
          actorId: state.settings.officer.id,
          actorName: `${state.settings.officer.name} · ${state.settings.officer.title}`,
          category: 'case',
          action: 'Case registered',
          detail: `${ref} created via AgentGrid intake. ${draft.documents.length} document(s) attached. ${draft.policyCodes.length} policy instrument(s) selected.`,
          meta: { channel: 'AgentGrid intake', priority: draft.priority, origin: 'user' },
        });
        draft.documents.forEach((d) => {
          appendAudit({
            caseId: id,
            caseRef: ref,
            actorType: 'system',
            actorId: 'SYS-INGEST',
            actorName: 'Document ingestion service',
            category: 'case',
            action: 'Document parsed',
            detail: `${d.name} · ${d.sizeKb} KB · parse status ${d.parseStatus} · checksum ${d.checksum}.`,
            meta: { documentId: d.id, parseStatus: d.parseStatus, checksum: d.checksum },
          });
        });
        get().addToast({
          tone: 'success',
          title: 'Case created',
          description: `${ref} is queued. Start the investigation when you are ready.`,
        });
        return id;
      },

      attachDocuments: (caseId, docs) => {
        const state = get();
        if (!docs.length) return;
        if (state.settings.officer.role === 'auditor') {
          state.addToast({
            tone: 'error',
            title: 'Read-only role',
            description: 'Auditors cannot upload documents to cases. Switch role in Governance.',
          });
          return;
        }
        const c = state.cases.find((x) => x.id === caseId);
        if (!c) return;
        if (c.status === 'investigating') {
          state.addToast({
            tone: 'warning',
            title: 'Investigation in progress',
            description: 'Wait for or cancel the active run before modifying attached documents.',
          });
          return;
        }
        if (c.decision || ['approved', 'rejected', 'escalated', 'returned'].includes(c.status)) {
          state.addToast({
            tone: 'warning',
            title: 'Case record locked',
            description: 'Documents cannot be added after a human decision has been signed on this record.',
          });
          return;
        }
        const now = isoNow();
        const hadUnsignedRec = Boolean(c.recommendation && !c.decision);
        set((s) => ({
          cases: s.cases.map((x) =>
            x.id === caseId
              ? {
                  ...x,
                  documents: [...x.documents, ...docs],
                  status: hadUnsignedRec ? 'queued' : x.status,
                  recommendation: hadUnsignedRec ? undefined : x.recommendation,
                  runId: hadUnsignedRec ? undefined : x.runId,
                  lastActivityAt: now,
                }
              : x,
          ),
        }));
        docs.forEach((d) => {
          appendAudit({
            ts: now,
            caseId,
            caseRef: c.ref,
            actorType: 'system',
            actorId: 'SYS-INGEST',
            actorName: 'Document ingestion service',
            category: 'case',
            action: 'Document parsed',
            detail: `${d.name} · ${d.sizeKb} KB · parse status ${d.parseStatus} · checksum ${d.checksum}. Uploaded by ${state.settings.officer.name}.`,
            meta: { documentId: d.id, parseStatus: d.parseStatus, checksum: d.checksum, uploaderId: state.settings.officer.id },
          });
        });
        if (hadUnsignedRec) {
          appendAudit({
            ts: now,
            caseId,
            caseRef: c.ref,
            actorType: 'human',
            actorId: state.settings.officer.id,
            actorName: state.settings.officer.name,
            category: 'case',
            action: 'Evidence updated — queued for re-investigation',
            detail: `${docs.length} supplementary document(s) attached before human sign-off. Prior draft recommendation cleared for fresh verification.`,
            meta: { attached: docs.length },
          });
        }
        get().addToast({
          tone: 'success',
          title: `${docs.length} document${docs.length === 1 ? '' : 's'} attached to ${c.ref}`,
          description: hadUnsignedRec
            ? 'New evidence attached. Run the investigation again to update facts, policy checks, and recommendation.'
            : 'Text extracted in your browser and logged in the audit chain.',
        });
      },

      startInvestigation: (caseId) => {
        const state = get();
        if (state.settings.officer.role === 'auditor') {
          state.addToast({
            tone: 'error',
            title: 'Read-only role',
            description: 'Auditors cannot start investigations. Switch to Intake, Reviewing Officer, or Supervisor in Governance.',
          });
          return;
        }
        if (state.activeRunId) {
          state.addToast({
            tone: 'warning',
            title: 'An investigation is already running',
            description: 'AgentGrid runs one live investigation at a time in this demo. Finish or cancel the active run first.',
          });
          return;
        }
        const c = state.cases.find((x) => x.id === caseId);
        if (!c) return;
        if (c.status !== 'queued' && c.status !== 'intake') {
          state.addToast({
            tone: 'warning',
            title: 'Investigation not available',
            description: 'Only queued or intake cases can be investigated. This case already has a recommendation.',
          });
          return;
        }
        const analysis = analyzeCase(c);
        const steps = buildTraceSteps(analysis, c);
        const runId = uid('run');
        const startedAt = isoNow();
        const tasks = buildTasks(c.ref);
        const run: InvestigationRun = {
          id: runId,
          caseId,
          caseRef: c.ref,
          startedAt,
          status: 'running',
          mode: 'simulation',
          speed: state.settings.traceSpeed,
          stage: 'planner',
          completedStages: [],
          trace: [],
          tasks,
          timings: {},
        };

        set((s) => ({
          runs: [run, ...s.runs],
          activeRunId: runId,
          cases: s.cases.map((x) =>
            x.id === caseId ? { ...x, status: 'investigating', runId, lastActivityAt: startedAt } : x,
          ),
        }));

        appendAudit({
          caseId,
          caseRef: c.ref,
          actorType: 'agent',
          actorId: 'planner',
          actorName: 'Planner Agent',
          category: 'agent',
          action: 'Investigation started',
          detail: `Deterministic simulation run ${runId} started by ${state.settings.officer.name}. Five agents assigned. No LLM API was invoked.`,
          meta: { runId, mode: 'simulation', speed: state.settings.traceSpeed },
        });

        get().addToast({
          tone: 'info',
          title: `Investigation started · ${c.ref}`,
          description: 'Five specialist agents are working. You retain the final decision.',
        });

        const proc: ActiveProcess = {
          caseId,
          runId,
          analysis,
          steps,
          index: 0,
          speed: Math.max(0.25, state.settings.traceSpeed || 1),
          startedAtMs: Date.now(),
          timer: null,
          stageStartMs: {},
          accelerated: false,
        };
        activeProcesses.set(caseId, proc);
        scheduleNext(caseId);
      },

      cancelInvestigation: (caseId) => {
        const proc = activeProcesses.get(caseId);
        if (!proc) return;
        if (proc.timer) clearTimeout(proc.timer);
        activeProcesses.delete(caseId);
        const now = isoNow();
        set((s) => ({
          activeRunId: null,
          runs: s.runs.map((r) =>
            r.id === proc.runId ? { ...r, status: 'cancelled', completedAt: now } : r,
          ),
          cases: s.cases.map((c) =>
            c.id === caseId && c.status === 'investigating'
              ? { ...c, status: 'queued', lastActivityAt: now }
              : c,
          ),
        }));
        appendAudit({
          caseId,
          caseRef: proc.analysis.caseRecord.ref,
          actorType: 'human',
          actorId: get().settings.officer.id,
          actorName: get().settings.officer.name,
          category: 'agent',
          action: 'Investigation cancelled',
          detail: 'Operator cancelled the live run. Case returned to the queue with no recommendation attached.',
          meta: { runId: proc.runId },
        });
        get().addToast({
          tone: 'warning',
          title: 'Investigation cancelled',
          description: 'The case is back in the queue. No recommendation was recorded.',
        });
      },

      accelerateInvestigation: (caseId) => {
        const proc = activeProcesses.get(caseId);
        if (!proc) return;
        if (proc.timer) clearTimeout(proc.timer);
        proc.timer = null;
        proc.accelerated = true;
        while (proc.index < proc.steps.length) {
          const step = proc.steps[proc.index];
          proc.index += 1;
          applyStep(proc, step, true);
          if (step.final) break;
        }
        finishRun(proc);
      },

      submitDecision: (caseId, input) => {
        const state = get();
        const c = state.cases.find((x) => x.id === caseId);
        if (!c?.recommendation) return;
        if (c.decision) {
          state.addToast({
            tone: 'warning',
            title: 'Decision already recorded',
            description: 'This recommendation has a human decision on record. Open the audit trail to review it.',
          });
          return;
        }
        const role = state.settings.officer.role;
        if (role !== 'reviewing_officer' && role !== 'supervisor') {
          state.addToast({
            tone: 'error',
            title: 'Action not permitted for this role',
            description: 'Only Reviewing Officers and Supervisors may record a consequential decision. Switch role in Governance.',
          });
          return;
        }
        if (input.reasoning.trim().length < 8) {
          state.addToast({
            tone: 'error',
            title: 'Reasoning required',
            description: 'Record at least a short justification before confirming the decision.',
          });
          return;
        }

        const rec = c.recommendation;
        const now = isoNow();
        const agreedWithAi = input.action === 'approve' && input.finalDecision === rec.decision;
        const finalDecision =
          input.action === 'escalate' ? 'escalate' : input.action === 'approve' ? rec.decision : input.finalDecision;

        const status: CaseRecord['status'] =
          finalDecision === 'escalate'
            ? 'escalated'
            : finalDecision === 'reject'
              ? 'rejected'
              : finalDecision === 'request_information'
                ? 'returned'
                : 'approved';

        const decision: OfficerDecision = {
          id: uid('decision'),
          caseId,
          recommendationId: rec.id,
          action: input.action,
          finalDecision,
          officerId: state.settings.officer.id,
          officerName: state.settings.officer.name,
          officerTitle: state.settings.officer.title,
          officerRole: state.settings.officer.role,
          timestamp: now,
          reasoning: input.reasoning.trim(),
          editedSummary: input.editedSummary?.trim() || undefined,
          editedConditions: input.editedConditions?.map((x) => x.trim()).filter(Boolean),
          escalatedTo: input.escalatedTo,
          agreedWithAi,
          attribution: `Digitally confirmed by ${state.settings.officer.name} (${state.settings.officer.id}) at ${new Date(
            now,
          ).toLocaleString('en-IN')} · role ${state.settings.officer.role} · audit hash chain extended`,
        };

        set((s) => ({
          cases: s.cases.map((x) =>
            x.id === caseId ? { ...x, status, decision, lastActivityAt: now } : x,
          ),
        }));

        appendAudit({
          caseId,
          caseRef: c.ref,
          actorType: 'human',
          actorId: decision.officerId,
          actorName: `${decision.officerName} · ${decision.officerTitle}`,
          category: 'human',
          action:
            input.action === 'escalate'
              ? 'Case escalated'
              : input.action === 'edit'
                ? 'Recommendation edited and confirmed'
                : 'Decision confirmed',
          detail: `${decision.reasoning} Final outcome: ${finalDecision}.${
            decision.editedSummary ? ` Officer summary: ${decision.editedSummary}` : ''
          }${decision.escalatedTo ? ` Escalated to ${decision.escalatedTo}.` : ''}`,
          meta: {
            finalDecision,
            agreedWithAi,
            recommendationId: rec.id,
            edited: Boolean(decision.editedSummary || decision.editedConditions?.length),
            escalatedTo: decision.escalatedTo,
          },
        });

        appendAudit({
          caseId,
          caseRef: c.ref,
          actorType: 'human',
          actorId: decision.officerId,
          actorName: decision.officerName,
          category: 'feedback',
          action: 'Officer alignment signal recorded',
          detail: agreedWithAi
            ? `AI recommendation accepted unchanged. Signal: ACCEPTED. Confidence at generation ${Math.round(
                rec.confidence * 100,
              )}%.`
            : `Officer diverged from the AI recommendation (${rec.decision} → ${finalDecision}). Signal: ${
                input.action === 'edit' ? 'MODIFIED' : 'OVERRIDDEN'
              }. Case retained for calibration review.`,
          meta: {
            aiDecision: rec.decision,
            finalDecision,
            agreedWithAi,
            confidence: rec.confidence,
          },
        });

        const toastTitle =
          status === 'approved'
            ? 'Decision recorded — approved'
            : status === 'escalated'
              ? 'Case escalated'
              : status === 'rejected'
                ? 'Case rejected'
                : 'Information request issued';
        get().addToast({
          tone: status === 'rejected' ? 'warning' : status === 'escalated' ? 'info' : 'success',
          title: toastTitle,
          description: `${c.ref} · signed by ${decision.officerName}. The decision and reasoning are in the audit trail.`,
        });
      },

      updateSettings: (partial) => {
        const before = get().settings;
        const next: Settings = {
          ...before,
          ...partial,
          officer: partial.officer ? { ...before.officer, ...partial.officer } : before.officer,
          simulationMode: true,
        };
        set({ settings: next });
        if (partial.privacyMode !== undefined && partial.privacyMode !== before.privacyMode) {
          appendAudit({
            actorType: 'human',
            actorId: next.officer.id,
            actorName: next.officer.name,
            category: 'privacy',
            action: partial.privacyMode ? 'Privacy mode enabled' : 'Privacy mode disabled',
            detail: partial.privacyMode
              ? 'PII redaction active in the UI. Applicant names, identifiers, contact details and document excerpts are masked on screen.'
              : 'PII redaction disabled for this demo session. Audit logging remains active.',
            meta: { privacyMode: partial.privacyMode },
          });
          get().addToast({
            tone: 'info',
            title: partial.privacyMode ? 'Privacy mode on' : 'Privacy mode off',
            description: partial.privacyMode
              ? 'Names, identifiers and contacts are masked across the workspace.'
              : 'Identifiers are now visible. This toggle is local to the demo session.',
          });
        }
      },

      setRole: (role) => {
        const state = get();
        const officer: Officer = { ...state.settings.officer, role };
        set({ settings: { ...state.settings, officer } });
        appendAudit({
          actorType: 'human',
          actorId: officer.id,
          actorName: officer.name,
          category: 'system',
          action: 'Active role switched',
          detail: `Demo RBAC context changed to ${role}. Permissions are enforced in the decision workflow.`,
          meta: { role },
        });
        get().addToast({
          tone: 'info',
          title: `Role: ${role.replace(/_/g, ' ')}`,
          description:
            role === 'reviewing_officer' || role === 'supervisor'
              ? 'You can confirm, edit or escalate recommendations.'
              : 'This role is read-only for consequential decisions.',
        });
      },

      recoverInterrupted: () => {
        const state = get();
        const interruptedCases = state.cases.filter((c) => c.status === 'investigating');
        const running = state.runs.filter((r) => r.status === 'running');
        if (!interruptedCases.length && !running.length) return;
        activeProcesses.forEach((p) => {
          if (p.timer) clearTimeout(p.timer);
        });
        activeProcesses.clear();
        const now = isoNow();
        set((s) => ({
          activeRunId: null,
          runs: s.runs.map((r) => (r.status === 'running' ? { ...r, status: 'interrupted', completedAt: now } : r)),
          cases: s.cases.map((c) =>
            c.status === 'investigating' ? { ...c, status: 'queued', lastActivityAt: now } : c,
          ),
        }));
        appendAudit({
          actorType: 'system',
          actorId: 'SYS-RECOVERY',
          actorName: 'Session recovery service',
          category: 'system',
          action: 'Interrupted run recovered',
          detail: `${interruptedCases.length} case(s) returned to the queue after a session interruption. Partial traces retained; no recommendation was committed.`,
          meta: { recovered: interruptedCases.length },
        });
      },

      resetDemo: () => {
        activeProcesses.forEach((p) => {
          if (p.timer) clearTimeout(p.timer);
        });
        activeProcesses.clear();
        const fresh = buildSeedState();
        set({
          cases: fresh.cases,
          audit: fresh.audit,
          runs: [],
          agentStats: DEFAULT_AGENT_STATS,
          settings: { ...DEFAULT_SETTINGS },
          activeRunId: null,
          toasts: [],
        });
        get().addToast({
          tone: 'success',
          title: 'Demo workspace reset',
          description: 'Sample cases, seeded recommendations and the audit chain have been rebuilt.',
        });
      },
    }),
    {
      name: 'agentgrid-v1',
      version: 1,
      partialize: (state) => ({
        cases: state.cases,
        audit: state.audit,
        runs: state.runs,
        agentStats: state.agentStats,
        settings: state.settings,
        auth: state.auth,
      }),
    },
  ),
);

// ── Execution engine helpers ────────────────────────────────────────────────

function appendAudit(draft: AuditDraft): AuditEntry {
  const state = useAppStore.getState();
  const previous = state.audit[state.audit.length - 1];
  const entry = makeAuditEntry(previous, draft);
  useAppStore.setState({ audit: [...state.audit, entry] });
  return entry;
}

function applyStep(proc: ActiveProcess, step: TraceStep, accelerated: boolean): void {
  const now = Date.now();
  const iso = new Date(now).toISOString();
  if (step.stageStart) proc.stageStartMs[step.stage] = now;

  const event: TraceEvent = {
    id: uid('evt'),
    runId: proc.runId,
    caseId: proc.caseId,
    agent: step.agent,
    type: step.type,
    ts: iso,
    title: step.title,
    detail: step.detail,
    tool: step.tool,
    meta: step.meta,
    taskId: proc.steps[step.taskIndex] ? `task-${step.taskIndex}` : undefined,
  };

  useAppStore.setState((s) => ({
    runs: s.runs.map((run) => {
      if (run.id !== proc.runId) return run;
      const timings = { ...run.timings };
      if (step.stageStart) {
        timings[step.stage] = { startedAt: now };
      }
      if (step.stageEnd) {
        const startedAt = timings[step.stage]?.startedAt ?? now;
        timings[step.stage] = { startedAt, endedAt: now, durationMs: Math.max(1, now - startedAt) };
      }
      return {
        ...run,
        trace: [...run.trace, event],
        tasks: run.tasks.map((task, idx) => {
          if (idx !== step.taskIndex) return task;
          if (step.stageStart) return { ...task, status: 'active' };
          if (step.stageEnd) return { ...task, status: 'done' };
          return task;
        }),
        stage: step.stageEnd ? null : step.stage,
        completedStages: step.stageEnd
          ? [...new Set([...run.completedStages, step.stage])]
          : run.completedStages,
        timings,
      };
    }),
  }));

  if (step.type === 'tool_call' && step.tool) {
    appendAudit({
      ts: iso,
      caseId: proc.caseId,
      caseRef: proc.analysis.caseRecord.ref,
      actorType: 'agent',
      actorId: step.agent,
      actorName: AGENTS.find((a) => a.id === step.agent)?.name ?? step.agent,
      category: 'agent',
      action: `Tool call · ${step.tool}`,
      detail: `${step.title}${step.detail ? ` — ${step.detail}` : ''} (simulation)`,
      meta: { runId: proc.runId, tool: step.tool, mode: 'simulation' },
    });
  }

  if (step.stageEnd && step.agent !== 'verifier') {
    const agentName = AGENTS.find((a) => a.id === step.agent)?.name ?? step.agent;
    const rec = proc.analysis.recommendation;
    const detailByAgent: Record<string, string> = {
      planner: `Case decomposed into 5 tasks. Scope: ${proc.analysis.caseRecord.policyCodes.join(', ')}.`,
      policy: `${rec.policyRefs.length} policy sections retrieved with verbatim excerpts. Top: ${
        rec.policyRefs[0] ? `${rec.policyRefs[0].code} §${rec.policyRefs[0].sectionId}` : 'none'
      }.`,
      analyst: `${Object.keys(proc.analysis.facts).length} fields extracted; ${rec.contradictions.length} contradiction(s); ${rec.missing.length} evidence gap(s).`,
      risk: `${rec.rules.filter((r) => r.status === 'pass').length}/${rec.rules.length} checks passed; risk ${rec.riskScore}/100 (${rec.riskLevel}).`,
    };
    appendAudit({
      ts: iso,
      caseId: proc.caseId,
      caseRef: proc.analysis.caseRecord.ref,
      actorType: 'agent',
      actorId: step.agent,
      actorName: agentName,
      category: step.agent === 'policy' ? 'retrieval' : 'agent',
      action:
        step.agent === 'planner'
          ? 'Case decomposed'
          : step.agent === 'policy'
            ? 'Policy retrieval complete'
            : step.agent === 'analyst'
              ? 'Records cross-checked'
              : 'Risk assessment complete',
      detail: detailByAgent[step.agent] ?? step.title,
      meta: { runId: proc.runId, accelerated, mode: 'simulation' },
    });
  }
}

function scheduleNext(caseId: string): void {
  const proc = activeProcesses.get(caseId);
  if (!proc) return;
  if (proc.index >= proc.steps.length) {
    finishRun(proc);
    return;
  }
  const step = proc.steps[proc.index];
  proc.index += 1;
  applyStep(proc, step, proc.accelerated);
  if (step.final) {
    finishRun(proc);
    return;
  }
  const delay = Math.max(40, Math.round(step.delayMs / proc.speed));
  proc.timer = setTimeout(() => scheduleNext(caseId), delay);
}

function finishRun(proc: ActiveProcess): void {
  if (proc.timer) clearTimeout(proc.timer);
  const completedAt = isoNow();
  const durationMs = Date.now() - proc.startedAtMs;
  const rec = { ...proc.analysis.recommendation, generatedAt: completedAt };
  const state = useAppStore.getState();
  const existingRun = state.runs.find((r) => r.id === proc.runId);

  if (existingRun?.status === 'complete' || existingRun?.status === 'cancelled') {
    activeProcesses.delete(proc.caseId);
    return;
  }

  useAppStore.setState((s) => {
    const run = s.runs.find((r) => r.id === proc.runId);
    const timings = run?.timings ?? {};
    const agentStats = { ...s.agentStats };
    (Object.keys(timings) as AgentId[]).forEach((agentId) => {
      const timing = timings[agentId];
      if (!agentId || !timing) return;
      const prev = agentStats[agentId];
      agentStats[agentId] = {
        ...prev,
        runs: prev.runs + 1,
        totalMs: prev.totalMs + (timing.durationMs ?? Math.round(durationMs / 5)),
        citationsVerified: prev.citationsVerified + (agentId === 'verifier' ? rec.verification.citationsVerified : 0),
        lastActiveAt: completedAt,
      };
    });
    return {
      activeRunId: null,
      runs: s.runs.map((r) =>
        r.id === proc.runId
          ? {
              ...r,
              status: 'complete',
              completedAt,
              stage: null,
              completedStages: ['planner', 'policy', 'analyst', 'risk', 'verifier'],
              durationMs,
              accelerated: proc.accelerated,
              confidence: rec.confidence,
              riskScore: rec.riskScore,
              decision: rec.decision,
              tasks: r.tasks.map((t) => ({ ...t, status: 'done' })),
            }
          : r,
      ),
      cases: s.cases.map((c) =>
        c.id === proc.caseId
          ? {
              ...c,
              status: 'awaiting_review',
              recommendation: rec,
              runId: proc.runId,
              lastActivityAt: completedAt,
            }
          : c,
      ),
      agentStats,
    };
  });

  appendAudit({
    ts: completedAt,
    caseId: proc.caseId,
    caseRef: proc.analysis.caseRecord.ref,
    actorType: 'agent',
    actorId: 'verifier',
    actorName: 'Verifier Agent',
    category: 'recommendation',
    action: 'Recommendation generated',
    detail: `${rec.headline}. Risk ${rec.riskScore}/100 (${rec.riskLevel}); confidence ${Math.round(
      rec.confidence * 100,
    )}%. ${rec.verification.citationsVerified}/${rec.verification.citationsChecked} citations verified. Run ${proc.runId} (${proc.accelerated ? 'accelerated' : 'live trace'}, simulation mode).`,
    meta: {
      runId: proc.runId,
      decision: rec.decision,
      confidence: rec.confidence,
      riskScore: rec.riskScore,
      checksum: rec.verification.checksum,
      mode: 'simulation',
      accelerated: proc.accelerated,
    },
  });

  activeProcesses.delete(proc.caseId);
  useAppStore.getState().addToast({
    tone: 'success',
    title: `Investigation complete · ${proc.analysis.caseRecord.ref}`,
    description: `${rec.headline} · ${Math.round(rec.confidence * 100)}% confidence. Human approval is required before any action.`,
  });
}

export const DEFAULT_OFFICER = OFFICERS.primary;
