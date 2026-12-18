import { expect, test } from '@playwright/test';
import { watchConsole } from './helpers';

// "Try the demo" on the login page: one click, no password, for visitors and contest judges.

test('the demo customer button logs in and opens the shop', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/login');
  await page.getByRole('button', { name: 'Shop as a demo customer' }).click();
  await expect(page).toHaveURL(/\/shop/);
  await expect(page.getByRole('link', { name: 'Demo' })).toBeVisible(); // first name in the header
  expect(errors).toEqual([]);
});

test('the demo staff button opens the staff dashboard of a branch', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Open the staff dashboard' }).click();
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Staff' })).toBeVisible();
});
