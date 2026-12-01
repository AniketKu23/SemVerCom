import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

function getEncryptionKey(): Buffer {
  const secret =
    process.env.SECRETS_ENCRYPTION_KEY ??
    process.env.WORKER_CALLBACK_SECRET ??
    process.env.AUTH_SECRET ??
    'semvercop-dev-aes-key-must-be-changed-in-prod';
  return crypto.createHash('sha256').update(secret).digest();
}

/** Encrypt sensitive strings (OAuth tokens, webhook secrets) with AES-256-GCM. */
export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/** Decrypt AES-256-GCM ciphertext created by encryptSecret(). */
export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted secret payload');
  }
  const [ivHex, tagHex, dataHex] = parts as [string, string, string];
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(normalized)) {
    const octets = normalized.split('.').map(Number);
    const [a, b] = octets as [number, number];
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
    if (a === 169 && b === 254) return true; // link-local / cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    return false;
  }
  if (net.isIPv6(normalized)) {
    const lower = normalized.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA fc00::/7
    if (lower.startsWith('fe80')) return true; // link-local fe80::/10
    return false;
  }
  return true;
}

/** Validate webhook URL is HTTPS and does not resolve to loopback/private/metadata IPs. */
export async function assertSafeWebhookUrl(
  rawUrl: string,
  options?: { lookupFn?: (hostname: string) => Promise<string[]> },
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('SSRF_BLOCKED: Invalid webhook URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('SSRF_BLOCKED: Webhook URL must use https://');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error(`SSRF_BLOCKED: Disallowed webhook host "${host}"`);
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error(`SSRF_BLOCKED: Private or loopback IP "${host}" is forbidden`);
    }
    return parsed;
  }

  const lookup =
    options?.lookupFn ??
    (async (h: string) => {
      const records = await dns.lookup(h, { all: true });
      return records.map((r) => r.address);
    });

  let addresses: string[];
  try {
    addresses = await lookup(host);
  } catch {
    throw new Error(`SSRF_BLOCKED: Unable to resolve webhook host "${host}"`);
  }

  if (!addresses.length) {
    throw new Error(`SSRF_BLOCKED: No DNS records for webhook host "${host}"`);
  }

  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr)) {
      throw new Error(`SSRF_BLOCKED: Host "${host}" resolves to forbidden private IP "${addr}"`);
    }
  }

  return parsed;
}
