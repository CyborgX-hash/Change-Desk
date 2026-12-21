import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { env } from '../../config/env';
import { Errors } from '../../utils/errors';

export interface StoredObjectRef {
  storageKey: string;
  byteLength: number;
}

export interface SignedDownloadPayload {
  orgId: string;
  docId: string;
  verId: string;
  userId: string;
  storageKey: string;
  filename: string;
  mimeType: string;
  exp: number;
}

function assertSafeKeySegment(value: string, label: string) {
  if (
    !value ||
    value.includes('..') ||
    value.includes('/') ||
    value.includes('\\') ||
    value.includes('\0')
  ) {
    throw Errors.badRequest(`Invalid ${label}`);
  }
}

export function resolvePrivateObjectPath(organisationId: string, storageKey: string): string {
  assertSafeKeySegment(organisationId, 'organisation reference');
  assertSafeKeySegment(storageKey, 'storage key');
  const root = path.resolve(env.privateStorageDir);
  const orgDir = path.resolve(root, organisationId);
  if (!orgDir.startsWith(root + path.sep)) {
    throw Errors.badRequest('Invalid storage directory');
  }
  const fullPath = path.resolve(orgDir, storageKey);
  if (!fullPath.startsWith(orgDir + path.sep)) {
    throw Errors.badRequest('Invalid object path');
  }
  return fullPath;
}

function resolveLegacyUploadPath(storageKey: string): string {
  assertSafeKeySegment(storageKey, 'storage key');
  const root = path.resolve(env.uploadDirAbsolute);
  const fullPath = path.resolve(root, storageKey);
  if (!fullPath.startsWith(root + path.sep)) {
    throw Errors.badRequest('Invalid legacy file path');
  }
  return fullPath;
}

/**
 * Persists a validated file buffer into private tenant-partitioned object storage.
 * Uses `local-private` (0600 permissions outside web root) or `s3` when configured.
 */
export async function putPrivateObject(params: {
  organisationId: string;
  storageKey: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<StoredObjectRef> {
  if (env.STORAGE_DRIVER === 's3') {
    await putS3Object(params);
    return { storageKey: params.storageKey, byteLength: params.buffer.byteLength };
  }

  const destPath = resolvePrivateObjectPath(params.organisationId, params.storageKey);
  fs.mkdirSync(path.dirname(destPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(destPath, params.buffer, { mode: 0o600 });
  return { storageKey: params.storageKey, byteLength: params.buffer.byteLength };
}

export async function getPrivateObjectPathOrStreamUrl(params: {
  organisationId: string;
  storageKey: string;
}): Promise<{ kind: 'local'; filePath: string } | { kind: 'redirect'; url: string }> {
  if (env.STORAGE_DRIVER === 's3') {
    return {
      kind: 'redirect',
      url: createS3PresignedGetUrl(params.organisationId, params.storageKey)
    };
  }

  const privatePath = resolvePrivateObjectPath(params.organisationId, params.storageKey);
  if (fs.existsSync(privatePath)) {
    return { kind: 'local', filePath: privatePath };
  }

  // Backward-compatible fallback for seeded baseline files
  const legacyPath = resolveLegacyUploadPath(params.storageKey);
  if (fs.existsSync(legacyPath)) {
    return { kind: 'local', filePath: legacyPath };
  }

  throw Errors.notFound('Stored document object is unavailable');
}

export async function deletePrivateObjectQuietly(params: {
  organisationId: string;
  storageKey: string;
}): Promise<void> {
  if (env.STORAGE_DRIVER === 's3') {
    return;
  }
  try {
    const privatePath = resolvePrivateObjectPath(params.organisationId, params.storageKey);
    if (fs.existsSync(privatePath)) {
      fs.unlinkSync(privatePath);
    }
  } catch {
    // Best-effort cleanup
  }
}

export function createSignedDownloadToken(
  payload: Omit<SignedDownloadPayload, 'exp'>
): { token: string; expiresAt: string } {
  const exp = Math.floor(Date.now() / 1000) + env.SIGNED_URL_TTL_SECONDS;
  const fullPayload: SignedDownloadPayload = { ...payload, exp };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.signedUrlSecret)
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp * 1000).toISOString()
  };
}

export function verifySignedDownloadToken(token: string): SignedDownloadPayload {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw Errors.unauthorized('Invalid signed download token');
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', env.signedUrlSecret)
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw Errors.unauthorized('Invalid or tampered download signature');
  }

  let parsed: SignedDownloadPayload;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedDownloadPayload;
  } catch {
    throw Errors.unauthorized('Malformed download token');
  }

  if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
    throw Errors.unauthorized('Signed download URL has expired. Request a fresh link.');
  }

  return parsed;
}

// --- Minimal AWS Signature V4 S3-compatible helpers (no extra SDK dependency) ---

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function getSigningKey(secret: string, dateStamp: string, region: string, service: string): Buffer {
  const kDate = hmacSha256(`AWS4${secret}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

async function putS3Object(params: {
  organisationId: string;
  storageKey: string;
  buffer: Buffer;
  mimeType: string;
}) {
  if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
    throw Errors.serviceUnavailable(
      'STORAGE_NOT_CONFIGURED',
      'S3 private object storage credentials are missing'
    );
  }
  const objectKey = `${params.organisationId}/${params.storageKey}`;
  const baseEndpoint =
    env.S3_ENDPOINT || `https://${env.S3_BUCKET}.s3.${env.S3_REGION}.amazonaws.com`;
  const targetUrl = new URL(
    env.S3_ENDPOINT ? `/${env.S3_BUCKET}/${objectKey}` : `/${objectKey}`,
    baseEndpoint
  );
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.buffer);

  const headers: Record<string, string> = {
    host: targetUrl.host,
    'content-type': params.mimeType,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate
  };
  const signedHeaders = Object.keys(headers).sort().join(';');
  const canonicalHeaders = Object.keys(headers)
    .sort()
    .map((k) => `${k}:${headers[k]}\n`)
    .join('');
  const canonicalRequest = [
    'PUT',
    targetUrl.pathname,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash
  ].join('\n');

  const scope = `${dateStamp}/${env.S3_REGION}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = getSigningKey(env.S3_SECRET_ACCESS_KEY, dateStamp, env.S3_REGION, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const authHeader = `AWS4-HMAC-SHA256 Credential=${env.S3_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(targetUrl.toString(), {
    method: 'PUT',
    headers: {
      ...headers,
      Authorization: authHeader
    },
    body: new Uint8Array(params.buffer)
  });

  if (!res.ok) {
    throw Errors.badGateway('OBJECT_STORAGE_ERROR', `Failed to store object (HTTP ${res.status})`);
  }
}

function createS3PresignedGetUrl(organisationId: string, storageKey: string): string {
  const objectKey = `${organisationId}/${storageKey}`;
  const baseEndpoint =
    env.S3_ENDPOINT || `https://${env.S3_BUCKET}.s3.${env.S3_REGION}.amazonaws.com`;
  const targetUrl = new URL(
    env.S3_ENDPOINT ? `/${env.S3_BUCKET}/${objectKey}` : `/${objectKey}`,
    baseEndpoint
  );
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${env.S3_REGION}/s3/aws4_request`;

  targetUrl.searchParams.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256');
  targetUrl.searchParams.set('X-Amz-Credential', `${env.S3_ACCESS_KEY_ID}/${scope}`);
  targetUrl.searchParams.set('X-Amz-Date', amzDate);
  targetUrl.searchParams.set('X-Amz-Expires', String(env.SIGNED_URL_TTL_SECONDS));
  targetUrl.searchParams.set('X-Amz-SignedHeaders', 'host');

  const canonicalQuery = Array.from(targetUrl.searchParams.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const canonicalRequest = [
    'GET',
    targetUrl.pathname,
    canonicalQuery,
    `host:${targetUrl.host}\n`,
    'host',
    'UNSIGNED-PAYLOAD'
  ].join('\n');

  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = getSigningKey(env.S3_SECRET_ACCESS_KEY, dateStamp, env.S3_REGION, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  targetUrl.searchParams.set('X-Amz-Signature', signature);
  return targetUrl.toString();
}
