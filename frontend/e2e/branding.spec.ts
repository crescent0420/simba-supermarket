import { expect, test } from '@playwright/test';

// Logo in the header, browser and phone icons, and the "demo, not affiliated" notice.

test('header logo, icons and demo notice are present', async ({ page, request }) => {
  await page.goto('/');
  const logo = page.getByRole('link', { name: 'Simba Supermarket, home' }).locator('img');
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

  for (const rel of ['icon', 'apple-touch-icon']) {
    const href = await page.locator(`link[rel="${rel}"]`).first().getAttribute('href');
    expect(href, rel).toBeTruthy();
    const res = await request.get(href!);
    expect(res.status(), rel).toBe(200);
    expect(res.headers()['content-type'], rel).toContain('image/png');
  }

  await expect(page.getByText('not affiliated with Simba Supermarket')).toBeVisible();
});
