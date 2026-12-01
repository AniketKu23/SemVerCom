import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('Phase 9 Leaderboard toggles, SVG Badges, and a11y compliance', async ({ page, request }) => {
  await page.goto('/leaderboard');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('SemVer Honesty Leaderboard');
  await expect(page.getByRole('link', { name: 'zod' })).toBeVisible();
  await expect(page.getByRole('link', { name: '@types/node' })).toHaveCount(0);

  // Toggle Pre-1.0 & @types/* visibility
  await page.getByLabel(/Show Pre-1\.0/i).check();
  await expect(page.getByRole('link', { name: '@types/node' })).toBeVisible();

  const axeLeaderboard = await new AxeBuilder({ page }).analyze();
  expect(
    axeLeaderboard.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
  ).toEqual([]);

  // SVG badge check
  const badgeRes = await request.get('/api/badge/zod.svg');
  expect(badgeRes.status()).toBe(200);
  expect(badgeRes.headers()['content-type']).toContain('image/svg+xml');
  const svgText = await badgeRes.text();
  expect(svgText).toContain('<svg');
  expect(svgText).toContain('94.4%');
});
