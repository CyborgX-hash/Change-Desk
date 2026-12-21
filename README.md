# Project Change Desk

An enterprise, multi-tenant full-stack application for real-estate development teams to manage project brief revisions, maintain immutable document version history, run AI-powered structured comparisons (via xAI Grok), enforce reviewer approval workflows, and alert affected departments (Marketing and Sales).

> Built for the **Full-Stack AI Developer Practical Assessment — FUTÉ Services**.

## Key Features

- **Strict Multi-Tenancy (Organisation Isolation):** Single reusable codebase and database supporting independent organisations (`Organisation Alpha`, `Organisation Beta`, scalable to 100+). Every authenticated query is scoped server-side using trusted identity data — client-supplied `organisationId` values are never trusted.
- **Role-Based Access Control (RBAC):** Dedicated permissions for `DESIGNER`, `REVIEWER`, `MARKETING`, and `SALES` enforced centrally in Express middleware and verified against database records.
- **Immutable Document Versioning:** Safe upload of `.txt` and text-based `.pdf` files with MIME/extension/magic-byte validation, UUID server-side filenames, SHA-256 hashing, path-traversal protection, and full version history preservation.
- **Server-Side xAI Grok AI Comparison:** Provider-agnostic AI service layer (`AIProvider`) backed by xAI's Grok API (`GROK_API_URL`, `GROK_MODEL`, `GROK_API_KEY`). Returns strictly validated structured JSON changes with source-document evidence, affected departments, suggested actions, confidence scores, explicit vs. inferred classification, and unchanged-attribute detection.
- **Evidence Grounding & Reliability:** Server-side verification confirms extracted evidence quotes exist in the source versions. Unverified quotes are flagged for manual review. Graceful handling of timeouts, rate limits, malformed JSON, and idempotent retries without duplicating records.
- **Transactional Review & Approval Workflow:** Reviewers approve or reject pending changes with mandatory comments. Approvals atomically update change state, append immutable decision history, publish to the official feed, and create in-app notifications for affected departments inside a PostgreSQL transaction.
- **In-App Notification Centre:** Unread/read tracking, header dropdown, and full notifications page scoped to the user's organisation and department.
- **Enterprise UI/UX:** Clean, restrained operational interface built with React, TypeScript, Vite, CSS Modules, and Lucide icons.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, React Router v6, CSS Modules, Axios, Lucide React |
| Backend | Node.js 22, Express, TypeScript, Zod, Multer, `pdf-parse`, bcryptjs, JWT (HttpOnly cookies), Helmet, CORS, `express-rate-limit` |
| Database | PostgreSQL 15+, Prisma ORM (migrations + seed script) |
| AI | xAI Grok API (server-side only, provider-abstracted `AIProvider` interface) |
| Testing | Vitest, Supertest |
| Deployment | Vercel (client), Render/Railway (server), Managed PostgreSQL |

## Documentation Index

| File | Purpose |
| --- | --- |
| [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) | Assessment goals, domain rules, roles, stack, conventions |
| [PROJECT_STATE.md](./PROJECT_STATE.md) | Live status, completed phases, bugs, commits, next steps |
| [HANDOFF.md](./HANDOFF.md) | Concise continuity brief for any new AI assistant or developer |
| [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) | Phased roadmap and milestones |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System architecture, request lifecycle, multi-tenancy, AI layer |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | Entities, relationships, constraints, ER diagram |
| [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) | REST API contract, auth, status codes, error shape |
| [SECURITY.md](./SECURITY.md) | Threat model, tenant isolation, RBAC, upload security, AI privacy |
| [DECISIONS.md](./DECISIONS.md) | Architecture Decision Records (ADRs) |
| [TASKS.md](./TASKS.md) | Detailed checklist of completed, ongoing, and pending tasks |
| [CHANGELOG.md](./CHANGELOG.md) | Chronological record of meaningful changes |

## Repository Structure

```text
change_desk/
├── client/                  # React + Vite + TypeScript frontend
├── server/                  # Express + TypeScript + Prisma backend
│   ├── prisma/              # Schema, migrations, seed script
│   ├── src/                 # Config, middleware, controllers, services, validators, routes
│   └── tests/               # Automated unit & integration tests
├── sample-documents/        # Synthetic TXT briefs (Alpha Cedar Heights v1/v2, Beta Maple Court v1)
├── .env.example             # Environment variable template (no real secrets)
└── *.md                     # Persistent project documentation
```

## Quick Start (Local Development)

*Full commands and verified outputs are updated continuously as phases complete.*

```bash
# 1. Configure environment
cp .env.example server/.env
# Edit server/.env with your local DATABASE_URL, JWT_SECRET, and optional GROK_API_KEY

# 2. Backend setup
cd server
npm install
npx prisma migrate dev
npm run db:seed
npm run dev

# 3. Frontend setup (new terminal)
cd client
npm install
npm run dev
```

## Demo Credentials (Local Development Only)

Seeded accounts are defined in `server/prisma/seed.ts` for local demonstration and use a synthetic development password (configured via `SEED_DEMO_PASSWORD` or documented in `server/prisma/seed.ts`). Never use demo credentials in production.

| Organisation | Name | Role | Email |
| --- | --- | --- | --- |
| Organisation Alpha | Alpha Designer | `DESIGNER` | `designer@alpha.demo` |
| Organisation Alpha | Alpha Reviewer | `REVIEWER` | `reviewer@alpha.demo` |
| Organisation Alpha | Alpha Marketing | `MARKETING` | `marketing@alpha.demo` |
| Organisation Alpha | Alpha Sales | `SALES` | `sales@alpha.demo` |
| Organisation Beta | Beta Reviewer | `REVIEWER` | `reviewer@beta.demo` |

## Testing

```bash
cd server && npm test
cd client && npm run build
```

## Status

Currently in **Phase 0 — Project planning and documentation**. See [PROJECT_STATE.md](./PROJECT_STATE.md) and [TASKS.md](./TASKS.md) for real-time progress.
