import { test, expect } from '@playwright/test';

/**
 * After paying, a customer should see how to reach the business. The page asked
 * for a column that does not exist, so the database refused and the phone, email
 * and slogan never showed. The stub refuses unknown columns the same way.
 */

const BUSINESS: Record<string, string | null> = {
  name: 'Boxed2Built',
  phone: '(615) 555-0100',
  email: 'hello@example.com',
  logo_url: null,
  slogan: 'Turning boxes into comfort',
};

test('the thank-you page shows how to reach the business', async ({ page }) => {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/rpc/get_invoice_receipt', (route) =>
    route.fulfill({
      json: { id: 'inv-1', invoice_number: 'INV-1', client_name: 'Dana Ruiz', total_amount: 185, business_id: 'biz-1' },
    }),
  );
  await page.route('**/rest/v1/business_info*', (route) => {
    const columns = (new URL(route.request().url()).searchParams.get('select') ?? '').split(',');
    const unknown = columns.find((column) => !(column in BUSINESS));
    return unknown
      ? route.fulfill({ status: 400, json: { code: '42703', message: `column ${unknown} does not exist` } })
      : route.fulfill({ json: [BUSINESS] });
  });

  await page.goto('/tests/harness/invoice-thank-you.html');
  await expect(page.getByRole('heading', { name: 'Payment Received!' })).toBeVisible();
  await expect(page.getByText('INV-1')).toBeVisible();
  await expect(page.getByRole('link', { name: '(615) 555-0100' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'hello@example.com' })).toBeVisible();
  await expect(page.getByText('Turning boxes into comfort')).toBeVisible();
});
