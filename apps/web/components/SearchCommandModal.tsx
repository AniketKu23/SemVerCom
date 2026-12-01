'use client';

import { buildPackageRoute } from '@semvercop/shared/rules';
import { ArrowRight, Clock, Package, Search, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

interface SearchResultItem {
  name: string;
  category?: string | null;
  latestTag?: string | null;
  source?: string;
}

const POPULAR_SHORTCUTS: SearchResultItem[] = [
  { name: 'zod', category: 'Validation', latestTag: '3.24.2' },
  { name: '@tanstack/react-query', category: 'Data Fetching', latestTag: '5.51.1' },
  { name: '@types/node', category: 'Types', latestTag: '22.10.1' },
  { name: 'pre1-experimental', category: 'Experimental', latestTag: '0.4.1' },
];

const RECENT_STORAGE_KEY = 'semvercop_recent_searches';

export function SearchCommandModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>(POPULAR_SHORTCUTS);
  const [recentNames, setRecentNames] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    try {
      const saved = window.localStorage.getItem(RECENT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setRecentNames(parsed.filter((v): v is string => typeof v === 'string').slice(0, 4));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(POPULAR_SHORTCUTS);
      setActiveIndex(0);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/packages/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchResultItem[] };
          const items = data.results ?? [];
          setResults(
            items.length > 0
              ? items
              : [{ name: trimmed, category: 'Direct npm lookup', latestTag: null }],
          );
          setActiveIndex(0);
        }
      } catch {
        setResults([{ name: trimmed, category: 'Direct package route', latestTag: null }]);
        setActiveIndex(0);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const go = (pkgName: string) => {
    try {
      const next = [pkgName, ...recentNames.filter((n) => n !== pkgName)].slice(0, 4);
      setRecentNames(next);
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    onClose();
    router.push(buildPackageRoute('pkg', pkgName));
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reduced ? undefined : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduced ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-20 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Search npm packages"
          onClick={onClose}
        >
          <motion.div
            initial={reduced ? undefined : { opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, scale: 0.97, y: -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && results.length > 0) {
                    e.preventDefault();
                    setActiveIndex((prev) => (prev + 1) % results.length);
                  } else if (e.key === 'ArrowUp' && results.length > 0) {
                    e.preventDefault();
                    setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
                  } else if (e.key === 'Enter' && results[activeIndex]) {
                    e.preventDefault();
                    go(results[activeIndex].name);
                  }
                }}
                placeholder="Type an npm package (e.g. zod, @tanstack/react-query, @types/node)..."
                aria-label="Command search input"
                className="w-full bg-transparent text-sm text-[var(--fg)] placeholder-[var(--muted)] outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search modal"
                className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--fg)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {recentNames.length > 0 && !query.trim() && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border)] bg-[var(--surface-muted)]/50 px-4 py-2 text-xs">
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted)]">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Recent:
                </span>
                {recentNames.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => go(name)}
                    className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[11px] text-[var(--fg)] hover:border-emerald-500/60"
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}

            <div className="max-h-80 overflow-y-auto p-2">
              <div className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-[var(--muted)]">
                {loading ? 'Searching npm registry...' : query.trim() ? 'Matching packages' : 'Popular packages'}
              </div>
              <ul className="mt-1 space-y-1">
                {results.map((item, idx) => {
                  const isFocused = idx === activeIndex;
                  return (
                    <li key={item.name}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => go(item.name)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${
                          isFocused
                            ? 'bg-[var(--surface-muted)] text-[var(--fg)]'
                            : 'text-[var(--fg)] hover:bg-[var(--surface-muted)]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Package className="h-4 w-4 text-[var(--accent-fg)]" aria-hidden="true" />
                          <span className="font-mono font-medium">{item.name}</span>
                          {item.category && (
                            <span className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] text-[var(--muted)]">
                              {item.category}
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-2 text-xs text-[var(--muted)]">
                          {item.latestTag && <span className="font-mono">v{item.latestTag}</span>}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
