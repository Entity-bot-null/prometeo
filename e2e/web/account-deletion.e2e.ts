import { createAccount } from './support/accounts.js';
import { expect, test } from '../support/fixtures.js';

// Deleting the account from the account page (docs/adr/0012-account-deletion.md):
// for good, at once, every session signed out, the browser's cookies cleared.
// A fresh account per test: the seeded ones stay for the other specs.
const REFRESH_COOKIE = '__Host-refresh_token';

test('deletes the account for good after the password and the confirmation', async ({ page }) => {
  const account = createAccount('Leaving Soon');
  await page.goto('/app/sign-in');
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: `Welcome, ${account.name}` })).toBeVisible();

  await page.goto('/app/account');
  const form = page.getByRole('form', { name: 'Delete your account' });
  // A wrong password changes nothing.
  await form.getByLabel('Password', { exact: true }).fill('not-the-password');
  await form
    .getByRole('checkbox', { name: 'I understand that my account is deleted for good.' })
    .check();
  await form.getByRole('button', { name: 'Delete account' }).click();
  await expect(form.getByText('Your password is not correct.')).toBeVisible();

  await form.getByLabel('Password', { exact: true }).fill(account.password);
  await form.getByRole('button', { name: 'Delete account' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole('status')).toContainText('Your account was deleted.');
  await expect
    .poll(async () => (await page.context().cookies()).map((cookie) => cookie.name))
    .not.toContain(REFRESH_COOKIE);

  // Gone: its password no longer signs anyone in.
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password.');
});
