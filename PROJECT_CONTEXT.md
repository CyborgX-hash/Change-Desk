# PROJECT_CONTEXT.md

## 1. Project Objective

**Project Change Desk** is a production-minded, multi-tenant web application built for a fictional real-estate development company as part of the **Full-Stack AI Developer Practical Assessment (FUTÉ Services)**.

Real-estate development teams frequently revise project briefs and specifications. Without a structured change-control workflow, Marketing and Sales teams risk publishing outdated specifications (wrong facade materials, clubhouse sizes, or launch dates).

Project Change Desk solves this by:

1. Accepting revised project brief uploads (`.txt` and text-based `.pdf`).
2. Preserving immutable historical document versions.
3. Comparing previous and latest versions server-side using **xAI Grok** to extract structured changes and evidence.
4. Identifying potentially affected departments (Marketing, Sales) and suggesting follow-up actions.
5. Routing detected changes to an authorised **Reviewer**.
6. Allowing the Reviewer to **Approve** or **Reject** each change with comments while preserving full decision history.
7. Publishing **only approved changes** to the official change feed.
8. Generating in-app notifications for affected departments after approval.

## 2. Critical Architectural Requirement: Multi-Tenancy

A single reusable codebase and PostgreSQL database serve multiple independent organisations:

- **Organisation Alpha** (e.g., *Cedar Heights* project)
- **Organisation Beta** (e.g., *Maple Court* project)
- Designed to scale to 100+ organisations without deploying separate apps or databases.

Every organisation has completely isolated:
- Users
- Projects
- Documents and Document Versions
- AI Comparison Runs
- Changes and Change Evidence
- Review Decisions
- Notifications

Isolation is enforced strictly at the **backend and database-access layers** using trusted server-side identity (`organisationId` derived from the verified authenticated user record, never from client input).

## 3. Roles & Permissions

| Role | Upload Docs | View Versions | Trigger AI Compare | View Pending Changes | Approve / Reject | View Approved Feed | Notifications |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `DESIGNER` | Yes | Yes | Yes | Yes (org) | **No** | Yes (org) | Optional |
| `REVIEWER` | No | Yes | No | Yes (org) | **Yes** | Yes (org) | Optional |
| `MARKETING` | No | Read-only | No | No | **No** | Yes (Marketing-affected) | Yes (Marketing) |
| `SALES` | No | Read-only | No | No | **No** | Yes (Sales-affected) | Yes (Sales) |

*Note:* All cross-organisation access is denied (403/404) regardless of role. Unauthenticated access to protected APIs returns `401 Unauthorized`.

## 4. Synthetic Assessment Dataset

### Organisation Alpha — Cedar Heights
- **Version 1** (`sample-documents/alpha-cedar-heights-v1.txt`):
  - Project: Cedar Heights (fictional).
  - Entrance facade: limestone.
  - Clubhouse area: 1,200 sqm.
  - Sales gallery opening: 15 March 2027.
  - Apartment mix: 2 and 3 BHK.
- **Version 2** (`sample-documents/alpha-cedar-heights-v2.txt`):
  - Project: Cedar Heights (fictional).
  - Entrance facade: terracotta.
  - Clubhouse area: 1,350 sqm.
  - Sales gallery opening: 22 March 2027.
  - Apartment mix: 2 and 3 BHK.
- **Expected changes:**
  1. Entrance facade: `Limestone` → `Terracotta`
  2. Clubhouse area: `1,200 sqm` → `1,350 sqm`
  3. Sales gallery opening: `15 March 2027` → `22 March 2027`
  - Unchanged: Apartment mix (`2 and 3 BHK`).

### Organisation Beta — Maple Court
- **Version 1** (`sample-documents/beta-maple-court-v1.txt`):
  - Project: Maple Court (fictional).
  - Entrance facade: brick.
  - Clubhouse area: 800 sqm.
  - Sales gallery opening: 10 April 2027.

## 5. Technology Stack

- **Frontend:** React 18, TypeScript, Vite, React Router v6, CSS Modules + CSS Custom Properties, Axios, Lucide React.
- **Backend:** Node.js 22, Express, TypeScript, Prisma ORM, Zod, Multer, `pdf-parse`, bcryptjs, jsonwebtoken, cookie-parser, Helmet, CORS, express-rate-limit.
- **Database:** PostgreSQL 15+ (managed PostgreSQL in production).
- **AI Provider:** xAI Grok API (server-side only, configurable via `GROK_API_KEY`, `GROK_API_URL`, `GROK_MODEL`). Default endpoint: xAI Responses API (`https://api.x.ai/v1/responses`), with transparent support for `/chat/completions` for easy future provider swapping.
- **Testing:** Vitest + Supertest.

## 6. Key Business & Engineering Rules

1. Never overwrite historical document versions.
2. Never trust client-supplied `organisationId`, role, or filenames.
3. Never expose `GROK_API_KEY`, `JWT_SECRET`, or database credentials to the frontend or Git history.
4. Never send unnecessary PII (uploader names, emails, user IDs) to the AI provider.
5. Never auto-approve AI-generated changes.
6. Verify AI evidence quotes against extracted document text; flag unverified quotes for manual review.
7. Make AI comparison retries idempotent (no duplicate change records).
8. Wrap approval/rejection + decision history + notification creation in a single database transaction.
9. Handle errors centrally with consistent JSON response shapes.
10. Keep GitHub repository documentation (`PROJECT_STATE.md`, `HANDOFF.md`, `TASKS.md`, `CHANGELOG.md`) continuously updated.

## 7. Repository & Environment

- **GitHub Remote:** `https://github.com/CyborgX-hash/Change-Desk.git`
- **Primary Branch:** `main`
- **Local Toolchain:** Node `v22.21.1`, npm `10.9.4`, PostgreSQL 15 (`localhost:5432`)
