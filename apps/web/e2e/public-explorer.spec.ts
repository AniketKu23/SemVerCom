import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 375, height: 812 },
] as const;

for (const vp of VIEWPORTS) {
  test.describe(`Public Explorer Flow (${vp.name} ${vp.width}px)`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('Landing -> Scoped Package Explorer -> Diff Inspector -> Rules with zero console/a11y errors', async ({
      page,
    }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });

      // 1. Landing page (zero empty state + sample preset validation)
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Know which');
      await expect(page.getByText('Recent Real-World Compatibility Findings')).toBeVisible();

      const manifestTextarea = page.getByLabel('package.json content');
      await manifestTextarea.fill('{ bad json');
      await expect(page.getByText(/Malformed JSON/i)).toBeVisible();
      await page.getByRole('button', { name: 'Load Sample React App' }).click();
      await expect(page.getByText(/dependencies parsed/i)).toBeVisible();

      const axeHome = await new AxeBuilder({ page }).analyze();
      const severeHome = axeHome.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severeHome).toEqual([]);

      // 2. Navigate to scoped package explorer (/pkg/@tanstack/react-query)
      await page.goto('/pkg/@tanstack/react-query');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('@tanstack/react-query');
      await expect(page.getByText('Release Stability Timeline')).toBeVisible();

      const axePkg = await new AxeBuilder({ page }).analyze();
      const severePkg = axePkg.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severePkg).toEqual([]);

      // 3. Navigate into Diff Inspector via Inspect Diff link
      await page.getByRole('link', { name: /Inspect Diff/i }).first().click();
      await page.waitForURL(/\/compare\/(?:@|%40)tanstack\/react-query/);
      await expect(page.getByTestId('finding-card-PARAM_TYPE_NARROWED')).toBeVisible();

      // Verify category filter works interactively
      await page.getByRole('button', { name: 'RUNTIME_SHIFT', exact: true }).click();
      await expect(page.getByTestId('finding-card-ENGINES_NODE_BUMP')).toBeVisible();
      await expect(page.getByTestId('finding-card-PARAM_TYPE_NARROWED')).toHaveCount(0);

      const axeCompare = await new AxeBuilder({ page }).analyze();
      const severeCompare = axeCompare.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severeCompare).toEqual([]);

      // 4. Rules & Methodology page
      await page.goto('/rules');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Detection Rules & AST Methodology',
      );
      await expect(page.getByText('RETURN_TYPE_WIDENED', { exact: true })).toBeVisible();

      const axeRules = await new AxeBuilder({ page }).analyze();
      const severeRules = axeRules.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severeRules).toEqual([]);

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  });
}

test('Cached SSR routes /pkg/zod and /compare/zod respond < 300ms warm', async ({ request }) => {
  // Warm up hot cache
  await request.get('/pkg/zod');
  await request.get('/compare/zod?from=3.23.7&to=3.23.8');

  const pkgTimings: number[] = [];
  const cmpTimings: number[] = [];

  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    const res1 = await request.get('/pkg/zod');
    expect(res1.status()).toBe(200);
    pkgTimings.push(performance.now() - t0);

    const t1 = performance.now();
    const res2 = await request.get('/compare/zod?from=3.23.7&to=3.23.8');
    expect(res2.status()).toBe(200);
    cmpTimings.push(performance.now() - t1);
  }

  pkgTimings.sort((a, b) => a - b);
  cmpTimings.sort((a, b) => a - b);
  expect(pkgTimings[4]).toBeLessThan(300);
  expect(cmpTimings[4]).toBeLessThan(300);
});
