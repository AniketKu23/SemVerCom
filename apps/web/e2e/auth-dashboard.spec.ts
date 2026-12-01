import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('Phase 7 Auth guard & /login accessibility check', async ({ page }) => {
  await page.goto('/dashboard');
  await page.waitForURL(/\/login/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in to SemVerCop');

  const axeLogin = await new AxeBuilder({ page }).analyze();
  expect(
    axeLogin.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
  ).toEqual([]);
});
