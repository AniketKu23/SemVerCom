import { createInMemoryTestDb } from '@semvercop/db/testing';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { GET as getAuditRoute } from '../app/api/audits/[id]/route';
import { GET as getAuditMdRoute } from '../app/api/audits/[id]/markdown/route';
import { POST as postAuditRoute } from '../app/api/audits/route';
import { formatAuditMarkdown, runLockfileAudit } from '../modules/audits/service';
import { InMemoryQueueCoordinator, setQueueCoordinatorForTest } from '../lib/queue-coordinator';

describe('Phase 6 Audit API Bounds, Rate Limits, and Performance', () => {
  beforeEach(() => {
    setQueueCoordinatorForTest(new InMemoryQueueCoordinator());
  });

  it('rejects >2 MB payloads with 413', async () => {
    const oversized = 'a'.repeat(2 * 1024 * 1024 + 50);
    const req = new NextRequest('http://localhost/api/audits', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.1' },
      body: JSON.stringify({ content: oversized }),
    });
    const res = await postAuditRoute(req);
    expect(res.status).toBe(413);
  });

  it('enforces 100-dep anonymous cap cleanly', async () => {
    const deps: Record<string, string> = {};
    for (let i = 0; i < 105; i++) {
      deps[`pkg-${i}`] = '^1.0.0';
    }
    const req = new NextRequest('http://localhost/api/audits', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.2' },
      body: JSON.stringify({ content: JSON.stringify({ dependencies: deps }) }),
    });
    const res = await postAuditRoute(req);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { message: string } };
    expect(body.error.message).toMatch(/100 dependencies/);
  });

  it('enforces 15/hr per-IP rate limit on /api/audits', async () => {
    const payload = JSON.stringify({ content: JSON.stringify({ dependencies: { zod: '^3.23.0' } }) });
    for (let i = 0; i < 15; i++) {
      const ok = await postAuditRoute(
        new NextRequest('http://localhost/api/audits', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.3' },
          body: payload,
        }),
      );
      expect(ok.status).toBe(201);
    }
    const limited = await postAuditRoute(
      new NextRequest('http://localhost/api/audits', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.3' },
        body: payload,
      }),
    );
    expect(limited.status).toBe(429);
  });

  it('persists and evaluates 30-dep audit in <1500ms with valid Markdown PR export', async () => {
    const { db, close } = await createInMemoryTestDb();
    try {
      const deps: Record<string, string> = {
        zod: '^3.23.0',
        '@tanstack/react-query': '^5.50.0',
        '@types/node': '^22.10.0',
      };
      for (let i = 0; i < 27; i++) {
        deps[`demo-pkg-${i}`] = '^1.0.0';
      }

      const start = performance.now();
      const report = await runLockfileAudit({
        content: JSON.stringify({ name: 'perf-app', dependencies: deps }),
        db,
      });
      const elapsed = performance.now() - start;

      expect(elapsed).toBeLessThan(1500);
      expect(report.totalDeps).toBe(30);
      expect(report.riskyInRangeCount).toBeGreaterThanOrEqual(2);

      const md = formatAuditMarkdown(report);
      expect(md).toContain('| Package | Declared |');
      expect(md).toContain('`zod`');
      expect(md).toContain('3.23.7');
    } finally {
      await close();
    }
  });

  it('retrieves created audit JSON and Markdown via GET /api/audits/[id]', async () => {
    const postRes = await postAuditRoute(
      new NextRequest('http://localhost/api/audits', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.9' },
        body: JSON.stringify({
          content: JSON.stringify({ dependencies: { zod: '^3.23.0' } }),
        }),
      }),
    );
    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as { id: string };

    const getRes = await getAuditRoute(
      new NextRequest(`http://localhost/api/audits/${created.id}`),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(getRes.status).toBe(200);

    const mdRes = await getAuditMdRoute(
      new NextRequest(`http://localhost/api/audits/${created.id}/markdown`),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(mdRes.status).toBe(200);
    expect(await mdRes.text()).toContain('SemVerCop Dependency Blast-Radius Audit');
  });
});
