import { expect, test } from '@playwright/test';
import { logIn, throwawayPassword, uniquePhone, watchConsole } from './helpers';

// One story, in order: a guest shops, registers, gets the guest cart merged, saves an address
// with a map pin, checks out for delivery, fails then succeeds paying the deposit; then an admin
// moves the order through every status to COMPLETED.
test.describe.serial('buyer to completed order', () => {
  const phone = uniquePhone();
  const password = throwawayPassword();
  let orderNumber = '';

  test('guest searches and fills a cart', async ({ page }) => {
    const errors = watchConsole(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/shop?q=rice');
    const add = page.getByRole('button', { name: /^Add .* to cart$/ }).first();
    await add.click();
    await expect(page.getByRole('link', { name: 'Cart, 1 items' })).toBeVisible();

    await page.goto('/cart');
    await expect(page.getByText('RWF').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('registering keeps the guest cart (merge)', async ({ page }) => {
    const errors = watchConsole(page);
    // The cheapest product in stock, so the order is under 5,000 RWF and gets the small-order fee.
    await page.goto('/shop?sort=price_asc&inStock=true');
    await page.getByRole('button', { name: /^Add .* to cart$/ }).first().click();
    await expect(page.getByRole('link', { name: 'Cart, 1 items' })).toBeVisible();
    await page.goto('/register?next=/cart');
    await page.getByLabel('Full name').fill('E2E Buyer');
    await page.getByLabel('Phone number').fill(phone);
    await page.getByLabel('Password').fill(password);
    const merge = page.waitForResponse((r) => r.url().endsWith('/api/v1/cart/merge'));
    await page.getByRole('button', { name: 'Create account' }).click();
    expect((await merge).status()).toBe(200);
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.getByRole('link', { name: 'Cart, 1 items' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Your cart' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('buyer saves an address using "Use my location"', async ({ page, context }) => {
    const errors = watchConsole(page);
    // Emulated GPS position near Kigali city centre.
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: -1.9500, longitude: 30.0588 });
    await logIn(page, phone, password);
    await page.goto('/account/addresses');
    await page.getByRole('button', { name: 'Add an address' }).click();
    await page.getByLabel('Name for this address').fill('Home');
    await page.getByLabel('Street', { exact: true }).fill('KN 3 Ave');
    await page.getByLabel('District').fill('Nyarugenge');
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.getByText(/Pin set at -1\.95000, 30\.05880/)).toBeVisible();
    await page.getByRole('button', { name: 'Save address' }).click();
    await expect(page.getByText('Map pin set: ready for delivery')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('checkout for delivery, deposit declined then paid', async ({ page }) => {
    const errors = watchConsole(page);
    await logIn(page, phone, password);
    await page.goto('/checkout');
    await page.getByLabel('Deliver to my address').check();
    await page.getByLabel('Branch that delivers').selectOption({ label: 'Simba Gacuriro (Gasabo)' });
    await page.getByLabel('Deliver to', { exact: true }).selectOption({ index: 1 });
    await page.getByLabel('Time slot').selectOption({ index: 1 });

    // The price comes from POST /checkout/quote.
    await expect(page.getByText(/^Delivery \(about \d+\.\d km\)$/)).toBeVisible();
    await expect(page.getByText('Small order fee')).toBeVisible(); // one cheap item is under 5,000 RWF
    await page.getByRole('button', { name: 'Place order and pay deposit' }).click();

    await expect(page).toHaveURL(/\/orders\/SMB-\d{8}-[A-Z0-9]{5}\/pay$/);
    orderNumber = page.url().split('/orders/')[1].split('/')[0];

    await page.getByLabel('Mobile money PIN (demo)').fill('0000');
    await page.getByRole('button', { name: /^Pay RWF/ }).click();
    // Filtered by text: Next.js also has an empty role=alert route announcer on the page.
    await expect(page.getByRole('alert').filter({ hasText: 'declined' })).toBeVisible();
    await expect(page).toHaveURL(/\/pay$/);

    await page.getByLabel('Mobile money PIN (demo)').fill('1234');
    await page.getByRole('button', { name: /^Pay RWF/ }).click();
    await expect(page).toHaveURL(new RegExp(`/account/orders/${orderNumber}\\?paid=1$`));
    await expect(page.getByText('Deposit paid. The branch will confirm your order soon.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cart, 0 items' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('admin moves the order to completed', async ({ page }) => {
    const adminPhone = process.env.E2E_ADMIN_PHONE;
    const adminPassword = process.env.E2E_ADMIN_PASSWORD;
    test.skip(!adminPhone || !adminPassword, 'Set E2E_ADMIN_PHONE and E2E_ADMIN_PASSWORD (the seeded admin) to run this test');
    const errors = watchConsole(page);
    await logIn(page, adminPhone!, adminPassword!);
    await page.goto('/staff/orders');
    await page.getByRole('link', { name: orderNumber }).click();

    for (const step of ['Mark as confirmed', 'Mark as being prepared', 'Mark as ready']) {
      await page.getByRole('button', { name: step }).click();
      await expect(page.getByRole('button', { name: step })).toHaveCount(0);
    }
    // Completing needs the balance first: the button is disabled until it is recorded.
    await expect(page.getByRole('button', { name: 'Mark as completed' })).toBeDisabled();
    await page.getByRole('button', { name: 'Record payment' }).click();
    await page.getByRole('button', { name: 'Mark as completed' }).click();
    await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('buyer saves a product for later', async ({ page }) => {
    const errors = watchConsole(page);
    await logIn(page, phone, password);
    await page.goto('/shop?q=milk');
    await page.locator('a[href^="/products/"]').first().click();
    await expect(page).toHaveURL(/\/products\//);
    const name = (await page.getByRole('heading', { level: 1 }).textContent())!.trim();
    await page.getByRole('button', { name: 'Save for later' }).click();
    await expect(page.getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/account/saved');
    await expect(page.getByText(name).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a login link cannot send the buyer to another website', async ({ page }) => {
    await page.goto('/login?next=/%5Cexample.com');
    await page.getByLabel('Phone number').fill(phone);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL('/shop');
  });

  test('buyer cannot open staff pages', async ({ page }) => {
    await logIn(page, phone, password);
    await page.goto('/staff/orders');
    await expect(page.getByText('This page is not available for your account.')).toBeVisible();
  });
});
