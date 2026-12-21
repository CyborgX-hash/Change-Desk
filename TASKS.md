# TASKS.md

Checklist tracking completed, ongoing, and pending tasks across all phases.

## Phase 0 — Planning & Documentation
- [x] Inspect workspace, Node/npm/PostgreSQL toolchain, and GitHub remote
- [x] Verify official xAI Grok API documentation (endpoints, structured output, models)
- [x] Create `README.md`, `PROJECT_CONTEXT.md`, `PROJECT_STATE.md`, `HANDOFF.md`
- [x] Create `IMPLEMENTATION_PLAN.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`
- [x] Create `SECURITY.md`, `DECISIONS.md`, `TASKS.md`, `CHANGELOG.md`
- [x] Create `.gitignore` and `.env.example`
- [x] Initialize Git, connect `origin`, commit and push Phase 0

## Phase 1 — Repository & Application Setup
- [x] Create `sample-documents/` with exact synthetic TXT files (Alpha v1, Alpha v2, Beta v1)
- [x] Scaffold `server/` (Express + TypeScript + tsconfig + scripts + health endpoint + error middleware)
- [x] Scaffold `client/` (Vite + React 18 + TypeScript + React Router + Axios + design tokens)
- [x] Verify initial build/typecheck and push Phase 1

## Phase 2 — Database Design & Seed
- [x] Author `server/prisma/schema.prisma`
- [x] Create local PostgreSQL databases (`change_desk_dev`, `change_desk_test`)
- [x] Run Prisma migration and generate client
- [x] Implement idempotent `server/prisma/seed.ts` (Alpha, Beta, users, projects, docs, v1/v2 sample data)
- [x] Verify seed and push Phase 2

## Phase 3 — Authentication, RBAC & Multi-Tenancy
- [x] Implement password hashing (`bcryptjs`) and `HttpOnly` JWT cookie helpers
- [x] Implement `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- [x] Implement `requireAuth`, `requireRole`, `validate`, rate limiters, `helmet`, `cors`
- [x] Implement centralized tenant-scoping utilities
- [x] Implement `projects`, `dashboard`, and `settings` endpoints
- [x] Commit and push Phase 3

## Phase 4 — Document Upload & Version Management
- [x] Implement secure Multer upload config (UUID names, 5 MB limit, ext/MIME/magic bytes)
- [x] Implement safe text extraction for `.txt` and text-based `.pdf`
- [x] Implement document creation, version upload, version history, and safe download endpoints
- [x] Commit and push Phase 4

## Phase 5 — Grok AI Integration
- [x] Define `AIProvider` interface and Zod schema for structured JSON response
- [x] Implement `GrokProvider` (xAI `/v1/responses` + `/v1/chat/completions` support)
- [x] Implement deterministic evidence grounding verification
- [x] Implement idempotent `ComparisonRun` & `Change` persistence with error handling and retry
- [x] Expose comparison trigger, list, and detail endpoints
- [x] Commit and push Phase 5

## Phase 6 — Review & Approval Workflow
- [x] Implement pending, approved, rejected, detail, and decision-history endpoints
- [x] Implement transactional `POST /api/changes/:id/review` (`REVIEWER` only)
- [x] Ensure Marketing/Sales feed is filtered to their department & approved changes only
- [x] Commit and push Phase 6

## Phase 7 — Notifications
- [x] Generate department notifications atomically on approval
- [x] Implement list, unread-count, mark-read, and mark-all-read endpoints
- [x] Commit and push Phase 7

## Phase 8 — Professional Enterprise Frontend UI
- [x] Build reusable UI component library & CSS design system
- [x] Build Login page & AppShell (Sidebar, TopBar, Org badge, Notification dropdown, Profile menu)
- [x] Build Dashboard (role-adaptive real metrics)
- [x] Build Projects & Project Details pages
- [x] Build Document Version History & Upload interface
- [x] Build AI Comparison Results page
- [x] Build Pending Review Queue (approve/reject with comment + evidence viewer)
- [x] Build Approved Changes Feed & Rejected/Decision History pages
- [x] Build Notifications page & Organisation Settings page
- [x] Verify responsive layout, loading/empty/error states, and `npm run build`
- [x] Commit and push Phase 8

## Phase 9 — Synthetic Test Data Verification
- [x] Confirm Alpha Cedar Heights v1/v2 and Beta Maple Court v1 sample files & seeded records

## Phase 10 — Automated Testing & Security QA
- [x] Write unit tests (AI parsing, Zod validation, evidence grounding, file validation)
- [x] Write integration tests (auth, multi-tenancy, RBAC, uploads, versioning, workflow, notifications, AI failures/retries)
- [x] Run full test suite & typechecks, fix any failures (24/24 passing)
- [x] Commit and push Phase 10

## Phase 11 — Deployment Readiness
- [x] Add `client/vercel.json`, `render.yaml`, and production build/env docs
- [x] Verify production builds for both `client` and `server`
- [x] Commit and push Phase 11

## Phase 12 — Final Documentation & Handoff
- [x] Update `README.md`, `PROJECT_STATE.md`, `HANDOFF.md`, `CHANGELOG.md`, `TASKS.md`
- [x] Verify clean Git status, no secrets committed, final push to `origin/main`
