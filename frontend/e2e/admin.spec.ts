import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { logIn, throwawayPassword, uniquePhone, watchConsole } from './helpers';

// Admin screens against the real API. Needs the seeded admin's login in the environment.
const adminPhone = process.env.E2E_ADMIN_PHONE;
const adminPassword = process.env.E2E_ADMIN_PASSWORD;

test.describe('admin', () => {
  test.skip(!adminPhone || !adminPassword, 'Set E2E_ADMIN_PHONE and E2E_ADMIN_PASSWORD (the seeded admin) to run these tests');

  test.beforeEach(async ({ page }) => {
    await logIn(page, adminPhone!, adminPassword!);
  });

  test('adds a category and a product, then changes the price', async ({ page }) => {
    const errors = watchConsole(page);
    const stamp = Date.now().toString().slice(-6);
    const category = `E2E Category ${stamp}`;
    const product = `E2E Product ${stamp}`;

    await page.goto('/admin/categories');
    await page.getByLabel('New category').fill(category);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.locator(`input[value="${category}"]`)).toBeVisible();

    await page.goto('/admin/products');
    await page.getByRole('button', { name: 'Add a product' }).click();
    await page.getByLabel('Name', { exact: true }).fill(product);
    await page.getByLabel('Category').selectOption({ label: category });
    await page.getByLabel('Price (RWF)').fill('2500');
    await page.getByLabel('Starting stock').fill('7');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Saved.')).toBeVisible();

    await page.getByLabel('Find a product').fill(product);
    await page.getByRole('button', { name: 'Search' }).click();
    const row = page.getByRole('row', { name: new RegExp(product) });
    await expect(row).toContainText('RWF 2,500');
    await row.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Price (RWF)').fill('2300');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('row', { name: new RegExp(product) })).toContainText('RWF 2,300');

    // A wrong discount (higher than the price) is refused and the typed values stay in the form.
    await page.getByRole('row', { name: new RegExp(product) }).getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Discount price (optional)').fill('9999');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('#discountPrice-error')).toBeVisible();
    await expect(page.getByLabel('Discount price (optional)')).toHaveValue('9999');

    // Hide it: it leaves the "On sale" list and shows up under "Hidden".
    await page.getByLabel('Discount price (optional)').fill('');
    await page.getByLabel(/^On sale/).uncheck();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Saved.')).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(product) })).toHaveCount(0);
    await page.getByLabel('Show').selectOption('hidden');
    await expect(page.getByRole('row', { name: new RegExp(product) })).toContainText('Hidden');
    expect(errors).toEqual([]);
  });

  test('creates a branch rep, suspends and reactivates them', async ({ page }) => {
    const errors = watchConsole(page);
    const phone = uniquePhone();
    await page.goto('/admin/users');
    await page.getByRole('button', { name: 'Add a staff account' }).click();
    await page.getByLabel('Full name').fill('E2E Rep');
    await page.getByLabel('Phone (used to log in)').fill(phone);
    await page.getByLabel('First password').fill(throwawayPassword());
    await page.locator('#branchId').selectOption({ index: 1 }); // the form's branch box (user rows have their own)
    await page.getByRole('button', { name: 'Create account' }).click();

    await page.getByLabel('Name or phone').fill(phone);
    await page.getByRole('button', { name: 'Search' }).click();
    const card = page.getByRole('listitem').filter({ hasText: phone });
    await expect(card).toContainText('Active');
    await card.getByRole('button', { name: 'Suspend' }).click();
    await expect(card).toContainText('Suspended');
    await card.getByRole('button', { name: 'Reactivate' }).click();
    await expect(card).toContainText('Active');
    expect(errors).toEqual([]);
  });

  for (const path of ['/staff', '/staff/orders', '/staff/stock', '/admin/products', '/admin/categories', '/admin/branches', '/admin/users']) {
    test(`no serious accessibility problems on ${path}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const serious = results.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.help} ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
      expect(serious).toEqual([]);
    });
  }
});
