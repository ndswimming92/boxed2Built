import { expect, test } from '@playwright/test';
import { signInAsAdmin, stubNetwork } from './support/jobCardStubs';

/**
 * What a few admin pages do with their data once it arrives: things that went
 * wrong, or could, when answers came back in an unlucky order.
 */

const job = (id: string, month: string) => ({
  id,
  business_id: 'biz-1',
  organization_id: 'org-1',
  client_name: 'Jo Sample',
  job_type: 'assembly',
  job_status: 'completed',
  date_completed: `2026-${month}-10`,
  created_at: `2026-${month}-10T12:00:00Z`,
  final_price: 250,
  hours_worked: 2,
  is_active: true,
  is_test: false,
});

const completion = (id: string, name: string) => ({
  id,
  job_id: `job-${id}`,
  completed_at: '2026-12-02T12:00:00Z',
  customer_name: name,
  is_customer_satisfied: true,
  final_price: 250,
  completion_checklist: [],
  photo_count: 0,
  completion_photos: [],
  admin_notes: `Notes about ${name}`,
  job: { client_phone: '615-555-0100', final_price: 250, payment_date: null, job_type: 'assembly' },
});

test('opening Forecasting leaves the saved settings alone, even when they arrive last', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  const mounted = await stubNetwork(page, {
    jobs: [job('job-1', '08'), job('job-2', '09'), job('job-3', '10')],
    tables: {
      ...tables,
      forecast_settings: [
        {
          id: 'settings-1',
          business_id: 'biz-1',
          forecast_months: 6,
          growth_rate_override: null,
          seasonality_enabled: false,
          model_preference: 'linear',
          confidence_level: 95,
        },
      ],
    },
  });
  await page.route('**/rest/v1/forecast_settings**', async (route) => {
    if (route.request().method() === 'GET') await new Promise((resolve) => setTimeout(resolve, 600));
    await route.fallback();
  });

  await page.goto('/tests/harness/admin-page.html?page=ForecastingPage');
  await expect(page.getByText('Forecast generated successfully!')).toBeVisible();

  const settingsWrites = () => mounted.writes.filter((write) => write.table === 'forecast_settings');
  expect(settingsWrites(), 'opening the page saves no settings').toEqual([]);

  // Asking for a forecast does save them, and saves the ones that were loaded.
  await page.getByRole('button', { name: 'Regenerate' }).click();
  await expect.poll(() => settingsWrites().length).toBe(1);
  expect(settingsWrites()[0].body).toMatchObject({ forecast_months: 6, model_preference: 'linear' });
});

test('a slow answer about one completed job never shows under another customer', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  await stubNetwork(page, {
    jobs: [],
    tables: { ...tables, job_completions: [completion('one', 'Ann First'), completion('two', 'Ben Second')] },
  });

  let releaseFirst = () => {};
  const held = new Promise<void>((resolve) => (releaseFirst = resolve));
  await page.route('**/rest/v1/job_completions**', async (route) => {
    if (route.request().url().includes('id=eq.one')) await held;
    await route.fallback();
  });

  await page.goto('/tests/harness/admin-page.html?page=CompletionsPage');

  await expect(page.getByText('Ann First')).toBeVisible();
  await page.getByRole('button', { name: /view/i }).nth(0).click();
  await expect(page.getByRole('heading', { name: 'Ann First', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).last().click();
  await page.getByRole('button', { name: /view/i }).nth(1).click();
  await expect(page.getByRole('heading', { name: 'Ben Second', level: 2 })).toBeVisible();

  const answered = page.waitForResponse((response) => response.url().includes('id=eq.one'));
  releaseFirst();
  await answered;
  await page.waitForTimeout(300);
  await expect(page.getByRole('heading', { name: 'Ben Second', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ann First', level: 2 })).toHaveCount(0);
});

for (const [query, shown] of [
  ['connected=google_business', 'google business connected successfully.'],
  ['connection_error=Access was refused', 'Access was refused'],
]) {
  test(`coming back from connecting an account shows how it went (${query.split('=')[0]})`, async ({ page }) => {
    const tables = await signInAsAdmin(page);
    await stubNetwork(page, { jobs: [], tables });
    await page.goto(`/tests/harness/admin-page.html?page=ConnectionsPage&query=${encodeURIComponent(query)}`);
    await expect(page.getByText(shown)).toBeVisible();
  });
}

const ticket = (id: string, subject: string) => ({
  id,
  organization_id: 'org-1',
  customer_id: `customer-${id}`,
  subject,
  status: 'open',
  priority: 'normal',
  last_admin_message_at: null,
  created_at: '2026-12-01T12:00:00Z',
  updated_at: '2026-12-01T12:00:00Z',
});

const ticketMessage = (ticketId: string, message: string) => ({
  id: `message-${ticketId}`,
  ticket_id: ticketId,
  customer_id: `customer-${ticketId}`,
  author_role: 'customer',
  message_body: message,
  is_internal: false,
  metadata: {},
  created_at: '2026-12-01T12:00:00Z',
});

for (const name of ['SupportQueuePage', 'portal/SupportPage']) {
  test(`one ticket's messages never show under another (${name})`, async ({ page }) => {
    const tables = await signInAsAdmin(page);
    await stubNetwork(page, {
      jobs: [],
      tables: {
        ...tables,
        support_tickets: [ticket('one', 'Wobbly desk'), ticket('two', 'Missing screws')],
        support_ticket_messages: [ticketMessage('one', 'The desk wobbles'), ticketMessage('two', 'Screws are missing')],
      },
    });

    let releaseFirst = () => {};
    const held = new Promise<void>((resolve) => (releaseFirst = resolve));
    await page.route('**/rest/v1/support_ticket_messages**', async (route) => {
      if (route.request().url().includes('ticket_id=eq.one')) await held;
      await route.fallback();
    });

    // The first ticket opens by itself; move on before its messages arrive.
    const askedForFirst = page.waitForRequest((request) => request.url().includes('ticket_id=eq.one'));
    await page.goto(`/tests/harness/admin-page.html?page=${name}`);
    await askedForFirst;
    await page.getByRole('button', { name: /Missing screws/ }).click();
    await expect(page.getByText('Screws are missing')).toBeVisible();

    const answered = page.waitForResponse((response) => response.url().includes('ticket_id=eq.one'));
    releaseFirst();
    await answered;
    await page.waitForTimeout(300);
    await expect(page.getByText('Screws are missing')).toBeVisible();
    await expect(page.getByText('The desk wobbles')).toHaveCount(0);

    // Going back to it shows its own.
    await page.getByRole('button', { name: /Wobbly desk/ }).click();
    await expect(page.getByText('The desk wobbles')).toBeVisible();
    await expect(page.getByText('Screws are missing')).toHaveCount(0);
  });
}

test('an admin sent back from a refused sign-in is told why, and trying again clears it', async ({ page }) => {
  await page.route('**/auth/v1/**', (route) => route.abort());
  await page.goto(
    `/tests/harness/admin-page.html?page=LoginPage&query=${encodeURIComponent('error_description=Access was refused')}`,
  );
  await expect(page.getByText('Access was refused')).toBeVisible();

  await page.getByLabel('Email Address').fill('owner@example.com');
  await page.getByLabel('Password', { exact: true }).fill('not-a-real-password');
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText('Access was refused')).toHaveCount(0);
});
