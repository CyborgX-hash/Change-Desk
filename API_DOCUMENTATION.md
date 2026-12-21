# API_DOCUMENTATION.md

Base URL: `/api`

All protected endpoints require a valid `HttpOnly` authentication cookie (`cd_session`).
Errors return a consistent JSON envelope:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Human-readable message",
    "details": []
  }
}
```

## Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server & database connectivity check |

## Authentication

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public (rate-limited) | Validate email/password, set `HttpOnly` JWT cookie, return user + organisation |
| `POST` | `/api/auth/logout` | Public | Clear session cookie |
| `GET` | `/api/auth/me` | Protected | Return current authenticated user & organisation |

## Dashboard

| Method | Path | Auth / Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard/summary` | All authenticated | Role-adaptive real metrics, recent uploads, approved changes, unread alerts |

## Projects

| Method | Path | Auth / Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/projects` | All authenticated | List organisation's projects |
| `POST` | `/api/projects` | `DESIGNER` | Create a new project in the user's organisation |
| `GET` | `/api/projects/:projectId` | All authenticated | Project detail with documents & summary counts |

## Documents & Versions

| Method | Path | Auth / Roles | Description |
| --- | --- | --- | --- |
| `POST` | `/api/projects/:projectId/documents` | `DESIGNER` | Create a document record (or upload v1) |
| `GET` | `/api/documents/:documentId` | All authenticated | Document metadata + ordered version history |
| `POST` | `/api/documents/:documentId/versions` | `DESIGNER` | Upload new immutable `.txt` or `.pdf` version (`multipart/form-data`, field `file`) |
| `GET` | `/api/documents/:documentId/versions/:versionId` | All authenticated | Version metadata + extracted text |
| `GET` | `/api/documents/:documentId/versions/:versionId/download` | All authenticated | Download original stored file (safe headers, containment check) |

## AI Comparison

| Method | Path | Auth / Roles | Description |
| --- | --- | --- | --- |
| `POST` | `/api/documents/:documentId/compare` | `DESIGNER` (rate-limited) | Trigger or retry Grok comparison between `{ fromVersionId, toVersionId }` (defaults to previous & latest) |
| `GET` | `/api/documents/:documentId/comparisons` | All authenticated | List comparison runs for a document |
| `GET` | `/api/comparisons/:comparisonId` | All authenticated | Full comparison run including unchanged items & detected changes |

## Changes & Review Workflow

| Method | Path | Auth / Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/changes/pending` | `DESIGNER`, `REVIEWER` | List pending changes awaiting review |
| `GET` | `/api/changes/approved` | All authenticated | Official approved feed (`MARKETING`/`SALES` automatically scoped to their department) |
| `GET` | `/api/changes/rejected` | `DESIGNER`, `REVIEWER` | List rejected changes |
| `GET` | `/api/changes/decisions` | `DESIGNER`, `REVIEWER` | Immutable review decision audit history |
| `GET` | `/api/changes/:changeId` | All authenticated | Single change detail with evidence & decision history (department-scoped for Marketing/Sales) |
| `POST` | `/api/changes/:changeId/review` | `REVIEWER` | `{ decision: "APPROVED" \| "REJECTED", comment: string }` (atomic transaction) |

## Notifications

| Method | Path | Auth / Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | All authenticated | User's notifications (filterable by `unreadOnly=true`) |
| `GET` | `/api/notifications/unread-count` | All authenticated | Unread notification badge count |
| `PATCH` | `/api/notifications/:notificationId/read` | All authenticated | Mark single notification as read |
| `POST` | `/api/notifications/read-all` | All authenticated | Mark all notifications for current user as read |

## Organisation Settings

| Method | Path | Auth / Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/settings` | All authenticated | Organisation profile, team directory (safe fields), AI provider configuration status (never exposes secrets) |
