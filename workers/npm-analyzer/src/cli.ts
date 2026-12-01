import { runWorkerAnalysis } from './index.js';

function parseArgs(argv: string[]): { pkg: string; from: string; to: string } {
  let pkg = '';
  let from = '';
  let to = '';
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--pkg') pkg = argv[i + 1] ?? '';
    if (argv[i] === '--from') from = argv[i + 1] ?? '';
    if (argv[i] === '--to') to = argv[i + 1] ?? '';
  }
  if (!pkg || !from || !to) {
    throw new Error('Usage: worker --pkg <name> --from <version> --to <version>');
  }
  return { pkg, from, to };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = await runWorkerAnalysis({
    pkgName: args.pkg,
    fromVersion: args.from,
    toVersion: args.to,
  });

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
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
