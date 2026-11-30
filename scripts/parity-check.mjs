import { build } from 'esbuild';
import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, '.cache/parity.mjs');
await mkdir(resolve(root, '.cache'), { recursive: true });
await build({
  stdin: {
    contents: `export { analyzeCase } from './src/lib/analysis'; export { SAMPLE_CASES } from './src/data/sample';`,
    resolveDir: root,
    sourcefile: 'parity-entry.ts',
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  alias: { '@': resolve(root, 'src') },
  outfile: out,
  logLevel: 'warning',
});
const mod = await import(pathToFileURL(out).href);
for (const c of mod.SAMPLE_CASES) {
  const a = mod.analyzeCase(c);
  const r = a.recommendation;
  console.log(
    JSON.stringify({
      ref: c.ref,
      type: c.type,
      decision: r.decision,
      risk: r.riskScore,
      level: r.riskLevel,
      confidence: r.confidence,
      evidence: r.evidence.length,
      checks: r.rules.length,
      failed: r.rules.filter((x) => x.status === 'fail').map((x) => x.id),
      unknown: r.rules.filter((x) => x.status === 'unknown').map((x) => x.id),
      contradictions: r.contradictions.map((x) => `${x.field}:${x.severity}`),
      factors: r.riskFactors.map((f) => `${f.id}=${f.points}`),
    }),
  );
}
await rm(out, { force: true });
