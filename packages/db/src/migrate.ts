import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const url =
    process.env.DATABASE_URL ??
    'postgresql://semvercop:semvercop_dev_password@localhost:5432/semvercop';
  const sql = postgres(url, { max: 1 });
  const db = drizzle(sql);
  await migrate(db, { migrationsFolder: path.resolve(__dirname, '../drizzle') });
  await sql.end();
  console.log('Migrations applied cleanly.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
