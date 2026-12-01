import { createDb, type SemVerCopDb } from '@semvercop/db';

let cachedDb: SemVerCopDb | null = null;

export function getDb(): SemVerCopDb {
  if (cachedDb) return cachedDb;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not configured');
  }
  const driver = process.env.DATABASE_DRIVER === 'neon' ? 'neon' : 'postgres';
  cachedDb = createDb(url, driver);
  return cachedDb;
}
