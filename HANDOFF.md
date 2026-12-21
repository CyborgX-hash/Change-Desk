# HANDOFF.md

Concise continuity guide for any new developer or AI coding assistant taking over **Project Change Desk**.

## 1. What Is This Project?
A multi-tenant enterprise web app (**Project Change Desk**) for real-estate development teams (FUTÉ Services practical assessment). Designers upload versioned project briefs (`.txt` / `.pdf`), xAI Grok compares versions into structured changes with source evidence, Reviewers approve/reject with comments, approved changes enter the official feed, and affected departments (Marketing, Sales) receive in-app notifications.

## 2. Core Requirements
- Complete multi-tenant isolation (`Organisation Alpha` vs `Organisation Beta`, scalable to 100+) enforced strictly on the backend and DB layer.
- RBAC: `DESIGNER`, `REVIEWER`, `MARKETING`, `SALES`.
- Immutable document versions (never overwrite v1 when uploading v2).
- Server-side xAI Grok integration (`GROK_API_KEY`, `GROK_API_URL`, `GROK_MODEL`), provider-abstracted, strict JSON validation, evidence grounding, safe retries without duplicates, honest errors when unconfigured.
- Transactional approval/rejection + immutable decision history + department notifications.
- Polished, restrained enterprise UI (no marketing fluff, no fake charts).

## 3. Tech Stack
- **Client:** React 18, TypeScript, Vite, React Router v6, CSS Modules + CSS custom properties, Axios, Lucide React.
- **Server:** Node.js 22, Express, TypeScript, Prisma ORM, PostgreSQL 15+, Zod, Multer, `pdf-parse`, bcryptjs, jsonwebtoken, cookie-parser, Helmet, CORS, express-rate-limit.
- **AI:** xAI Grok API (default: `https://api.x.ai/v1/responses`, model `grok-4.3`; also supports `/chat/completions`).
- **Tests:** Vitest + Supertest.

## 4. Architecture Summary
See `ARCHITECTURE.md` and `DATABASE_SCHEMA.md`.
- Every protected request resolves `req.auth` (`userId`, `organisationId`, `role`) from PostgreSQL via an `HttpOnly` JWT cookie.
- Client-supplied `organisationId` is never trusted.
- All queries filter by `req.auth.organisationId`.
- AI runs strictly server-side without sending PII.

## 5. Progress Snapshot
- **Completed:** Phase 0 documentation (being committed now).
- **Remaining:** Phases 1 through 12 (see `TASKS.md`).

## 6. Environment Variables Required (`server/.env`)
See `.env.example` for the full list:
- `DATABASE_URL`
- `TEST_DATABASE_URL`
- `JWT_SECRET`
- `CLIENT_ORIGIN`
- `GROK_API_KEY`, `GROK_API_URL`, `GROK_MODEL`
- `UPLOAD_DIR`, `MAX_FILE_SIZE_MB`

## 7. Startup Commands
*(To be verified and updated after Phase 1 & 2.)*

## 8. Mistakes / Approaches to Avoid
- Do **not** trust `organisationId` from request body/query/params.
- Do **not** store JWT in `localStorage` — use `HttpOnly` cookies.
- Do **not** overwrite previous `DocumentVersion` rows or delete `ReviewDecision` rows.
- Do **not** invent xAI endpoints or hardcode `GROK_API_KEY`.
- Do **not** fake AI comparison results at runtime when `GROK_API_KEY` is missing; return `503 AI_PROVIDER_NOT_CONFIGURED`.
- Do **not** commit `.env` files, uploaded binaries, or secrets.

## 9. Exact Next Step
Move directly to **Phase 1**: create `sample-documents/`, scaffold `server/` and `client/`, verify compilation, and commit/push.
