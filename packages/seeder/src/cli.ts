import { createDb } from '@semvercop/db';
import { seedFlagshipDataset } from './index.js';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required to run flagship seeder');
  }
  const driver = process.env.DATABASE_DRIVER === 'neon' ? 'neon' : 'postgres';
  const db = createDb(url, driver);
  const res = await seedFlagshipDataset(db);
  console.log(JSON.stringify({ ok: true, ...res }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
