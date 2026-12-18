// Reads settings from server/.env on your computer, or from the Render
// dashboard in production, checks them once at startup, and exports `config`.
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

// Tests create their own settings, so they must never read your real .env.
if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
}

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().optional(),
  DB_NAME: z.string().default('portfolio'),
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters long').optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).optional(),
  ADMIN_EMAIL: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  CONTACT_TO_EMAIL: z.string().optional(),
  CONTACT_FROM_EMAIL: z.string().default('Portfolio Contact <onboarding@resend.dev>'),
  // Part 16: the AI chat
  ANTHROPIC_API_KEY: z.string().optional(),
  CHAT_MODEL: z.string().default('claude-opus-5-5'),
  CHAT_DAILY_LIMIT: z.coerce.number().int().min(1).max(100_000).default(100),
  // Part 15: GitHub stats. The username normally comes from the GitHub link in your profile.
  GITHUB_USERNAME: z.string().optional(),
  GITHUB_TOKEN: z.string().optional(),
  // Part 17: websites allowed to open the live visitor connection, separated by commas.
  ALLOWED_ORIGINS: z.string().optional(),
});

// A line like "MONGODB_URI=" with nothing after it counts as "not set".
const rawEnv = Object.fromEntries(
  Object.entries(process.env)
    .filter(([, value]) => typeof value === 'string' && value.trim() !== '')
    .map(([key, value]) => [key, value.trim()]),
);

const parsed = schema.safeParse(rawEnv);
if (!parsed.success) {
  console.error('\n[config] Some settings in server/.env are not valid:');
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

const env = parsed.data;
const isProd = env.NODE_ENV === 'production';

if (isProd) {
  const missing = ['MONGODB_URI', 'JWT_SECRET'].filter((key) => !env[key]);
  if (missing.length > 0) {
    console.error(`[config] These settings are required in production: ${missing.join(', ')}`);
    process.exit(1);
  }
}

if (!env.JWT_SECRET) {
  // Lets the project run before you reach Part 6. Logins reset on every restart.
  env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
  if (env.NODE_ENV === 'development') {
    console.warn('[config] JWT_SECRET is not set, so a temporary one is used. Run "npm run setup" or see guide Part 6.');
  }
}

export const config = Object.freeze({
  ...env,
  isProd,
  // How many proxies (Vercel, Render) sit in front of Express. Needed to see real visitor IPs.
  trustProxy: env.TRUST_PROXY ?? (isProd ? 1 : 0),
  cloudinaryEnabled: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET),
  emailEnabled: Boolean(env.RESEND_API_KEY && env.CONTACT_TO_EMAIL),
  chatEnabled: Boolean(env.ANTHROPIC_API_KEY),
  allowedOrigins: (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean),
});
