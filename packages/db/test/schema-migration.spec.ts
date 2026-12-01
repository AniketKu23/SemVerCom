import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const EXPECTED_TABLES = [
  'users',
  'accounts',
  'sessions',
  'workspaces',
  'api_tokens',
  'npm_packages',
  'ast_snapshots',
  'package_versions',
  'package_entrypoints',
  'snapshot_manifests',
  'version_pair_diffs',
  'diff_findings',
  'compatibility_scores',
  'maintainer_claims',
  'finding_disputes',
  'lockfile_audits',
  'audit_items',
  'scan_jobs',
  'worker_callbacks',
  'registry_poll_cursors',
  'watchlists',
  'watchlist_items',
  'linked_repos',
  'alert_rules',
  'alert_deliveries',
  'leaderboard_snapshots',
  'audit_logs',
  'abuse_blocklist',
];

describe('@semvercop/db migrations & schema', () => {
  it('applies generated Drizzle SQL migrations cleanly and creates all 28 tables', async () => {
    const client = new PGlite();
    const db = drizzle(client);
    await migrate(db, { migrationsFolder: path.resolve(__dirname, '../drizzle') });

    const res = await db.execute<{ tablename: string }>(
      sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );
    const actualTables = res.rows.map((r) => r.tablename);

    for (const expected of EXPECTED_TABLES) {
      expect(actualTables).toContain(expected);
    }
    expect(actualTables.length).toBeGreaterThanOrEqual(EXPECTED_TABLES.length);
    await client.close();
  }, 30_000);
});
