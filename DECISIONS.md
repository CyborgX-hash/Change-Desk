# DECISIONS.md

Architecture Decision Records (ADRs) explaining why key technical choices were made.

## ADR-001: Shared Database, Shared Schema Multi-Tenancy
- **Decision:** Single PostgreSQL database with `organisationId` foreign key on every tenant-owned table, enforced via centralized server-side auth middleware and tenant-scoped query helpers.
- **Why:** Scales effortlessly to 100+ organisations without provisioning separate apps or databases, matches assessment requirements, keeps migrations simple, and allows composite indexing (`[organisationId, ...]`).
- **Trade-off:** Requires disciplined scoping in every backend service, mitigated by centralized helpers and automated cross-tenant isolation tests.

## ADR-002: HttpOnly Cookie JWT Authentication
- **Decision:** Store signed JWT in an `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookie (`cd_session`) and re-fetch user status/role/org from PostgreSQL on each request.
- **Why:** Eliminates XSS exposure of tokens in `localStorage`, keeps revocation/role updates immediate (no stale role claims), and works cleanly across Vercel/Render deployments with proper CORS + cookie env config.

## ADR-003: Provider-Abstracted AI Service Targeting xAI Responses API (`grok-4.3`)
- **Decision:** Implement `AIProvider` interface with `GrokProvider` defaulting to xAI's recommended Responses API (`https://api.x.ai/v1/responses` with `text.format.type: "json_schema"`) and model `grok-4.3`, while transparently supporting `/v1/chat/completions` when configured via `GROK_API_URL`.
- **Why:** Verified against current official xAI docs (`docs.x.ai`): Responses API is xAI's recommended path for strict JSON Schema outputs, `grok-4.3` offers strong accuracy at low cost (~$1.25 input / $2.50 output per 1M tokens), and `/chat/completions` compatibility makes swapping to OpenAI or another provider trivial without touching business logic.

## ADR-004: Deterministic Server-Side Evidence Grounding + Idempotent Fingerprints
- **Decision:** Verify every AI-reported `oldEvidence` and `newEvidence` quote against normalized extracted text of the source versions; flag unverified quotes for manual review. Deduplicate persisted changes using SHA-256 fingerprints (`documentId + fromVersionId + toVersionId + normalized field/oldValue/newValue`).
- **Why:** Prevents hallucinated evidence from silently entering the approval queue and guarantees safe retries after transient AI failures or rate limits.

## ADR-005: Immutable Document Versions & Decision Audit Trail
- **Decision:** Never update or delete `DocumentVersion` or `ReviewDecision` rows. Expose append-only APIs and enforce `(documentId, versionNumber)` uniqueness.
- **Why:** Real-estate compliance workflows require an auditable history of every brief revision and reviewer decision.

## ADR-006: Honest Failure When `GROK_API_KEY` Is Absent
- **Decision:** If `GROK_API_KEY` is not set, return `503 AI_PROVIDER_NOT_CONFIGURED` and persist a `FAILED` comparison run while keeping uploaded versions intact. Never silently substitute hardcoded mock AI output in runtime code.
- **Why:** Preserves engineering honesty and satisfies the requirement not to fabricate live AI functionality. Automated tests inject a clean test double through `AIProvider` to verify parsing, validation, and reliability paths deterministically.

## ADR-007: CSS Modules + Design Tokens (No Heavy UI Framework)
- **Decision:** Use normal CSS custom properties (`tokens.css`) + CSS Modules + Lucide icons.
- **Why:** Aligns with the requested stack, keeps bundle lean, avoids generic SaaS template aesthetics, and delivers a crisp Linear/Stripe-inspired enterprise interface.

## ADR-008: Vitest + Supertest for Automated Tests
- **Decision:** Use Vitest and Supertest against the real Express app and dedicated `change_desk_test` PostgreSQL database.
- **Why:** Native TypeScript support, fast execution, real HTTP/cookie/database testing for multi-tenant isolation, RBAC, uploads, and transactional workflows.
