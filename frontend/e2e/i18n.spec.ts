import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { watchConsole } from './helpers';

// Languages: the header menu switches between English, French and Kinyarwanda, the page
// (server and browser parts) changes language, <html lang> follows, and the choice is remembered.

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const language = (page: import('@playwright/test').Page) => page.getByRole('combobox', { name: /Language|Langue|Ururimi/ });

test('the language menu switches the shop to French and Kinyarwanda and remembers it', async ({ page }) => {
  const errors = watchConsole(page);
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 2, name: 'Shop by category' })).toBeVisible();

  await language(page).selectOption('fr');
  await expect(html).toHaveAttribute('lang', 'fr');
  await expect(page.getByRole('heading', { level: 2, name: 'Acheter par catégorie' })).toBeVisible(); // server part
  await expect(page.getByRole('link', { name: 'Boutique' }).first()).toBeVisible(); // header, browser part
  await expect(page.getByText('Alimentation', { exact: true }).first()).toBeVisible(); // category name

  await page.goto('/shop');
  await expect(page.getByRole('heading', { level: 1, name: 'Tous les produits' })).toBeVisible();
  await expect(page.getByLabel('Trier par')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ajouter .+ au panier$/ }).first()).toBeVisible();

  await language(page).selectOption('rw');
  await expect(html).toHaveAttribute('lang', 'rw');
  await expect(page.getByRole('heading', { level: 1, name: 'Ibicuruzwa byose' })).toBeVisible();
  await expect(page.getByLabel('Tondeka')).toBeVisible();

  await page.reload();
  await expect(html).toHaveAttribute('lang', 'rw');
  await expect(page.getByRole('link', { name: 'Amashami' }).first()).toBeVisible();

  await language(page).selectOption('en');
  await expect(html).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1, name: 'All products' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the cart and log-in pages are translated too', async ({ page, context }) => {
  await context.addCookies([{ name: 'simba-lang', value: 'fr', url: BASE }]);
  await page.goto('/cart');
  await expect(page.getByRole('heading', { name: 'Votre panier' })).toBeVisible();
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  await expect(page.getByLabel('Numéro de téléphone')).toBeVisible();
  await expect(page).toHaveTitle(/Connexion/);
});

test('an unknown language in the cookie falls back to English', async ({ page, context }) => {
  await context.addCookies([{ name: 'simba-lang', value: 'xx', url: BASE }]);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

for (const lang of ['fr', 'rw']) {
  test(`no serious accessibility problems in ${lang} on the home and shop pages`, async ({ page, context }) => {
    await context.addCookies([{ name: 'simba-lang', value: lang, url: BASE }]);
    for (const path of ['/', '/shop']) {
      await page.goto(path);
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
    }
  });
}
