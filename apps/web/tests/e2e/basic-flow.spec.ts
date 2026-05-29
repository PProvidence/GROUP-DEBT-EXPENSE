import { expect, test } from '@playwright/test';

test('register, create group, and add a simple expense', async ({ page }) => {
  const suffix = Date.now();
  await page.goto('/register');
  await page.getByLabel('Name').fill('E2E User');
  await page.getByLabel('Email').fill(`e2e-${suffix}@example.com`);
  await page.getByLabel('Password').fill('Password123!');
  await page.getByRole('button', { name: /create account/i }).click();

  await expect(page).toHaveURL(/dashboard/);
  await page.getByPlaceholder('Roommates').fill(`E2E Group ${suffix}`);
  await page.getByRole('button', { name: /create group/i }).click();
  await page.getByText(`E2E Group ${suffix}`).click();

  await page.getByPlaceholder('Dinner').fill('Solo test expense');
  await page.getByPlaceholder('12000.00').fill('100.00');
  await page.getByRole('button', { name: /add expense/i }).click();
  await expect(page.getByText('Solo test expense')).toBeVisible();
});
