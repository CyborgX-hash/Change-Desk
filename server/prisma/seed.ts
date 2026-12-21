import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

const SAMPLE_DIR = path.resolve(__dirname, '../../sample-documents');
const UPLOAD_DIR = path.resolve(__dirname, '..', process.env.UPLOAD_DIR || './storage/uploads');

const DEMO_USERS: Array<{
  org: 'alpha' | 'beta';
  email: string;
  fullName: string;
  role: Role;
  passwordEnvKey: string;
  defaultDevPassword: string;
}> = [
  {
    org: 'alpha',
    email: 'designer@alpha.demo',
    fullName: 'Alpha Designer',
    role: Role.DESIGNER,
    passwordEnvKey: 'SEED_ALPHA_DESIGNER_PASSWORD',
    defaultDevPassword: 'AlphaDesign#2026'
  },
  {
    org: 'alpha',
    email: 'reviewer@alpha.demo',
    fullName: 'Alpha Reviewer',
    role: Role.REVIEWER,
    passwordEnvKey: 'SEED_ALPHA_REVIEWER_PASSWORD',
    defaultDevPassword: 'AlphaReview#2026'
  },
  {
    org: 'alpha',
    email: 'marketing@alpha.demo',
    fullName: 'Alpha Marketing',
    role: Role.MARKETING,
    passwordEnvKey: 'SEED_ALPHA_MARKETING_PASSWORD',
    defaultDevPassword: 'AlphaMarket#2026'
  },
  {
    org: 'alpha',
    email: 'sales@alpha.demo',
    fullName: 'Alpha Sales',
    role: Role.SALES,
    passwordEnvKey: 'SEED_ALPHA_SALES_PASSWORD',
    defaultDevPassword: 'AlphaSales#2026'
  },
  {
    org: 'beta',
    email: 'reviewer@beta.demo',
    fullName: 'Beta Reviewer',
    role: Role.REVIEWER,
    passwordEnvKey: 'SEED_BETA_REVIEWER_PASSWORD',
    defaultDevPassword: 'BetaReview#2026'
  }
];

function ensureStoredSample(filename: string, storageKey: string) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const sourcePath = path.join(SAMPLE_DIR, filename);
  const content = fs.readFileSync(sourcePath);
  const destPath = path.join(UPLOAD_DIR, storageKey);
  if (!fs.existsSync(destPath)) {
    fs.writeFileSync(destPath, content);
  }
  return {
    text: content.toString('utf8').trim(),
    size: content.byteLength,
    sha256: crypto.createHash('sha256').update(content).digest('hex')
  };
}

async function upsertUser(params: {
  organisationId: string;
  email: string;
  fullName: string;
  role: Role;
  passwordHash: string;
}) {
  return prisma.user.upsert({
    where: { email: params.email },
    update: {
      fullName: params.fullName,
      role: params.role,
      organisationId: params.organisationId,
      passwordHash: params.passwordHash,
      isActive: true
    },
    create: {
      organisationId: params.organisationId,
      email: params.email,
      fullName: params.fullName,
      role: params.role,
      passwordHash: params.passwordHash,
      isActive: true
    }
  });
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    const missing = DEMO_USERS.filter((u) => !process.env[u.passwordEnvKey]);
    if (missing.length > 0) {
      throw new Error(
        `Missing explicit password env vars in production: ${missing
          .map((u) => u.passwordEnvKey)
          .join(', ')}`
      );
    }
  }

  // 1. Organisations
  const alphaOrg = await prisma.organisation.upsert({
    where: { slug: 'org-alpha' },
    update: { name: 'Organisation Alpha' },
    create: {
      name: 'Organisation Alpha',
      slug: 'org-alpha',
      description: 'Residential & mixed-use real-estate development division (Alpha).',
      settings: {
        departments: ['MARKETING', 'SALES'],
        requireReviewComment: true,
        autoNotifyOnApproval: true
      }
    }
  });

  const betaOrg = await prisma.organisation.upsert({
    where: { slug: 'org-beta' },
    update: { name: 'Organisation Beta' },
    create: {
      name: 'Organisation Beta',
      slug: 'org-beta',
      description: 'Independent boutique real-estate development organisation (Beta).',
      settings: {
        departments: ['MARKETING', 'SALES'],
        requireReviewComment: true,
        autoNotifyOnApproval: true
      }
    }
  });

  // 2. Users with distinct password per role
  const createdUsers: Record<string, { id: string }> = {};
  for (const userDef of DEMO_USERS) {
    const plainPassword = process.env[userDef.passwordEnvKey] || userDef.defaultDevPassword;
    const passwordHash = await bcrypt.hash(plainPassword, 12);
    const orgId = userDef.org === 'alpha' ? alphaOrg.id : betaOrg.id;
    createdUsers[userDef.email] = await upsertUser({
      organisationId: orgId,
      email: userDef.email,
      fullName: userDef.fullName,
      role: userDef.role,
      passwordHash
    });
  }

  const alphaDesigner = createdUsers['designer@alpha.demo'];
  const betaReviewer = createdUsers['reviewer@beta.demo'];

  // 3. Organisation Alpha — Project Cedar Heights & Document Version 1
  const cedarProject = await prisma.project.upsert({
    where: {
      organisationId_code: {
        organisationId: alphaOrg.id,
        code: 'CEDAR-HEIGHTS'
      }
    },
    update: {
      name: 'Cedar Heights',
      description: 'Fictional residential tower development showcasing brief revision governance.',
      location: 'Westbrook District'
    },
    create: {
      organisationId: alphaOrg.id,
      name: 'Cedar Heights',
      code: 'CEDAR-HEIGHTS',
      description: 'Fictional residential tower development showcasing brief revision governance.',
      location: 'Westbrook District',
      createdById: alphaDesigner.id
    }
  });

  let cedarDoc = await prisma.document.findFirst({
    where: {
      organisationId: alphaOrg.id,
      projectId: cedarProject.id,
      title: 'Cedar Heights — Project Brief'
    }
  });

  if (!cedarDoc) {
    cedarDoc = await prisma.document.create({
      data: {
        organisationId: alphaOrg.id,
        projectId: cedarProject.id,
        title: 'Cedar Heights — Project Brief',
        description: 'Official architectural, amenities, and launch specification brief.',
        category: 'PROJECT_BRIEF',
        currentVersionNumber: 1
      }
    });
  }

  const cedarV1Exists = await prisma.documentVersion.findUnique({
    where: {
      documentId_versionNumber: {
        documentId: cedarDoc.id,
        versionNumber: 1
      }
    }
  });

  if (!cedarV1Exists) {
    const storageKey = 'seed-alpha-cedar-heights-v1.txt';
    const sample = ensureStoredSample('alpha-cedar-heights-v1.txt', storageKey);
    await prisma.documentVersion.create({
      data: {
        organisationId: alphaOrg.id,
        documentId: cedarDoc.id,
        projectId: cedarProject.id,
        versionNumber: 1,
        originalFilename: 'alpha-cedar-heights-v1.txt',
        storageKey,
        mimeType: 'text/plain',
        fileSizeBytes: sample.size,
        sha256Hash: sample.sha256,
        extractedText: sample.text,
        uploadedById: alphaDesigner.id
      }
    });
    if (cedarDoc.currentVersionNumber < 1) {
      await prisma.document.update({
        where: { id: cedarDoc.id },
        data: { currentVersionNumber: 1 }
      });
    }
  }

  // 4. Organisation Beta — Project Maple Court & Document Version 1
  const mapleProject = await prisma.project.upsert({
    where: {
      organisationId_code: {
        organisationId: betaOrg.id,
        code: 'MAPLE-COURT'
      }
    },
    update: {
      name: 'Maple Court',
      description: 'Fictional low-rise courtyard residence (isolated Organisation Beta project).',
      location: 'Eastgate Commons'
    },
    create: {
      organisationId: betaOrg.id,
      name: 'Maple Court',
      code: 'MAPLE-COURT',
      description: 'Fictional low-rise courtyard residence (isolated Organisation Beta project).',
      location: 'Eastgate Commons',
      createdById: betaReviewer.id
    }
  });

  let mapleDoc = await prisma.document.findFirst({
    where: {
      organisationId: betaOrg.id,
      projectId: mapleProject.id,
      title: 'Maple Court — Project Brief'
    }
  });

  if (!mapleDoc) {
    mapleDoc = await prisma.document.create({
      data: {
        organisationId: betaOrg.id,
        projectId: mapleProject.id,
        title: 'Maple Court — Project Brief',
        description: 'Official specification brief for Organisation Beta.',
        category: 'PROJECT_BRIEF',
        currentVersionNumber: 1
      }
    });
  }

  const mapleV1Exists = await prisma.documentVersion.findUnique({
    where: {
      documentId_versionNumber: {
        documentId: mapleDoc.id,
        versionNumber: 1
      }
    }
  });

  if (!mapleV1Exists) {
    const storageKey = 'seed-beta-maple-court-v1.txt';
    const sample = ensureStoredSample('beta-maple-court-v1.txt', storageKey);
    await prisma.documentVersion.create({
      data: {
        organisationId: betaOrg.id,
        documentId: mapleDoc.id,
        projectId: mapleProject.id,
        versionNumber: 1,
        originalFilename: 'beta-maple-court-v1.txt',
        storageKey,
        mimeType: 'text/plain',
        fileSizeBytes: sample.size,
        sha256Hash: sample.sha256,
        extractedText: sample.text,
        uploadedById: betaReviewer.id
      }
    });
  }

  console.log('Seed completed successfully with unique per-role passwords:');
  for (const userDef of DEMO_USERS) {
    console.log(`  [${userDef.org.toUpperCase()} · ${userDef.role}] ${userDef.email}`);
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
