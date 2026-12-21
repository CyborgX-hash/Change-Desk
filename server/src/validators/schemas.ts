import { z } from 'zod';

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid identifier format')
});

export const projectIdParamSchema = z.object({
  projectId: z.string().uuid('Invalid project ID')
});

export const documentIdParamSchema = z.object({
  documentId: z.string().uuid('Invalid document ID')
});

export const versionParamsSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
  versionId: z.string().uuid('Invalid version ID')
});

export const comparisonIdParamSchema = z.object({
  comparisonId: z.string().uuid('Invalid comparison ID')
});

export const changeIdParamSchema = z.object({
  changeId: z.string().uuid('Invalid change ID')
});

export const notificationIdParamSchema = z.object({
  notificationId: z.string().uuid('Invalid notification ID')
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(255),
  password: z.string().min(1, 'Password is required').max(200)
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(255),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(200),
  role: z.enum(['DESIGNER', 'REVIEWER', 'MARKETING', 'SALES']),
  organisationSlug: z.string().trim().min(2, 'Please select an organisation').max(80)
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(120),
  code: z
    .string()
    .trim()
    .min(2, 'Project code must be at least 2 characters')
    .max(40)
    .regex(/^[A-Za-z0-9-]+$/, 'Project code may only contain letters, numbers, and hyphens')
    .transform((v) => v.toUpperCase()),
  description: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(200).optional()
});

export const createDocumentSchema = z.object({
  title: z.string().trim().min(2, 'Document title must be at least 2 characters').max(160),
  description: z.string().trim().max(1000).optional(),
  category: z.enum(['PROJECT_BRIEF', 'SPECIFICATION', 'MARKETING_BRIEF', 'AMENITIES_SHEET']).default('PROJECT_BRIEF')
});

export const compareDocumentsSchema = z.object({
  fromVersionId: z.string().uuid().optional(),
  toVersionId: z.string().uuid().optional()
});

export const reviewChangeSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  comment: z
    .string()
    .trim()
    .min(3, 'Please provide a review comment (at least 3 characters)')
    .max(1000)
});
