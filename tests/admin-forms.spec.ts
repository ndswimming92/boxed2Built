import { expect, test } from '@playwright/test';
import { signInAsAdmin, stubNetwork } from './support/jobCardStubs';

/**
 * The pop-up forms on the admin pages: what they start with, and what they keep
 * hold of while they are being filled in.
 */

const row = (id: string, values: Record<string, unknown>) => ({
  id,
  business_id: 'biz-1',
  organization_id: 'org-1',
  is_active: true,
  is_test: false,
  created_at: '2026-12-01T12:00:00Z',
  updated_at: '2026-12-01T12:00:00Z',
  ...values,
});

const invoice = (id: string, values: Record<string, unknown> = {}) =>
  row(id, {
    invoice_number: `INV-${id}`,
    invoice_type: 'final',
    invoice_date: '2026-12-01',
    payment_terms: 'Net 30',
    due_date: '2026-12-20',
    client_name: 'Jo Sample',
    client_email: 'jo@example.com',
    client_phone: null,
    client_address: null,
    subtotal: 100,
    tax_rate: 0,
    tax_amount: 0,
    tax_override: false,
    total_amount: 100,
    amount_paid: 0,
    balance_due: 100,
    status: 'draft',
    notes: '',
    internal_notes: '',
    late_fee_enabled: false,
    ...values,
  });

test('a due date changed by hand is still there when the invoice is opened again', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  await stubNetwork(page, { jobs: [], tables: { ...tables, invoices: [invoice('one')] } });
  await page.goto('/tests/harness/admin-page.html?page=InvoicesPage');

  await page.getByRole('button', { name: 'INV-one', exact: true }).first().click();
  const dueDate = page.locator('input[name="dueDate"]');
  await expect(page.locator('select[name="paymentTerms"]')).toHaveValue('Net 30');
  await expect(dueDate).toHaveValue('2026-12-20');

  // Changing the terms still works out a new one.
  await page.locator('select[name="paymentTerms"]').selectOption('Net 15');
  await expect(dueDate).toHaveValue('2026-12-16');
});

test('"Custom URL" stays chosen after a page was picked', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  await stubNetwork(page, {
    jobs: [],
    tables: {
      ...tables,
      site_pages: [row('page-1', { title: 'Gallery', url_path: '/gallery', display_order: 1 })],
    },
  });
  await page.goto('/tests/harness/admin-page.html?page=QRCodesPage');
  await page.getByRole('button', { name: /Create/ }).first().click();

  const destination = page.locator('select[name="selectedOption"]');
  await destination.selectOption({ label: 'Gallery' });
  await expect(page.getByText(/\/gallery$/)).toBeVisible();

  await destination.selectOption({ label: 'Custom URL' });
  const address = page.locator('input[name="customUrl"]');
  await expect(address).toHaveValue('');
  await address.fill('https://example.com/offer');
  await expect(address).toHaveValue('https://example.com/offer');
  await expect(destination).toHaveValue('__custom__');

  // And back to a page again.
  await destination.selectOption({ label: 'Gallery' });
  await expect(address).toHaveCount(0);
});

test('someone who is not an admin is told so, then sent to sign in', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  await stubNetwork(page, { jobs: [], tables });
  await page.goto('/tests/harness/admin-page.html?page=ServicesPage&guarded=1');

  await expect(page.getByRole('heading', { name: 'Access Denied' })).toBeVisible({ timeout: 2500 });
  await expect(page.getByText('Left the page')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Access Denied' })).toHaveCount(0);
});

test("the upload form never lists one customer's jobs under another", async ({ page }) => {
  const tables = await signInAsAdmin(page);
  await stubNetwork(page, {
    jobs: [
      row('job-1', { customer_id: 'customer-1', job_type: 'Desk for Jo' }),
      row('job-2', { customer_id: 'customer-2', job_type: 'Crib for Sam' }),
    ],
    tables: {
      ...tables,
      customers: [row('customer-1', { full_name: 'Jo Sample' }), row('customer-2', { full_name: 'Sam Example' })],
    },
  });

  let releaseFirst = () => {};
  const held = new Promise<void>((resolve) => (releaseFirst = resolve));
  await page.route('**/rest/v1/jobs**', async (route) => {
    if (route.request().url().includes('customer_id=eq.customer-1')) await held;
    await route.fallback();
  });

  await page.goto('/tests/harness/admin-page.html?page=AdminDocumentsPage');
  await page.getByRole('button', { name: 'Upload Document' }).click();
  const form = page.locator('form').filter({ hasText: 'Customer' });
  const customer = form.locator('select').first();
  await customer.selectOption('customer-1');
  await customer.selectOption('customer-2');
  await expect(form.getByRole('option', { name: /Crib for Sam/ })).toHaveCount(1);

  const answered = page.waitForResponse((response) => response.url().includes('customer_id=eq.customer-1'));
  releaseFirst();
  await answered;
  await page.waitForTimeout(300);
  await expect(form.getByRole('option', { name: /Crib for Sam/ })).toHaveCount(1);
  await expect(form.getByRole('option', { name: /Desk for Jo/ })).toHaveCount(0);
});

test('the subscription form starts fresh each time it opens, and stays open', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  await stubNetwork(page, { jobs: [], tables });
  await page.goto('/tests/harness/admin-page.html?page=BurnRatePage');

  const open = page.getByRole('button', { name: 'Add Subscription' }).first();
  const name = page.locator('input[name="name"]');
  await open.click();
  await name.fill('Sample tool');
  await page.locator('input[name="amount"]').fill('12');
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByText('Subscription saved.')).toBeVisible();
  await expect(name).toHaveCount(0);

  await open.click();
  await expect(name).toHaveValue('');
  await expect(page.getByText('Subscription saved successfully!')).toHaveCount(0);
  await page.waitForTimeout(1000);
  await expect(name).toBeVisible();
});

for (const { button, table, field, value } of [
  { button: 'Add Subscription', table: 'business_subscriptions', field: 'amount', value: '12' },
  { button: 'Update Balance', table: 'business_balance_snapshots', field: 'balance', value: '500' },
]) {
  test(`a failed save says so and keeps what was typed (${button})`, async ({ page }) => {
    const tables = await signInAsAdmin(page);
    await stubNetwork(page, { jobs: [], tables });
    await page.route(`**/rest/v1/${table}**`, (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 500, json: { message: 'No' } })
        : route.fallback(),
    );
    await page.goto('/tests/harness/admin-page.html?page=BurnRatePage');

    await page.getByRole('button', { name: button }).first().click();
    const name = page.locator('input[name="name"]');
    if (await name.count()) await name.fill('Sample tool');
    await page.locator(`input[name="${field}"]`).fill(value);
    await page.locator('form button[type="submit"]').click();

    await expect(page.getByText(/^Failed to (save|update)/)).toBeVisible();
    await expect(page.locator(`input[name="${field}"]`)).toHaveValue(value);
  });
}

test('a quote can be sent again as soon as its wait runs out', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  const sentAt = new Date(Date.now() - (10 * 60 - 7) * 1000).toISOString();
  await stubNetwork(page, {
    jobs: [row('job-1', { client_id: 'client-1', client_name: 'Jo Sample', job_type: 'assembly', job_status: 'quoted' })],
    tables: {
      ...tables,
      clients: [
        row('client-1', {
          name: 'Jo Sample',
          email: 'jo@example.com',
          tags: [],
          job_count: 1,
          total_revenue: 0,
          client_status: 'active',
          client_value_tier: 'standard',
          last_quote_email_sent_at: sentAt,
          last_invoice_email_sent_at: null,
        }),
      ],
    },
  });
  await page.goto('/tests/harness/admin-page.html?page=ClientsPage');
  await page.getByRole('cell', { name: /Jo Sample/ }).first().click();
  await page.locator('select').filter({ hasText: 'Choose a job' }).selectOption('job-1');

  const waiting = page.getByText(/Can resend after cooldown/);
  await expect(waiting).toBeVisible();
  await expect(waiting).toHaveCount(0);
});
