# Project Change Desk

An enterprise, multi-tenant full-stack application for real-estate development teams to manage project brief revisions, maintain immutable document version history, run AI-powered structured comparisons (via xAI Grok), enforce reviewer approval workflows, and alert affected departments (Marketing and Sales).

> Built for the **Full-Stack AI Developer Practical Assessment — FUTÉ Services**.

## Key Features

- **Strict Multi-Tenancy (Organisation Isolation):** Single reusable codebase and PostgreSQL database supporting independent organisations (`Organisation Alpha`, `Organisation Beta`, scalable to 100+). Every authenticated query is scoped server-side using trusted identity data — client-supplied `organisationId` values are never trusted.
- **Role-Based Access Control (RBAC):** Dedicated permissions for `DESIGNER`, `REVIEWER`, `MARKETING`, and `SALES` enforced centrally in Express middleware and re-verified against PostgreSQL on every request.
- **Immutable Document Versioning:** Safe upload of `.txt` and text-based `.pdf` files with MIME/extension/magic-byte validation, UUID server-side storage keys, SHA-256 hashing, path-traversal protection, and full version history preservation.
- **Server-Side xAI Grok AI Comparison:** Provider-agnostic AI service layer (`AIProvider`) backed by xAI's Grok API (`GROK_API_URL`, `GROK_MODEL`, `GROK_API_KEY`). Defaults to xAI's recommended Responses API (`/v1/responses` with strict `json_schema`) and transparently supports `/v1/chat/completions`.
- **Evidence Grounding & Reliability:** Server-side verification confirms extracted evidence quotes appear in the source versions. Unverified or low-confidence changes are flagged for manual review. Graceful handling of missing keys (`503`), rate limits (`429`), timeouts, malformed JSON, and idempotent retries without duplicating records.
- **Transactional Review & Approval Workflow:** Reviewers approve or reject pending changes with mandatory comments inside a race-safe PostgreSQL transaction that atomically updates status, appends immutable `ReviewDecision` history, publishes to the official feed, and creates department `Notification` alerts (approvals only).
- **In-App Notification Centre:** Unread/read tracking, header dropdown, and full notifications page scoped to the user's organisation and department.
- **Enterprise UI/UX:** Clean, restrained operational interface built with React 18, TypeScript, Vite, CSS Modules, and Lucide icons.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, React Router v6, CSS Modules, Axios, Lucide React |
| Backend | Node.js 22, Express 4, TypeScript, Prisma ORM 5, Zod, Multer 2.x, `pdf-parse`, bcryptjs, JWT (`HttpOnly` cookies), Helmet, CORS, `express-rate-limit` |
| Database | PostgreSQL 15+ (managed PostgreSQL in production) |
| AI | xAI Grok API (server-side only, provider-abstracted `AIProvider` interface) |
| Testing | Vitest + Supertest (unit & integration against real PostgreSQL) |
| Deployment | Vercel (`client/vercel.json`), Render (`render.yaml`), Managed PostgreSQL |

## Documentation Index

| File | Purpose |
| --- | --- |
| [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) | Assessment goals, domain rules, roles, stack, conventions |
| [PROJECT_STATE.md](./PROJECT_STATE.md) | Live status, completed phases, test results, commits, next steps |
| [HANDOFF.md](./HANDOFF.md) | Concise continuity brief for any new AI assistant or developer |
| [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) | Phased roadmap and milestones |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System architecture, request lifecycle, multi-tenancy, AI layer & cost estimates |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | Entities, relationships, constraints, ER diagram |
| [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) | REST API contract, auth, status codes, error shape |
| [SECURITY.md](./SECURITY.md) | Threat model, tenant isolation, RBAC, upload security, AI privacy |
| [DECISIONS.md](./DECISIONS.md) | Architecture Decision Records (ADRs) |
| [TASKS.md](./TASKS.md) | Detailed checklist of completed tasks |
| [CHANGELOG.md](./CHANGELOG.md) | Chronological record of meaningful changes |

## Repository Structure

```text
change_desk/
├── client/                  # React + Vite + TypeScript frontend
│   ├── src/api/             # Axios client & error helpers
│   ├── src/components/      # Reusable UI components & ChangeCard
│   ├── src/context/         # Auth, Notification & Toast providers
│   ├── src/layouts/         # AppShell (sidebar, top bar, dropdowns)
│   ├── src/pages/           # All workflow pages
│   ├── src/styles/          # Enterprise design tokens & global CSS
│   └── vercel.json          # SPA rewrite config for Vercel
├── server/                  # Express + TypeScript + Prisma backend
│   ├── prisma/              # Schema, migrations, idempotent seed script
│   ├── src/config/          # Validated env config & Prisma client
│   ├── src/middleware/      # Auth, RBAC, Zod validation, rate limits, errors
│   ├── src/routes/          # REST API routes
│   ├── src/services/ai/     # AIProvider interface, GrokProvider, evidence grounding
│   ├── src/utils/           # Tenant isolation, file security, logger, errors
│   └── tests/               # Unit & integration test suites
├── sample-documents/        # Exact synthetic assessment TXT briefs
├── render.yaml              # Render blueprint for backend + PostgreSQL
├── .env.example             # Environment variable template (no real secrets)
└── *.md                     # Persistent project documentation
```

## Local Setup & Running

### Prerequisites
- Node.js 20+ (developed with `v22.21.1`)
- PostgreSQL 15+ running locally

### 1. Create Databases
```bash
createdb change_desk_dev
createdb change_desk_test
```

### 2. Backend Setup
```bash
cp .env.example server/.env
# Update server/.env:
#   DATABASE_URL=postgresql://<user>@localhost:5432/change_desk_dev?schema=public
#   TEST_DATABASE_URL=postgresql://<user>@localhost:5432/change_desk_test?schema=public
#   JWT_SECRET=<strong random secret, 32+ chars>
#   GROK_API_KEY=<your xAI API key for live comparisons>

cd server
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev          # Starts API at http://localhost:4000
```

### 3. Frontend Setup (new terminal)
```bash
cd client
npm install
npm run dev          # Starts UI at http://localhost:5173 (proxies /api -> :4000)
```

## Demo Credentials (Local Development Only)

Seeded accounts are defined in `server/prisma/seed.ts`. The local password defaults to `ChangeDesk!2026` (override via `SEED_DEMO_PASSWORD` in `server/.env`). **Never use demo credentials in production.**

| Organisation | Name | Role | Email |
| --- | --- | --- | --- |
| Organisation Alpha | Alpha Designer | `DESIGNER` | `designer@alpha.demo` |
| Organisation Alpha | Alpha Reviewer | `REVIEWER` | `reviewer@alpha.demo` |
| Organisation Alpha | Alpha Marketing | `MARKETING` | `marketing@alpha.demo` |
| Organisation Alpha | Alpha Sales | `SALES` | `sales@alpha.demo` |
| Organisation Beta | Beta Reviewer | `REVIEWER` | `reviewer@beta.demo` |

Seeded baseline data:
- **Organisation Alpha → Cedar Heights:** Version 1 seeded (`sample-documents/alpha-cedar-heights-v1.txt`). Upload `sample-documents/alpha-cedar-heights-v2.txt` as Alpha Designer and click **Compare Versions with Grok**.
- **Organisation Beta → Maple Court:** Version 1 seeded (`sample-documents/beta-maple-court-v1.txt`).

## Testing & Verification Commands

```bash
# Backend automated test suite (unit + full Postgres/Supertest integration)
cd server && npm test

# Backend TypeScript check & production build
cd server && npm run typecheck && npm run build

# Frontend TypeScript check & production build
cd client && npm run build
```

Verified results:
- **24 / 24 automated tests passing** (`server/tests/unit/ai-and-security.test.ts` + `server/tests/integration/api-workflow-and-isolation.test.ts`).
- Clean production builds for both `server/` (`tsc`) and `client/` (`vite build`).

## Onboarding a New Organisation (Multi-Tenant Scale)

Zero code changes or new deployments are required to onboard a 3rd or 100th organisation:
1. Insert a new row in `organisations` (`name`, unique `slug`, optional `settings`).
2. Create initial user rows in `users` referencing that `organisation_id` with bcrypt-hashed passwords and appropriate `role` (`DESIGNER`, `REVIEWER`, `MARKETING`, `SALES`).
3. New users sign in through the exact same login page; all projects, documents, AI comparisons, approvals, and notifications are automatically isolated to their organisation.

## AI Cost Assumptions & Reliability

Using xAI's **`grok-4.3`** model (~$1.25 / 1M input tokens, ~$2.50 / 1M output tokens per official xAI docs):
- Typical 2-page project brief comparison (~2,000 input / ~600 output tokens): **~$0.004 USD per comparison**.
- Large 20-page specification (~20,000 input / ~2,000 output tokens): **~$0.03 USD per comparison**.
- **No PII sent:** Only project/document labels and extracted brief text are transmitted.
- **No silent fallbacks:** If `GROK_API_KEY` is absent, the API honestly returns `503 AI_PROVIDER_NOT_CONFIGURED` and records a `FAILED` comparison run while keeping uploaded versions intact.

## Deployment Guide

### Backend + PostgreSQL (Render)
1. Push repository to GitHub and create a new **Blueprint** pointing at `render.yaml`.
2. Set `CLIENT_ORIGIN` to your deployed Vercel frontend URL (e.g. `https://change-desk.vercel.app`).
3. Set `GROK_API_KEY` in Render environment variables.
4. Confirm health endpoint: `GET https://<api-host>/api/health` returns `{"status":"ok","database":"connected"}`.
5. Run `npm run db:seed` once via Render Shell (with explicit `SEED_DEMO_PASSWORD`) only if demo data is desired.

### Frontend (Vercel)
1. Import repository in Vercel with Root Directory set to `client`.
2. Add environment variable `VITE_API_BASE_URL=https://<api-host>/api`.
3. `client/vercel.json` handles SPA route fallbacks automatically.

> Note on cross-site cookies: In production, `render.yaml` sets `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none` so `HttpOnly` session cookies work reliably between separate Vercel and Render domains over HTTPS.

## Known Limitations

- **File storage:** Uploaded binaries currently persist on local disk (`server/storage/uploads`). For multi-instance horizontal scaling on ephemeral containers, swap `resolveSafeStoragePath` / Multer storage to private S3/R2 object storage.
- **OCR:** Only text-based PDFs and UTF-8 TXT files are extracted; scanned/image-only PDFs are intentionally rejected with a clear error message.
- **Live xAI key:** Local automated tests validate `GrokProvider` with stubbed HTTP responses; supply a valid `GROK_API_KEY` in `server/.env` to execute live calls against `api.x.ai`.
- **No live deployment claimed:** Deployment manifests (`render.yaml`, `client/vercel.json`) are prepared and production builds verified locally, but live cloud deployment has not been executed from this environment.
