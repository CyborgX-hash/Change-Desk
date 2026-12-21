# Project Change Desk

A multi-tenant web application for real-estate development teams to manage project brief revisions, track immutable document versions, compare changes using AI, and route updates through a reviewer approval workflow before notifying Marketing and Sales.

## Features

- **Multi-Tenant Isolation:** Supports independent organisations (`Organisation Alpha`, `Organisation Beta`) enforced at the backend and PostgreSQL Row-Level Security (RLS) layers.
- **Role-Based Access Control (RBAC):** `DESIGNER`, `REVIEWER`, `MARKETING`, and `SALES` roles enforced on both backend routes and frontend navigation.
- **Document Versioning:** Upload `.txt` and text-based `.pdf` project briefs with SHA-256 verification, private storage, signed downloads, and version history.
- **AI Version Comparison:** Server-side structured JSON diffing with source-document evidence verification and idempotent retries.
- **Review & Notifications:** Reviewers approve or reject pending changes with comments; approved changes enter the official feed and trigger in-app notifications for affected departments.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, React Router, CSS Modules, Axios, Lucide React
- **Backend:** Node.js, Express, TypeScript, Prisma ORM, Zod, Multer, JWT (`HttpOnly` cookies + Bearer fallback)
- **Database:** PostgreSQL with composite foreign keys and Row-Level Security (RLS)
- **Testing:** Vitest + Supertest

## Local Setup

### 1. Backend
```bash
cp .env.example server/.env
# Update DATABASE_URL, JWT_SECRET, and GROK_API_KEY in server/.env

cd server
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

### 2. Frontend
```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

## Demo Accounts (Local Development)

You can also create your own account for any role via the **Create account** tab, or toggle **Access using demo credentials** on the login page:

| Organisation | Role | Email | Password |
| --- | --- | --- | --- |
| Organisation Alpha | Designer | `designer@alpha.demo` | `AlphaDesign#2026` |
| Organisation Alpha | Reviewer | `reviewer@alpha.demo` | `AlphaReview#2026` |
| Organisation Alpha | Marketing | `marketing@alpha.demo` | `AlphaMarket#2026` |
| Organisation Alpha | Sales | `sales@alpha.demo` | `AlphaSales#2026` |
| Organisation Beta | Reviewer | `reviewer@beta.demo` | `BetaReview#2026` |

## Tests

```bash
cd server && npm test
cd client && npm run build
```
