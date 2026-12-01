'use client';

import { Github, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('demo-developer');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleDevLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/dev-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: { message?: string } };
        setError(j.error?.message ?? 'Unable to create dev session.');
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Network error signing in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="space-y-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="space-y-2 text-center">
          <ShieldCheck className="mx-auto h-8 w-8 text-emerald-400" aria-hidden="true" />
          <h1 className="text-2xl font-semibold text-[var(--fg)]">Sign in to SemVerCop</h1>
          <p className="text-xs text-[var(--muted)]">
            Manage watchlists, synced GitHub repositories, alert rules, and CI tokens.
          </p>
        </div>

        <a
          href="/api/auth/github"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-300"
        >
          <Github className="h-4 w-4" aria-hidden="true" />
          Continue with GitHub
        </a>

        <div className="border-t border-[var(--border)] pt-5">
          <p className="text-xs font-medium text-[var(--muted)]">
            Local Dev / Sandbox Sign-In (non-production)
          </p>
          <form onSubmit={handleDevLogin} className="mt-2.5 flex gap-2">
            <input
              type="text"
              aria-label="Developer username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs text-[var(--fg)]"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--fg)] hover:border-emerald-500/60"
            >
              {loading ? 'Signing in...' : 'Dev Sign In'}
            </button>
          </form>
          {error && (
            <p className="mt-2 text-xs text-[var(--status-danger-fg)]" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
