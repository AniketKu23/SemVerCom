import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('Phase 6 Lockfile Blast-Radius Audit flow: preset -> risky upgrade + safe pin -> Markdown export -> persistence', async ({
  page,
}) => {
  await page.goto('/audit');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Dependency Upgrade Blast-Radius Auditor',
  );

  const axeAudit = await new AxeBuilder({ page }).analyze();
  expect(axeAudit.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

  await page.getByRole('button', { name: 'Sample React App' }).click();
  await page.getByRole('button', { name: 'Run Upgrade Blast-Radius Audit' }).click();

  await page.waitForURL(/\/audit\/[0-9a-f-]{36}/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Blast-Radius Audit Report');

  // Verify risky upgrade + safe pin column values are visible
  await expect(page.getByRole('link', { name: 'zod' })).toBeVisible();
  await expect(page.getByText('3.23.7 → 3.24.2')).toBeVisible();
  await expect(page.getByText('TYPE_BREAK', { exact: true }).first()).toBeVisible();

  // Trigger Markdown summary preview
  await page.getByRole('button', { name: 'Copy Markdown PR Summary' }).click();
  await expect(page.getByTestId('audit-markdown-preview')).toContainText('| Package | Declared |');
  await expect(page.getByTestId('audit-markdown-preview')).toContainText('`zod`');

  const axeReport = await new AxeBuilder({ page }).analyze();
  expect(axeReport.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

  // Reload to confirm persistence across navigation
  await page.reload();
  await expect(page.getByRole('link', { name: 'zod' })).toBeVisible();
});
