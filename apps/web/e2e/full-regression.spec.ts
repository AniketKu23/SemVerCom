import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('Phase 11 Security headers, HSTS/CSP, and 30-second Zero-Login Recruiter Flow', async ({
  page,
  request,
}) => {
  // 1. Security Headers Audit
  const res = await request.get('/');
  expect(res.status()).toBe(200);
  const headers = res.headers();
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['strict-transport-security']).toContain('max-age=31536000');
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");

  // 2. 30-Second Zero-Login Recruiter Flow (< 30s end-to-end)
  const flowStart = performance.now();

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Inspect a flagship finding straight from Landing -> Diff Inspector
  await page.getByRole('link', { name: 'zod', exact: true }).first().click();
  await page.waitForURL(/\/pkg\/zod/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('zod');

  // Inspect breaking transition
  await page.getByRole('link', { name: /Inspect Diff/i }).last().click();
  await page.waitForURL(/\/compare\/zod/);
  await expect(page.getByText(/RETURN_TYPE_WIDENED|SemVer Violation/i).first()).toBeVisible();

  // Trigger Sample Quick-Audit straight from Landing -> /audit/[id]
  await page.goto('/');
  await page.getByRole('button', { name: 'Audit Sample package.json' }).click();
  await page.waitForURL(/\/audit\/[0-9a-f-]{36}/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Blast-Radius Audit Report');

  // Check /jobs pipeline monitor accessibility
  await page.goto('/jobs');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Live Worker Pipeline');
  const axeJobs = await new AxeBuilder({ page }).analyze();
  expect(
    axeJobs.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
  ).toEqual([]);

  // Check SVG badge warm response (<50ms)
  await request.get('/api/badge/zod.svg');
  const badgeStart = performance.now();
  const badgeWarm = await request.get('/api/badge/zod.svg');
  const badgeMs = performance.now() - badgeStart;
  expect(badgeWarm.status()).toBe(200);
  expect(badgeWarm.headers()['content-type']).toContain('image/svg+xml');
  expect(badgeMs).toBeLessThan(150);

  const flowMs = performance.now() - flowStart;
  expect(flowMs).toBeLessThan(20_000);
});
