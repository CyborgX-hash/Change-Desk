# CHANGELOG.md

All notable changes to **Project Change Desk** are recorded chronologically.

## [Unreleased]

### Phases 10–12 — Tests, Deployment Configs & Final Documentation (2026-12-21)
- Added `server/tests/unit/ai-and-security.test.ts` (15 unit tests covering AI JSON parsing, Zod validation, evidence grounding, fingerprinting, `GrokProvider`, and file security).
- Added `server/tests/integration/api-workflow-and-isolation.test.ts` (9 end-to-end tests against real PostgreSQL covering auth, uploads, versioning, AI failure resilience, idempotent retries, RBAC, transactional approval/rejection, department notifications, and Beta-vs-Alpha isolation).
- Verified **24/24 tests passing**.
- Added `render.yaml` and `client/vercel.json` deployment blueprints and verified production builds.
- Finalized `README.md`, `PROJECT_STATE.md`, `HANDOFF.md`, and `TASKS.md` (including onboarding guide and xAI cost assumptions).

### Phase 8 & 9 — Enterprise React Frontend UI (2026-12-21)
- Built restrained enterprise design system (`tokens.css`, `global.css`, `pages.module.css`) and reusable components (`Button`, `Badge`, `StatusBadge`, `DepartmentBadge`, `Card`, `Modal`, `Toast`, `ChangeCard`, `PageHeader`, `EmptyState`, `ErrorBanner`, `LoadingState`).
- Built `AppShell` with dark slate sidebar, org badge, role indicator, notification dropdown, user menu, and responsive mobile drawer.
- Built all workflow pages backed by live API endpoints: `LoginPage`, `DashboardPage`, `ProjectsPage`, `ProjectDetailPage`, `DocumentDetailPage`, `ComparisonDetailPage`, `PendingReviewPage`, `ApprovedFeedPage`, `HistoryPage`, `NotificationsPage`, `SettingsPage`.
- Verified clean TypeScript + Vite production build (`client/dist`).

### Phases 3–7 — Complete Backend API, Security, AI & Workflows (2026-12-21)
- Implemented `HttpOnly` cookie JWT authentication (`/api/auth/login`, `/logout`, `/me`) with PostgreSQL re-verification on every request.
- Implemented centralized RBAC (`requireRole`) and strict multi-tenant scoping (`assertSameTenant`, `getTenantContext`).
- Added Helmet, allowlisted CORS with credentials, global/auth/AI rate limiters, Zod validation, and centralized error handling.
- Implemented secure document upload (`multer` 2.x, UUID storage keys, extension/MIME/magic-byte checks, 5 MB limit, `pdf-parse` extraction, path-traversal protection) and immutable versioning.
- Implemented provider-abstracted `AIProvider` and `GrokProvider` supporting xAI Responses API (`/v1/responses` + `json_schema`) and `/v1/chat/completions`, with Zod output validation, deterministic evidence grounding, SHA-256 fingerprint deduplication, and safe error/retry handling (no PII sent to AI).
- Implemented transactional review/approval workflow (`POST /api/changes/:changeId/review`) with race-safe conditional update, immutable `ReviewDecision` audit trail, and automatic department `Notification` creation on approval.
- Implemented `/api/dashboard/summary`, `/api/projects`, `/api/settings`, and `/api/notifications` endpoints.
- Verified clean `tsc --noEmit` across the entire server.

### Phase 1 & 2 — Scaffolding, Database Schema, Migrations & Seed (2026-12-21)
- Added exact synthetic sample briefs in `sample-documents/` (Alpha Cedar Heights v1 & v2, Beta Maple Court v1).
- Scaffolded `server/` (Express, TypeScript, Prisma, Zod, Multer 2.x, Vitest) and `client/` (React 18, Vite, TypeScript, CSS design tokens).
- Authored PostgreSQL Prisma schema (`server/prisma/schema.prisma`) with full relational constraints, immutability, indexes, and deduplication fingerprints.
- Applied initial migration `20261221071908_init` to `change_desk_dev` and `change_desk_test`.
- Added idempotent seed script `server/prisma/seed.ts` for Organisation Alpha (Cedar Heights v1) and Organisation Beta (Maple Court v1).

### Phase 0 — Planning & Documentation (2026-12-21)
- Initialized repository documentation: `README.md`, `PROJECT_CONTEXT.md`, `PROJECT_STATE.md`, `HANDOFF.md`, `IMPLEMENTATION_PLAN.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `SECURITY.md`, `DECISIONS.md`, `TASKS.md`, `CHANGELOG.md`.
- Added `.gitignore` and `.env.example` (no secrets).
- Verified local PostgreSQL 15, Node.js 22.21.1, GitHub remote access, and current xAI Grok API documentation.
