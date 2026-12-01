'use client';

import { Activity, BookOpen, Menu, Moon, Search, ShieldCheck, Sun, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SearchCommandModal } from './SearchCommandModal';

export function SiteHeader() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.classList.remove('dark', 'light');
    document.documentElement.classList.add(next);
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold tracking-tight text-[var(--fg)]"
            >
              <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <span>SemVerCop</span>
            </Link>

            <nav className="hidden items-center gap-5 text-sm text-[var(--muted)] md:flex" aria-label="Main navigation">
              <Link href="/pkg/zod" className="hover:text-[var(--fg)]">
                Explore Packages
              </Link>
              <Link href="/audit" className="hover:text-[var(--fg)]">
                Audit package.json
              </Link>
              <Link href="/leaderboard" className="hover:text-[var(--fg)]">
                Leaderboard
              </Link>
              <Link href="/compare/zod?from=3.23.7&to=3.23.8" className="hover:text-[var(--fg)]">
                Diff Inspector
              </Link>
              <Link href="/rules" className="inline-flex items-center gap-1.5 hover:text-[var(--fg)]">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Rules
              </Link>
              <Link href="/jobs" className="inline-flex items-center gap-1.5 hover:text-[var(--fg)]">
                <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Live Jobs
              </Link>
              <Link href="/dashboard" className="hover:text-[var(--fg)]">
                Dashboard
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--fg)]"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Search packages</span>
              <kbd
                aria-hidden="true"
                className="hidden rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px] sm:inline"
              >
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-[var(--muted)] hover:text-[var(--fg)]"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((p) => !p)}
              aria-label="Toggle mobile navigation"
              aria-expanded={mobileOpen}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-[var(--muted)] md:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            className="flex flex-col gap-2 border-t border-[var(--border)] px-4 py-3 text-sm text-[var(--muted)] md:hidden"
            aria-label="Mobile navigation"
          >
            <Link href="/pkg/zod" onClick={() => setMobileOpen(false)} className="py-1 hover:text-[var(--fg)]">
              Explore Packages
            </Link>
            <Link href="/audit" onClick={() => setMobileOpen(false)} className="py-1 hover:text-[var(--fg)]">
              Audit package.json
            </Link>
            <Link href="/leaderboard" onClick={() => setMobileOpen(false)} className="py-1 hover:text-[var(--fg)]">
              Leaderboard
            </Link>
            <Link
              href="/compare/zod?from=3.23.7&to=3.23.8"
              onClick={() => setMobileOpen(false)}
              className="py-1 hover:text-[var(--fg)]"
            >
              Diff Inspector
            </Link>
            <Link href="/rules" onClick={() => setMobileOpen(false)} className="py-1 hover:text-[var(--fg)]">
              Rules & Methodology
            </Link>
            <Link href="/jobs" onClick={() => setMobileOpen(false)} className="py-1 hover:text-[var(--fg)]">
              Live Jobs
            </Link>
            <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="py-1 hover:text-[var(--fg)]">
              Dashboard
            </Link>
          </nav>
        )}
      </header>

      <SearchCommandModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
