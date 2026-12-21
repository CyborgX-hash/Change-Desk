# TASKS.md

Checklist tracking completed, ongoing, and pending tasks across all phases.

## Phase 0 — Planning & Documentation
- [x] Inspect workspace, Node/npm/PostgreSQL toolchain, and GitHub remote
- [x] Verify official xAI Grok API documentation (endpoints, structured output, models)
- [x] Create `README.md`, `PROJECT_CONTEXT.md`, `PROJECT_STATE.md`, `HANDOFF.md`
- [x] Create `IMPLEMENTATION_PLAN.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`
- [x] Create `SECURITY.md`, `DECISIONS.md`, `TASKS.md`, `CHANGELOG.md`
- [x] Create `.gitignore` and `.env.example`
- [ ] Initialize Git, connect `origin`, commit and push Phase 0

## Phase 1 — Repository & Application Setup
- [ ] Create `sample-documents/` with exact synthetic TXT files (Alpha v1, Alpha v2, Beta v1)
- [ ] Scaffold `server/` (Express + TypeScript + tsconfig + scripts + health endpoint + error middleware)
- [ ] Scaffold `client/` (Vite + React 18 + TypeScript + React Router + Axios + design tokens)
- [ ] Verify initial build/typecheck and push Phase 1

## Phase 2 — Database Design & Seed
- [ ] Author `server/prisma/schema.prisma`
- [ ] Create local PostgreSQL databases (`change_desk_dev`, `change_desk_test`)
- [ ] Run Prisma migration and generate client
- [ ] Implement idempotent `server/prisma/seed.ts` (Alpha, Beta, users, projects, docs, v1/v2 sample data)
- [ ] Verify seed and push Phase 2

## Phase 3 — Authentication, RBAC & Multi-Tenancy
- [ ] Implement password hashing (`bcryptjs`) and `HttpOnly` JWT cookie helpers
- [ ] Implement `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- [ ] Implement `requireAuth`, `requireRole`, `validate`, rate limiters, `helmet`, `cors`
- [ ] Implement centralized tenant-scoping utilities
- [ ] Implement `projects`, `dashboard`, and `settings` endpoints
- [ ] Commit and push Phase 3

## Phase 4 — Document Upload & Version Management
- [ ] Implement secure Multer upload config (UUID names, 5 MB limit, ext/MIME/magic bytes)
- [ ] Implement safe text extraction for `.txt` and text-based `.pdf`
- [ ] Implement document creation, version upload, version history, and safe download endpoints
- [ ] Commit and push Phase 4

## Phase 5 — Grok AI Integration
- [ ] Define `AIProvider` interface and Zod schema for structured JSON response
- [ ] Implement `GrokProvider` (xAI `/v1/responses` + `/v1/chat/completions` support)
- [ ] Implement deterministic evidence grounding verification
- [ ] Implement idempotent `ComparisonRun` & `Change` persistence with error handling and retry
- [ ] Expose comparison trigger, list, and detail endpoints
- [ ] Commit and push Phase 5

## Phase 6 — Review & Approval Workflow
- [ ] Implement pending, approved, rejected, detail, and decision-history endpoints
- [ ] Implement transactional `POST /api/changes/:id/review` (`REVIEWER` only)
- [ ] Ensure Marketing/Sales feed is filtered to their department & approved changes only
- [ ] Commit and push Phase 6

## Phase 7 — Notifications
- [ ] Generate department notifications atomically on approval
- [ ] Implement list, unread-count, mark-read, and mark-all-read endpoints
- [ ] Commit and push Phase 7

## Phase 8 — Professional Enterprise Frontend UI
- [ ] Build reusable UI component library & CSS design system
- [ ] Build Login page & AppShell (Sidebar, TopBar, Org badge, Notification dropdown, Profile menu)
- [ ] Build Dashboard (role-adaptive real metrics)
- [ ] Build Projects & Project Details pages
- [ ] Build Document Version History & Upload interface
- [ ] Build AI Comparison Results page
- [ ] Build Pending Review Queue (approve/reject with comment + evidence viewer)
- [ ] Build Approved Changes Feed & Rejected/Decision History pages
- [ ] Build Notifications page & Organisation Settings page
- [ ] Verify responsive layout, loading/empty/error states, and `npm run build`
- [ ] Commit and push Phase 8

## Phase 9 — Synthetic Test Data Verification
- [ ] Confirm Alpha Cedar Heights v1/v2 and Beta Maple Court v1 sample files & seeded records

## Phase 10 — Automated Testing & Security QA
- [ ] Write unit tests (AI parsing, Zod validation, evidence grounding, file validation)
- [ ] Write integration tests (auth, multi-tenancy, RBAC, uploads, versioning, workflow, notifications, AI failures/retries)
- [ ] Run full test suite & typechecks, fix any failures
- [ ] Commit and push Phase 10

## Phase 11 — Deployment Readiness
- [ ] Add `client/vercel.json`, `render.yaml`, and production build/env docs
- [ ] Verify production builds for both `client` and `server`
- [ ] Commit and push Phase 11

## Phase 12 — Final Documentation & Handoff
- [ ] Update `README.md`, `PROJECT_STATE.md`, `HANDOFF.md`, `CHANGELOG.md`, `TASKS.md`
- [ ] Verify clean Git status, no secrets committed, final push to `origin/main`
