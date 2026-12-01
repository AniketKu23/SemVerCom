import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { SemVerCopDb } from './client.js';
import * as schema from './schema/index.js';
import { scanJobs, users } from './schema/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../drizzle');

/** Create an isolated in-memory PGlite Postgres instance with all SemVerCop migrations applied. */
export async function createInMemoryTestDb(): Promise<{
  db: SemVerCopDb;
  close: () => Promise<void>;
}> {
  const client = new PGlite();
  const pgliteDb = drizzle(client, { schema });
  await migrate(pgliteDb, { migrationsFolder: MIGRATIONS_DIR });
  return {
    db: pgliteDb as unknown as SemVerCopDb,
    close: () => client.close(),
  };
}

export async function backdateScanJobForTest(
  db: SemVerCopDb,
  jobId: string,
  when: Date,
  attemptCount: number,
): Promise<void> {
  await db
    .update(scanJobs)
    .set({ createdAt: when, heartbeatAt: when, attemptCount })
    .where(eq(scanJobs.id, jobId));
}

export async function promoteUserToAdminForTest(db: SemVerCopDb, userId: string): Promise<void> {
  await db.update(users).set({ role: 'admin' }).where(eq(users.id, userId));
}
