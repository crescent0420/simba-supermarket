import { expect, test } from '@playwright/test';
import { watchConsole } from './helpers';

// Price filter on the shop page and category photos on the home page.

const prices = async (page: import('@playwright/test').Page) => {
  const texts = await page.locator('main article p.font-bold').allTextContents();
  return texts.map((t) => Number(t.replace(/[^0-9]/g, '')));
};

test('the price filter shows only products in the range and can be cleared', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/shop');
  // Typed the wrong way round on purpose: the filter swaps them.
  await page.getByLabel('Lowest price').fill('5000');
  await page.getByLabel('Highest price').fill('1000');
  await page.getByRole('button', { name: 'Apply' }).click();

  await expect(page).toHaveURL(/minPrice=1000/);
  await expect(page).toHaveURL(/maxPrice=5000/);
  await expect(page.getByLabel('Lowest price')).toHaveValue('1000');
  const shown = await prices(page);
  expect(shown.length).toBeGreaterThan(0);
  for (const p of shown) expect(p >= 1000 && p <= 5000, `price ${p}`).toBe(true);

  await page.getByRole('button', { name: 'Clear price' }).click();
  await expect(page).not.toHaveURL(/minPrice/);
  await expect(page.getByLabel('Lowest price')).toHaveValue('');
  expect(errors).toEqual([]);
});

test('a broken price in the link is ignored instead of breaking the page', async ({ page }) => {
  const response = await page.goto('/shop?minPrice=abc&maxPrice=-5&page=x');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'All products' })).toBeVisible();
});

test('home category tiles have photos', async ({ page }) => {
  await page.goto('/');
  const tiles = page.locator('section[aria-labelledby="categories"] li');
  await expect(tiles.first()).toBeVisible();
  const withPhoto = page.locator('section[aria-labelledby="categories"] li img[src*="images.pexels.com"]');
  expect(await withPhoto.count()).toBeGreaterThanOrEqual(11);
  await expect(page.getByRole('link', { name: 'Pexels' })).toBeVisible();
});
