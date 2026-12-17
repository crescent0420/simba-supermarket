import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Dark mode: the toggle works, the choice survives a reload, the phone/computer setting is
// followed when nothing was chosen, and the dark colours still pass the contrast checks.

test('the header button switches to dark mode and the choice is remembered', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'light');

  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(background).toBe('rgb(12, 10, 9)');

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
});

test('with no saved choice, the system setting decides', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/shop');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

for (const path of ['/', '/shop', '/login', '/cart']) {
  test(`dark mode has no serious accessibility problems on ${path}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.help} (${v.nodes.length}x) ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
    expect(serious).toEqual([]);
  });
}

test('the language list is readable in dark mode (dark options, light text)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const colours = await page.locator('select option').first().evaluate((o) => {
    const s = getComputedStyle(o);
    return [s.backgroundColor, s.color];
  });
  expect(colours).toEqual(['rgb(28, 25, 23)', 'rgb(245, 245, 244)']);
});
