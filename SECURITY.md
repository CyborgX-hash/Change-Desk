# SECURITY.md

## 1. Threat Model Summary

Key risks for a multi-tenant AI document-change platform:
1. **Cross-tenant data leakage** (horizontal privilege escalation across organisations).
2. **Unauthorized approval / upload actions** (vertical privilege escalation across roles).
3. **Credential / session theft** (XSS, weak hashing, exposed JWTs).
4. **Malicious file uploads** (path traversal, spoofed MIME types, executable payloads, DoS via oversized files).
5. **AI prompt injection / hallucination / PII leakage** (unverified AI claims entering official feed or leaking user data to third parties).
6. **Secret leakage** (`GROK_API_KEY`, `JWT_SECRET`, `DATABASE_URL` in frontend bundles or Git).

## 2. Implemented Controls

### Authentication & Session Security
- Passwords hashed with `bcryptjs` (salt rounds: 12).
- Signed JWT (`HS256`, configurable expiry via `JWT_EXPIRES_IN`, default `8h`) stored strictly in an `HttpOnly` cookie (`cd_session`).
- `Secure: true` in production (`NODE_ENV=production` or explicit `COOKIE_SECURE=true`); `SameSite=Lax` (configurable to `None` if cross-site deployment requires it).
- Tokens are never stored in `localStorage` or returned in URL parameters.
- Active status and current role are re-verified from PostgreSQL on every request.

### Multi-Tenant Isolation
- Trusted `organisationId` is derived **exclusively** from the database user record during `requireAuth`.
- Client-supplied `organisationId` values in body, query, or params are ignored.
- Centralized tenant-scoping helpers ensure every Prisma `where` clause includes `organisationId`.
- Cross-tenant resource lookups return `404 Not Found` to avoid leaking existence across organisations.
- Writes linking entities (`document`, `version`, `change`, `notification`) verify all participants belong to the same `organisationId` inside a database transaction.

### Role-Based Access Control (RBAC)
- Enforced server-side via `requireRole(...)` middleware.
- `DESIGNER`: upload documents/versions, create projects, trigger AI comparisons; **cannot approve/reject**.
- `REVIEWER`: review pending changes, approve/reject with comments, view decision history.
- `MARKETING` / `SALES`: read-only access to approved changes affecting their department and their own notifications; **cannot upload or approve**.

### HTTP & API Hardening
- `helmet` sets secure HTTP headers (CSP-friendly API defaults, `X-Content-Type-Options: nosniff`, etc.).
- Explicit origin allowlist in `cors` with `credentials: true`.
- `express-rate-limit` on all API routes, with stricter limits on `/api/auth/login` and `/api/documents/:documentId/compare`.
- `zod` validation strips/rejects malformed payloads.
- Global error handler never exposes stack traces or internal SQL errors in production responses.

### Secure File Uploads
- Stored outside web-accessible static directories (`server/storage/uploads`).
- Server generates UUID filenames (`<uuid>.txt` or `<uuid>.pdf`); client filenames are sanitized for display only.
- Extension allowlist (`.txt`, `.pdf`) + MIME allowlist + magic-byte signature verification (`%PDF-` for PDFs; UTF-8/no-null-bytes for TXT).
- 5 MB file size limit enforced by Multer.
- Downloads verify canonical path containment (`path.resolve` starts with upload root) and send `X-Content-Type-Options: nosniff` + `Content-Disposition: attachment`.
- Empty or unreadable files are rejected and deleted from disk immediately.

### AI Security & Reliability
- `GROK_API_KEY`, `GROK_API_URL`, and `GROK_MODEL` exist only in backend env vars.
- Prompt excludes PII (no emails, uploader names, passwords, or internal org IDs).
- AI output is treated as **untrusted data**: validated against strict Zod schemas, grounded against source document text, never auto-approved, and rendered strictly as escaped text in React.
- Malformed JSON, rate limits, and timeouts fail safely without corrupting uploaded documents.

## 3. Production Recommendations
- Rotate `JWT_SECRET` (minimum 32 random bytes) and `GROK_API_KEY` regularly.
- Enforce HTTPS everywhere so `Secure` cookies and TLS-in-transit protect credentials.
- Use managed PostgreSQL backups and TLS connections (`?sslmode=require`).
- Move local disk uploads to private S3/R2 object storage for multi-replica horizontal scaling.
- Consider adding PostgreSQL Row-Level Security (RLS) as a defense-in-depth layer alongside application tenant scoping.
