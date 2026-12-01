'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useState, type MouseEventHandler, type ReactNode } from 'react';
import { BorderBeam } from './BorderBeam';

export function MagneticButton({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.14;
    setOffset({
      x: Math.max(-5, Math.min(5, dx)),
      y: Math.max(-4, Math.min(4, dy)),
    });
  };

  return (
    <motion.div
      onPointerMove={onMove}
      onPointerLeave={() => setOffset({ x: 0, y: 0 })}
      animate={reduced ? undefined : { x: offset.x, y: offset.y }}
      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
      className={`inline-block ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function ShimmerButton({
  children,
  type = 'button',
  disabled = false,
  onClick,
  className = '',
  variant = 'primary',
  beam = true,
  ariaLabel,
}: {
  children: ReactNode;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  className?: string;
  variant?: 'primary' | 'secondary';
  beam?: boolean;
  ariaLabel?: string;
}) {
  const reduced = useReducedMotion();

  const base =
    variant === 'primary'
      ? 'bg-emerald-400 text-slate-950 font-semibold hover:bg-emerald-300 shadow-sm shadow-emerald-500/20'
      : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] font-medium hover:border-emerald-500/60';

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      whileTap={reduced || disabled ? undefined : { scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 500, damping: 28 }}
      className={`group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl transition disabled:opacity-60 ${base} ${className}`}
    >
      {beam && !disabled && <BorderBeam variant={variant === 'primary' ? 'blue' : 'emerald'} />}
      <span
        aria-hidden="true"
        className="fx-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0 transition-opacity group-hover:opacity-100"
      />
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </motion.button>
  );
}
