import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://change_desk_app:change_desk_app_local_pw@localhost:5432/change_desk_test?schema=public';
process.env.JWT_SECRET = 'test-secret-for-automated-suite-min-32-chars!!';
process.env.UPLOAD_DIR = './storage/test-uploads-sec';

const ADMIN_TEST_DB_URL =
  process.env.TEST_ADMIN_DATABASE_URL ||
  'postgresql://sakshamsontakke@localhost:5432/change_desk_test?schema=public';
const adminPrisma = new PrismaClient({ datasources: { db: { url: ADMIN_TEST_DB_URL } } });

import { createApp } from '../../src/app';
import { prisma, withTenantDb } from '../../src/config/prisma';

const TEST_PASSWORD = 'DbSecTest!2026';
const SAMPLE_DIR = path.resolve(__dirname, '../../../sample-documents');
const app = createApp();

let alphaOrgId = '';
let betaOrgId = '';
let alphaDesignerId = '';
let alphaProjectId = '';
let alphaDocumentId = '';
let alphaVersion1Id = '';

beforeAll(async () => {
  await adminPrisma.$executeRawUnsafe(
    'TRUNCATE TABLE audit_logs, notifications, review_decisions, change_evidence, changes, comparison_runs, document_versions, documents, projects, users, organisations CASCADE'
  );
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

  const alpha = await adminPrisma.organisation.create({
    data: { name: 'Organisation Alpha', slug: 'org-alpha-sec' }
  });
  const beta = await adminPrisma.organisation.create({
    data: { name: 'Organisation Beta', slug: 'org-beta-sec' }
  });
  alphaOrgId = alpha.id;
  betaOrgId = beta.id;

  const alphaDesigner = await adminPrisma.user.create({
    data: {
      organisationId: alpha.id,
      email: 'designer@alphasec.test',
      fullName: 'Alpha Sec Designer',
      role: Role.DESIGNER,
      passwordHash
    }
  });
  alphaDesignerId = alphaDesigner.id;

  const betaReviewer = await adminPrisma.user.create({
    data: {
      organisationId: beta.id,
      email: 'reviewer@betasec.test',
      fullName: 'Beta Sec Reviewer',
      role: Role.REVIEWER,
      passwordHash
    }
  });

  const alphaProj = await adminPrisma.project.create({
    data: {
      organisationId: alpha.id,
      name: 'Cedar Heights',
      code: 'CEDAR-SEC-1',
      createdById: alphaDesigner.id
    }
  });
  alphaProjectId = alphaProj.id;

  await adminPrisma.project.create({
    data: {
      organisationId: alpha.id,
      name: 'Harbor View',
      code: 'HARBOR-SEC-2',
      createdById: alphaDesigner.id
    }
  });

  await adminPrisma.project.create({
    data: {
      organisationId: beta.id,
      name: 'Maple Court',
      code: 'MAPLE-SEC-1',
      createdById: betaReviewer.id
    }
  });

  const alphaDoc = await adminPrisma.document.create({
    data: {
      organisationId: alpha.id,
      projectId: alphaProj.id,
      title: 'Cedar Brief',
      category: 'PROJECT_BRIEF'
    }
  });
  alphaDocumentId = alphaDoc.id;
});

afterAll(async () => {
  await adminPrisma.$executeRawUnsafe(
    'TRUNCATE TABLE audit_logs, notifications, review_decisions, change_evidence, changes, comparison_runs, document_versions, documents, projects, users, organisations CASCADE'
  );
  await adminPrisma.$disconnect();
  await prisma.$disconnect();
  const testUploadDir = path.resolve(__dirname, '../../storage/test-uploads-sec');
  const testPrivateDir = path.resolve(__dirname, '../../storage/private-objects');
  if (fs.existsSync(testUploadDir)) fs.rmSync(testUploadDir, { recursive: true, force: true });
  if (fs.existsSync(testPrivateDir)) fs.rmSync(testPrivateDir, { recursive: true, force: true });
});

describe('PostgreSQL RLS, Least-Privilege Role & Composite Foreign Key Enforcement', () => {
  it('denies all tenant reads and writes when app.current_organisation_id is missing', async () => {
    const projects = await prisma.project.findMany();
    const users = await prisma.user.findMany();
    const docs = await prisma.document.findMany();
    expect(projects).toHaveLength(0);
    expect(users).toHaveLength(0);
    expect(docs).toHaveLength(0);

    await expect(
      prisma.project.create({
        data: {
          organisationId: alphaOrgId,
          name: 'Unscoped Write',
          code: 'UNSCOPED-1',
          createdById: alphaDesignerId
        }
      })
    ).rejects.toThrow(/row-level security/i);
  });

  it('enforces RLS isolation inside withTenantDb even without WHERE organisationId', async () => {
    const betaProjects = await withTenantDb(betaOrgId, (tx) => tx.project.findMany());
    expect(betaProjects).toHaveLength(1);
    expect(betaProjects[0].organisationId).toBe(betaOrgId);

    const crossLookup = await withTenantDb(betaOrgId, (tx) =>
      tx.project.findUnique({ where: { id: alphaProjectId } })
    );
    expect(crossLookup).toBeNull();
  });

  it('prevents cross-tenant relationships at the DB level via composite foreign keys', async () => {
    await expect(
      withTenantDb(betaOrgId, (tx) =>
        tx.document.create({
          data: {
            organisationId: betaOrgId,
            projectId: alphaProjectId,
            title: 'Cross-Tenant FK Attack',
            category: 'PROJECT_BRIEF'
          }
        })
      )
    ).rejects.toThrow(/row-level security|foreign key|violates/i);
  });
});

describe('Private Object Storage, Signed URLs, Cursor Pagination & Audit Logs', () => {
  it('issues short-lived signed download URLs, blocks tampered tokens, and paginates projects', async () => {
    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/auth/login')
      .send({ email: 'designer@alphasec.test', password: TEST_PASSWORD });
    expect(loginRes.status).toBe(200);

    // Upload version 1 into private storage
    const v1Res = await agent
      .post(`/api/documents/${alphaDocumentId}/versions`)
      .attach('file', path.join(SAMPLE_DIR, 'alpha-cedar-heights-v1.txt'));
    expect(v1Res.status).toBe(201);
    alphaVersion1Id = v1Res.body.version.id;

    // Issue short-lived signed URL
    const urlRes = await agent.get(
      `/api/documents/${alphaDocumentId}/versions/${alphaVersion1Id}/download-url`
    );
    expect(urlRes.status).toBe(200);
    expect(urlRes.body.downloadUrl).toContain('/api/documents/download?token=');
    expect(urlRes.body.expiresAt).toBeTruthy();

    // Download via signed URL
    const dlRes = await request(app).get(urlRes.body.downloadUrl);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['cache-control']).toContain('no-store');
    expect(dlRes.headers['x-content-type-options']).toBe('nosniff');

    // Tampered token rejected
    const badDl = await request(app).get(`${urlRes.body.downloadUrl}tampered`);
    expect(badDl.status).toBe(401);

    // Cursor pagination on projects (limit=1 across 2 Alpha projects)
    const page1 = await agent.get('/api/projects?limit=1');
    expect(page1.status).toBe(200);
    expect(page1.body.projects).toHaveLength(1);
    expect(page1.body.hasMore).toBe(true);
    expect(page1.body.nextCursor).toBeTruthy();

    const page2 = await agent.get(`/api/projects?limit=1&cursor=${page1.body.nextCursor}`);
    expect(page2.status).toBe(200);
    expect(page2.body.projects).toHaveLength(1);
    expect(page2.body.projects[0].id).not.toBe(page1.body.projects[0].id);
    expect(page2.body.hasMore).toBe(false);

    // Audit logs recorded cleanly without sensitive content
    const logs = await withTenantDb(alphaOrgId, (tx) => tx.auditLog.findMany());
    expect(logs.some((l) => l.action === 'AUTH_LOGIN' && l.outcome === 'SUCCESS')).toBe(true);
    expect(logs.some((l) => l.action === 'DOCUMENT_VERSION_UPLOADED')).toBe(true);
    expect(logs.some((l) => l.action === 'DOCUMENT_SIGNED_URL_ISSUED')).toBe(true);
    expect(JSON.stringify(logs)).not.toContain(TEST_PASSWORD);
  });
});
