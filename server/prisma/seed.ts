import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'ChangeDesk!2026';
const SAMPLE_DIR = path.resolve(__dirname, '../../sample-documents');
const UPLOAD_DIR = path.resolve(__dirname, '..', process.env.UPLOAD_DIR || './storage/uploads');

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
  if (process.env.NODE_ENV === 'production' && !process.env.SEED_DEMO_PASSWORD) {
    throw new Error('SEED_DEMO_PASSWORD must be explicitly set when seeding in production.');
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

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

  // 2. Users — Organisation Alpha
  const alphaDesigner = await upsertUser({
    organisationId: alphaOrg.id,
    email: 'designer@alpha.demo',
    fullName: 'Alpha Designer',
    role: Role.DESIGNER,
    passwordHash
  });
  await upsertUser({
    organisationId: alphaOrg.id,
    email: 'reviewer@alpha.demo',
    fullName: 'Alpha Reviewer',
    role: Role.REVIEWER,
    passwordHash
  });
  await upsertUser({
    organisationId: alphaOrg.id,
    email: 'marketing@alpha.demo',
    fullName: 'Alpha Marketing',
    role: Role.MARKETING,
    passwordHash
  });
  await upsertUser({
    organisationId: alphaOrg.id,
    email: 'sales@alpha.demo',
    fullName: 'Alpha Sales',
    role: Role.SALES,
    passwordHash
  });

  // 3. Users — Organisation Beta
  const betaReviewer = await upsertUser({
    organisationId: betaOrg.id,
    email: 'reviewer@beta.demo',
    fullName: 'Beta Reviewer',
    role: Role.REVIEWER,
    passwordHash
  });

  // 4. Organisation Alpha — Project Cedar Heights & Document Version 1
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

  // 5. Organisation Beta — Project Maple Court & Document Version 1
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

  console.log('Seed completed successfully:');
  console.log('  Organisation Alpha -> Cedar Heights (v1 seeded)');
  console.log('    Users: designer@alpha.demo, reviewer@alpha.demo, marketing@alpha.demo, sales@alpha.demo');
  console.log('  Organisation Beta  -> Maple Court (v1 seeded)');
  console.log('    Users: reviewer@beta.demo');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
