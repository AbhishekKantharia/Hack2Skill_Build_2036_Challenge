/**
 * Export the frontend's bundled demo corpus to JSON for the FastAPI reference
 * service. This keeps the browser engine and the server engine reading the
 * same policy instruments and seed cases instead of maintaining two copies.
 *
 * Usage: npm run export:policies
 */
import { build } from 'esbuild';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const cacheDir = resolve(root, '.cache');
const outFile = resolve(cacheDir, 'corpus.mjs');

await mkdir(cacheDir, { recursive: true });

await build({
  stdin: {
    contents: `
      export { POLICIES, CASE_TYPE_META } from './src/data/policies';
      export { SAMPLE_CASES, OFFICERS, SAMPLE_DECISION_META } from './src/data/sample';
      export {
        ALIASES, LABELS, DATE_KEYS, BOOLEAN_KEYS, NUMERIC_KEYS,
        CONTRADICTION_KEYS, CONSERVATIVE_HIGH, CONSERVATIVE_LOW,
      } from './src/lib/extraction';
      export { STOPWORDS, SYNONYMS } from './src/lib/retrieval';
    `,
    resolveDir: root,
    sourcefile: 'corpus-entry.ts',
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  alias: { '@': resolve(root, 'src') },
  outfile: outFile,
  logLevel: 'warning',
});

const corpus = await import(pathToFileURL(outFile).href);

const dataDir = resolve(root, 'backend/app/data');
await mkdir(dataDir, { recursive: true });

const policies = {
  generatedFrom: 'src/data/policies.ts',
  note: 'Demonstration instruments written for AgentGrid. Not real statutes.',
  caseTypeMeta: corpus.CASE_TYPE_META,
  policies: corpus.POLICIES,
};
await writeFile(resolve(dataDir, 'policies.json'), JSON.stringify(policies, null, 2) + '\n');

const sample = {
  generatedFrom: 'src/data/sample.ts',
  note: 'Seeded demonstration cases. Applicant identities are fictional.',
  defaultOfficerId: corpus.DEFAULT_OFFICER_ID,
  officers: corpus.OFFICERS,
  decisionMeta: corpus.SAMPLE_DECISION_META,
  cases: corpus.SAMPLE_CASES,
};
await writeFile(resolve(dataDir, 'sample-cases.json'), JSON.stringify(sample, null, 2) + '\n');

const lexicons = {
  generatedFrom: ['src/lib/extraction.ts', 'src/lib/retrieval.ts'],
  note: 'Shared between the browser engine and the API so fact extraction cannot drift.',
  aliases: corpus.ALIASES,
  labels: corpus.LABELS,
  dateKeys: [...corpus.DATE_KEYS],
  booleanKeys: [...corpus.BOOLEAN_KEYS],
  numericKeys: [...corpus.NUMERIC_KEYS],
  contradictionKeys: [...corpus.CONTRADICTION_KEYS],
  conservativeHigh: [...corpus.CONSERVATIVE_HIGH],
  conservativeLow: [...corpus.CONSERVATIVE_LOW],
  stopwords: [...corpus.STOPWORDS],
  synonyms: corpus.SYNONYMS,
};
await writeFile(resolve(dataDir, 'lexicon.json'), JSON.stringify(lexicons, null, 2) + '\n');

await rm(outFile, { force: true });
await rm(dirname(outFile), { recursive: true, force: true });

console.log(
  `exported ${corpus.POLICIES.length} policies and ${corpus.SAMPLE_CASES.length} sample cases to backend/app/data/`,
);
