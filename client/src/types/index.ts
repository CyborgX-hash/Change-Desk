export type Role = 'DESIGNER' | 'REVIEWER' | 'MARKETING' | 'SALES';
export type Department = 'MARKETING' | 'SALES';
export type ChangeStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
export type ImpactType = 'EXPLICIT' | 'INFERRED';
export type ComparisonStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

export interface OrganisationSummary {
  id: string;
  name: string;
  slug: string;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  organisation: OrganisationSummary;
}

export interface ProjectSummary {
  id: string;
  name: string;
  code: string;
  description: string | null;
  location: string | null;
  status: 'ACTIVE' | 'ARCHIVED';
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; fullName: string; role: Role };
  documentCount: number;
  versionCount: number;
  pendingChangeCount: number;
}

export interface DocumentSummary {
  id: string;
  title: string;
  description: string | null;
  category: string;
  currentVersionNumber: number;
  versionCount: number;
  comparisonCount: number;
  latestVersion: {
    id: string;
    versionNumber: number;
    originalFilename: string;
    createdAt: string;
    uploadedBy: { id: string; fullName: string };
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail {
  id: string;
  name: string;
  code: string;
  description: string | null;
  location: string | null;
  status: 'ACTIVE' | 'ARCHIVED';
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; fullName: string; role: Role };
  changeCounts: { pending: number; approved: number; rejected: number };
  documents: DocumentSummary[];
}

export interface DocumentVersion {
  id: string;
  documentId?: string;
  projectId?: string;
  versionNumber: number;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  extractedText: string;
  createdAt: string;
  uploadedBy: { id: string; fullName: string; role?: Role };
}

export interface ComparisonRunSummary {
  id: string;
  fromVersionId: string;
  toVersionId: string;
  status: ComparisonStatus;
  provider: string;
  model: string;
  attemptCount: number;
  errorCode: string | null;
  errorMessage: string | null;
  completedAt: string | null;
  createdAt: string;
  changeCount: number;
  fromVersion?: { id: string; versionNumber: number; originalFilename: string };
  toVersion?: { id: string; versionNumber: number; originalFilename: string };
  initiatedBy?: { id: string; fullName: string };
}

export interface DocumentDetail {
  id: string;
  title: string;
  description: string | null;
  category: string;
  currentVersionNumber: number;
  createdAt: string;
  updatedAt: string;
  project: { id: string; name: string; code: string };
  versions: DocumentVersion[];
  comparisonRuns: ComparisonRunSummary[];
}

export interface ChangeEvidence {
  id: string;
  side: 'OLD' | 'NEW';
  quote: string;
  verifiedInSource: boolean;
  sourceVersionId: string;
}

export interface ReviewDecisionRecord {
  id: string;
  decision: 'APPROVED' | 'REJECTED';
  comment: string;
  createdAt: string;
  reviewer: { id: string; fullName: string; role: Role };
  change?: {
    id: string;
    field: string;
    oldValue: string;
    newValue: string;
    status: ChangeStatus;
    affectedDepartments: Department[];
    project: { id: string; name: string; code: string };
    document: { id: string; title: string };
  };
}

export interface ChangeRecord {
  id: string;
  field: string;
  oldValue: string;
  newValue: string;
  affectedDepartments: Department[];
  suggestedAction: string;
  confidence: number;
  impactType: ImpactType;
  evidenceVerified: boolean;
  flaggedForManualReview: boolean;
  flagReason: string | null;
  status: ChangeStatus;
  latestReviewComment: string | null;
  latestReviewedAt: string | null;
  latestReviewedBy: { id: string; fullName: string; role: Role } | null;
  createdAt: string;
  project: { id: string; name: string; code: string };
  document: { id: string; title: string };
  fromVersion: { id: string; versionNumber: number; originalFilename: string };
  toVersion: { id: string; versionNumber: number; originalFilename: string };
  evidence: ChangeEvidence[];
  decisions: ReviewDecisionRecord[];
}

export interface ComparisonDetail {
  comparison: {
    id: string;
    status: ComparisonStatus;
    provider: string;
    model: string;
    unchangedItems: string[];
    promptTokens: number | null;
    completionTokens: number | null;
    errorCode: string | null;
    errorMessage: string | null;
    attemptCount: number;
    completedAt: string | null;
    createdAt: string;
    document: {
      id: string;
      title: string;
      project: { id: string; name: string; code: string };
    };
    fromVersion: { id: string; versionNumber: number; originalFilename: string; extractedText: string };
    toVersion: { id: string; versionNumber: number; originalFilename: string; extractedText: string };
    initiatedBy: { id: string; fullName: string };
  };
  changes: ChangeRecord[];
}

export interface NotificationItem {
  id: string;
  department: Department;
  changeId: string;
  title: string;
  message: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  change?: {
    id: string;
    field: string;
    oldValue: string;
    newValue: string;
    suggestedAction: string;
    project: { id: string; name: string; code: string };
    document: { id: string; title: string };
  };
}

export interface DashboardSummary {
  metrics: {
    totalProjects: number;
    totalDocuments: number;
    pendingReviews: number;
    approvedChanges: number;
    rejectedChanges: number;
    unreadNotifications: number;
  };
  recentUploads: Array<{
    id: string;
    versionNumber: number;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    createdAt: string;
    uploadedBy: { id: string; fullName: string; role: Role };
    document: { id: string; title: string };
    project: { id: string; name: string; code: string };
  }>;
  recentApprovedChanges: Array<{
    id: string;
    field: string;
    oldValue: string;
    newValue: string;
    affectedDepartments: Department[];
    suggestedAction: string;
    latestReviewedAt: string | null;
    impactType: ImpactType;
    project: { id: string; name: string; code: string };
    document: { id: string; title: string };
  }>;
  recentNotifications: NotificationItem[];
  pendingQueuePreview: Array<{
    id: string;
    field: string;
    oldValue: string;
    newValue: string;
    confidence: number;
    impactType: ImpactType;
    flaggedForManualReview: boolean;
    affectedDepartments: Department[];
    createdAt: string;
    project: { id: string; name: string; code: string };
    document: { id: string; title: string };
  }>;
}

export interface SettingsResponse {
  organisation: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    settings: Record<string, unknown>;
    createdAt: string;
  };
  members: Array<{
    id: string;
    fullName: string;
    email: string;
    role: Role;
    isActive: boolean;
    createdAt: string;
  }>;
  aiConfiguration: {
    provider: string;
    configured: boolean;
    model: string;
    endpointHost: string;
    timeoutMs: number;
  };
  uploadPolicy: {
    allowedFormats: string[];
    maxFileSizeMb: number;
  };
}
