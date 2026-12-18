import { expect, test } from '@playwright/test';

// The address map (Leaflet): it must stay under the sticky header, and the mouse wheel must
// scroll the page (not zoom the map) until the map is clicked.

test('the address map stays under the header and does not catch page scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 }); // short window: room to scroll the map under the header
  await page.goto('/login?next=/account/addresses');
  await page.getByRole('button', { name: 'Shop as a demo customer' }).click();
  await expect(page).toHaveURL(/\/account\/addresses/);
  await page.getByRole('button', { name: 'Add an address' }).click();
  const map = page.locator('.leaflet-container');
  await expect(map).toBeVisible();

  // 1. The wheel over the map scrolls the page, and the map keeps its zoom.
  await map.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -150)); // leave room to scroll down
  const zoomBefore = await page.locator('.leaflet-map-pane').getAttribute('style');
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollBefore);
  expect(await page.locator('.leaflet-map-pane').getAttribute('style')).toBe(zoomBefore);

  // 2. With the map's zoom buttons right under the header, the header is what shows there.
  const header = (await page.locator('header').boundingBox())!;
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  const button = (await zoomIn.boundingBox())!;
  await page.evaluate((dy) => window.scrollBy(0, dy), button.y - header.height / 2);
  await page.waitForTimeout(200);
  const inHeader = await zoomIn.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('header');
  });
  expect(inHeader, 'the header covers the map, not the other way round').toBe(true);
});
