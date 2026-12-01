import { CreateAuditRequestSchema, createErrorEnvelope } from '@semvercop/shared';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getQueueCoordinator } from '@/lib/queue-coordinator';
import { hashClientIp } from '../../../modules/scans/service';
import { ManifestParseError, type ManifestFormat } from '../../../modules/audits/parsers';
import { MAX_AUDIT_BODY_BYTES, runLockfileAudit } from '../../../modules/audits/service';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = `req_${crypto.randomUUID().slice(0, 8)}`;

  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader && Number(contentLengthHeader) > MAX_AUDIT_BODY_BYTES) {
    return NextResponse.json(
      createErrorEnvelope('PAYLOAD_TOO_LARGE', 'Audit input exceeds 2 MB cap.', requestId),
      { status: 413 },
    );
  }

  let rawText = '';
  try {
    rawText = await req.text();
  } catch {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Unable to read request body.', requestId),
      { status: 400 },
    );
  }

  if (Buffer.byteLength(rawText, 'utf8') > MAX_AUDIT_BODY_BYTES) {
    return NextResponse.json(
      createErrorEnvelope('PAYLOAD_TOO_LARGE', 'Audit input exceeds 2 MB cap.', requestId),
      { status: 413 },
    );
  }

  let bodyJson: unknown;
  try {
    bodyJson = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      createErrorEnvelope('VALIDATION_ERROR', 'Request body must be valid JSON.', requestId),
      { status: 400 },
    );
  }

  const parsedBody = CreateAuditRequestSchema.safeParse(bodyJson);
  if (!parsedBody.success) {
    return NextResponse.json(
      createErrorEnvelope(
        'VALIDATION_ERROR',
        'Invalid audit payload. Provide non-empty "content".',
        requestId,
      ),
      { status: 400 },
    );
  }

  if (Buffer.byteLength(parsedBody.data.content, 'utf8') > MAX_AUDIT_BODY_BYTES) {
    return NextResponse.json(
      createErrorEnvelope('PAYLOAD_TOO_LARGE', 'Manifest content exceeds 2 MB cap.', requestId),
      { status: 413 },
    );
  }

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '127.0.0.1';
  const ipHash = hashClientIp(ip);
  const coordinator = getQueueCoordinator();
  const rl = await coordinator.checkScanRateLimit(`audit:${ipHash}`, 15, 3600);
  if (!rl.allowed) {
    return NextResponse.json(
      createErrorEnvelope(
        'RATE_LIMIT_EXCEEDED',
        'Audit rate limit exceeded (15 audits per hour per IP).',
        requestId,
      ),
      {
        status: 429,
        headers: {
          'X-RateLimit-Limit': String(rl.limit),
          'X-RateLimit-Remaining': String(rl.remaining),
          'Retry-After': '3600',
        },
      },
    );
  }

  try {
    const report = await runLockfileAudit({
      content: parsedBody.data.content,
      format: (parsedBody.data.format ?? 'auto') as ManifestFormat,
    });
    return NextResponse.json(
      {
        ...report,
        auditUrl: `/audit/${report.id}`,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof ManifestParseError) {
      return NextResponse.json(
        createErrorEnvelope('VALIDATION_ERROR', `${err.code}: ${err.message}`, requestId),
        { status: 400 },
      );
    }
    if (err instanceof Error && err.message.startsWith('DEPENDENCY_CAP_EXCEEDED:')) {
      const cap = err.message.split(':')[1] ?? '100';
      return NextResponse.json(
        createErrorEnvelope(
          'VALIDATION_ERROR',
          `Anonymous audits are capped at ${cap} dependencies. Sign in to audit larger manifests.`,
          requestId,
        ),
        { status: 400 },
      );
    }
    return NextResponse.json(
      createErrorEnvelope('INTERNAL_ERROR', 'Unexpected error running audit.', requestId),
      { status: 500 },
    );
  }
}
