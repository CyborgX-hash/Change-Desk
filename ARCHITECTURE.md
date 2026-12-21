# ARCHITECTURE.md

## 1. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Browser["Frontend (React + Vite + TypeScript)"]
        UI["Enterprise SPA"]
        API["Axios Client (withCredentials)"]
        UI --> API
    end

    subgraph Server["Backend (Node.js + Express + TypeScript)"]
        SEC["Helmet + CORS + Rate Limit"]
        AUTH["Auth Middleware (HttpOnly JWT Cookie)"]
        RBAC["RBAC & Tenant Scoping"]
        CTRL["Controllers & Zod Validators"]
        SVC["Domain Services (Documents, Changes, Notifications)"]
        AI["AI Service Layer (AIProvider Interface)"]
        GROK["GrokProvider (xAI API)"]
        FILES["Local Safe File Storage (UUID keys)"]
    end

    subgraph Data["Persistence & External"]
        PG[("PostgreSQL 15+ (Prisma ORM)")]
        XAI["xAI Grok API (/v1/responses)"]
    end

    API -->|"HTTPS JSON / Multipart"| SEC
    SEC --> AUTH --> RBAC --> CTRL --> SVC
    SVC --> PG
    SVC --> FILES
    SVC --> AI --> GROK -->|"HTTPS (Server-Side Only)"| XAI
```

## 2. Multi-Tenancy Architecture

We use a **Shared Database, Shared Schema with Strict Row-Level Tenant Scoping** model:

1. Every organisation-owned table carries a non-null `organisationId` foreign key indexed for fast lookup.
2. When a request hits any protected route:
   - `requireAuth` validates the signed JWT from the `HttpOnly` cookie.
   - It fetches the user row from PostgreSQL (`id`, `organisationId`, `role`, `isActive`).
   - It attaches a frozen `req.auth = { userId, organisationId, role, email, fullName }`.
3. `req.body.organisationId`, `req.query.organisationId`, and `req.params.organisationId` are **never** accepted as authority.
4. Every service query explicitly filters by `organisationId: req.auth.organisationId` (via centralized helpers in `server/src/utils/tenant.ts`).
5. When fetching a nested resource (e.g., `document` under `project`, `change` under `document`), both the entity's `id` and `organisationId` are included in the query; cross-tenant lookups return `404 Not Found` (preventing tenant enumeration / existence leaks).
6. For writes linking multiple records (e.g., uploading a version to a document, approving a change and notifying users), services verify all referenced entities share the same `organisationId` inside a transaction.

### Scaling to 100+ Organisations
- Add a new `Organisation` row and its initial `User` rows — zero code changes, zero extra deployments, zero extra databases.
- Composite indexes starting with `organisationId` ensure query selectivity remains high as tenant count grows.

## 3. Request Processing Pipeline

```text
Request
  → Helmet security headers
  → CORS (allowlisted origins, credentials: true)
  → Request ID & safe structured logging
  → Rate limiter (global + stricter auth/AI limiters)
  → Body / Cookie parsers
  → Route matching
  → requireAuth (for protected routes)
  → requireRole([...]) (where role-restricted)
  → Zod request validation
  → Controller → Service (tenant-scoped Prisma queries / transactions)
  → Centralized error handler (maps Zod, Prisma, Multer, AppError cleanly)
```

## 4. Document Upload & Storage Pipeline

1. Multer writes uploaded file into `server/storage/uploads/` (outside static web roots) using a server-generated `crypto.randomUUID()` filename + safe normalized extension.
2. Validation pipeline runs before creating database rows:
   - Extension allowlist (`.txt`, `.pdf`).
   - File size check (max 5 MB).
   - Binary content checks: `.pdf` must begin with `%PDF-`; `.txt` must be valid UTF-8 with no null bytes.
   - Text extraction: UTF-8 decode for `.txt`, `pdf-parse` for `.pdf`.
   - Reject empty, whitespace-only, or unreadable/scanned PDFs (removes temp file on failure).
3. Compute SHA-256 hash of raw file bytes.
4. Atomically insert `DocumentVersion` with incrementing `versionNumber` (protected by `@@unique([documentId, versionNumber])`) and update `Document.currentVersionNumber`.
5. Original file and extracted text are preserved permanently — never overwritten.

## 5. AI Service Architecture (Provider Abstraction)

```text
ComparisonService
  └── AIProvider (interface: compareDocuments(input): Promise<AIComparisonResult>)
        └── GrokProvider (xAI Responses API or OpenAI-compatible Chat Completions)
```

- **Server-side only:** `GROK_API_KEY`, `GROK_API_URL`, and `GROK_MODEL` live exclusively in backend environment variables.
- **No PII leakage:** Only project title, version numbers, and extracted document text are sent to the AI provider.
- **Structured JSON output:** Uses xAI Responses API `text.format.type: "json_schema"` (or `response_format` when configured for `/chat/completions`), then validates the response strictly with **Zod**.
- **Evidence Grounding:** Server-side normalizer checks each `oldEvidence` / `newEvidence` quote against the source `extractedText`. Unmatched quotes are flagged (`evidenceVerified: false`, `flaggedForManualReview: true`) with an explicit reason instead of silently trusting AI output.
- **Idempotency & Reliability:**
  - Each `ComparisonRun` persists lifecycle state (`PENDING` → `COMPLETED` | `FAILED`) along with attempt count, token usage, and safe error codes.
  - Each detected `Change` receives a deterministic SHA-256 `fingerprint` (`documentId + fromVersionId + toVersionId + normalized field/oldValue/newValue`), enforced by a unique constraint so retries never duplicate records.
  - On timeout, rate limit (`429`), malformed JSON, or missing API key, uploaded documents remain intact and the comparison can be safely retried.

### Approximate AI Cost Assumptions (`grok-4.3`)
- Pricing (per xAI docs): ~$1.25 / 1M input tokens, ~$2.50 / 1M output tokens.
- Typical 2-page real-estate brief pair (~1,500 input tokens + ~500 prompt overhead + ~600 output tokens):
  - Input: ~2,000 tokens ≈ $0.0025
  - Output: ~600 tokens ≈ $0.0015
  - **Total per comparison: ~$0.004 (under half a cent USD).**
- Large 20-page specification pair (~20,000 input tokens + ~2,000 output tokens):
  - **Total per comparison: ~$0.03 USD.**

## 6. Transactional Approval & Notification Flow

When a `REVIEWER` submits `POST /api/changes/:id/review`:

1. Verify `change.organisationId === req.auth.organisationId` and `change.status === 'PENDING_REVIEW'`.
2. Inside `prisma.$transaction`:
   - Update `Change` status (`APPROVED` or `REJECTED`), `latestReviewedById`, `latestReviewedAt`, `latestReviewComment`.
   - Insert immutable `ReviewDecision` record.
   - If `APPROVED`:
     - Find all active users in the **same organisation** whose `role` matches `affectedDepartments` (`MARKETING`, `SALES`).
     - Bulk-create `Notification` records referencing `changeId`, `organisationId`, `department`, and a concise summary message.
   - If `REJECTED`: no department notifications are created, and the change never enters the approved feed.

## 7. Frontend Architecture

```text
client/src/
├── api/            # Axios instance & typed endpoint modules
├── components/     # Reusable UI primitives (Button, Badge, Modal, DiffView, Toast, etc.)
├── context/        # AuthContext, NotificationContext, ToastContext
├── layouts/        # AppShell (Sidebar, TopBar, NotificationDropdown, ProfileMenu)
├── pages/          # Feature pages (Dashboard, Projects, ProjectDetail, Upload, Comparison, Review, Feed, History, Notifications, Settings, Login)
├── routes/         # ProtectedRoute & RoleRoute wrappers
├── styles/         # tokens.css & global.css (enterprise design system)
└── types/          # Shared TypeScript interfaces matching API responses
```
