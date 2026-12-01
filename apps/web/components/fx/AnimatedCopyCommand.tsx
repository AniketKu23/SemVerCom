'use client';

import { Check, Copy, Terminal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

export function AnimatedCopyCommand({
  command,
  label,
  copiedLabel = 'Copied',
  showTerminalIcon = true,
  className = '',
}: {
  command: string;
  label?: string;
  copiedLabel?: string;
  showTerminalIcon?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
    } catch {
      // Headless/non-HTTPS clipboard fallback
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <motion.button
      type="button"
      onClick={handleCopy}
      whileTap={{ scale: 0.97 }}
      className={`inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs transition hover:border-emerald-500/60 ${
        copied ? 'border-emerald-500/60 text-[var(--accent-fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
      } ${className}`}
    >
      {showTerminalIcon && <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--accent-fg)]" aria-hidden="true" />}
      <span className="truncate">{copied ? copiedLabel : (label ?? command)}</span>
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="check"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
