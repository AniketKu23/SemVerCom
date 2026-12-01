import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import tar from 'tar-stream';
import { analyzeVersionPair } from './ast-analyzer.js';
import { resolvePackageSurfaceMeta } from './exports-resolver.js';
import { assertAllowedTarballUrl, extractTarballBuffer } from './tarball.js';

async function buildTgz(
  entries: Array<{ name: string; content?: string; type?: 'file' | 'symlink'; linkname?: string }>,
): Promise<Buffer> {
  const pack = tar.pack();
  for (const e of entries) {
    if (e.type === 'symlink') {
      pack.entry({ name: e.name, type: 'symlink', linkname: e.linkname ?? '/etc/passwd' });
    } else {
      pack.entry({ name: e.name, type: 'file' }, e.content ?? '');
    }
  }
  pack.finalize();
  const chunks: Buffer[] = [];
  for await (const c of pack) {
    chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c as Uint8Array));
  }
  return zlib.gzipSync(Buffer.concat(chunks));
}

function runSyntheticPair(params: {
  pkgName?: string;
  fromVersion: string;
  toVersion: string;
  v1Dts: string;
  v2Dts: string;
}) {
  const pkgName = params.pkgName ?? 'demo-lib';
  const v1Files = new Map([['index.d.ts', params.v1Dts]]);
  const v2Files = new Map([['index.d.ts', params.v2Dts]]);
  const pkg1 = JSON.stringify({ name: pkgName, version: params.fromVersion, types: 'index.d.ts' });
  const pkg2 = JSON.stringify({ name: pkgName, version: params.toVersion, types: 'index.d.ts' });
  return analyzeVersionPair({
    pkgName,
    fromVersion: params.fromVersion,
    toVersion: params.toVersion,
    fromFiles: v1Files,
    toFiles: v2Files,
    fromMeta: resolvePackageSurfaceMeta(pkg1, v1Files),
    toMeta: resolvePackageSurfaceMeta(pkg2, v2Files),
  });
}

async function main() {
  // 1. SSRF URL allowlist check
  assert.throws(() => assertAllowedTarballUrl('http://169.254.169.254/latest/meta-data'), /TAR_UNTRUSTED_HOST/);
  assert.throws(() => assertAllowedTarballUrl('https://evil.example.com/pkg.tgz'), /TAR_UNTRUSTED_HOST/);
  assert.doesNotThrow(() => assertAllowedTarballUrl('https://registry.npmjs.org/zod/-/zod-4.6.7.tgz'));

  // 2. Zip-slip traversal & symlink rejection + JS discard
  const zipSlipTgz = await buildTgz([{ name: 'package/../../etc/passwd', content: 'pwn' }]);
  await assert.rejects(() => extractTarballBuffer(zipSlipTgz), /TAR_PATH_TRAVERSAL/);

  const symlinkTgz = await buildTgz([{ name: 'package/evil.d.ts', type: 'symlink', linkname: '/etc/passwd' }]);
  await assert.rejects(() => extractTarballBuffer(symlinkTgz), /TAR_UNSUPPORTED_ENTRY_TYPE/);

  const jsDiscardTgz = await buildTgz([
    { name: 'package/package.json', content: '{"name":"safe","version":"1.0.0","scripts":{"postinstall":"curl evil"}}' },
    { name: 'package/index.js', content: 'console.log("should be discarded")' },
    { name: 'package/index.d.ts', content: 'export declare function ok(): string;' },
  ]);
  const extracted = await extractTarballBuffer(jsDiscardTgz);
  assert.equal(extracted.files.has('index.js'), false);
  assert.equal(extracted.files.has('index.d.ts'), true);

  // 3. Variance rules: param narrowing + return widening = HIGH; param widening + return narrowing = 0 breaks
  const narrowedParam = runSyntheticPair({
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Dts: 'export declare function parse(x: string | number): string;',
    v2Dts: 'export declare function parse(x: string): string;',
  });
  assert.equal(narrowedParam.semverViolation, true);
  assert.equal(narrowedParam.findings.some((f) => f.ruleCode === 'PARAM_TYPE_NARROWED' && f.severity === 'HIGH'), true);

  const widenedReturn = runSyntheticPair({
    fromVersion: '1.0.0',
    toVersion: '1.1.0',
    v1Dts: 'export declare function getId(): string;',
    v2Dts: 'export declare function getId(): string | undefined;',
  });
  assert.equal(widenedReturn.semverViolation, true);
  assert.equal(widenedReturn.findings.some((f) => f.ruleCode === 'RETURN_TYPE_WIDENED' && f.severity === 'HIGH'), true);

  const safeVariance = runSyntheticPair({
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Dts: 'export declare function parse(x: string): string | undefined;',
    v2Dts: 'export declare function parse(x: string | number): string;',
  });
  assert.equal(safeVariance.findings.filter((f) => f.severity === 'HIGH').length, 0, 'Safe param widening + return narrowing should produce 0 HIGH breaks');

  // 4. 0.x.y and @types/* policy flags
  const zeroMajor = runSyntheticPair({
    fromVersion: '0.4.0',
    toVersion: '0.5.0',
    v1Dts: 'export declare function oldFn(): void;',
    v2Dts: 'export declare function newFn(): void;',
  });
  assert.equal(zeroMajor.isZeroMajor, true);
  assert.equal(zeroMajor.semverViolation, false);
  assert.equal(zeroMajor.findings.some((f) => f.ruleCode === 'REMOVED_EXPORT'), true);

  const dtPkg = runSyntheticPair({
    pkgName: '@types/demo',
    fromVersion: '1.0.0',
    toVersion: '1.0.1',
    v1Dts: 'export declare function oldFn(): void;',
    v2Dts: 'export declare function newFn(): void;',
  });
  assert.equal(dtPkg.isDefinitelyTyped, true);
  assert.equal(dtPkg.semverViolation, false);
  assert.equal(dtPkg.findings.some((f) => f.ruleCode === 'REMOVED_EXPORT'), true);

  console.log('ALL PHASE 0 GATE TESTS PASSED (SSRF, zip-slip, symlink, JS-discard, variance, 0.x.y, @types/*)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
