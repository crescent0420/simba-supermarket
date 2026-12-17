import { expect, test } from '@playwright/test';
import { watchConsole } from './helpers';

// Simba 2.0 look: equal product cards, orange header bar, filters side bar (folded away on phones).

test('every product card on the shop page has the same size', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/shop');
  const boxes = await page.locator('main ul > li > article').evaluateAll((cards) =>
    cards.map((c) => {
      const r = c.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
  expect(boxes.length).toBeGreaterThan(8);
  for (const b of boxes) expect(b, 'card size').toEqual(boxes[0]);
  expect(errors).toEqual([]);
});

test('the header is an orange bar with white text', async ({ page }) => {
  await page.goto('/shop');
  const bar = page.locator('header .site-bar');
  await expect(bar).toHaveCSS('background-color', 'rgb(194, 65, 12)');
  await expect(bar).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(page.getByText("Rwanda's online supermarket")).toBeVisible();
});

test('on a phone the filters start folded and open with the Filters button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/shop');
  const toggle = page.getByRole('button', { name: 'Filters' });
  await expect(page.getByLabel('Sort by')).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByLabel('Sort by')).toBeVisible();
});
