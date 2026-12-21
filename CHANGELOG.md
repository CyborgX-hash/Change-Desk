# CHANGELOG.md

All notable changes to **Project Change Desk** are recorded chronologically.

## [Unreleased]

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
