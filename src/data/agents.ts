import type { AgentProfile, AgentTask } from '@/types';

export const AGENTS: AgentProfile[] = [
  {
    id: 'planner',
    name: 'Planner Agent',
    shortName: 'Planner',
    role: 'Orchestration & task decomposition',
    description:
      'Decomposes the case into verifiable workstreams, selects policy instruments and coordinates hand-offs between specialist agents.',
    accent: '#60A5FA',
    icon: 'planner',
    model: 'atlas-orchestrator · deterministic',
    tools: ['case.decompose', 'task.assign', 'agent.handoff', 'sla.check'],
    baseline: { runs: 142, successRate: 99.3, avgLatencyMs: 640, citationsVerified: 0 },
  },
  {
    id: 'policy',
    name: 'Policy Researcher',
    shortName: 'Policy',
    role: 'RAG policy retrieval',
    description:
      'Retrieves applicable statutory sections from the policy corpus using lexical relevance and tag expansion. Returns verbatim excerpts only.',
    accent: '#A78BFA',
    icon: 'policy',
    model: 'atlas-rag · lexical-v1',
    tools: ['rag.search', 'policy.lookup', 'citation.extract'],
    baseline: { runs: 142, successRate: 98.6, avgLatencyMs: 1180, citationsVerified: 1284 },
  },
  {
    id: 'analyst',
    name: 'Data Analyst',
    shortName: 'Analyst',
    role: 'Record validation & cross-checking',
    description:
      'Parses submitted documents, extracts declared fields and cross-checks records for contradictions, expired documents and missing evidence.',
    accent: '#22D3EE',
    icon: 'analyst',
    model: 'atlas-records · rules-v1',
    tools: ['records.extract', 'records.crosscheck', 'pii.scan', 'contradiction.detect'],
    baseline: { runs: 142, successRate: 97.9, avgLatencyMs: 1460, citationsVerified: 964 },
  },
  {
    id: 'risk',
    name: 'Risk Assessor',
    shortName: 'Risk',
    role: 'Rules engine & exception scoring',
    description:
      'Evaluates every policy rule against verified facts, calculates a weighted risk score and identifies exceptions requiring escalation.',
    accent: '#FBBF24',
    icon: 'risk',
    model: 'atlas-risk · rules-v1',
    tools: ['rules.evaluate', 'risk.score', 'exception.detect'],
    baseline: { runs: 142, successRate: 99.1, avgLatencyMs: 760, citationsVerified: 0 },
  },
  {
    id: 'verifier',
    name: 'Verifier Agent',
    shortName: 'Verifier',
    role: 'Evidence & citation verification',
    description:
      'Traces every material claim to its source, checks policy citations, records unverified claims and calibrates the confidence score.',
    accent: '#34D399',
    icon: 'verifier',
    model: 'atlas-verify · evidence-v1',
    tools: ['evidence.verify', 'citation.check', 'confidence.calibrate'],
    baseline: { runs: 142, successRate: 99.4, avgLatencyMs: 890, citationsVerified: 1284 },
  },
];

export const AGENT_BY_ID = Object.fromEntries(AGENTS.map((a) => [a.id, a]));

export const AGENT_ORDER: AgentProfile['id'][] = ['planner', 'policy', 'analyst', 'risk', 'verifier'];

export function buildTasks(caseRef: string): AgentTask[] {
  return [
    {
      id: `task-${caseRef}-1`,
      agent: 'planner',
      title: 'Decompose case & select policy scope',
      detail: 'Parse intake, set SLA, choose applicable instruments.',
      status: 'pending',
    },
    {
      id: `task-${caseRef}-2`,
      agent: 'policy',
      title: 'Retrieve applicable policy sections',
      detail: 'Lexical RAG over the bundled corpus with tag expansion.',
      status: 'pending',
    },
    {
      id: `task-${caseRef}-3`,
      agent: 'analyst',
      title: 'Extract fields & cross-check records',
      detail: 'Parse documents, detect contradictions and evidence gaps.',
      status: 'pending',
    },
    {
      id: `task-${caseRef}-4`,
      agent: 'risk',
      title: 'Evaluate rules & score exceptions',
      detail: 'Apply policy rules, weight risk, identify escalation triggers.',
      status: 'pending',
    },
    {
      id: `task-${caseRef}-5`,
      agent: 'verifier',
      title: 'Verify evidence & calibrate confidence',
      detail: 'Trace citations, count unverified claims, draft recommendation.',
      status: 'pending',
    },
  ];
}
