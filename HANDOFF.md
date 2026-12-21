# HANDOFF.md

Concise continuity guide for any new developer or AI coding assistant taking over **Project Change Desk**.

## 1. What Is This Project?
**Project Change Desk** is a complete, multi-tenant enterprise web application for real-estate development teams (FUTÉ Services practical assessment). Designers upload versioned project briefs (`.txt` / text-based `.pdf`), xAI Grok compares versions into structured changes with verifiable source quotes, Reviewers approve/reject with comments inside a PostgreSQL transaction, approved changes enter the official feed, and affected departments (Marketing, Sales) receive in-app alerts.

## 2. Core Requirements — Status
- Multi-tenant isolation (`Organisation Alpha` vs `Organisation Beta`, scalable to 100+) — **Done & tested**
- RBAC (`DESIGNER`, `REVIEWER`, `MARKETING`, `SALES`) — **Done & tested**
- Immutable document versions & safe upload/download validation — **Done & tested**
- Server-side xAI Grok integration (`AIProvider`, `GrokProvider`, Zod validation, evidence grounding, idempotent retries, no PII) — **Done & unit/integration tested**
- Transactional review/approval + immutable `ReviewDecision` audit log + department `Notification`s — **Done & tested**
- Polished enterprise React + TypeScript UI (zero fake charts, zero marketing fluff) — **Done & built**
- Deployment config (`render.yaml`, `client/vercel.json`) — **Done**

## 3. Tech Stack
- **Client:** React 18, TypeScript, Vite, React Router v6, CSS Modules + CSS custom properties, Axios, Lucide React.
- **Server:** Node.js 22, Express 4, TypeScript, Prisma ORM 5, PostgreSQL 15+, Zod, Multer 2.x, `pdf-parse`, bcryptjs, jsonwebtoken, cookie-parser, Helmet, CORS, express-rate-limit.
- **AI:** xAI Grok API (default `https://api.x.ai/v1/responses`, model `grok-4.3`; also supports `/v1/chat/completions`).
- **Tests:** Vitest + Supertest (24/24 passing against `change_desk_test`).

## 4. Startup Commands
```bash
# Terminal 1 — API (port 4000)
cd server && npm run dev

# Terminal 2 — UI (port 5173)
cd client && npm run dev

# Tests
cd server && npm test

# Production builds
cd server && npm run build
cd client && npm run build
```

## 5. Required Environment Variables (`server/.env`)
- `DATABASE_URL` (local dev DB: `change_desk_dev`)
- `TEST_DATABASE_URL` (test DB: `change_desk_test`)
- `JWT_SECRET` (random 32+ chars)
- `CLIENT_ORIGIN` (`http://localhost:5173` locally)
- `GROK_API_KEY` (required for live xAI Grok comparisons; app returns honest `503` if blank)
- `GROK_API_URL` (`https://api.x.ai/v1/responses`)
- `GROK_MODEL` (`grok-4.3`)
- `SEED_DEMO_PASSWORD` (default local demo password `ChangeDesk!2026`)

## 6. Seeded Demo Accounts (Local Dev Only)
- `designer@alpha.demo` (Alpha Designer — `DESIGNER`)
- `reviewer@alpha.demo` (Alpha Reviewer — `REVIEWER`)
- `marketing@alpha.demo` (Alpha Marketing — `MARKETING`)
- `sales@alpha.demo` (Alpha Sales — `SALES`)
- `reviewer@beta.demo` (Beta Reviewer — `REVIEWER`)

## 7. What Remains
- Supply live `GROK_API_KEY` to test live xAI API inference (or run against any OpenAI-compatible `/chat/completions` URL).
- Optionally deploy backend to Render (`render.yaml`) and frontend to Vercel (`client/vercel.json`).
- Optional production enhancement: move local file storage to S3/R2 for multi-replica scaling.

## 8. Mistakes / Approaches to Avoid
- Never trust client-supplied `organisationId`, role, or filename.
- Never store JWT in `localStorage` — keep `HttpOnly` cookies.
- Never overwrite `DocumentVersion` or delete `ReviewDecision` rows.
- Never fabricate live AI results when `GROK_API_KEY` is missing.
- Never commit `.env` files or `server/storage/`.
