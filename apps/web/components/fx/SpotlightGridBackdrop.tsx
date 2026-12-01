'use client';

import { useEffect, useRef, useState } from 'react';

export function SpotlightGridBackdrop({
  accent = 'emerald',
  className = '',
}: {
  accent?: 'emerald' | 'blue' | 'red';
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState({ x: 50, y: 20, active: false });

  useEffect(() => {
    const el = containerRef.current?.parentElement;
    if (!el) return;
    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      setSpot({ x, y, active: true });
    };
    const onLeave = () => setSpot((s) => ({ ...s, active: false }));
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  const glowColor =
    accent === 'red'
      ? 'rgba(239, 68, 68, 0.16)'
      : accent === 'blue'
        ? 'rgba(59, 130, 246, 0.16)'
        : 'rgba(16, 185, 129, 0.16)';

  const secondaryGlow =
    accent === 'red'
      ? 'rgba(245, 158, 11, 0.10)'
      : 'rgba(59, 130, 246, 0.11)';

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {/* Architectural dot + grid layer */}
      <div
        className="fx-grid-bg absolute inset-0 opacity-75"
        style={{
          maskImage: 'radial-gradient(ellipse 85% 75% at 50% 25%, black 35%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 85% 75% at 50% 25%, black 35%, transparent 100%)',
        }}
      />

      {/* Top Compiler Lamp ambient glow */}
      <div
        className="absolute -top-32 left-1/2 h-72 w-[46rem] -translate-x-1/2 rounded-full blur-3xl"
        style={{
          background: `radial-gradient(circle, ${glowColor} 0%, ${secondaryGlow} 45%, transparent 72%)`,
        }}
      />

      {/* Cursor spotlight follow */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: spot.active ? 1 : 0,
          background: `radial-gradient(460px circle at ${spot.x}% ${spot.y}%, ${glowColor}, transparent 70%)`,
        }}
      />

      {/* Subtle AST pulse beams traveling along circuit lines */}
      <div className="absolute inset-x-0 top-[28%] h-px overflow-hidden opacity-45">
        <div
          className="fx-beam-travel h-px w-48"
          style={{
            background:
              'linear-gradient(90deg, transparent, rgba(16,185,129,0.75), rgba(59,130,246,0.7), transparent)',
          }}
        />
      </div>
      <div className="absolute inset-x-0 top-[68%] h-px overflow-hidden opacity-35">
        <div
          className="fx-beam-travel h-px w-36"
          style={{
            animationDelay: '1.4s',
            background:
              'linear-gradient(90deg, transparent, rgba(59,130,246,0.7), rgba(16,185,129,0.6), transparent)',
          }}
        />
      </div>
    </div>
  );
}
