# DATABASE_SCHEMA.md

PostgreSQL 15+ relational schema managed via **Prisma ORM** (`server/prisma/schema.prisma`).

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    Organisation ||--o{ User : has
    Organisation ||--o{ Project : owns
    Organisation ||--o{ Document : owns
    Organisation ||--o{ DocumentVersion : owns
    Organisation ||--o{ ComparisonRun : owns
    Organisation ||--o{ Change : owns
    Organisation ||--o{ ChangeEvidence : owns
    Organisation ||--o{ ReviewDecision : owns
    Organisation ||--o{ Notification : owns

    User ||--o{ Project : creates
    User ||--o{ DocumentVersion : uploads
    User ||--o{ ComparisonRun : initiates
    User ||--o{ ReviewDecision : records
    User ||--o{ Notification : receives

    Project ||--o{ Document : contains
    Document ||--o{ DocumentVersion : versions
    Document ||--o{ ComparisonRun : compares
    DocumentVersion ||--o{ ComparisonRun : fromVersion
    DocumentVersion ||--o{ ComparisonRun : toVersion

    ComparisonRun ||--o{ Change : detects
    Change ||--o{ ChangeEvidence : cites
    Change ||--o{ ReviewDecision : history
    Change ||--o{ Notification : triggers
```

## 2. Enums

| Enum | Values |
| --- | --- |
| `Role` | `DESIGNER`, `REVIEWER`, `MARKETING`, `SALES` |
| `Department` | `MARKETING`, `SALES` |
| `ProjectStatus` | `ACTIVE`, `ARCHIVED` |
| `ComparisonStatus` | `PENDING`, `COMPLETED`, `FAILED` |
| `ImpactType` | `EXPLICIT`, `INFERRED` |
| `ChangeStatus` | `PENDING_REVIEW`, `APPROVED`, `REJECTED` |
| `EvidenceSide` | `OLD`, `NEW` |
| `DecisionType` | `APPROVED`, `REJECTED` |

## 3. Core Tables & Constraints

### `organisations`
- `id` (UUID PK)
- `name` (Text)
- `slug` (Text, UNIQUE)
- `description` (Text, nullable)
- `settings` (JSONB, default `{}`)
- `createdAt`, `updatedAt`

### `users`
- `id` (UUID PK)
- `organisationId` (FK → `organisations.id`, indexed)
- `email` (Text, UNIQUE)
- `passwordHash` (Text)
- `fullName` (Text)
- `role` (`Role`)
- `isActive` (Boolean, default `true`)
- `createdAt`, `updatedAt`
- Indexes: `[organisationId, role]`

### `projects`
- `id` (UUID PK)
- `organisationId` (FK → `organisations.id`)
- `name` (Text)
- `code` (Text) — e.g. `CEDAR-HEIGHTS`
- `description` (Text, nullable)
- `location` (Text, nullable)
- `status` (`ProjectStatus`, default `ACTIVE`)
- `createdById` (FK → `users.id`)
- `createdAt`, `updatedAt`
- Constraints: `UNIQUE(organisationId, code)`, index `[organisationId, createdAt]`

### `documents`
- `id` (UUID PK)
- `organisationId` (FK → `organisations.id`)
- `projectId` (FK → `projects.id`)
- `title` (Text)
- `description` (Text, nullable)
- `category` (Text, default `'PROJECT_BRIEF'`)
- `currentVersionNumber` (Int, default `0`)
- `createdAt`, `updatedAt`
- Indexes: `[organisationId, projectId]`

### `document_versions` *(Immutable)*
- `id` (UUID PK)
- `organisationId` (FK → `organisations.id`)
- `documentId` (FK → `documents.id`)
- `projectId` (FK → `projects.id`)
- `versionNumber` (Int)
- `originalFilename` (Text)
- `storageKey` (Text, UNIQUE) — UUID-based filename on disk
- `mimeType` (Text)
- `fileSizeBytes` (Int)
- `sha256Hash` (Text)
- `extractedText` (Text)
- `uploadedById` (FK → `users.id`)
- `createdAt`
- Constraints: `UNIQUE(documentId, versionNumber)`, index `[organisationId, documentId, versionNumber]`

### `comparison_runs`
- `id` (UUID PK)
- `organisationId` (FK → `organisations.id`)
- `documentId` (FK → `documents.id`)
- `fromVersionId` (FK → `document_versions.id`)
- `toVersionId` (FK → `document_versions.id`)
- `status` (`ComparisonStatus`)
- `provider` (Text) — e.g. `'grok'`
- `model` (Text)
- `unchangedItems` (JSONB, default `[]`)
- `promptTokens`, `completionTokens` (Int, nullable)
- `errorCode`, `errorMessage` (Text, nullable)
- `attemptCount` (Int, default `1`)
- `initiatedById` (FK → `users.id`)
- `completedAt` (DateTime, nullable)
- `createdAt`, `updatedAt`
- Indexes: `[organisationId, documentId, createdAt]`

### `changes`
- `id` (UUID PK)
- `organisationId` (FK → `organisations.id`)
- `projectId` (FK → `projects.id`)
- `documentId` (FK → `documents.id`)
- `fromVersionId` (FK → `document_versions.id`)
- `toVersionId` (FK → `document_versions.id`)
- `comparisonRunId` (FK → `comparison_runs.id`)
- `fingerprint` (Text) — SHA-256 of normalized `(field, oldValue, newValue)`
- `field` (Text)
- `oldValue` (Text)
- `newValue` (Text)
- `affectedDepartments` (`Department[]`)
- `suggestedAction` (Text)
- `confidence` (Float, 0–1)
- `impactType` (`ImpactType`)
- `evidenceVerified` (Boolean)
- `flaggedForManualReview` (Boolean, default `false`)
- `flagReason` (Text, nullable)
- `status` (`ChangeStatus`, default `PENDING_REVIEW`)
- `latestReviewedById` (FK → `users.id`, nullable)
- `latestReviewedAt` (DateTime, nullable)
- `latestReviewComment` (Text, nullable)
- `createdAt`, `updatedAt`
- Constraints: `UNIQUE(documentId, fromVersionId, toVersionId, fingerprint)` (prevents duplicates on retry), index `[organisationId, status, createdAt]`

### `change_evidence`
- `id` (UUID PK)
- `organisationId` (FK → `organisations.id`)
- `changeId` (FK → `changes.id`, `ON DELETE CASCADE`)
- `sourceVersionId` (FK → `document_versions.id`)
- `side` (`EvidenceSide`: `OLD` | `NEW`)
- `quote` (Text)
- `verifiedInSource` (Boolean)
- `createdAt`
- Index: `[organisationId, changeId]`

### `review_decisions` *(Immutable history)*
- `id` (UUID PK)
- `organisationId` (FK → `organisations.id`)
- `changeId` (FK → `changes.id`)
- `reviewerId` (FK → `users.id`)
- `decision` (`DecisionType`: `APPROVED` | `REJECTED`)
- `comment` (Text)
- `createdAt`
- Index: `[organisationId, changeId, createdAt]`

### `notifications`
- `id` (UUID PK)
- `organisationId` (FK → `organisations.id`)
- `recipientUserId` (FK → `users.id`)
- `department` (`Department`)
- `changeId` (FK → `changes.id`)
- `title` (Text)
- `message` (Text)
- `isRead` (Boolean, default `false`)
- `readAt` (DateTime, nullable)
- `createdAt`
- Index: `[organisationId, recipientUserId, isRead, createdAt]`

## 4. Data Integrity & Multi-Tenant Safety Notes

- All `organisationId` references are indexed for efficient tenant-scoped queries across 100+ organisations.
- Historical versions (`document_versions`) and decision logs (`review_decisions`) are append-only — the API exposes no update or delete endpoints for them.
- Cross-organisation relationships are prevented by server-side verification inside database transactions.
- Optional future defense-in-depth: PostgreSQL Row-Level Security (RLS) can be added using `SET LOCAL app.current_org_id` inside Prisma interactive transactions once connection pooling strategy is finalized.
