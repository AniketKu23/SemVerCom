'use client';

import { useReducedMotion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { BorderBeam } from './BorderBeam';

export function TiltPerspectiveCard({
  children,
  className = '',
  glowColor = 'rgba(16, 185, 129, 0.16)',
  maxTilt = 4,
  beam,
}: {
  children: ReactNode;
  className?: string;
  glowColor?: string;
  maxTilt?: number;
  beam?: 'emerald' | 'danger' | 'amber' | 'blue';
}) {
  const reduced = useReducedMotion();
  const [state, setState] = useState({ rx: 0, ry: 0, sx: 50, sy: 50, hovering: false });

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setState({
      rx: (0.5 - py) * maxTilt * 2,
      ry: (px - 0.5) * maxTilt * 2,
      sx: px * 100,
      sy: py * 100,
      hovering: true,
    });
  };

  const onLeave = () => setState((s) => ({ ...s, rx: 0, ry: 0, hovering: false }));

  return (
    <div
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={{
        transform: reduced
          ? undefined
          : `perspective(950px) rotateX(${state.rx.toFixed(2)}deg) rotateY(${state.ry.toFixed(2)}deg)`,
        transition: state.hovering ? 'transform 110ms ease-out' : 'transform 320ms ease-out',
      }}
      className={`relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: state.hovering ? 1 : 0,
          background: `radial-gradient(280px circle at ${state.sx}% ${state.sy}%, ${glowColor}, transparent 70%)`,
        }}
      />
      {beam && <BorderBeam variant={beam} />}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
