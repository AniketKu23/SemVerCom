'use client';

import { motion, useReducedMotion } from 'motion/react';

export interface MorphTabItem {
  id: string;
  label: string;
}

export function MorphingTabs({
  items,
  value,
  onChange,
  layoutId,
  ariaLabel,
  roleMode = 'group',
  className = '',
}: {
  items: readonly MorphTabItem[];
  value: string;
  onChange: (id: string) => void;
  layoutId: string;
  ariaLabel: string;
  roleMode?: 'tablist' | 'group';
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <div
      role={roleMode}
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap gap-1.5 ${className}`}
    >
      {items.map((item) => {
        const isActive = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role={roleMode === 'tablist' ? 'tab' : undefined}
            aria-selected={roleMode === 'tablist' ? isActive : undefined}
            aria-pressed={roleMode === 'group' ? isActive : undefined}
            onClick={() => onChange(item.id)}
            className={`relative rounded-lg px-3 py-1.5 font-mono text-xs transition-colors ${
              isActive
                ? 'font-semibold text-slate-950'
                : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:border-emerald-500/50'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={reduced ? undefined : layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-emerald-400 shadow-xs"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
