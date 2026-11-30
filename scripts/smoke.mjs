import { chromium } from 'playwright-core';

const errors = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));

// Auth is required by default; if the login screen appears, enter demo mode.
async function ensureAuthed(p) {
  const btn = p.getByRole('button', { name: /continue in demo mode/i });
  if (await btn.count()) {
    await btn.first().click();
    await p.waitForTimeout(500);
  }
}

const routes = [
  ['/', 'AI does the investigation'],
  ['/control-room', 'Case under investigation'],
  ['/cases', 'Every case, every artifact'],
  ['/cases/case-0142', 'AG-2026-0142'],
  ['/approvals', 'The decision stays with you'],
  ['/audit', 'Every action, chained to the last'],
  ['/analytics', 'Measure the system'],
  ['/governance', 'Authority, privacy and proof'],
  ['/missing-route', '404'],
];

let failed = 0;
for (const [path, marker] of routes) {
  await page.goto(`http://localhost:5173${path}`, { waitUntil: 'networkidle' });
  await ensureAuthed(page);
  await page.waitForTimeout(500);
  const text = (await page.locator('body').innerText()).toLowerCase();
  const ok = text.includes(marker.toLowerCase());
  console.log(`${ok ? 'PASS' : 'FAIL'} route ${path}${ok ? '' : ` missing "${marker}"`}`);
  if (!ok) failed += 1;
}

// Command palette
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
await ensureAuthed(page);
await page.keyboard.press('Control+k');
await page.waitForTimeout(400);
let paletteVisible = await page.getByPlaceholder(/search cases/i).count();
console.log(`${paletteVisible ? 'PASS' : 'FAIL'} command palette opens`);
if (!paletteVisible) failed += 1;
await page.keyboard.press('Escape');

// Full investigation on a queued case
await page.goto('http://localhost:5173/cases/case-0144', { waitUntil: 'networkidle' });
await ensureAuthed(page);
await page.getByRole('button', { name: 'Run investigation' }).first().click();
await page.waitForTimeout(900);
const runUrl = page.url();
console.log(`${runUrl.includes('/control-room') ? 'PASS' : 'FAIL'} investigation navigates to control room (${runUrl})`);
if (!runUrl.includes('/control-room')) failed += 1;
await page.getByRole('button', { name: 'Accelerate' }).click();
await page.waitForFunction(
  () => {
    const raw = localStorage.getItem('agentgrid-v1');
    if (!raw) return false;
    const state = JSON.parse(raw).state;
    const c = state.cases.find((x) => x.id === 'case-0144');
    return c && c.status === 'awaiting_review' && c.recommendation;
  },
  { timeout: 25000 },
);
const caseState = await page.evaluate(() => {
  const state = JSON.parse(localStorage.getItem('agentgrid-v1')).state;
  const c = state.cases.find((x) => x.id === 'case-0144');
  return {
    status: c.status,
    decision: c.recommendation?.decision,
    confidence: c.recommendation?.confidence,
    evidence: c.recommendation?.evidence.length,
    citations: c.recommendation?.verification,
    trace: state.runs.find((r) => r.caseId === 'case-0144')?.trace.length ?? 0,
  };
});
console.log('PASS investigation completed', JSON.stringify(caseState));
if (!caseState.decision) failed += 1;

// Approve it
await page.goto('http://localhost:5173/approvals?case=case-0144', { waitUntil: 'networkidle' });
await ensureAuthed(page);
await page.getByRole('button', { name: 'Draft reasoning from evidence' }).click();
await page.getByRole('button', { name: 'Review & sign decision' }).click();
await page.waitForTimeout(400);
const signVisible = await page.getByRole('button', { name: 'Sign decision' }).count();
console.log(`${signVisible ? 'PASS' : 'FAIL'} confirmation modal opens`);
if (!signVisible) failed += 1;
await page.getByRole('button', { name: 'Sign decision', exact: true }).click();
await page.waitForTimeout(900);
const decided = await page.evaluate(() => {
  const state = JSON.parse(localStorage.getItem('agentgrid-v1')).state;
  const c = state.cases.find((x) => x.id === 'case-0144');
  return {
    status: c.status,
    hasDecision: Boolean(c.decision),
    signedBy: c.decision?.officerName,
    lastAudit: state.audit[state.audit.length - 1].action,
  };
});
console.log(`${decided.hasDecision ? 'PASS' : 'FAIL'} decision recorded`, JSON.stringify(decided));
if (!decided.hasDecision) failed += 1;

// Create case with demo pack
await page.goto('http://localhost:5173/cases', { waitUntil: 'networkidle' });
await ensureAuthed(page);
await page.getByRole('button', { name: 'New case' }).first().click();
await page.waitForTimeout(300);
await page.getByLabel('Case title').fill('Fire NOC renewal for lakeside kitchen');
await page.getByLabel('Applicant / entity').fill('Lakeside Foods Private Limited');
await page.getByRole('button', { name: 'Demo pack' }).click();
await page.getByRole('button', { name: 'Create & review' }).click();
await page.waitForTimeout(900);
const created = await page.evaluate(() => {
  const state = JSON.parse(localStorage.getItem('agentgrid-v1')).state;
  const user = state.cases.filter((c) => c.origin === 'user');
  const c = user[0];
  return c ? { ref: c.ref, status: c.status, docs: c.documents.length, policies: c.policyCodes.length } : null;
});
console.log(`${created ? 'PASS' : 'FAIL'} case created`, JSON.stringify(created));
if (!created) failed += 1;

// Privacy toggle
await page.goto('http://localhost:5173/governance', { waitUntil: 'networkidle' });
await ensureAuthed(page);
await page.getByRole('switch').first().click();
await page.waitForTimeout(500);
const privacy = await page.evaluate(() => JSON.parse(localStorage.getItem('agentgrid-v1')).state.settings.privacyMode);
console.log(`${privacy ? 'PASS' : 'FAIL'} privacy mode toggled`, privacy);
if (!privacy) failed += 1;

// Audit chain remains valid after human decisions
await page.goto('http://localhost:5173/audit', { waitUntil: 'networkidle' });
await ensureAuthed(page);
await page.waitForTimeout(600);
const auditText = (await page.locator('body').innerText()).toLowerCase();
const chainOk = auditText.includes('chain valid') && !auditText.includes('chain broken');
console.log(`${chainOk ? 'PASS' : 'FAIL'} audit chain valid after decisions`);
if (!chainOk) failed += 1;

await browser.close();

console.log(`\nConsole errors: ${errors.length}`);
errors.slice(0, 20).forEach((e) => console.log(e));
if (errors.length) failed += 1;
console.log(failed ? `\nSMOKE FAILED (${failed})` : '\nSMOKE PASSED');
process.exit(failed ? 1 : 0);
