import type { WorkerCallbackPayload } from '@semvercop/shared';
import fs from 'node:fs';
import { emitWorkerCallback, emitWorkerProgress } from './callback-emitter.js';
import { runWorkerAnalysis } from './index.js';

interface CliArgs {
  pkg: string;
  from: string;
  to: string;
  prDiffPath?: string;
  jobId?: string;
  callbackUrl?: string;
  nonce?: string;
}

export function extractBumpsFromPrDiff(diffText: string): Array<{ pkg: string; from: string; to: string }> {
  const removed = new Map<string, string>();
  const added = new Map<string, string>();
  const lineRegex = /^([+-])\s*"([^"]+)"\s*:\s*"[\^~>=<\s]*([0-9]+\.[0-9]+\.[0-9]+[^"]*)"/;
  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith('---') || line.startsWith('+++')) continue;
    const m = lineRegex.exec(line);
    if (!m) continue;
    const [, sign, pkg, ver] = m as unknown as [string, string, string, string];
    if (sign === '-') removed.set(pkg, ver);
    else added.set(pkg, ver);
  }
  const out: Array<{ pkg: string; from: string; to: string }> = [];
  for (const [pkg, from] of removed.entries()) {
    const to = added.get(pkg);
    if (to && to !== from) out.push({ pkg, from, to });
  }
  return out;
}

function parseArgs(argv: string[]): CliArgs {
  let pkg = process.env.PKG_NAME ?? '';
  let from = process.env.FROM_VERSION ?? '';
  let to = process.env.TO_VERSION ?? '';
  let prDiffPath: string | undefined;
  let jobId = process.env.JOB_ID || undefined;
  let callbackUrl = process.env.CALLBACK_URL || undefined;
  let nonce = process.env.CALLBACK_NONCE || undefined;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--pkg') pkg = argv[i + 1] ?? pkg;
    if (argv[i] === '--from') from = argv[i + 1] ?? from;
    if (argv[i] === '--to') to = argv[i + 1] ?? to;
    if (argv[i] === '--pr-diff') prDiffPath = argv[i + 1] ?? '-';
    if (argv[i] === '--job-id') jobId = argv[i + 1] ?? jobId;
    if (argv[i] === '--callback-url') callbackUrl = argv[i + 1] ?? callbackUrl;
    if (argv[i] === '--nonce') nonce = argv[i + 1] ?? nonce;
  }
  if (!prDiffPath && (!pkg || !from || !to)) {
    throw new Error('Usage: worker --pkg <name> --from <version> --to <version> | --pr-diff <file|->');
  }
  return { pkg, from, to, prDiffPath, jobId, callbackUrl, nonce };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.prDiffPath) {
    const diffText =
      args.prDiffPath === '-'
        ? fs.readFileSync(0, 'utf8')
        : fs.readFileSync(args.prDiffPath, 'utf8');
    const bumps = extractBumpsFromPrDiff(diffText);
    const reports = [];
    for (const b of bumps) {
      const r = await runWorkerAnalysis({ pkgName: b.pkg, fromVersion: b.from, toVersion: b.to });
      reports.push(r);
    }
    console.log(JSON.stringify({ mode: 'pr-diff', bumpsCount: bumps.length, reports }, null, 2));
    return;
  }
  const secret = process.env.SEMVERCOP_CALLBACK_SECRET ?? '';
  const hasCallback = Boolean(args.jobId && args.callbackUrl && args.nonce && secret);

  if (hasCallback) {
    await emitWorkerProgress(
      args.callbackUrl!,
      secret,
      { jobId: args.jobId!, status: 'FETCHING_TARBALL', stageDetail: 'Downloading npm tarballs' },
      args.nonce!,
    );
  }

  try {
    const result = await runWorkerAnalysis({
      pkgName: args.pkg,
      fromVersion: args.from,
      toVersion: args.to,
    });

    if (hasCallback) {
      if (result.status === 'SKIPPED_LIMIT') {
        const failPayload: WorkerCallbackPayload = {
          jobId: args.jobId!,
          status: 'SKIPPED_LIMIT',
          errorCode: 'TAR_SIZE_LIMIT_EXCEEDED',
          errorMessage: result.skippedReason,
          pkgName: args.pkg,
          fromVersion: args.from,
          toVersion: args.to,
        };
        await emitWorkerCallback(args.callbackUrl!, secret, failPayload, args.nonce!);
        return;
      }

      const a = result.analysis!;
      const mapSurface = (
        s: (typeof a.fromSurfaces)[number],
        eps: typeof a.fromEntrypoints,
      ) => ({
        entrypoint: s.entrypoint,
        dtsPath: s.dtsPath,
        resolutionSource:
          eps.find((e) => e.subpath === s.entrypoint)?.source ?? ('legacy_types' as const),
        symbolCount: s.symbolCount,
        externalImports: s.externalImports,
        surfaceHash: s.surfaceHash,
        uncompressedBytes: s.uncompressedBytes,
        compressedBytes: s.compressedBytes,
        compressedSurfaceBase64: s.compressedSurface.toString('base64'),
      });

      const payload: WorkerCallbackPayload = {
        jobId: args.jobId!,
        status: 'COMPLETED',
        durationMs: a.durationMs,
        compilerVersion: a.compilerVersion,
        pkgName: a.pkgName,
        fromVersion: a.fromVersion,
        toVersion: a.toVersion,
        bumpType: a.bumpType === 'SAME' ? 'PATCH' : a.bumpType,
        hasTypeBreak: a.hasTypeBreak,
        hasManifestBreak: a.hasManifestBreak,
        hasRuntimeShift: a.hasRuntimeShift,
        semverViolation: a.semverViolation,
        counts: a.counts,
        fromManifest: a.fromManifest,
        toManifest: a.toManifest,
        fromSurfaces: a.fromSurfaces.map((s) => mapSurface(s, a.fromEntrypoints)),
        toSurfaces: a.toSurfaces.map((s) => mapSurface(s, a.toEntrypoints)),
        findings: a.findings,
      };
      await emitWorkerCallback(args.callbackUrl!, secret, payload, args.nonce!);
      return;
    }

    if (result.status === 'SKIPPED_LIMIT') {
      console.log(JSON.stringify({ status: result.status, skippedReason: result.skippedReason }));
      return;
    }

    const a = result.analysis!;
    const compressedKb = (
      a.toSurfaces.reduce((sum, s) => sum + s.compressedBytes, 0) / 1024
    ).toFixed(1);
    console.log(
      JSON.stringify(
        {
          status: result.status,
          pkgName: a.pkgName,
          fromVersion: a.fromVersion,
          toVersion: a.toVersion,
          bumpType: a.bumpType,
          semverViolation: a.semverViolation,
          counts: a.counts,
          compressedSnapshotKb: Number(compressedKb),
          durationMs: a.durationMs,
          peakRssMb: a.peakRssMb,
          findings: a.findings.slice(0, 10),
        },
        null,
        2,
      ),
    );
  } catch (err) {
    if (hasCallback) {
      await emitWorkerCallback(
        args.callbackUrl!,
        secret,
        {
          jobId: args.jobId!,
          status: 'FAILED_TERMINAL',
          errorCode: 'WORKER_EXECUTION_ERROR',
          errorMessage: (err as Error).message.slice(0, 240),
          pkgName: args.pkg,
          fromVersion: args.from,
          toVersion: args.to,
        },
        args.nonce!,
      );
    }
    throw err;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
