import type { CaseRecord, Policy, RetrievalHit } from '@/types';
import { CASE_TYPE_META } from '@/data/policies';

export const STOPWORDS = new Set(
  'a an and are as at be been but by for from has have if in into is it its may must not of on or shall should that the their this to under where which with within without any all each other such than then there these those we you your applicant application case report document submitted provided please state board authority officer rule rules section.'.split(
    /\s+/,
  ),
);

export const SYNONYMS: Record<string, string[]> = {
  fire: ['noc', 'safety', 'occupancy'],
  noc: ['fire', 'clearance', 'certificate'],
  income: ['means', 'ceiling', 'earnings', 'salary'],
  disability: ['benchmark', 'medical', 'handicap'],
  duplicate: ['already', 'active', 'same', 'benefit'],
  gst: ['tax', 'registration', 'gstin'],
  turnover: ['financial', 'accounts', 'revenue', 'capacity'],
  effluent: ['bod', 'cod', 'discharge', 'treatment'],
  bod: ['effluent', 'oxygen', 'discharge'],
  cod: ['effluent', 'oxygen', 'discharge'],
  consent: ['operate', 'pollution', 'expiry', 'validity'],
  blacklist: ['debarment', 'integrity', 'excluded'],
  grievance: ['complaint', 'ward', 'resolution', 'sla'],
  streetlight: ['street', 'lighting', 'field', 'verification'],
  address: ['premises', 'location', 'match'],
  name: ['identity', 'match', 'legal'],
  setback: ['deviation', 'tolerance', 'plan'],
  structural: ['safety', 'engineer', 'certificate'],
  epf: ['provident', 'fund', 'labour'],
  bid: ['security', 'empanelment'],
  fee: ['payment', 'receipt'],
  residency: ['resident', 'domicile', 'years'],
  bank: ['account', 'aadhaar', 'seeded'],
};

function stem(word: string): string {
  if (word.length > 5 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t))
    .map(stem);
}

function expand(tokens: string[]): string[] {
  const out = new Set(tokens);
  tokens.forEach((t) => {
    (SYNONYMS[t] ?? []).forEach((s) => {
      tokenize(s).forEach((st) => out.add(st));
    });
  });
  return [...out];
}

function queryForCase(c: CaseRecord): { title: string; body: string; facts: string } {
  const meta = CASE_TYPE_META[c.type];
  const factText = Object.entries(c.declaredFacts)
    .map(([k, v]) => `${k.replace(/_/g, ' ')} ${String(v)}`)
    .join(' ');
  const docText = c.documents
    .map((d) => `${d.name} ${d.text.slice(0, 900)}`)
    .join(' ');
  return {
    title: `${c.title} ${meta?.label ?? c.type} ${c.description}`,
    body: `${c.tags.map((t) => t.label).join(' ')} ${c.documents.map((d) => d.name).join(' ')} ${factText}`,
    facts: docText,
  };
}

/**
 * Lexical RAG over the bundled policy corpus.
 *
 * This is a deterministic lexical retrieval layer (TF-IDF + tag expansion).
 * It is labelled as simulation in the UI; no external embedding service or
 * LLM is called. Every returned excerpt is verbatim from the corpus.
 */
export function retrievePolicies(c: CaseRecord, policies: Policy[], limit = 6): RetrievalHit[] {
  const sections = policies.flatMap((p) =>
    p.sections.map((s) => ({
      policy: p,
      section: s,
      docTokens: expand(tokenize(`${p.title} ${p.summary} ${s.heading} ${s.text} ${s.tags.join(' ')}`)),
    })),
  );
  if (!sections.length) return [];

  const df = new Map<string, number>();
  sections.forEach(({ docTokens }) => {
    new Set(docTokens).forEach((t) => df.set(t, (df.get(t) ?? 0) + 1));
  });
  const idf = (term: string) => Math.log((sections.length + 1) / ((df.get(term) ?? 0) + 0.5)) + 1;

  const q = queryForCase(c);
  const titleTokens = expand(tokenize(q.title));
  const bodyTokens = expand(tokenize(q.body));
  const factTokens = expand(tokenize(q.facts));

  const queryWeights = new Map<string, number>();
  titleTokens.forEach((t) => queryWeights.set(t, Math.max(queryWeights.get(t) ?? 0, 3)));
  bodyTokens.forEach((t) => queryWeights.set(t, Math.max(queryWeights.get(t) ?? 0, 2)));
  factTokens.forEach((t) => queryWeights.set(t, Math.max(queryWeights.get(t) ?? 0, 0.7)));

  const scored = sections.map(({ policy, section, docTokens }) => {
    const docSet = new Map<string, number>();
    docTokens.forEach((t) => docSet.set(t, (docSet.get(t) ?? 0) + 1));
    let score = 0;
    const matched: string[] = [];
    queryWeights.forEach((qw, term) => {
      const tf = docSet.get(term);
      if (!tf) return;
      score += qw * idf(term) * (1 + Math.log(tf));
      matched.push(term);
    });
    const tagNormalized = new Set(section.tags.flatMap((t) => tokenize(t)));
    const tagHits = [...queryWeights.keys()].filter((t) => tagNormalized.has(t)).length;
    score += tagHits * 0.8;
    return {
      policyCode: policy.code,
      policyTitle: policy.title,
      sectionId: section.id,
      sectionTitle: section.heading,
      excerpt: section.text,
      score,
      matchedTerms: [...new Set(matched)].slice(0, 6),
    };
  });

  const top = scored.sort((a, b) => b.score - a.score).filter((s) => s.score > 0).slice(0, limit);
  const max = top[0]?.score ?? 1;
  return top.map((hit) => ({
    ...hit,
    // Calibrated display score; explicitly a lexical relevance indicator.
    score: Math.round((0.56 + 0.42 * Math.sqrt(hit.score / max)) * 100) / 100,
  }));
}

export function retrieveForQuery(query: string, policies: Policy[], limit = 6): RetrievalHit[] {
  const fakeCase: CaseRecord = {
    id: 'query',
    ref: 'QUERY',
    title: query,
    type: 'compliance',
    department: '',
    applicant: { name: '', entityType: 'individual', contact: '', location: '' },
    description: query,
    priority: 'medium',
    status: 'intake',
    origin: 'user',
    createdAt: new Date().toISOString(),
    submittedAt: new Date().toISOString(),
    dueAt: new Date().toISOString(),
    slaHours: 72,
    jurisdiction: '',
    channel: 'Search',
    tags: [],
    declaredFacts: {},
    documents: [],
    policyCodes: policies.map((p) => p.code),
    lastActivityAt: new Date().toISOString(),
  };
  return retrievePolicies(fakeCase, policies, limit);
}
