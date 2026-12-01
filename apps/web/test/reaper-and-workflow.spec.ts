import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createScanJob, getScanJobById } from '@semvercop/db';
import { backdateScanJobForTest, createInMemoryTestDb } from '@semvercop/db/testing';
import { describe, expect, it } from 'vitest';
import { InMemoryQueueCoordinator } from '../lib/queue-coordinator';
import { runStaleJobReaper } from '../modules/scans/service';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKFLOW_PATH = path.resolve(__dirname, '../../../.github/workflows/analyze-package.yml');

describe('Stale job reaper & workflow YAML security', () => {
  it('reaps stale jobs past 10 minutes, releases Redis locks, and dead-letters after 3 attempts', async () => {
    const { db, close } = await createInMemoryTestDb();

    const coordinator = new InMemoryQueueCoordinator();
    const dedupKey = 'scan:lock:stale-pkg:1.0.0:1.0.1';
    const job = await createScanJob(db, {
      packageName: 'stale-pkg',
      fromVersion: '1.0.0',
      toVersion: '1.0.1',
      jobType: 'SINGLE_PAIR',
      dedupKey,
      callbackNonce: 'nonce_stale_00000000000000000001',
    });

    await coordinator.acquireScanLock(dedupKey, job.id, 600);
    await coordinator.acquireRunnerSlot(12);

    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
    await backdateScanJobForTest(db, job.id, fifteenMinAgo, 2);

    const reaped = await runStaleJobReaper(db, coordinator, 10 * 60 * 1000);
    expect(reaped).toHaveLength(1);
    expect(reaped[0]?.nextStatus).toBe('DEAD_LETTER');

    const updated = await getScanJobById(db, job.id);
    expect(updated?.status).toBe('DEAD_LETTER');
    expect(updated?.errorCode).toBe('STALE_JOB_TIMEOUT');

    const reacquired = await coordinator.acquireScanLock(dedupKey, 'new-job', 600);
    expect(reacquired.acquired).toBe(true);
    expect(await coordinator.getActiveRunnerCount()).toBe(0);
    await close();
  });

  it('forbids ${{ inputs.* }} or ${{ github.event.inputs.* }} interpolation inside run: shell blocks', () => {
    const yml = fs.readFileSync(WORKFLOW_PATH, 'utf8');
    const runLines = yml.split('\n').filter((line) => line.trimStart().startsWith('run:'));
    expect(runLines.length).toBeGreaterThan(0);
    for (const line of runLines) {
      expect(line).not.toMatch(/\$\{\{\s*(?:github\.event\.)?inputs\./);
    }
    expect(yml).toContain('PKG_NAME: ${{ inputs.pkg_name }}');
    expect(yml).toContain('SEMVERCOP_CALLBACK_SECRET: ${{ secrets.SEMVERCOP_CALLBACK_SECRET }}');
  });
});
