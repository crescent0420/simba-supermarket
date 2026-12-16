import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Automatic WCAG 2.1 A/AA checks with axe-core on the public pages.
// Automatic checks find roughly a third of problems; keyboard and screen reader checks are still manual.
const PAGES = ['/', '/shop', '/shop?q=milk', '/branches', '/login', '/register', '/cart'];

for (const path of PAGES) {
  test(`no serious accessibility problems on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.help} (${v.nodes.length}x) ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
    expect(serious).toEqual([]);
  });
}

test('product page has no serious accessibility problems', async ({ page }) => {
  await page.goto('/shop');
  await page.locator('a[href^="/products/"]').first().click();
  await page.waitForLoadState('networkidle');
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
});
