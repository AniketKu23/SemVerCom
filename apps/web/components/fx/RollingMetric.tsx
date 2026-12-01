'use client';

import { useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

export function RollingMetric({
  value,
  decimals = 0,
  suffix = '',
  className = '',
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (reduced || !Number.isFinite(value) || value === 0) {
      setDisplay(value);
      return;
    }

    const startVal = Math.max(0, Math.round(value * 0.72));
    const duration = 520;
    const t0 = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (value - startVal) * eased;
      setDisplay(progress >= 1 ? value : current);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toString();

  return (
    <span className={`font-mono tabular-nums ${className}`} aria-label={`${value}${suffix}`}>
      {formatted}
      {suffix}
    </span>
  );
}
