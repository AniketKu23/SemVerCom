'use client';

import { buildPackageRoute } from '@semvercop/shared/rules';
import { ArrowRight, Package, Search, X } from 'lucide-react';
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

export function SearchCommandModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>(POPULAR_SHORTCUTS);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(POPULAR_SHORTCUTS);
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
        }
      } catch {
        // Abort or offline fallback
        setResults([{ name: trimmed, category: 'Direct package route', latestTag: null }]);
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

  if (!open) return null;

  const go = (pkgName: string) => {
    onClose();
    router.push(buildPackageRoute('pkg', pkgName));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-20 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Search npm packages"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && results[0]) {
                e.preventDefault();
                go(results[0].name);
              }
            }}
            placeholder="Type an npm package (e.g. zod, @tanstack/react-query, @types/node)..."
            aria-label="Command search input"
            className="w-full bg-transparent text-sm text-slate-100 placeholder-slate-400 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          <div className="px-2 py-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            {loading ? 'Searching npm registry...' : query.trim() ? 'Matching packages' : 'Popular packages'}
          </div>
          <ul className="mt-1 space-y-1">
            {results.map((item) => (
              <li key={item.name}>
                <button
                  type="button"
                  onClick={() => go(item.name)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-slate-200 hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2.5">
                    <Package className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span className="font-mono font-medium">{item.name}</span>
                    {item.category && (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-400">
                        {item.category}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-2 text-xs text-slate-400">
                    {item.latestTag && <span className="font-mono">v{item.latestTag}</span>}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
