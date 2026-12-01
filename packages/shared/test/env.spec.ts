import { describe, expect, it } from 'vitest';
import {
  createErrorEnvelope,
  encodeNpmPackagePath,
  isValidNpmPackageName,
  parseServerEnv,
} from '../src/index.js';

const VALID_TEST_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://semvercop:dev@localhost:5432/semvercop',
  DATABASE_DRIVER: 'postgres',
  UPSTASH_REDIS_REST_URL: 'http://localhost:8079',
  UPSTASH_REDIS_REST_TOKEN: 'local_dev_token',
  SEMVERCOP_CALLBACK_SECRET: '0123456789abcdef',
  APP_ENCRYPTION_KEY: 'a'.repeat(64),
  IP_HASH_SALT: 'random_salt_123',
};

describe('@semvercop/shared env & validation', () => {
  it('accepts valid server environment variables', () => {
    const parsed = parseServerEnv(VALID_TEST_ENV);
    expect(parsed.DATABASE_DRIVER).toBe('postgres');
    expect(parsed.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000');
  });

  it('rejects missing required secrets and invalid encryption key length', () => {
    expect(() => parseServerEnv({})).toThrow();
    expect(() =>
      parseServerEnv({ ...VALID_TEST_ENV, APP_ENCRYPTION_KEY: 'too-short' }),
    ).toThrow();
  });

  it('validates and encodes scoped and unscoped npm package names', () => {
    expect(isValidNpmPackageName('zod')).toBe(true);
    expect(isValidNpmPackageName('@tanstack/react-query')).toBe(true);
    expect(isValidNpmPackageName('../etc/passwd')).toBe(false);
    expect(isValidNpmPackageName('FooBar')).toBe(false);
    expect(encodeNpmPackagePath('@tanstack/react-query')).toBe('@tanstack/react-query');
  });

  it('creates standard error envelopes', () => {
    const env = createErrorEnvelope('RATE_LIMIT_EXCEEDED', 'Too many scans', 'req_1', {
      retryAfterSec: 60,
    });
    expect(env.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(env.error.details?.retryAfterSec).toBe(60);
  });
});
