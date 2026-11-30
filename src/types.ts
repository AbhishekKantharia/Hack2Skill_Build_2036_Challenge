// ─────────────────────────────────────────────────────────────────────────────
// AgentGrid domain model
// ─────────────────────────────────────────────────────────────────────────────

export type CaseType = 'permit' | 'grievance' | 'benefits' | 'compliance' | 'verification';

export type CaseStatus =
  | 'intake'
  | 'queued'
  | 'investigating'
  | 'awaiting_review'
  | 'approved'
  | 'escalated'
  | 'returned'
  | 'rejected';

export type Priority = 'low' | 'medium' | 'high' | 'critical';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type AgentId = 'planner' | 'policy' | 'analyst' | 'risk' | 'verifier';

export type Decision = 'approve' | 'approve_with_conditions' | 'request_information' | 'escalate' | 'reject';

export type Role = 'intake_officer' | 'reviewing_officer' | 'supervisor' | 'auditor';

export type FactValue = string | number | boolean | null;
export type Facts = Record<string, FactValue>;

export interface Applicant {
  name: string;
  entityType: 'individual' | 'company' | 'trust' | 'government';
  contact: string;
  location: string;
}

export type DocKind = 'pdf' | 'docx' | 'txt' | 'image';

export interface CaseDocument {
  id: string;
  name: string;
  kind: DocKind;
  sizeKb: number;
  uploadedAt: string;
  text: string;
  pagesText?: string[];
  pageCount: number;
  parseStatus: 'parsed' | 'empty' | 'failed';
  checksum: string;
  note?: string;
}

export interface PolicySection {
  id: string;
  heading: string;
  text: string;
  tags: string[];
}

export type RuleOp =
  | 'exists'
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'valid_after'
  | 'within_days'
  | 'includes';

export type RuleSeverity = 'blocking' | 'material' | 'advisory';

export interface PolicyRule {
  id: string;
  title: string;
  description: string;
  severity: RuleSeverity;
  factKey: string;
  op: RuleOp;
  value?: string | number | boolean;
  weight: number;
  sectionId: string;
  failureDetail: string;
  passDetail: string;
  question?: string;
  /** A failed hard rule makes the application ineligible (reject). */
  hard?: boolean;
  condition?: string;
}

export interface Policy {
  code: string;
  title: string;
  authority: string;
  version: string;
  effectiveFrom: string;
  caseTypes: CaseType[];
  summary: string;
  sections: PolicySection[];
  rules: PolicyRule[];
}

export interface RuleCheck {
  id: string;
  title: string;
  description: string;
  severity: RuleSeverity;
  status: 'pass' | 'fail' | 'unknown';
  detail: string;
  factKey: string;
  value: FactValue;
  weight: number;
  policyCode: string;
  policyTitle: string;
  sectionId: string;
  sectionTitle: string;
  question?: string;
  condition?: string;
  hard?: boolean;
}

export interface EvidenceSource {
  documentId: string | null;
  name: string;
  quote: string | null;
  location: string;
}

export interface EvidenceItem {
  id: string;
  kind: 'document' | 'policy' | 'declared' | 'system';
  label: string;
  quote: string | null;
  sourceName: string;
  sourceId: string | null;
  location: string;
  policyCode?: string;
  relevance?: number;
  supports: 'supports' | 'contradicts' | 'neutral';
  verification: 'verified' | 'unverified' | 'declared';
}

export interface PolicyReference {
  code: string;
  title: string;
  sectionId: string;
  sectionTitle: string;
  excerpt: string;
  relevance: number;
}

export interface Contradiction {
  id: string;
  field: string;
  label: string;
  detail: string;
  severity: 'material' | 'minor';
  sources: EvidenceSource[];
  valueA: string;
  valueB: string;
}

export interface MissingInfo {
  id: string;
  label: string;
  detail: string;
  blocking: boolean;
  kind: 'document' | 'field' | 'verification';
}

export interface RiskFactor {
  id: string;
  label: string;
  points: number;
  kind: 'rule' | 'contradiction' | 'missing' | 'priority' | 'parsing' | 'baseline';
}

export interface AgentFinding {
  agent: AgentId;
  label: string;
  status: 'clear' | 'attention' | 'blocked';
  detail: string;
}

export interface VerificationSummary {
  citationsChecked: number;
  citationsVerified: number;
  unverifiedClaims: number;
  policySections: number;
  documentQuotes: number;
  checksum: string;
}

export interface Recommendation {
  id: string;
  caseId: string;
  generatedAt: string;
  decision: Decision;
  headline: string;
  summary: string;
  rationale: string[];
  conditions: string[];
  confidence: number;
  riskScore: number;
  riskLevel: RiskLevel;
  rules: RuleCheck[];
  evidence: EvidenceItem[];
  policyRefs: PolicyReference[];
  contradictions: Contradiction[];
  missing: MissingInfo[];
  riskFactors: RiskFactor[];
  agentFindings: AgentFinding[];
  verification: VerificationSummary;
  mode: 'simulation';
  engine: string;
  disclaimer: string;
}

export interface OfficerDecision {
  id: string;
  caseId: string;
  recommendationId: string;
  action: 'approve' | 'edit' | 'escalate';
  finalDecision: Decision;
  officerId: string;
  officerName: string;
  officerTitle: string;
  officerRole: Role;
  timestamp: string;
  reasoning: string;
  editedSummary?: string;
  editedConditions?: string[];
  escalatedTo?: string;
  agreedWithAi: boolean;
  attribution: string;
}

export interface AgentTask {
  id: string;
  agent: AgentId;
  title: string;
  detail: string;
  status: 'pending' | 'active' | 'done' | 'failed';
}

export type TraceEventType =
  | 'thought'
  | 'tool_call'
  | 'tool_result'
  | 'retrieval'
  | 'alert'
  | 'handoff'
  | 'complete';

export interface TraceEvent {
  id: string;
  runId: string;
  caseId: string;
  agent: AgentId;
  type: TraceEventType;
  ts: string;
  title: string;
  detail?: string;
  tool?: string;
  meta?: Record<string, string | number | boolean | undefined>;
  taskId?: string;
}

export interface StageTiming {
  startedAt: number;
  endedAt?: number;
  durationMs?: number;
}

export interface InvestigationRun {
  id: string;
  caseId: string;
  caseRef: string;
  startedAt: string;
  completedAt?: string;
  status: 'running' | 'complete' | 'cancelled' | 'interrupted';
  mode: 'simulation';
  speed: number;
  stage: AgentId | null;
  completedStages: AgentId[];
  trace: TraceEvent[];
  tasks: AgentTask[];
  timings: Partial<Record<AgentId, StageTiming>>;
  durationMs?: number;
  accelerated?: boolean;
  confidence?: number;
  riskScore?: number;
  decision?: Decision;
}

export type AuditCategory =
  | 'case'
  | 'agent'
  | 'retrieval'
  | 'recommendation'
  | 'human'
  | 'privacy'
  | 'feedback'
  | 'system';

export interface AuditEntry {
  id: string;
  seq: number;
  ts: string;
  caseId?: string;
  caseRef?: string;
  actorType: 'agent' | 'human' | 'system';
  actorId: string;
  actorName: string;
  category: AuditCategory;
  action: string;
  detail: string;
  hash: string;
  prevHash: string;
  meta?: Record<string, string | number | boolean | undefined>;
}

export interface AgentProfile {
  id: AgentId;
  name: string;
  shortName: string;
  role: string;
  description: string;
  accent: string;
  icon: 'planner' | 'policy' | 'analyst' | 'risk' | 'verifier';
  model: string;
  tools: string[];
  baseline: {
    runs: number;
    successRate: number;
    avgLatencyMs: number;
    citationsVerified: number;
  };
}

export interface CaseTag {
  label: string;
  tone: 'blue' | 'violet' | 'emerald' | 'amber' | 'rose' | 'slate';
}

export interface CaseRecord {
  id: string;
  ref: string;
  title: string;
  type: CaseType;
  department: string;
  applicant: Applicant;
  description: string;
  priority: Priority;
  status: CaseStatus;
  origin: 'sample' | 'user';
  createdAt: string;
  submittedAt: string;
  dueAt: string;
  slaHours: number;
  jurisdiction: string;
  channel: string;
  tags: CaseTag[];
  declaredFacts: Facts;
  documents: CaseDocument[];
  policyCodes: string[];
  runId?: string;
  recommendation?: Recommendation;
  decision?: OfficerDecision;
  processingHoursBaseline?: number;
  lastActivityAt: string;
}

export interface Officer {
  id: string;
  name: string;
  title: string;
  department: string;
  email: string;
  role: Role;
}

export interface Settings {
  officer: Officer;
  privacyMode: boolean;
  traceSpeed: number;
  reduceMotion: boolean;
  showConfidenceDetails: boolean;
  retentionDays: number;
  simulationMode: true;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'error' | 'info' | 'warning';
}

export interface RetrievalHit {
  policyCode: string;
  policyTitle: string;
  sectionId: string;
  sectionTitle: string;
  excerpt: string;
  score: number;
  matchedTerms: string[];
}

export interface FactProvenance {
  key: string;
  value: FactValue;
  raw: string;
  source: 'declared' | 'document' | 'system';
  documentId: string | null;
  documentName: string;
  quote: string | null;
  location: string;
}

export interface CaseAnalysis {
  caseRecord: CaseRecord;
  facts: Facts;
  provenance: Record<string, FactProvenance>;
  checks: RuleCheck[];
  retrieval: RetrievalHit[];
  evidence: EvidenceItem[];
  contradictions: Contradiction[];
  missing: MissingInfo[];
  riskFactors: RiskFactor[];
  riskScore: number;
  riskLevel: RiskLevel;
  confidence: number;
  decision: Decision;
  conditions: string[];
  rationale: string[];
  summary: string;
  headline: string;
  agentFindings: AgentFinding[];
  verification: VerificationSummary;
}

export interface CaseDraft {
  title: string;
  type: CaseType;
  department: string;
  applicantName: string;
  entityType: Applicant['entityType'];
  contact: string;
  location: string;
  jurisdiction: string;
  description: string;
  priority: Priority;
  declaredFacts: Facts;
  policyCodes: string[];
  documents: CaseDocument[];
}
