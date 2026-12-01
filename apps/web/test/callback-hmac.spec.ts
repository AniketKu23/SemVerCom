import zlib from 'node:zlib';
import {
  astSnapshots,
  createScanJob,
  diffFindings,
  versionPairDiffs,
} from '@semvercop/db';
import { createInMemoryTestDb } from '@semvercop/db/testing';
import { signCallbackPayload, type WorkerCallbackPayload } from '@semvercop/shared';
import { describe, expect, it } from 'vitest';
import { InMemoryQueueCoordinator } from '../lib/queue-coordinator';
import { handleWorkerCallback } from '../modules/scans/service';

describe('Worker callback HMAC verification & idempotency', () => {
  it('rejects tampered signatures and expired timestamps, and persists valid callbacks idempotently', async () => {
    const { db, close } = await createInMemoryTestDb();

    const coordinator = new InMemoryQueueCoordinator();
    const secret = 'super-secret-callback-key-012345';
    const job = await createScanJob(db, {
      packageName: 'demo-lib',
      fromVersion: '1.0.0',
      toVersion: '1.0.1',
      jobType: 'SINGLE_PAIR',
      dedupKey: 'scan:lock:demo-lib:1.0.0:1.0.1',
      callbackNonce: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
    });

    const payload: WorkerCallbackPayload = {
      jobId: job.id,
      status: 'COMPLETED',
      durationMs: 120,
      compilerVersion: '5.9.3',
      pkgName: 'demo-lib',
      fromVersion: '1.0.0',
      toVersion: '1.0.1',
      bumpType: 'PATCH',
      hasTypeBreak: true,
      hasManifestBreak: false,
      hasRuntimeShift: false,
      semverViolation: true,
      counts: { breaking: 1, runtimeShift: 0, info: 0, unverified: 0 },
      fromManifest: { exportsMap: {}, enginesNode: null, peerDependencies: {}, typesField: 'index.d.ts' },
      toManifest: { exportsMap: {}, enginesNode: null, peerDependencies: {}, typesField: 'index.d.ts' },
      fromSurfaces: [
        {
          entrypoint: '.',
          dtsPath: 'index.d.ts',
          resolutionSource: 'legacy_types',
          symbolCount: 1,
          externalImports: [],
          surfaceHash: 'a'.repeat(64),
          uncompressedBytes: 40,
          compressedBytes: 30,
          compressedSurfaceBase64: zlib.gzipSync('{"entrypoint":"."}').toString('base64'),
        },
      ],
      toSurfaces: [
        {
          entrypoint: '.',
          dtsPath: 'index.d.ts',
          resolutionSource: 'legacy_types',
          symbolCount: 0,
          externalImports: [],
          surfaceHash: 'b'.repeat(64),
          uncompressedBytes: 20,
          compressedBytes: 18,
          compressedSurfaceBase64: zlib.gzipSync('{"entrypoint":".","empty":true}').toString('base64'),
        },
      ],
      findings: [
        {
          entrypoint: '.',
          symbolName: 'parse',
          symbolKind: 'function',
          ruleCode: 'REMOVED_EXPORT',
          category: 'TYPE_BREAK',
          severity: 'HIGH',
          confidence: 'HIGH',
          requiredBump: 'MAJOR',
          explanation: 'Exported symbol "parse" was removed.',
        },
      ],
    };

    const rawBody = JSON.stringify(payload);
    const nowSec = 1_700_000_000;
    const signed = signCallbackPayload(rawBody, secret, String(nowSec), job.callbackNonce);

    // 1. Tampered body -> 401
    const tampered = await handleWorkerCallback({
      db,
      coordinator,
      rawBody: rawBody.replace('demo-lib', 'evil-lib'),
      ...signed,
      secret,
      payload,
      nowSec,
    });
    expect(tampered).toEqual({ ok: false, status: 401, reason: 'INVALID_SIGNATURE' });

    // 2. Expired timestamp (> 300s) -> 401
    const expired = await handleWorkerCallback({
      db,
      coordinator,
      rawBody,
      ...signed,
      secret,
      payload,
      nowSec: nowSec + 305,
    });
    expect(expired).toEqual({ ok: false, status: 401, reason: 'EXPIRED_TIMESTAMP' });

    // 3. Valid callback -> persisted atomically
    const valid = await handleWorkerCallback({
      db,
      coordinator,
      rawBody,
      ...signed,
      secret,
      payload,
      nowSec,
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.deduplicated).toBe(false);
      expect(valid.diffId).toBeTruthy();
    }

    // 4. Duplicate callback replay -> idempotent no-op with 0 duplicate findings
    const replay = await handleWorkerCallback({
      db,
      coordinator,
      rawBody,
      ...signed,
      secret,
      payload,
      nowSec,
    });
    expect(replay).toEqual({ ok: true, deduplicated: true, diffId: null });

    expect(await db.select().from(astSnapshots)).toHaveLength(2);
    expect(await db.select().from(versionPairDiffs)).toHaveLength(1);
    expect(await db.select().from(diffFindings)).toHaveLength(1);
    await close();
  });
});
