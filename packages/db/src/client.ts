import { neonConfig, Pool } from '@neondatabase/serverless';
import { sql } from 'drizzle-orm';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index.js';

export type DatabaseDriver = 'neon' | 'postgres';

export function createDb(
  connectionString: string,
  driver: DatabaseDriver = 'postgres',
) {
  if (driver === 'neon') {
    if (!neonConfig.webSocketConstructor && typeof globalThis.WebSocket !== 'undefined') {
      neonConfig.webSocketConstructor = globalThis.WebSocket;
    }
    const pool = new Pool({ connectionString, max: 5 });
    return drizzleNeon(pool, { schema });
  }
  const queryClient = postgres(connectionString, { max: 5 });
  return drizzlePostgres(queryClient, { schema });
}

export type SemVerCopDb = ReturnType<typeof createDb>;

/** Verify database connectivity cleanly for health checks. */
export async function pingDb(db: SemVerCopDb): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1`);
    return true;
  } catch {
    return false;
  }
}
