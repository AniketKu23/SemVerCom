'use client';

import { AlertTriangle, Info } from 'lucide-react';

export function PolicyBanners({
  isDefinitelyTyped,
  isZeroMajor,
  typesSiblingName,
}: {
  isDefinitelyTyped: boolean;
  isZeroMajor: boolean;
  typesSiblingName?: string | null;
}) {
  if (!isDefinitelyTyped && !isZeroMajor && !typesSiblingName) {
    return null;
  }

  return (
    <div className="space-y-2.5" data-testid="policy-banners">
      {isDefinitelyTyped && (
        <div
          role="note"
          className="flex items-start gap-3 rounded-lg border border-slate-600/70 bg-slate-800/70 px-4 py-3 text-sm text-slate-200"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
          <div>
            <p className="font-medium text-slate-100">DefinitelyTyped Advisory Policy (@types/*)</p>
            <p className="mt-0.5 text-xs text-slate-300">
              Type definition packages under <code className="font-mono">@types/*</code> align major/minor versions with
              upstream runtime libraries and routinely refine types in patches. Findings are shown transparently for
              diagnostics and excluded from strict SemVer Violation penalties.
            </p>
          </div>
        </div>
      )}

      {isZeroMajor && (
        <div
          role="note"
          className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <p className="font-medium text-amber-200">Pre-1.0 Initial Development Policy (0.x.y)</p>
            <p className="mt-0.5 text-xs text-amber-100/90">
              Per SemVer specification Section 4, anything MAY change in <code className="font-mono">0.y.z</code>{' '}
              releases. Breaks are reported as <code className="font-mono">PRE_1_0_BREAK</code> advisories and do not
              penalize strict SemVer Reliability Scores.
            </p>
          </div>
        </div>
      )}

      {typesSiblingName && (
        <div
          role="note"
          className="flex items-start gap-3 rounded-lg border border-blue-500/40 bg-blue-500/10 px-4 py-3 text-sm text-blue-100"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-300" aria-hidden="true" />
          <div>
            <p className="font-medium text-blue-200">External Type Sibling Detected</p>
            <p className="mt-0.5 text-xs text-blue-100/90">
              This package ships without bundled <code className="font-mono">.d.ts</code> declarations. Check sibling{' '}
              <code className="font-mono">{typesSiblingName}</code> for community types.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
