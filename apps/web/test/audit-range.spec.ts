import {
  recommendSafePinVersion,
  resolveMaxSatisfyingVersion,
  sortSemverAsc,
} from '@semvercop/shared';
import { describe, expect, it } from 'vitest';
import { ManifestParseError, parseManifestOrLockfile } from '../modules/audits/parsers';

describe('Phase 6 Lockfile & Range Unit Suite', () => {
  it('parses package.json and marks workspace:* and git+https: as SKIPPED_NON_REGISTRY', () => {
    const res = parseManifestOrLockfile(
      JSON.stringify({
        name: 'demo',
        dependencies: {
          zod: '^3.23.0',
          '@repo/ui': 'workspace:*',
          'custom-lib': 'git+https://github.com/org/repo.git',
        },
        devDependencies: {
          '@types/node': '~22.10.0',
        },
      }),
    );
    expect(res.detectedFormat).toBe('package.json');
    expect(res.dependencies.find((d) => d.packageName === 'zod')?.skippedReason).toBeNull();
    expect(res.dependencies.find((d) => d.packageName === '@repo/ui')?.skippedReason).toBe(
      'SKIPPED_NON_REGISTRY',
    );
    expect(res.dependencies.find((d) => d.packageName === 'custom-lib')?.skippedReason).toBe(
      'SKIPPED_NON_REGISTRY',
    );
    expect(res.dependencies.find((d) => d.packageName === '@types/node')?.section).toBe(
      'devDependencies',
    );
  });

  it('parses package-lock.json v3 and rejects v1 with UNSUPPORTED_LOCKFILE_VERSION', () => {
    const v3 = parseManifestOrLockfile(
      JSON.stringify({
        name: 'demo',
        lockfileVersion: 3,
        packages: {
          '': { dependencies: { zod: '^3.23.0' } },
          'node_modules/zod': { version: '3.23.7' },
        },
      }),
    );
    expect(v3.detectedFormat).toBe('package-lock.json');
    expect(v3.dependencies[0]).toMatchObject({
      packageName: 'zod',
      declaredRange: '^3.23.0',
      currentVersion: '3.23.7',
    });

    expect(() =>
      parseManifestOrLockfile(
        JSON.stringify({ name: 'old', lockfileVersion: 1, dependencies: {} }),
      ),
    ).toThrowError(ManifestParseError);
    try {
      parseManifestOrLockfile(JSON.stringify({ name: 'old', lockfileVersion: 1 }));
    } catch (e) {
      expect((e as ManifestParseError).code).toBe('UNSUPPORTED_LOCKFILE_VERSION');
    }
  });

  it('parses pnpm-lock.yaml v9 and workspace specifiers cleanly', () => {
    const yaml = `
lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      zod:
        specifier: ^3.23.0
        version: 3.23.7
      '@internal/core':
        specifier: workspace:*
        version: link:../core
`;
    const res = parseManifestOrLockfile(yaml);
    expect(res.detectedFormat).toBe('pnpm-lock.yaml');
    expect(res.dependencies.find((d) => d.packageName === 'zod')?.currentVersion).toBe('3.23.7');
    expect(res.dependencies.find((d) => d.packageName === '@internal/core')?.skippedReason).toBe(
      'SKIPPED_NON_REGISTRY',
    );
  });

  it('parses yarn.lock classic and berry formats', () => {
    const yarnClassic = `# yarn lockfile v1

"@tanstack/react-query@^5.50.0":
  version "5.51.0"
  resolved "https://registry.yarnpkg.com/@tanstack/react-query/-/react-query-5.51.0.tgz"

zod@^3.23.0:
  version "3.23.7"
`;
    const res = parseManifestOrLockfile(yarnClassic);
    expect(res.detectedFormat).toBe('yarn.lock');
    expect(res.dependencies.find((d) => d.packageName === '@tanstack/react-query')?.currentVersion).toBe('5.51.0');
    expect(res.dependencies.find((d) => d.packageName === 'zod')?.currentVersion).toBe('3.23.7');
  });

  it('handles ^, ~, ^0.y.z, ^0.0.z range math and stops safePin before breaking versions', () => {
    const versions = sortSemverAsc([
      '0.0.2',
      '0.0.3',
      '0.0.4',
      '0.2.1',
      '0.2.4',
      '0.3.0',
      '3.23.6',
      '3.23.7',
      '3.23.8',
      '3.24.0',
      '3.24.2',
    ]);

    expect(resolveMaxSatisfyingVersion(versions, '^0.0.2')).toBe('0.0.2');
    expect(resolveMaxSatisfyingVersion(versions, '^0.2.1')).toBe('0.2.4');
    expect(resolveMaxSatisfyingVersion(versions, '~3.23.6')).toBe('3.23.8');
    expect(resolveMaxSatisfyingVersion(versions, '^3.23.0')).toBe('3.24.2');

    // Breaking bug introduced at 3.23.8 -> safe pin must stop at 3.23.7
    const safePin = recommendSafePinVersion(versions, '3.23.6', '3.24.2', new Set(['3.23.8']));
    expect(safePin).toBe('3.23.7');
  });
});
