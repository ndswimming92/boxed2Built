import { test, expect } from '@playwright/test';

/**
 * The sales email sign-up on /news is one small button; the form only appears
 * in a dialog once a visitor asks for it, so it costs no room above the sales.
 */
test('the sales sign-up is a button that opens the form in a dialog', async ({ page }) => {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.goto('/tests/harness/news-public.html');

  const open = page.getByRole('button', { name: 'Email me new sales' });
  await expect(open).toBeVisible();
  const dialog = page.getByRole('dialog', { name: 'Get new furniture sales by email' });
  await expect(dialog).toBeHidden();

  await open.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Name')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await open.click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
});
