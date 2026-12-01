import { describe, expect, it } from 'vitest';
import { runWorkerAnalysis } from '../src/index.js';

describe('@semvercop/npm-analyzer worker', () => {
  it('rejects invalid package names and identical version comparisons', async () => {
    await expect(
      runWorkerAnalysis({ pkgName: 'BAD_NAME', fromVersion: '1.0.0', toVersion: '1.0.1' }),
    ).rejects.toThrow(/INVALID_PACKAGE_NAME/);

    await expect(
      runWorkerAnalysis({ pkgName: 'zod', fromVersion: '4.6.7', toVersion: '4.6.7' }),
    ).rejects.toThrow(/SAME_VERSION_COMPARISON/);
  });
});
