import { createDb, pingDb } from '@semvercop/db';
import { NextResponse } from 'next/server';
import { createRedisClient, pingRedis } from '@/lib/redis';

export const dynamic = 'force-dynamic';

export async function GET() {
  const dbUrl = process.env.DATABASE_URL;
  const driver = process.env.DATABASE_DRIVER === 'neon' ? 'neon' : 'postgres';

  const dbOk = dbUrl ? await pingDb(createDb(dbUrl, driver)) : false;
  const redisOk = await pingRedis(createRedisClient());

  return NextResponse.json(
    {
      ok: true,
      service: 'semvercop-web',
      checks: {
        database: dbOk ? 'ok' : 'unavailable',
        redis: redisOk ? 'ok' : 'unavailable',
      },
      timestamp: new Date().toISOString(),
    },
    { status: 200 },
  );
}
