import crypto from 'node:crypto';

export interface SignedPayloadHeaders {
  signature: string;
  timestamp: string;
  nonce: string;
}

/** Generate HMAC-SHA256 signature over `${timestamp}.${nonce}.${rawBody}`. */
export function signCallbackPayload(
  rawBody: string,
  secret: string,
  timestamp = Math.floor(Date.now() / 1000).toString(),
  nonce = crypto.randomBytes(16).toString('hex'),
): SignedPayloadHeaders {
  const message = `${timestamp}.${nonce}.${rawBody}`;
  const signature = crypto.createHmac('sha256', secret).update(message).digest('hex');
  return { signature, timestamp, nonce };
}

/** Verify HMAC-SHA256 callback signature and replay timestamp window (<= maxSkewSec). */
export function verifyCallbackSignature(params: {
  rawBody: string;
  signature: string;
  timestamp: string;
  nonce: string;
  secret: string;
  nowSec?: number;
  maxSkewSec?: number;
}): { valid: boolean; reason?: 'INVALID_TIMESTAMP' | 'EXPIRED_TIMESTAMP' | 'INVALID_SIGNATURE' } {
  const {
    rawBody,
    signature,
    timestamp,
    nonce,
    secret,
    nowSec = Math.floor(Date.now() / 1000),
    maxSkewSec = 300,
  } = params;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || tsNum <= 0 || !nonce) {
    return { valid: false, reason: 'INVALID_TIMESTAMP' };
  }
  if (Math.abs(nowSec - tsNum) > maxSkewSec) {
    return { valid: false, reason: 'EXPIRED_TIMESTAMP' };
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${nonce}.${rawBody}`)
    .digest('hex');

  const actualBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }
  return { valid: true };
}
