import { randomBytes } from 'node:crypto';
import { expect, type Page } from '@playwright/test';

/** A fresh Rwandan-style phone number for each run, so tests never collide with old data. */
export function uniquePhone(): string {
  return `079${String(Date.now()).slice(-7)}`;
}

/** A throwaway password for a test account, made fresh on every run (never written in the code). */
export function throwawayPassword(): string {
  return randomBytes(12).toString('base64url');
}

/**
 * Fails the test on browser errors (React hydration problems, crashes).
 * Map tiles cannot load in a sandbox without internet, so failed tile downloads are ignored.
 */
export function watchConsole(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (text.includes('Failed to load resource')) return;
    errors.push(text);
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

export async function logIn(page: Page, phone: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Phone number').fill(phone);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
