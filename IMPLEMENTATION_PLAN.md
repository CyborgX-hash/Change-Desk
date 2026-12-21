# IMPLEMENTATION_PLAN.md

Phased development plan for **Project Change Desk**. Each phase ends with verification, documentation updates, a meaningful Git commit, and a push to `origin/main`.

## Phase 0 — Planning & Documentation
- Inspect workspace, toolchain, PostgreSQL service, and remote GitHub repo.
- Verify current official xAI Grok API documentation (endpoints, structured outputs, model names).
- Create persistent docs: `README.md`, `PROJECT_CONTEXT.md`, `PROJECT_STATE.md`, `HANDOFF.md`, `IMPLEMENTATION_PLAN.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `SECURITY.md`, `DECISIONS.md`, `TASKS.md`, `CHANGELOG.md`, `.gitignore`, `.env.example`.
- Initialize Git, connect `origin`, commit and push.

## Phase 1 — Repository & Application Setup
- Create `sample-documents/` with exact synthetic TXT briefs for Alpha (Cedar Heights v1 & v2) and Beta (Maple Court v1).
- Scaffold `server/` with TypeScript, Express, ESLint-ready config, structured env config, centralized error handler, request logger, and `/api/health` endpoint.
- Scaffold `client/` with Vite, React 18, TypeScript, React Router, Axios client, CSS design tokens, and base layout shell.
- Commit and push.

## Phase 2 — Database Design & Seed
- Author `server/prisma/schema.prisma` covering `Organisation`, `User`, `Project`, `Document`, `DocumentVersion`, `ComparisonRun`, `Change`, `ChangeEvidence`, `ReviewDecision`, `Notification`.
- Create PostgreSQL databases (`change_desk_dev` and `change_desk_test`).
- Run Prisma migration and generate client.
- Implement idempotent `server/prisma/seed.ts` for Organisation Alpha, Organisation Beta, demo users, projects, and initial versioned documents.
- Commit and push.

## Phase 3 — Authentication, RBAC & Multi-Tenancy
- Implement `bcryptjs` password hashing and JWT in `HttpOnly`, `SameSite`, `Secure` (prod) cookies.
- Implement `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
- Implement centralized middleware: `requireAuth`, `requireRole`, `validate`, `rateLimit`.
- Implement tenant-scoped data access helpers so every query filters by `req.auth.organisationId` derived from the verified DB user.
- Implement core `projects` and `settings` endpoints scoped to tenant.
- Add `helmet` and explicit allowlisted CORS configuration.
- Commit and push.

## Phase 4 — Document Upload & Version Management
- Implement Multer storage outside public paths with UUID filenames, size cap (5 MB), extension allowlist (`.txt`, `.pdf`), MIME verification, and magic-byte/binary checks.
- Implement safe text extraction (`utf-8` for `.txt`, `pdf-parse` for text-based `.pdf`), rejecting empty or unreadable documents.
- Implement endpoints to create documents, upload new immutable versions, list version history, and retrieve/download a version safely (with path-traversal protection and tenant checks).
- Commit and push.

## Phase 5 — Grok AI Integration
- Define `AIProvider` interface in `server/src/services/ai/types.ts`.
- Implement `GrokProvider` supporting xAI Responses API (`text.format.type: "json_schema"`) and OpenAI-compatible `/chat/completions`.
- Add strict Zod validation for AI output (`changes[]` + `unchangedItems[]`).
- Implement deterministic evidence grounding check against extracted source text, flagging unverified quotes for manual review.
- Implement idempotent `ComparisonRun` & `Change` persistence using deterministic fingerprints (safe retries, no duplicates).
- Handle missing key (`503`), timeouts, `429` rate limits, network errors, and malformed JSON gracefully without losing uploaded documents.
- Commit and push.

## Phase 6 — Review & Approval Workflow
- Implement `GET /api/changes/pending`, `GET /api/changes/approved`, `GET /api/changes/rejected`, `GET /api/changes/:id`, `GET /api/changes/decisions`.
- Implement `POST /api/changes/:id/review` (`REVIEWER` only, comment required/validated).
- Use `prisma.$transaction` to atomically update change status, record immutable `ReviewDecision`, and (for `APPROVED` only) create `Notification` rows for affected department users in the same organisation.
- Commit and push.

## Phase 7 — Notifications
- Implement `GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`.
- Strictly scoped by `organisationId` and `recipientUserId`.
- Commit and push.

## Phase 8 — Professional Enterprise Frontend UI
- Design system: `tokens.css`, `global.css`, reusable components (`Button`, `Badge`, `Modal`, `Toast`, `EmptyState`, `Spinner`, `ConfirmDialog`, `DiffView`, `Card`, `Table`, `PageHeader`).
- Build Login page and authenticated AppShell (Sidebar, TopBar, Org badge, Notification dropdown, User profile menu).
- Build all views: Dashboard, Projects, Project Detail, Document Version History & Upload, AI Comparison Results, Pending Review Queue, Approved Changes Feed, Rejected / Decision History, Notifications, Organisation Settings.
- Enforce role-aware navigation (backend remains authoritative).
- Verify responsive layout and zero dead buttons.
- Commit and push.

## Phase 9 — Synthetic Test Data Verification
- Verify `sample-documents/` match exact assessment specifications.
- Ensure seeded Alpha (Cedar Heights) and Beta (Maple Court) data are cleanly isolated and ready for immediate demo.

## Phase 10 — Automated Testing & Security QA
- Write Vitest + Supertest integration suite covering:
  - Unauthenticated access rejection (`401`).
  - Cross-tenant isolation (Beta Reviewer cannot access Alpha projects/documents/changes/notifications/settings).
  - Cross-tenant client `organisationId` spoofing ignored.
  - RBAC enforcement (Designer/Marketing/Sales cannot approve/reject; Marketing/Sales cannot upload).
  - File upload security (disallowed extensions, spoofed PDF magic bytes, empty files, path traversal).
  - Version immutability (v1 preserved after v2 upload).
  - AI response parsing, schema validation, malformed JSON, timeout/rate-limit handling, evidence grounding, and idempotent retry deduplication.
  - End-to-end approval, rejection, decision history, and notification generation transaction.
- Run `server` tests + `tsc --noEmit` + `client` build (`npm run build`).
- Fix any defects and commit/push.

## Phase 11 — Deployment Readiness
- Add `render.yaml` / `server/Dockerfile` or start config, `client/vercel.json` (SPA fallback), and verify production builds & env handling.
- Ensure health check `/api/health` checks database connectivity safely.
- Ensure no secrets are hardcoded or committed.

## Phase 12 — Final Documentation & Handoff
- Finalize `README.md`, `API_DOCUMENTATION.md`, `SECURITY.md`, `ARCHITECTURE.md` (including AI prompt, schema, and approximate token cost analysis, plus onboarding guide for new organisations).
- Update `PROJECT_STATE.md`, `HANDOFF.md`, `TASKS.md`, `CHANGELOG.md`.
- Final clean commit and push to `origin/main`.
