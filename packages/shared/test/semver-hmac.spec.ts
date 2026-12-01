import { describe, expect, it } from 'vitest';
import {
  classifyBumpType,
  isZeroMajorVersion,
  resolveMaxSatisfyingVersion,
  signCallbackPayload,
  verifyCallbackSignature,
} from '../src/index.js';

describe('@semvercop/shared SemVer & HMAC utilities', () => {
  it('classifies SemVer transitions accurately', () => {
    expect(classifyBumpType('1.2.3', '1.2.4')).toBe('PATCH');
    expect(classifyBumpType('1.2.3', '1.3.0')).toBe('MINOR');
    expect(classifyBumpType('1.2.3', '2.0.0')).toBe('MAJOR');
    expect(classifyBumpType('2.0.0', '1.9.0')).toBe('DOWNGRADE');
    expect(classifyBumpType('1.0.0', '1.0.0')).toBe('SAME');
    expect(isZeroMajorVersion('0.14.2')).toBe(true);
    expect(isZeroMajorVersion('1.0.0')).toBe(false);
    expect(resolveMaxSatisfyingVersion(['1.0.0', '1.2.5', '2.0.0'], '^1.0.0')).toBe('1.2.5');
  });

  it('signs and verifies HMAC callbacks while rejecting tampering and expired timestamps', () => {
    const secret = 'test-hmac-secret-0123456789';
    const body = JSON.stringify({ jobId: 'job-1', status: 'COMPLETED' });
    const nowSec = 1_700_000_000;
    const headers = signCallbackPayload(body, secret, String(nowSec), 'nonce_abc123');

    expect(
      verifyCallbackSignature({
        rawBody: body,
        ...headers,
        secret,
        nowSec,
      }),
    ).toEqual({ valid: true });

    expect(
      verifyCallbackSignature({
        rawBody: '{"tampered":true}',
        ...headers,
        secret,
        nowSec,
      }),
    ).toEqual({ valid: false, reason: 'INVALID_SIGNATURE' });

    expect(
      verifyCallbackSignature({
        rawBody: body,
        ...headers,
        secret,
        nowSec: nowSec + 301,
      }),
    ).toEqual({ valid: false, reason: 'EXPIRED_TIMESTAMP' });
  });
});
