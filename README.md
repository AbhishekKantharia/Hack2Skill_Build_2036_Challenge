# AgentGrid

**AI does the investigation. Humans own the decision. Every recommendation has evidence.**

AgentGrid is a multi-agent decision-intelligence workspace for public-service casework. It takes a case file, extracts verifiable facts from the submitted documents, evaluates them against a versioned policy corpus, surfaces contradictions and missing information, and produces an evidence-linked recommendation. A named human officer then approves, edits or escalates it — and every step lands in a tamper-evident audit trail.

This repository is a **hackathon-ready demonstration build**. It is designed to be opened and driven end-to-end with no API keys, no database setup and no network dependency.

> **Simulation disclosure — read this first.**
> All agent activity in this build is a **deterministic local rules + lexical-retrieval engine**, not a live large language model. The five agent roles (Planner, Policy Researcher, Data Analyst, Risk Assessor, Verifier) are product surfaces over that engine, not independent model executions. The policy corpus and every case, applicant and document are **fictional demonstration data**. No real statute, applicant or agency is represented. The UI and API both label this explicitly, and the API refuses to mint demo tokens outside `AGENTGRID_MODE=simulation`.

---

## Why this exists

Most "AI decision" demos fail the only test that matters in the public sector: *can an officer defend this decision six months later?*

AgentGrid is built around four constraints:

| Constraint | How it is enforced |
| --- | --- |
| **Grounding by construction** | Every recommendation field is computed from a fact extracted from a labelled line in a real uploaded document, or from a declared case field. Quotes are substrings of the source text, never generated. |
| **No fabricated citations** | All policy references come from a bundled 7-instrument corpus. Each citation carries the exact section text, and the verification checksum is computed over the cited sections and evidence. |
| **Human authority** | The engine can only ever produce a *recommendation*. Closing a case requires an authenticated officer with decision authority, a reasoning statement, and a signature event in the hash chain. |
| **Honest measurement** | Portfolio metrics are computed from stored cases. Session telemetry is labelled as measured from runs you actually started. Seeded throughput/latency figures are labelled demonstration baselines. No simulated agent is described as a live model call. |

---

## Feature tour

| Surface | Route | What it does |
| --- | --- | --- |
| **Command Center** | `/` | Portfolio posture: open work, SLA pressure, risk mix, decision throughput, recent activity, and a one-click path into the next case. |
| **Multi-Agent Control Room** | `/control-room` | Live investigation view with the five agent stations, a step-by-step trace, evidence as it is discovered, and a real-time risk/confidence model. |
| **Case Investigation Studio** | `/cases`, `/cases/:id` | Intake with real PDF/DOCX/TXT parsing or a generated demo pack, case timeline, document register, extracted facts, policy checks, contradictions, and gaps. |
| **Evidence & Explainability** | inside the case workspace | Every check maps to a quote, a page/location, a document checksum and a policy section. Unverifiable claims are marked unverified rather than smoothed over. |
| **Human Approval Studio** | `/approvals` | Approve, edit or escalate. Requires officer identity, timestamp, reasoning and (for edits) substantive changes. Draft reasoning can be composed from the evidence. |
| **Audit Trail** | `/audit` | Append-only, SHA-256 hash-chained log with recomputation, integrity status, filters and JSON export. |
| **Analytics** | `/analytics` | Portfolio and recommendation metrics, approval alignment, evidence coverage, risk distribution, and a clearly separated session telemetry view. |
| **Governance** | `/governance` | Role/permission matrix, privacy mode, retention and the simulation boundary statement. |

Global affordances: `Ctrl/Cmd + K` command palette, role switching restricted by RBAC, privacy redaction toggle, responsive layout, loading and empty states, and a 404 that leads back into the product.

---

## Architecture

```
┌──────────────────────────── Browser (primary demo) ────────────────────────────┐
│  React 18 + TypeScript + Vite + Tailwind + Zustand + Recharts + Framer Motion  │
│                                                                                │
│  pages/ ──▶ components/ ──▶ store/useAppStore (persisted state machine)         │
│                                   │                                            │
│                                   ▼                                            │
│        lib/analysis.ts  ──  deterministic decision engine                      │
│        lib/retrieval.ts ──  TF-IDF policy retrieval over the bundled corpus     │
│        lib/extraction.ts──  labelled-line fact extraction + contradictions      │
│        lib/audit.ts     ──  SHA-256 hash-chained audit log                      │
│        lib/documents.ts ──  pdfjs-dist / mammoth parsing (no OCR)               │
└────────────────────────────────────┬───────────────────────────────────────────┘
                                     │  same corpus, same rules, same numbers
                                     ▼
┌──────────────────────── FastAPI reference service (optional) ──────────────────┐
│  /api/auth · /api/cases · /api/policies · /api/audit · /api/analytics          │
│  SQLAlchemy (SQLite by default, PostgreSQL in Compose) + Pydantic contracts    │
│  JWT + RBAC · redaction · hash-chained audit · pytest parity suite             │
└────────────────────────────────────────────────────────────────────────────────┘
```

**Important:** the React app currently runs entirely in the browser. It does **not** call the FastAPI service yet. The service is a working reference implementation whose engine is validated against the browser engine by a parity suite, so the same case produces the same decision, risk score, confidence and evidence count in both. Wiring the UI to the API is a documented next step, not a hidden claim.

`scripts/export-corpus.mjs` bundles the TypeScript corpus and engine constants with esbuild and writes `backend/app/data/*.json`, which is how parity is maintained without duplicating policy text.

---

## How a recommendation is produced

1. **Extract.** Documents are split into labelled lines (`Fire NOC expiry: 2025-11-30`). Known labels and aliases map to typed facts. Only exact labelled values are accepted; free text is never guessed into a fact. Declared case fields are used only where no document contradicts them, and are marked as *declared* rather than *verified*.
2. **Retrieve.** The case type selects its policy instruments. Sections are ranked with a deterministic TF-IDF-style lexical scorer over the section text, and the top sections are cited verbatim.
3. **Evaluate.** Each rule in scope is evaluated as `pass`, `fail` or `unknown`, with the rule's severity (`blocking`, `material`, `advisory`) and weight.
4. **Detect conflicts.** Cross-document comparisons flag material contradictions (for example, a GST address that differs from the application) and minor inconsistencies. Conflicts do not silently pick a winner; they reduce confidence and appear in the rationale.
5. **Score risk.** A transparent additive model (below) yields a 4–98 score and a low/medium/high/critical band.
6. **Decide.** A fixed precedence cascade maps check status and risk to one of five recommendations.
7. **Verify.** A checksum is computed over the cited policy sections, the evidence set and the check results, and citation/quote counts are recorded. A recommendation with zero documents can never be `approve`.

### Decision cascade (first match wins)

| Condition | Recommendation |
| --- | --- |
| Any hard/disqualifying rule fails | `reject` |
| Any blocking rule fails | `escalate` |
| Risk band is `critical` | `escalate` |
| Any blocking rule is unverified | `request_information` |
| Any material rule fails | `approve_with_conditions` |
| Any material rule is unverified | `request_information` |
| Advisory failure carries a cure condition | `approve_with_conditions` |
| Any remaining rule is unverified | `request_information` |
| Otherwise | `approve` |

### Risk score

```
baseline(case type)            permit 12 · benefits 10 · grievance 8 · compliance 24 · verification 10
+ priority                     low 0 · medium 2 · high 6 · critical 10
+ each failed rule             weight × (blocking 1.0 · material 0.85 · advisory 0.5)
+ disqualifying failure        +20
+ contradictions               material +9 · minor +3
+ unverified rules             blocking +6 · material +3 · advisory +1
+ unreadable documents         8 each, capped at 16
→ clamp to 4…98   bands: <30 low · <50 medium · <75 high · ≥75 critical
```

### Confidence

```
0.56 + 0.42 × field-to-source coverage
− unverified rules             blocking 0.08 · material 0.045 · advisory 0.02
− contradictions               material 0.06 · minor 0.025
− 0.06 per unreadable document
− 0.18 if the case has no documents
→ clamp to 0.31…0.97, two decimals
```

The rationale text names the coverage, document quotation count, policy section count and every deduction. Nothing in the confidence number is unexplained.

### Seeded outcomes (deterministic, asserted in tests)

| Case | Type | Recommendation | Risk | Confidence |
| --- | --- | --- | --- | --- |
| AG-2026-0142 | Permit | Approve with conditions | 55 high | 0.86 |
| AG-2026-0141 | Benefits | Approve | 12 low | 0.97 |
| AG-2026-0139 | Compliance | Escalate | 98 critical | 0.86 |
| AG-2026-0137 | Grievance | Approve | 8 low | 0.97 |
| AG-2026-0135 | Verification | Request information | 51 high | 0.86 |
| AG-2026-0133 | Permit | Approve | 12 low | 0.97 |
| AG-2026-0131 | Benefits | Reject | 52 high | 0.97 |
| AG-2026-0145 | Permit | Approve | 14 low | 0.97 |
| AG-2026-0144 | Grievance | Request information | 23 low | 0.72 |

---

## Tech stack

**Frontend:** React 18, TypeScript 5.6, Vite 5, Tailwind CSS 3, Zustand, Recharts 3, Framer Motion 11, lucide-react, `pdfjs-dist`, `mammoth`, self-hosted Inter / Space Grotesk / JetBrains Mono via `@fontsource-variable`.

**Backend (reference):** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, PyJWT, Uvicorn. SQLite by default; PostgreSQL 16 + pgvector and Redis 7 under Docker Compose. Optional OpenTelemetry instrumentation.

**Tooling:** pytest, httpx/TestClient, Playwright (system Chrome), esbuild corpus export.

---

## Quick start

### Prerequisites

- Node.js 20+ and npm
- Python 3.11+ (only for the API)
- Docker (only for the Compose stack)

### 1. Frontend only — the full demo (recommended for judging)

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. Sign in with SSO or click **Continue in demo mode** (simulation identity). Everything then works offline: nine seeded cases, document parsing, investigations, approvals, audit chain and analytics. State persists in `localStorage` under `agentgrid-v1`.

```bash
npm run build      # typecheck + production bundle
npm run preview    # serve dist/
```

### 2. Reference API

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
python -m uvicorn app.main:app --reload --port 8000
```

Open <http://localhost:8000/docs>. On first boot the service seeds the same nine cases, their recommendations and a narrative audit trail.

```bash
# Mint a demo token (simulation mode only)
curl -X POST http://localhost:8000/api/auth/token \
  -H "Content-Type: application/json" -d "{\"role\":\"reviewing_officer\"}"
```

### 3. Full stack with Docker Compose

```bash
docker compose up --build
```

- UI: <http://localhost:8080> (nginx, proxies `/api/` to the service)
- API docs: <http://localhost:8000/docs>
- PostgreSQL: `localhost:5432` · Redis: `localhost:6379`

The Compose stack runs the UI as a static build; the app itself still uses the in-browser engine. The API is there to exercise the server-side contracts, RBAC and audit chain.

---

## Deployment

### Vercel (frontend SPA — the demo of record)

The app is a Vite SPA; the in-browser engine is the demo, so Vercel serves the static build (the FastAPI service is not deployed there).

1. Import the repository into Vercel. Build command `npm run build`, output directory `dist` (set in `vercel.json`).
2. `vercel.json` rewrites all routes to `/index.html` so React Router deep links (`/cases/:id`, `/control-room`, `/audit`) resolve.
3. Set Environment Variables (Production + Preview):
   - `VITE_OIDC_ENABLED=true`
   - Auth0: `VITE_AUTH0_DOMAIN=your-tenant.us.auth0.com`, `VITE_AUTH0_CLIENT_ID=<spa-client-id>`
     (or generic `VITE_OIDC_AUTHORITY` / `VITE_OIDC_CLIENT_ID`)
   - `VITE_OIDC_REDIRECT_URI=https://<project>.vercel.app/oidc-callback` (must match the IdP client's allowed callback)
   - In the Auth0 SPA application, set **Allowed Callback URLs** to the deployed `/oidc-callback`, **Allowed Logout URLs** to the site origin, and **Allowed Web Origins** to the site origin.
4. Deploy via Git integration (auto-build on push) or `vercel --prod`.
5. Post-deploy: open the URL → sign in with SSO **or** Continue in demo mode → Command Center loads; verify a deep link such as `/cases/case-0142`.

> If you need the FastAPI service, host it separately (Render/Railway/Fly) and set `VITE_API_URL`; the UI currently runs on the in-browser engine regardless.

---

## Demo script (≈3 minutes)

1. **Open the Command Center.** Note the portfolio counters, SLA pressure and the simulation badge.
2. **Open `AG-2026-0142`** (Trade licence renewal — Sundara Foods). Show the lapsed fire NOC, the GST-address contradiction and the two material evidence conflicts.
3. **Run the investigation.** Step through the Control Room trace: policy retrieval → fact extraction → conflict detection → rule evaluation → verification. Point out that confidence is 86%, not 100%, and that the UI says why.
4. **Inspect the evidence.** Open a check and show the quote, document name, location and cited section. The excerpt is byte-for-byte from the corpus.
5. **Go to Approvals.** Draft reasoning from the evidence, then sign as the Reviewing Officer. Note that the officer name, role, timestamp and reasoning are captured, and that AI alignment is recorded separately from the decision.
6. **Open the Audit trail.** Recomputed chain is valid. Filter by actor or case. Export the JSON.
7. **Try to break authority.** Switch to **Auditor** in the top bar; the decision controls disappear. Try to sign as Intake Officer; it is refused.
8. **Create a new case.** Upload a real PDF/DOCX/TXT or use **Demo pack**, then create and investigate. The new case gets the next reference number and its own evidence chain.
9. **Toggle privacy mode.** Applicant names and direct identifiers are masked across the workspace, and the toggle itself is audited.
10. **Open Analytics.** Switch between **Baseline** and **This session** and show the provenance captions. Session numbers only reflect runs you started.

---

## API reference

All routes are under `/api`. Every route except `/api/health`, `/api/meta/bootstrap` and `/api/auth/token` requires a bearer token.

| Method | Path | Roles | Purpose |
| --- | --- | --- | --- |
| `POST` | `/auth/token` | public (simulation only) | Mint a demo JWT for a chosen role |
| `GET` | `/auth/me` | any authenticated | Resolve the current officer |
| `GET` | `/health` | public | Status, mode and simulation disclosure |
| `GET` | `/meta/bootstrap` | public | Case/audit counts and chain status |
| `GET` | `/policies` | all roles | List the seven instruments |
| `GET` | `/policies/{code}` | all roles | Sections and rules for one instrument |
| `GET` | `/cases` | all roles | Filter by status/type/priority, search, paginate |
| `POST` | `/cases` | intake, reviewing, supervisor | Register a case (audited) |
| `GET` | `/cases/{id}` | all roles | Case, recommendation, decision, audit count; optional redaction |
| `POST` | `/cases/{id}/documents` | intake, reviewing, supervisor | Register parsed document text + checksum |
| `POST` | `/cases/{id}/investigate` | intake, reviewing, supervisor | Run the deterministic engine, append five agent audit entries |
| `GET` | `/cases/{id}/recommendation` | all roles | Latest recommendation |
| `GET` | `/cases/{id}/audit` | all roles | Per-case audit trail |
| `POST` | `/cases/{id}/decision` | reviewing, supervisor | Sign approve/edit/escalate; closes the case |
| `GET` | `/audit` | reviewing, supervisor, auditor | Filtered trail with chain status |
| `GET` | `/audit/verify` | reviewing, supervisor, auditor | Recompute every hash link |
| `GET` | `/audit/export` | reviewing, supervisor, auditor | Export with genesis/head hashes |
| `GET` | `/analytics/summary` | all roles | Portfolio, recommendation, human and audit metrics |

### RBAC matrix

| Capability | Intake Officer | Reviewing Officer | Supervisor | Auditor |
| --- | :-: | :-: | :-: | :-: |
| Read cases, policies, recommendations | ✓ | ✓ | ✓ | ✓ |
| Register cases and documents | ✓ | ✓ | ✓ | — |
| Run investigations | ✓ | ✓ | ✓ | — |
| Sign approve/edit/escalate | — | ✓ | ✓ | — |
| Read and verify the audit trail | — | ✓ | ✓ | ✓ |
| Read portfolio analytics | ✓ | ✓ | ✓ | ✓ |

Authorisation is enforced **server-side** in the FastAPI build and in the client store for the standalone build. The demo token endpoint is explicitly gated on simulation mode; production must validate an OIDC token and map group claims to these roles.

---

## Verification & testing

| Command | What it proves |
| --- | --- |
| `npm run typecheck` | Strict TypeScript across the app |
| `npm run build` | Production bundle succeeds |
| `npm run parity` | Prints browser-engine outcomes for all nine cases (compare with the table above) |
| `npm run test:api` | 19 pytest checks: engine parity, verbatim citations, precedence, extraction, redaction, RBAC, lifecycle, chain tamper detection |
| `npm run smoke` | Playwright end-to-end drive of every route, palette, full investigation, signing, case creation, privacy toggle and chain validity (requires `npm run dev` on port 5173 and system Chrome) |

The backend suite deliberately asserts that every policy excerpt equals the corpus section text and that every evidence quote is a substring of the source document. If the corpus or engine drifts, those tests fail rather than degrading quietly.

### Regenerating the shared corpus

After changing `src/data/policies.ts`, `src/data/sample.ts`, `src/lib/extraction.ts` or `src/lib/retrieval.ts`:

```bash
npm run export:policies   # writes backend/app/data/{policies,sample-cases,lexicon}.json
```

Commit the generated JSON with the source change. Never hand-edit the generated files.

---

## Repository layout

```
src/
  components/        layout shell, command palette, case/evidence/approval UI, design system
  data/              policy corpus, nine sample cases, seed builder
  lib/               analysis, retrieval, extraction, audit chain, parsers, formatting
  pages/             the nine product surfaces
  store/             persisted state machine and simulation runner
  types.ts           canonical domain model
backend/
  app/engine/        Python port of extraction, retrieval, rules and analysis
  app/routers/       auth, policies, cases, decisions, audit, analytics
  app/data/          generated corpus and lexicon (do not edit by hand)
  app/security.py    JWT, RBAC, PII redaction
  app/audit.py       hash-chained append-only trail
  app/seed.py        deterministic demo dataset
  tests/             engine parity and API lifecycle suites
scripts/             corpus export, parity report, Playwright smoke test
deploy/              nginx config for the static build
```

---

## Security & production hardening

Implemented here:

- Short-lived HS256 JWTs with issuer check and role claims.
- Server-side role gates on every mutation, including a distinct decision-authority check.
- PII redaction for PAN, GSTIN, Aadhaar, phone, email and account numbers, on request or by default.
- Append-only audit design with a SHA-256 hash chain, genesis link, per-entry metadata and recomputation over HTTP.
- Strict request validation (reasoning length, substantive edits, parsed-document content, closed-case protection).
- CORS allow-list, security headers in nginx, no secrets committed.

Deliberately **not** claimed, and required before real deployment:

- OIDC/SSO is implemented (`oidc-client-ts`) and **enabled by default** — sign-in is required. Configure `VITE_OIDC_*` (see `.env.example`) and the IdP client's allowed callback. The login screen always offers **Continue in demo mode** so the demonstration is never blocked if the IdP is unreachable. The API's demo token endpoint must still be removed in production.
- Database-level append-only enforcement and external anchoring of the chain head.
- Field-level encryption and a managed KMS.
- OCR for scanned documents (they are currently marked unreadable rather than guessed).
- Rate limiting, WAF, backup/restore and retention automation.
- A real LLM adapter, evaluation harness and human-factors study. The `AGENTGRID_MODE` switch exists so that any future live mode must be explicit, but only `simulation` is implemented.

---

## Limitations

- Policy text, cases and applicants are fictional. The corpus is internally consistent but has no legal standing.
- Extraction is label-driven. A document that does not use a recognised label produces an **unknown**, which lowers confidence and can block approval — by design, but it is not general natural-language understanding.
- Scanned PDFs and images are recorded as unreadable; there is no OCR.
- The browser build is the demo of record. The API mirrors its semantics and is tested for parity, but the UI is not yet wired to it.
- Seeded agent throughput/latency figures on the Analytics page are demonstration baselines, labelled as such; only session runs are measured.

---

## Data & attribution

All case files, applicants, officers, policy instruments and metrics are synthetic and were written for this demonstration. Fonts are bundled under the SIL Open Font License. No external API is called at runtime.

**AgentGrid — investigate with agents, decide as a human, prove it with evidence.**
