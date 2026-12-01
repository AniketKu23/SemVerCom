'use client';

import { useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';

export function ShaderAuroraMesh({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reduced) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let visible = true;
    let start = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = Math.max(320, Math.floor(parent.clientWidth * 0.5));
      canvas.height = Math.max(200, Math.floor(parent.clientHeight * 0.5));
    };
    resize();

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);
    window.addEventListener('resize', resize, { passive: true });

    const draw = (now: number) => {
      if (visible) {
        const t = (now - start) * 0.00045;
        const w = canvas.width;
        const h = canvas.height;
        const isLight = document.documentElement.classList.contains('light');
        ctx.clearRect(0, 0, w, h);

        const orbs = [
          {
            x: w * (0.28 + Math.sin(t) * 0.14),
            y: h * (0.3 + Math.cos(t * 0.8) * 0.14),
            r: Math.max(w, h) * 0.42,
            color: isLight ? 'rgba(16, 185, 129, 0.09)' : 'rgba(16, 185, 129, 0.12)',
          },
          {
            x: w * (0.72 + Math.cos(t * 0.9) * 0.15),
            y: h * (0.45 + Math.sin(t * 1.1) * 0.16),
            r: Math.max(w, h) * 0.44,
            color: isLight ? 'rgba(59, 130, 246, 0.08)' : 'rgba(59, 130, 246, 0.11)',
          },
          {
            x: w * (0.5 + Math.sin(t * 0.6) * 0.18),
            y: h * (0.78 + Math.cos(t * 0.7) * 0.1),
            r: Math.max(w, h) * 0.32,
            color: isLight ? 'rgba(245, 158, 11, 0.05)' : 'rgba(239, 68, 68, 0.06)',
          },
        ];

        for (const orb of orbs) {
          const g = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.r);
          g.addColorStop(0, orb.color);
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        start = now;
      }
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [reduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full opacity-90 ${className}`}
    />
  );
}
