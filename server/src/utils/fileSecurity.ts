import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import { env } from '../config/env';
import { Errors } from './errors';

const ALLOWED_EXTENSIONS = new Set(['.txt', '.pdf']);
const ALLOWED_MIME_HINTS = new Set([
  'text/plain',
  'application/pdf',
  'application/x-pdf',
  'application/octet-stream' // some browsers/OS send octet-stream; magic-byte check is authoritative
]);

export function ensureUploadDir(): string {
  fs.mkdirSync(env.uploadDirAbsolute, { recursive: true });
  return env.uploadDirAbsolute;
}

export function sanitizeDisplayFilename(originalName: string): string {
  const base = path.basename(originalName).replace(/[\x00-\x1f\x7f]/g, '').trim();
  const cleaned = base.replace(/[^a-zA-Z0-9._\- ()]/g, '_');
  return (cleaned || 'document').slice(0, 180);
}

export function resolveSafeStoragePath(storageKey: string): string {
  if (
    !storageKey ||
    storageKey.includes('..') ||
    storageKey.includes('/') ||
    storageKey.includes('\\') ||
    storageKey.includes('\0')
  ) {
    throw Errors.badRequest('Invalid file reference');
  }
  const root = ensureUploadDir();
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root + path.sep)) {
    throw Errors.badRequest('Invalid file path');
  }
  return resolved;
}

export function removeFileQuietly(filePath: string | undefined) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
}

export const uploadMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      try {
        cb(null, ensureUploadDir());
      } catch (err) {
        cb(err as Error, '');
      }
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    }
  }),
  limits: {
    fileSize: env.maxFileSizeBytes,
    files: 1
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        Errors.badRequest('Only .txt and text-based .pdf documents are allowed')
      );
    }
    const mime = (file.mimetype || '').toLowerCase();
    if (mime && !ALLOWED_MIME_HINTS.has(mime)) {
      return cb(
        Errors.badRequest('Unsupported MIME type. Only TXT and PDF files are accepted.')
      );
    }
    return cb(null, true);
  }
});

export interface ValidatedDocumentFile {
  extractedText: string;
  sha256Hash: string;
  detectedMimeType: 'text/plain' | 'application/pdf';
  fileSizeBytes: number;
}

/**
 * Pure validation helper useful for both runtime uploads and unit testing.
 */
export async function validateAndExtractBuffer(
  buffer: Buffer,
  extension: string
): Promise<ValidatedDocumentFile> {
  const ext = extension.toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw Errors.badRequest('Only .txt and text-based .pdf documents are allowed');
  }
  if (!buffer || buffer.byteLength === 0) {
    throw Errors.badRequest('Uploaded file is empty');
  }
  if (buffer.byteLength > env.maxFileSizeBytes) {
    throw Errors.badRequest(`File exceeds maximum size of ${env.MAX_FILE_SIZE_MB} MB`);
  }

  let extractedText = '';
  let detectedMimeType: 'text/plain' | 'application/pdf';

  if (ext === '.pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw Errors.badRequest(
        'Invalid PDF file: file signature does not match a valid PDF document.'
      );
    }
    try {
      const parsed = await pdfParse(buffer);
      extractedText = (parsed.text || '').replace(/\r\n/g, '\n').trim();
    } catch {
      throw Errors.badRequest(
        'Could not read text from the uploaded PDF. Ensure it is a valid, unencrypted, text-based PDF.'
      );
    }
    if (!extractedText) {
      throw Errors.badRequest(
        'PDF contains no extractable text (scanned/image-only PDFs are not supported).'
      );
    }
    detectedMimeType = 'application/pdf';
  } else {
    // Reject binary data disguised as .txt
    if (buffer.includes(0x00)) {
      throw Errors.badRequest(
        'Invalid TXT file: binary content detected.'
      );
    }
    extractedText = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
    if (!extractedText) {
      throw Errors.badRequest('Uploaded text document contains no readable content.');
    }
    detectedMimeType = 'text/plain';
  }

  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');
  return {
    extractedText,
    sha256Hash,
    detectedMimeType,
    fileSizeBytes: buffer.byteLength
  };
}

export async function validateAndExtractUploadedFile(
  filePath: string,
  originalFilename: string
): Promise<ValidatedDocumentFile> {
  const ext = path.extname(originalFilename || '').toLowerCase();
  const buffer = fs.readFileSync(filePath);
  return validateAndExtractBuffer(buffer, ext);
}
