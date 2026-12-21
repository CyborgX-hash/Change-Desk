import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  COOKIE_NAME: z.string().default('cd_session'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  UPLOAD_DIR: z.string().default('./storage/uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().positive().max(25).default(5),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  AI_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  GROK_API_KEY: z.string().optional().default(''),
  GROK_API_URL: z.string().url().default('https://api.x.ai/v1/responses'),
  GROK_MODEL: z.string().default('grok-4.3'),
  GROK_TIMEOUT_MS: z.coerce.number().int().positive().default(45000)
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

export const env = {
  ...raw,
  isProd: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  cookieSecure: raw.NODE_ENV === 'production' ? true : raw.COOKIE_SECURE,
  allowedOrigins: raw.CLIENT_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  uploadDirAbsolute: path.resolve(__dirname, '../..', raw.UPLOAD_DIR),
  maxFileSizeBytes: Math.floor(raw.MAX_FILE_SIZE_MB * 1024 * 1024),
  aiConfigured: raw.GROK_API_KEY.trim().length > 0
};
