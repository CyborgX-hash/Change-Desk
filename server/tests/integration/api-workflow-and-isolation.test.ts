import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';

// Ensure test environment and least-privilege test database BEFORE importing app
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://change_desk_app:change_desk_app_local_pw@localhost:5432/change_desk_test?schema=public';
process.env.JWT_SECRET = 'test-secret-for-automated-suite-min-32-chars!!';
process.env.UPLOAD_DIR = './storage/test-uploads';

const ADMIN_TEST_DB_URL =
  process.env.TEST_ADMIN_DATABASE_URL ||
  'postgresql://sakshamsontakke@localhost:5432/change_desk_test?schema=public';
const adminPrisma = new PrismaClient({ datasources: { db: { url: ADMIN_TEST_DB_URL } } });

import { createApp } from '../../src/app';
import { prisma } from '../../src/config/prisma';
import { resetAIProvider, setAIProvider } from '../../src/services/ai/comparison.service';
import { AIProvider } from '../../src/services/ai/types';
import { AppError } from '../../src/utils/errors';

const TEST_PASSWORD = 'TestPassword!2026';
const SAMPLE_DIR = path.resolve(__dirname, '../../../sample-documents');
const app = createApp();

let alphaOrgId = '';
let betaOrgId = '';
let alphaProjectId = '';
let alphaDocumentId = '';
let alphaVersion1Id = '';
let alphaVersion2Id = '';
let alphaComparisonId = '';
let betaProjectId = '';

const facadeChangeIdBox = { id: '' };
const clubhouseChangeIdBox = { id: '' };
const salesDateChangeIdBox = { id: '' };
let marketingNotificationId = '';

function loginAgent(email: string) {
  const agent = request.agent(app);
  return agent.post('/api/auth/login').send({ email, password: TEST_PASSWORD }).then((res) => {
    expect(res.status).toBe(200);
    return { agent, body: res.body };
  });
}

async function resetTestDatabase(client: PrismaClient) {
  await client.$executeRawUnsafe(
    'TRUNCATE TABLE audit_logs, notifications, review_decisions, change_evidence, changes, comparison_runs, document_versions, documents, projects, users, organisations CASCADE'
  );
}

beforeAll(async () => {
  await resetTestDatabase(adminPrisma);
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

  const alpha = await adminPrisma.organisation.create({
    data: { name: 'Organisation Alpha', slug: 'org-alpha' }
  });
  const beta = await adminPrisma.organisation.create({
    data: { name: 'Organisation Beta', slug: 'org-beta' }
  });
  alphaOrgId = alpha.id;
  betaOrgId = beta.id;

  const alphaDesigner = await adminPrisma.user.create({
    data: {
      organisationId: alpha.id,
      email: 'designer@alpha.test',
      fullName: 'Alpha Designer',
      role: Role.DESIGNER,
      passwordHash
    }
  });
  await adminPrisma.user.create({
    data: {
      organisationId: alpha.id,
      email: 'reviewer@alpha.test',
      fullName: 'Alpha Reviewer',
      role: Role.REVIEWER,
      passwordHash
    }
  });
  await adminPrisma.user.create({
    data: {
      organisationId: alpha.id,
      email: 'marketing@alpha.test',
      fullName: 'Alpha Marketing',
      role: Role.MARKETING,
      passwordHash
    }
  });
  await adminPrisma.user.create({
    data: {
      organisationId: alpha.id,
      email: 'sales@alpha.test',
      fullName: 'Alpha Sales',
      role: Role.SALES,
      passwordHash
    }
  });
  const betaReviewer = await adminPrisma.user.create({
    data: {
      organisationId: beta.id,
      email: 'reviewer@beta.test',
      fullName: 'Beta Reviewer',
      role: Role.REVIEWER,
      passwordHash
    }
  });

  const alphaProj = await adminPrisma.project.create({
    data: {
      organisationId: alpha.id,
      name: 'Cedar Heights',
      code: 'CEDAR-HEIGHTS',
      createdById: alphaDesigner.id
    }
  });
  alphaProjectId = alphaProj.id;

  const alphaDoc = await adminPrisma.document.create({
    data: {
      organisationId: alpha.id,
      projectId: alphaProj.id,
      title: 'Cedar Heights — Project Brief',
      category: 'PROJECT_BRIEF'
    }
  });
  alphaDocumentId = alphaDoc.id;

  const betaProj = await adminPrisma.project.create({
    data: {
      organisationId: beta.id,
      name: 'Maple Court',
      code: 'MAPLE-COURT',
      createdById: betaReviewer.id
    }
  });
  betaProjectId = betaProj.id;
});

afterAll(async () => {
  resetAIProvider();
  await resetTestDatabase(adminPrisma);
  await adminPrisma.$disconnect();
  await prisma.$disconnect();
  const testUploadDir = path.resolve(__dirname, '../../storage/test-uploads');
  const testPrivateDir = path.resolve(__dirname, '../../storage/private-objects');
  if (fs.existsSync(testUploadDir)) {
    fs.rmSync(testUploadDir, { recursive: true, force: true });
  }
  if (fs.existsSync(testPrivateDir)) {
    fs.rmSync(testPrivateDir, { recursive: true, force: true });
  }
});

describe('Authentication & unauthenticated access', () => {
  it('blocks unauthenticated access to protected endpoints with 401', async () => {
    const endpoints = [
      '/api/auth/me',
      '/api/dashboard/summary',
      '/api/projects',
      '/api/changes/pending',
      '/api/changes/approved',
      '/api/notifications',
      '/api/settings'
    ];
    for (const ep of endpoints) {
      const res = await request(app).get(ep);
      expect(res.status).toBe(401);
    }
  });

  it('rejects wrong password and issues HttpOnly cookie on success', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .send({ email: 'designer@alpha.test', password: 'WrongPassword' });
    expect(bad.status).toBe(401);

    const good = await request(app)
      .post('/api/auth/login')
      .send({ email: 'designer@alpha.test', password: TEST_PASSWORD });
    expect(good.status).toBe(200);
    const setCookie = good.headers['set-cookie']?.join(';') || '';
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(good.body.user.organisation.id).toBe(alphaOrgId);
  });

  it('registers a new user for a chosen role and organisation and rejects duplicate email', async () => {
    const regAgent = request.agent(app);
    const regRes = await regAgent.post('/api/auth/register').send({
      fullName: 'New Alpha Reviewer',
      email: 'new-reviewer@alpha.test',
      password: 'SecurePassword!2026',
      role: 'REVIEWER',
      organisationSlug: 'org-alpha'
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('REVIEWER');
    expect(regRes.body.user.organisation.id).toBe(alphaOrgId);
    expect(regRes.headers['set-cookie']?.join(';') || '').toMatch(/HttpOnly/i);

    const meRes = await regAgent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('new-reviewer@alpha.test');

    const dupRes = await request(app).post('/api/auth/register').send({
      fullName: 'Duplicate',
      email: 'new-reviewer@alpha.test',
      password: 'SecurePassword!2026',
      role: 'DESIGNER',
      organisationSlug: 'org-alpha'
    });
    expect(dupRes.status).toBe(409);
  });
});

describe('End-to-end document versioning, AI comparison, RBAC, review & notifications', () => {
  it('uploads Version 1 and Version 2 cleanly, preserves v1, and rejects bad files', async () => {
    const { agent: designer } = await loginAgent('designer@alpha.test');

    // Disallowed extension
    const badExt = await designer
      .post(`/api/documents/${alphaDocumentId}/versions`)
      .attach('file', Buffer.from('echo test'), 'malicious.sh');
    expect(badExt.status).toBe(400);

    // Spoofed PDF
    const badPdf = await designer
      .post(`/api/documents/${alphaDocumentId}/versions`)
      .attach('file', Buffer.from('fake pdf body'), {
        filename: 'spoof.pdf',
        contentType: 'application/pdf'
      });
    expect(badPdf.status).toBe(400);

    // Empty TXT
    const emptyTxt = await designer
      .post(`/api/documents/${alphaDocumentId}/versions`)
      .attach('file', Buffer.from('   \n  '), 'empty.txt');
    expect(emptyTxt.status).toBe(400);

    // Upload real Cedar Heights v1 & v2
    const v1Res = await designer
      .post(`/api/documents/${alphaDocumentId}/versions`)
      .attach('file', path.join(SAMPLE_DIR, 'alpha-cedar-heights-v1.txt'));
    expect(v1Res.status).toBe(201);
    expect(v1Res.body.version.versionNumber).toBe(1);
    alphaVersion1Id = v1Res.body.version.id;

    const v2Res = await designer
      .post(`/api/documents/${alphaDocumentId}/versions`)
      .attach('file', path.join(SAMPLE_DIR, 'alpha-cedar-heights-v2.txt'));
    expect(v2Res.status).toBe(201);
    expect(v2Res.body.version.versionNumber).toBe(2);
    alphaVersion2Id = v2Res.body.version.id;

    // Verify version list omits heavy extractedText, while single-version endpoint returns it
    const docRes = await designer.get(`/api/documents/${alphaDocumentId}`);
    expect(docRes.status).toBe(200);
    expect(docRes.body.document.versions).toHaveLength(2);
    const v1Summary = docRes.body.document.versions.find(
      (v: { id: string }) => v.id === alphaVersion1Id
    );
    expect(v1Summary.extractedText).toBeUndefined();

    const v1Detail = await designer.get(
      `/api/documents/${alphaDocumentId}/versions/${alphaVersion1Id}`
    );
    expect(v1Detail.status).toBe(200);
    expect(v1Detail.body.version.extractedText).toContain('limestone');
    expect(v1Detail.body.version.extractedText).toContain('1,200 sqm');

    const dlRes = await designer.get(
      `/api/documents/${alphaDocumentId}/versions/${alphaVersion1Id}/download`
    );
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['x-content-type-options']).toBe('nosniff');
  });

  it('handles AI failures safely without losing uploaded documents', async () => {
    const failingProvider: AIProvider = {
      name: 'grok',
      model: 'grok-4.3',
      async compareDocuments() {
        throw new AppError(429, 'AI_RATE_LIMITED', 'Simulated provider rate limit');
      }
    };
    setAIProvider(failingProvider);

    const { agent: designer } = await loginAgent('designer@alpha.test');
    const failRes = await designer
      .post(`/api/documents/${alphaDocumentId}/compare`)
      .send({ fromVersionId: alphaVersion1Id, toVersionId: alphaVersion2Id });
    expect(failRes.status).toBe(429);

    // Document versions still exist and FAILED run is logged
    const docRes = await designer.get(`/api/documents/${alphaDocumentId}`);
    expect(docRes.body.document.versions).toHaveLength(2);
    expect(docRes.body.document.comparisonRuns[0].status).toBe('FAILED');
    expect(docRes.body.document.comparisonRuns[0].errorCode).toBe('AI_RATE_LIMITED');
  });

  it('runs AI comparison, grounds evidence, and deduplicates on retry', async () => {
    const deterministicProvider: AIProvider = {
      name: 'grok',
      model: 'grok-4.3',
      async compareDocuments() {
        return {
          provider: 'grok',
          model: 'grok-4.3',
          promptTokens: 320,
          completionTokens: 210,
          payload: {
            changes: [
              {
                field: 'Entrance facade',
                oldValue: 'Limestone',
                newValue: 'Terracotta',
                oldEvidence: 'Entrance facade: limestone.',
                newEvidence: 'Entrance facade: terracotta.',
                affectedDepartments: ['Marketing'],
                suggestedAction: 'Update brochures and visual renders.',
                confidence: 0.98,
                impactType: 'inferred'
              },
              {
                field: 'Clubhouse area',
                oldValue: '1,200 sqm',
                newValue: '1,350 sqm',
                oldEvidence: 'Clubhouse area: 1,200 sqm.',
                newEvidence: 'Clubhouse area: 1,350 sqm.',
                affectedDepartments: ['Marketing', 'Sales'],
                suggestedAction: 'Update amenities sheet and sales pitch deck.',
                confidence: 0.97,
                impactType: 'inferred'
              },
              {
                field: 'Sales gallery opening',
                oldValue: '15 March 2027',
                newValue: '22 March 2027',
                oldEvidence: 'Sales gallery opening: 15 March 2027.',
                newEvidence: 'Sales gallery opening: 22 March 2027.',
                affectedDepartments: ['Sales'],
                suggestedAction: 'Notify registered leads and reschedule launch.',
                confidence: 0.99,
                impactType: 'inferred'
              }
            ],
            unchangedItems: ['Apartment mix: 2 and 3 BHK']
          }
        };
      }
    };
    setAIProvider(deterministicProvider);

    const { agent: designer } = await loginAgent('designer@alpha.test');
    const first = await designer
      .post(`/api/documents/${alphaDocumentId}/compare`)
      .send({ fromVersionId: alphaVersion1Id, toVersionId: alphaVersion2Id });
    expect(first.status).toBe(201);
    expect(first.body.changes).toHaveLength(3);
    expect(first.body.skippedDuplicates).toBe(0);
    alphaComparisonId = first.body.comparison.id;

    for (const ch of first.body.changes) {
      expect(ch.evidenceVerified).toBe(true);
      expect(ch.status).toBe('PENDING_REVIEW');
      if (ch.field === 'Entrance facade') facadeChangeIdBox.id = ch.id;
      if (ch.field === 'Clubhouse area') clubhouseChangeIdBox.id = ch.id;
      if (ch.field === 'Sales gallery opening') salesDateChangeIdBox.id = ch.id;
    }

    // Retry must NOT duplicate change records
    const retry = await designer
      .post(`/api/documents/${alphaDocumentId}/compare`)
      .send({ fromVersionId: alphaVersion1Id, toVersionId: alphaVersion2Id });
    expect(retry.status).toBe(201);
    expect(retry.body.skippedDuplicates).toBe(3);

    const pending = await designer.get('/api/changes/pending');
    expect(pending.body.changes).toHaveLength(3);
  });

  it('enforces RBAC across all roles on the backend (Designer, Reviewer, Marketing, Sales)', async () => {
    const { agent: designer } = await loginAgent('designer@alpha.test');
    const { agent: reviewer } = await loginAgent('reviewer@alpha.test');
    const { agent: marketing } = await loginAgent('marketing@alpha.test');
    const { agent: sales } = await loginAgent('sales@alpha.test');

    // Designer cannot approve or reject
    const dApprove = await designer
      .post(`/api/changes/${facadeChangeIdBox.id}/review`)
      .send({ decision: 'APPROVED', comment: 'Trying self-approval' });
    expect(dApprove.status).toBe(403);

    // Reviewer cannot create projects, create docs, upload versions, delete versions, or trigger AI compare
    expect(
      (
        await reviewer.post('/api/projects').send({
          name: 'Reviewer Proj',
          code: 'REV-PROJ'
        })
      ).status
    ).toBe(403);
    expect(
      (
        await reviewer.post(`/api/projects/${alphaProjectId}/documents`).send({
          title: 'Reviewer Doc',
          category: 'PROJECT_BRIEF'
        })
      ).status
    ).toBe(403);
    expect(
      (
        await reviewer
          .post(`/api/documents/${alphaDocumentId}/versions`)
          .attach('file', path.join(SAMPLE_DIR, 'alpha-cedar-heights-v1.txt'))
      ).status
    ).toBe(403);
    expect(
      (
        await reviewer.delete(
          `/api/documents/${alphaDocumentId}/versions/${alphaVersion1Id}`
        )
      ).status
    ).toBe(403);
    expect(
      (
        await reviewer
          .post(`/api/documents/${alphaDocumentId}/compare`)
          .send({ fromVersionId: alphaVersion1Id, toVersionId: alphaVersion2Id })
      ).status
    ).toBe(403);

    // Marketing & Sales cannot approve, upload, create projects, or view pending/rejected/comparisons
    for (const deptAgent of [marketing, sales]) {
      expect(
        (
          await deptAgent
            .post(`/api/changes/${facadeChangeIdBox.id}/review`)
            .send({ decision: 'APPROVED', comment: 'Trying approval' })
        ).status
      ).toBe(403);
      expect((await deptAgent.get('/api/changes/pending')).status).toBe(403);
      expect((await deptAgent.get('/api/changes/rejected')).status).toBe(403);
      expect((await deptAgent.get('/api/changes/decisions')).status).toBe(403);
      expect((await deptAgent.get(`/api/comparisons/${alphaComparisonId}`)).status).toBe(403);
      expect(
        (await deptAgent.get(`/api/documents/${alphaDocumentId}/comparisons`)).status
      ).toBe(403);
      expect(
        (
          await deptAgent
            .post(`/api/documents/${alphaDocumentId}/versions`)
            .attach('file', path.join(SAMPLE_DIR, 'alpha-cedar-heights-v1.txt'))
        ).status
      ).toBe(403);
    }

    // Unapproved changes are NOT visible in Marketing or Sales approved feeds
    const mFeed = await marketing.get('/api/changes/approved');
    expect(mFeed.status).toBe(200);
    expect(mFeed.body.changes).toHaveLength(0);

    const sFeed = await sales.get('/api/changes/approved');
    expect(sFeed.status).toBe(200);
    expect(sFeed.body.changes).toHaveLength(0);
  });

  it('approves/rejects changes transactionally and sends scoped notifications', async () => {
    const { agent: reviewer } = await loginAgent('reviewer@alpha.test');
    const { agent: marketing } = await loginAgent('marketing@alpha.test');
    const { agent: sales } = await loginAgent('sales@alpha.test');

    // Approve Entrance facade (Marketing only)
    const app1 = await reviewer
      .post(`/api/changes/${facadeChangeIdBox.id}/review`)
      .send({ decision: 'APPROVED', comment: 'Confirmed terracotta update with architect.' });
    expect(app1.status).toBe(200);
    expect(app1.body.notificationsCreated).toBe(1);

    // Approve Clubhouse area (Marketing + Sales)
    const app2 = await reviewer
      .post(`/api/changes/${clubhouseChangeIdBox.id}/review`)
      .send({ decision: 'APPROVED', comment: 'Area expansion approved by director.' });
    expect(app2.status).toBe(200);
    expect(app2.body.notificationsCreated).toBe(2);

    // Reject Sales gallery opening (NO notification should be sent)
    const rej1 = await reviewer
      .post(`/api/changes/${salesDateChangeIdBox.id}/review`)
      .send({ decision: 'REJECTED', comment: 'Date pending final municipal permit.' });
    expect(rej1.status).toBe(200);
    expect(rej1.body.notificationsCreated).toBe(0);

    // Double review must be rejected (409)
    const doubleReview = await reviewer
      .post(`/api/changes/${facadeChangeIdBox.id}/review`)
      .send({ decision: 'REJECTED', comment: 'Late reversal attempt' });
    expect(doubleReview.status).toBe(409);

    // Marketing feed shows Facade + Clubhouse (NOT rejected Sales gallery date)
    const mFeed = await marketing.get('/api/changes/approved');
    expect(mFeed.body.changes).toHaveLength(2);

    // Sales feed shows Clubhouse ONLY (Facade is Marketing-only, Sales date rejected)
    const sFeed = await sales.get('/api/changes/approved');
    expect(sFeed.body.changes).toHaveLength(1);
    expect(sFeed.body.changes[0].field).toBe('Clubhouse area');

    // Notifications match exact department scopes
    const mNotifs = await marketing.get('/api/notifications');
    expect(mNotifs.body.unreadCount).toBe(2);
    marketingNotificationId = mNotifs.body.notifications[0].id;

    const sNotifs = await sales.get('/api/notifications');
    expect(sNotifs.body.unreadCount).toBe(1);

    // Mark notification as read
    const readRes = await marketing.patch(`/api/notifications/${marketingNotificationId}/read`);
    expect(readRes.status).toBe(200);
    const mCount = await marketing.get('/api/notifications/unread-count');
    expect(mCount.body.unreadCount).toBe(1);

    // Decision history preserves all 3 decisions
    const history = await reviewer.get('/api/changes/decisions');
    expect(history.body.decisions).toHaveLength(3);
  });
});

describe('Strict multi-tenant isolation (Organisation Beta vs Organisation Alpha)', () => {
  it('prevents Beta Reviewer from viewing or acting on ANY Alpha resource', async () => {
    const { agent: beta } = await loginAgent('reviewer@beta.test');

    // Lists only return Beta data
    const projects = await beta.get('/api/projects');
    expect(projects.status).toBe(200);
    expect(projects.body.projects).toHaveLength(1);
    expect(projects.body.projects[0].id).toBe(betaProjectId);

    const approved = await beta.get('/api/changes/approved');
    expect(approved.body.changes).toHaveLength(0);

    const pending = await beta.get('/api/changes/pending');
    expect(pending.body.changes).toHaveLength(0);

    const notifs = await beta.get('/api/notifications');
    expect(notifs.body.notifications).toHaveLength(0);

    // Direct ID access to Alpha resources returns 404 (no existence leak)
    expect((await beta.get(`/api/projects/${alphaProjectId}`)).status).toBe(404);
    expect((await beta.get(`/api/documents/${alphaDocumentId}`)).status).toBe(404);
    expect(
      (await beta.get(`/api/documents/${alphaDocumentId}/versions/${alphaVersion1Id}`)).status
    ).toBe(404);
    expect(
      (
        await beta.get(
          `/api/documents/${alphaDocumentId}/versions/${alphaVersion1Id}/download`
        )
      ).status
    ).toBe(404);
    expect((await beta.get(`/api/comparisons/${alphaComparisonId}`)).status).toBe(404);
    expect((await beta.get(`/api/changes/${facadeChangeIdBox.id}`)).status).toBe(404);
    expect(
      (
        await beta
          .post(`/api/changes/${facadeChangeIdBox.id}/review`)
          .send({ decision: 'REJECTED', comment: 'Cross-tenant attack attempt' })
      ).status
    ).toBe(404);
    expect(
      (await beta.patch(`/api/notifications/${marketingNotificationId}/read`)).status
    ).toBe(404);
  });

  it('ignores client-supplied organisationId spoofing on write requests', async () => {
    const { agent: alphaDesigner } = await loginAgent('designer@alpha.test');
    const res = await alphaDesigner.post('/api/projects').send({
      name: 'Spoof Attempt Project',
      code: 'SPOOF-CHECK',
      organisationId: betaOrgId
    });
    expect(res.status).toBe(201);
    expect(res.body.project.organisationId).toBe(alphaOrgId);
    expect(res.body.project.organisationId).not.toBe(betaOrgId);
  });
});
