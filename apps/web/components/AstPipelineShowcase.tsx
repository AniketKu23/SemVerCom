'use client';

import { ArrowRight, CheckCircle2, Cpu, FileCode2, PackageCheck, ShieldAlert } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { MorphingTabs } from './fx';

const NODES = [
  {
    id: 'tarball',
    title: '1. npm .tgz',
    subtitle: 'In-memory stream',
    detail: 'Streams published tarball bytes over SSRF-allowlisted registry HTTPS with SHA-512 verification.',
    icon: PackageCheck,
  },
  {
    id: 'sandbox',
    title: '2. Zero-Disk Sandbox',
    subtitle: 'No npm scripts executed',
    detail: 'Extracts only package.json exports and .d.ts files cleanly into an isolated memory VFS.',
    icon: FileCode2,
  },
  {
    id: 'checker',
    title: '3. ts.TypeChecker',
    subtitle: 'Contravariance & covariance',
    detail: 'Resolves canonical entrypoint symbols and computes formal assignability across parameter & return positions.',
    icon: Cpu,
  },
  {
    id: 'verdict',
    title: '4. SemVer Verdict',
    subtitle: 'Deterministic rules',
    detail: 'Classifies breaking changes, safe additions, runtime shifts, and required SemVer bump tiers.',
    icon: CheckCircle2,
  },
] as const;

export function AstPipelineShowcase() {
  const reduced = useReducedMotion();
  const [scenario, setScenario] = useState<'breaking' | 'clean'>('breaking');
  const [activeNode, setActiveNode] = useState<string>('checker');

  const selectedNode = NODES.find((n) => n.id === activeNode) ?? NODES[2];
  const isBreak = scenario === 'breaking';

  return (
    <section
      aria-labelledby="ast-pipeline-heading"
      className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]/90 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="ast-pipeline-heading" className="text-lg font-semibold text-[var(--fg)]">
            How the AST Pipeline Works
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Click any pipeline stage or toggle a release scenario to inspect live declaration analysis.
          </p>
        </div>

        <MorphingTabs
          layoutId="pipeline-scenario"
          ariaLabel="Pipeline scenario toggle"
          value={scenario}
          onChange={(id) => setScenario(id as 'breaking' | 'clean')}
          items={[
            { id: 'breaking', label: 'Simulate Breaking Patch' },
            { id: 'clean', label: 'Simulate Clean Minor' },
          ]}
        />
      </div>

      {/* 4-node connected pipeline */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {NODES.map((node, idx) => {
          const Icon = node.icon;
          const isActive = node.id === activeNode;
          const isFinalBreak = node.id === 'verdict' && isBreak;
          return (
            <div key={node.id} className="relative flex items-stretch gap-2">
              <motion.button
                type="button"
                onClick={() => setActiveNode(node.id)}
                whileTap={reduced ? undefined : { scale: 0.98 }}
                className={`flex flex-1 flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                  isActive
                    ? isFinalBreak
                      ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)]'
                      : 'border-emerald-500/60 bg-[var(--surface-muted)]'
                    : 'border-[var(--border)] bg-[var(--bg)] hover:border-emerald-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[var(--fg)]">{node.title}</span>
                  {isFinalBreak ? (
                    <ShieldAlert className="h-4 w-4 text-[var(--status-danger-fg)]" aria-hidden="true" />
                  ) : (
                    <Icon className="h-4 w-4 text-[var(--accent-fg)]" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-2 text-xs text-[var(--muted)]">{node.subtitle}</div>
              </motion.button>
              {idx < NODES.length - 1 && (
                <div className="hidden items-center text-[var(--muted)] lg:flex" aria-hidden="true">
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Interactive live preview of selected stage + scenario */}
      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 lg:col-span-2">
          <div className="font-mono text-xs font-semibold text-[var(--accent-fg)]">
            {selectedNode.title}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">{selectedNode.detail}</p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono font-semibold text-[var(--fg)]">
              {isBreak ? 'zod 3.23.7 → 3.23.8 (PATCH)' : 'zod 3.23.8 → 3.24.2 (MINOR)'}
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                isBreak
                  ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]'
                  : 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
              }`}
            >
              {isBreak ? 'RETURN_TYPE_WIDENED · BREAK' : 'ADDED_EXPORT · COMPLIANT'}
            </span>
          </div>
          <pre
            tabIndex={0}
            className="mt-2.5 overflow-x-auto font-mono text-xs text-[var(--fg)]"
          >
            {isBreak
              ? `// 3.23.7 -> 3.23.8 (Widened return union breaks caller .keySchema)\n- function record<V>(v: V): ZodRecord<ZodString, V>;\n+ function record<V>(v: V): ZodRecord<ZodString, V> | ZodEffects<...>;`
              : `// 3.23.8 -> 3.24.2 (Additive subpath export preserves existing callers)\n  "exports": { ".": "./index.d.ts", "./v3": "./v3/index.d.ts" }\n+ Added subpath "./v3" without altering existing symbols`}
          </pre>
        </div>
      </div>
    </section>
  );
}
