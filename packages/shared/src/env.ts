import { z } from 'zod';

export const ServerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_DRIVER: z.enum(['neon', 'postgres']).default('postgres'),
  UPSTASH_REDIS_REST_URL: z.string().url('UPSTASH_REDIS_REST_URL must be a valid URL'),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1, 'UPSTASH_REDIS_REST_TOKEN is required'),
  SEMVERCOP_CALLBACK_SECRET: z.string().min(16, 'SEMVERCOP_CALLBACK_SECRET must be at least 16 chars'),
  APP_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'APP_ENCRYPTION_KEY must be a 64-char hex string (32 bytes)'),
  IP_HASH_SALT: z.string().min(8, 'IP_HASH_SALT must be at least 8 chars'),
  CRON_SECRET: z.string().min(8).optional(),
  BETTER_AUTH_SECRET: z.string().min(16).optional(),
  BETTER_AUTH_URL: z.string().url().optional(),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  GITHUB_ACTIONS_REPO_OWNER: z.string().optional(),
  GITHUB_ACTIONS_REPO_NAME: z.string().optional(),
  GITHUB_ACTIONS_TOKEN: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  ADMIN_GITHUB_IDS: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

/** Parse and validate server environment variables with strict Zod diagnostics. */
export function parseServerEnv(raw: Record<string, string | undefined> = process.env): ServerEnv {
  return ServerEnvSchema.parse(raw);
}
