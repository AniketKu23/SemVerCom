'use client';

import { ArrowRight, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Component, useEffect, useState, type ReactNode } from 'react';
import type { AstOrbNode } from './AstDependencyOrbCanvas';
import { BorderBeam } from './BorderBeam';

const DynamicOrbCanvas = dynamic(
  () => import('./AstDependencyOrbCanvas').then((m) => m.AstDependencyOrbCanvas),
  { ssr: false },
);

const DEFAULT_ORB_NODES: AstOrbNode[] = [
  {
    id: 'zod',
    label: 'zod',
    transition: '3.23.7 → 3.23.8',
    verdict: 'SemVer Violation (PATCH)',
    rule: 'RETURN_TYPE_WIDENED',
    color: '#ef4444',
    href: '/compare/zod?from=3.23.7&to=3.23.8',
    position: [1.85, 0.72, 0.45],
  },
  {
    id: 'tanstack',
    label: '@tanstack/react-query',
    transition: '5.51.0 → 5.51.1',
    verdict: 'SemVer Violation (PATCH)',
    rule: 'PARAM_TYPE_NARROWED',
    color: '#ef4444',
    href: '/compare/%40tanstack/react-query?from=5.51.0&to=5.51.1',
    position: [-1.75, 0.86, -0.35],
  },
  {
    id: 'commander',
    label: 'commander',
    transition: '14.0.3 → 15.0.0',
    verdict: 'Compliant Major Transition',
    rule: 'ENGINES_NODE_BUMP',
    color: '#10b981',
    href: '/compare/commander?from=14.0.3&to=15.0.0',
    position: [1.25, -1.35, -0.55],
  },
  {
    id: 'pre1',
    label: 'pre1-experimental',
    transition: '0.4.0 → 0.4.1',
    verdict: 'Pre-1.0 Advisory',
    rule: 'PRE_1_0_BREAK',
    color: '#f59e0b',
    href: '/pkg/pre1-experimental',
    position: [-1.45, -1.18, 0.65],
  },
  {
    id: 'types-node',
    label: '@types/node',
    transition: '22.10.0 → 22.10.1',
    verdict: 'DefinitelyTyped Policy',
    rule: 'OVERLOAD_REMOVED',
    color: '#3b82f6',
    href: '/pkg/%40types/node',
    position: [0.15, 1.72, -0.85],
  },
];

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function IsometricOrbFallback({
  nodes,
  selectedId,
  onSelectNode,
}: {
  nodes: AstOrbNode[];
  selectedId: string;
  onSelectNode: (id: string) => void;
}) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-full w-full items-center justify-center overflow-hidden"
    >
      <svg viewBox="0 0 360 280" className="h-full w-full max-w-[360px]">
        <circle
          cx="180"
          cy="140"
          r="98"
          fill="none"
          stroke="var(--border)"
          strokeDasharray="4 4"
        />
        <circle
          cx="180"
          cy="140"
          r="58"
          fill="none"
          stroke="#10b981"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />
        <polygon
          points="180,98 216,119 216,161 180,182 144,161 144,119"
          fill="rgba(16, 185, 129, 0.16)"
          stroke="#10b981"
          strokeWidth="1.5"
        />
        <text
          x="180"
          y="144"
          textAnchor="middle"
          fill="var(--fg)"
          fontSize="12"
          fontFamily="monospace"
          fontWeight="600"
        >
          .d.ts AST
        </text>
        {nodes.map((node, idx) => {
          const angle = (idx / nodes.length) * Math.PI * 2 - Math.PI / 2;
          const x = 180 + Math.cos(angle) * 98;
          const y = 140 + Math.sin(angle) * 98;
          const active = node.id === selectedId;
          return (
            <g key={node.id} onClick={() => onSelectNode(node.id)} className="cursor-pointer">
              <line
                x1="180"
                y1="140"
                x2={x}
                y2={y}
                stroke={node.color}
                strokeOpacity={active ? 0.9 : 0.35}
                strokeWidth={active ? 2 : 1}
              />
              <circle
                cx={x}
                cy={y}
                r={active ? 11 : 7}
                fill={node.color}
                fillOpacity={active ? 1 : 0.8}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AstDependencyOrb3D() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [selectedId, setSelectedId] = useState<string>(DEFAULT_ORB_NODES[0].id);
  const [webglReady, setWebglReady] = useState(false);

  useEffect(() => {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      setWebglReady(Boolean(gl));
    } catch {
      setWebglReady(false);
    }
  }, []);

  const activeNode =
    DEFAULT_ORB_NODES.find((n) => n.id === selectedId) ?? DEFAULT_ORB_NODES[0];

  const fallback = (
    <IsometricOrbFallback
      nodes={DEFAULT_ORB_NODES}
      selectedId={selectedId}
      onSelectNode={setSelectedId}
    />
  );

  return (
    <div className="relative flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)]/85 p-4 backdrop-blur-md">
      <BorderBeam variant={activeNode.color === '#ef4444' ? 'danger' : 'emerald'} />

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-mono text-[var(--muted)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-fg)]" aria-hidden="true" />
          Interactive 3D AST Graph
        </span>
        <span className="font-mono text-[11px] text-[var(--muted)]">
          {webglReady && !reduced ? 'WebGL2 Active' : 'SVG Fallback'}
        </span>
      </div>

      {/* 3D WebGL Canvas (hidden from screen readers; keyboard pills provide accessible control) */}
      <div className="relative my-2 h-60 w-full sm:h-64" aria-hidden="true">
        {webglReady && !reduced ? (
          <WebGLErrorBoundary fallback={fallback}>
            <DynamicOrbCanvas
              nodes={DEFAULT_ORB_NODES}
              selectedId={selectedId}
              onHoverNode={setSelectedId}
              onSelectNode={(node) => router.push(node.href)}
            />
          </WebGLErrorBoundary>
        ) : (
          fallback
        )}
      </div>

      {/* Keyboard-accessible node switcher */}
      <div
        className="mb-3 flex flex-wrap gap-1.5"
        role="group"
        aria-label="Inspect AST orb package nodes"
      >
        {DEFAULT_ORB_NODES.map((node) => {
          const isSelected = node.id === activeNode.id;
          return (
            <button
              key={node.id}
              type="button"
              onMouseEnter={() => setSelectedId(node.id)}
              onFocus={() => setSelectedId(node.id)}
              onClick={() => setSelectedId(node.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[11px] transition ${
                isSelected
                  ? 'border-emerald-500/60 bg-[var(--surface-muted)] font-semibold text-[var(--fg)]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: node.color }}
                aria-hidden="true"
              />
              {node.label}
            </button>
          );
        })}
      </div>

      {/* Live Verdict HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]/90 px-3.5 py-2.5 text-xs">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-mono font-semibold text-[var(--fg)]">
            {activeNode.color === '#ef4444' ? (
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--status-danger-fg)]" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--status-success-fg)]" aria-hidden="true" />
            )}
            <span className="truncate">{activeNode.label}</span>
            <span className="text-[var(--muted)]">{activeNode.transition}</span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-[var(--muted)]">
            {activeNode.verdict} · {activeNode.rule}
          </div>
        </div>

        <Link
          href={activeNode.href}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-400 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-950 hover:bg-emerald-300"
        >
          Open <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
