import { analyzeVersionPair, type PairAnalysisOutput } from '@semvercop/ast-engine';
import { NpmRegistryClient } from '@semvercop/npm-client';
import { isValidNpmPackageName } from '@semvercop/shared';
import { fetchAndExtractTarball } from '@semvercop/tarball-sandbox';

export interface WorkerAnalyzeRequest {
  pkgName: string;
  fromVersion: string;
  toVersion: string;
}

export interface WorkerAnalyzeSummary {
  status: 'COMPLETED' | 'SKIPPED_LIMIT';
  skippedReason?: string;
  analysis?: PairAnalysisOutput;
}

/** Run the complete fetch -> sandbox extract -> AST comparison pipeline for two npm versions. */
export async function runWorkerAnalysis(
  req: WorkerAnalyzeRequest,
  client = new NpmRegistryClient(),
): Promise<WorkerAnalyzeSummary> {
  if (!isValidNpmPackageName(req.pkgName)) {
    throw new Error(`INVALID_PACKAGE_NAME: ${req.pkgName}`);
  }
  if (req.fromVersion === req.toVersion) {
    throw new Error('SAME_VERSION_COMPARISON');
  }

  const packRes = await client.fetchPackument(req.pkgName, { abbreviated: true });
  if (packRes.status !== 'OK') {
    throw new Error(`PACKAGE_FETCH_FAILED: ${req.pkgName} (${packRes.status})`);
  }

  const fromMeta = packRes.packument.versions[req.fromVersion];
  const toMeta = packRes.packument.versions[req.toVersion];
  if (!fromMeta || !toMeta) {
    throw new Error(`VERSION_NOT_FOUND: ${req.pkgName}@${req.fromVersion} or ${req.toVersion}`);
  }

  const [fromExt, toExt] = await Promise.all([
    fetchAndExtractTarball(fromMeta.dist),
    fetchAndExtractTarball(toMeta.dist),
  ]);

  if (fromExt.skippedReason || toExt.skippedReason) {
    return {
      status: 'SKIPPED_LIMIT',
      skippedReason: fromExt.skippedReason ?? toExt.skippedReason,
    };
  }

  const analysis = analyzeVersionPair({
    pkgName: req.pkgName,
    fromVersion: req.fromVersion,
    toVersion: req.toVersion,
    fromFiles: fromExt.files,
    toFiles: toExt.files,
    fromPackageJsonRaw: fromExt.packageJsonRaw,
    toPackageJsonRaw: toExt.packageJsonRaw,
  });

  return { status: 'COMPLETED', analysis };
}
