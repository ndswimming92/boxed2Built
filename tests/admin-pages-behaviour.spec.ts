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

const review = (over: object) => ({
  id: 'rev-1',
  business_id: 'biz-1',
  author_name: 'Cathy H.',
  review_body: 'Great work!',
  rating_value: 5,
  date_published: '2026-04-12',
  is_featured: false,
  is_verified: true,
  is_active: true,
  show_in_header: false,
  source: 'manual',
  google_review_id: null,
  ...over,
});

test('Check Google now reports what came in, and a Google review cannot be reworded', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  const mounted = await stubNetwork(page, {
    tables: {
      ...tables,
      customer_reviews: [review({}), review({ id: 'rev-2', author_name: 'Lee B.', source: 'google', google_review_id: 'g2' })],
    },
  });
  await page.route('**/functions/v1/sync-google-reviews', (route) =>
    route.fulfill({ json: { total: 11, added: 1, hidden: 0, unmatched: ['Cathy H.'] } }));
  await page.goto('/tests/harness/admin-page.html?page=ReviewsPage');

  await page.getByRole('button', { name: 'Check Google now' }).click();
  await expect(page.getByText('Checked 11 Google reviews: 1 new. Not found on Google: Cathy H.')).toBeVisible();

  const card = page.locator('div.rounded-xl', { hasText: 'From Google' });
  // Header toggle, edit and reply. No delete.
  await expect(card.getByRole('button')).toHaveCount(3);
  await card.getByRole('button').nth(1).click();
  await expect(page.locator('textarea[name="review_body"]')).toBeDisabled();
  await page.locator('input[name="is_active"]').uncheck();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Review updated!')).toBeVisible();
  const [write] = mounted.writes.filter((w) => w.table === 'customer_reviews');
  expect(write.body).toEqual({
    author_name: 'Lee B.', is_featured: false, is_verified: true, is_active: false, show_in_header: false,
  });
});

test('a gallery photo is sent to Google once, after a yes', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  const photo = (id: string, over: object) => ({
    id, business_id: 'biz-1', type: 'image', src: '/none.webp', title: id, category: 'photos', display_order: 1,
    is_active: true, show_on_website: true, eligible_for_social: true, created_at: '2026-11-01T00:00:00Z', ...over,
  });
  const mounted = await stubNetwork(page, {
    tables: {
      ...tables,
      gallery_items: [photo('Bunk bed', {}), photo('Desk', { google_posted_at: '2026-12-01T00:00:00Z' })],
      integration_connections: [{ provider: 'google_business', status: 'connected', external_resource_id: 'locations/2' }],
    },
  });
  await page.route('**/functions/v1/publish-google-photo', (route) => {
    expect(route.request().postDataJSON()).toEqual({ gallery_item_id: 'Bunk bed' });
    mounted.db.gallery_items[0].google_posted_at = '2026-12-29T00:00:00Z';
    return route.fulfill({ json: { success: true } });
  });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/tests/harness/admin-page.html?page=GalleryPage');

  await expect(page.getByRole('button', { name: 'Send to Google' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Send to Google' }).click();
  await expect(page.getByText('Sent to Google.')).toBeVisible();
  await expect(page.getByText('On your Google profile')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Send to Google' })).toHaveCount(0);
});

test('a reply is drafted, edited and only then sent to Google', async ({ page }) => {
  const tables = await signInAsAdmin(page);
  const mounted = await stubNetwork(page, {
    tables: {
      ...tables,
      customer_reviews: [review({ source: 'google', google_review_id: 'g1' }), review({ id: 'rev-2', author_name: 'Typed In' })],
    },
  });
  const calls: Record<string, string>[] = [];
  await page.route('**/functions/v1/reply-google-review', (route) => {
    const body = route.request().postDataJSON();
    calls.push(body);
    if (body.action === 'draft') return route.fulfill({ json: { draft: 'Thanks, Cathy.' } });
    if (calls.filter((c) => c.action === 'send').length === 1) {
      return route.fulfill({ status: 502, json: { error: 'Google is having trouble.' } });
    }
    mounted.db.customer_reviews[0].google_reply = body.comment;
    return route.fulfill({ json: { google_reply: body.comment } });
  });
  await page.goto('/tests/harness/admin-page.html?page=ReviewsPage');

  // Only the review that is on Google can be answered there.
  await page.getByRole('button', { name: 'Reply on Google' }).click();
  await expect(page.getByRole('button', { name: 'Send to Google' })).toBeDisabled();
  await page.getByRole('button', { name: 'Draft it for me' }).click();
  const box = page.locator('textarea[name="google_reply"]');
  await expect(box).toHaveValue('Thanks, Cathy.');
  await box.fill('Thanks so much, Cathy.');
  expect(calls.map((c) => c.action)).toEqual(['draft']);

  // A refusal keeps the words, so nothing has to be typed twice.
  await page.getByRole('button', { name: 'Send to Google' }).click();
  await expect(page.getByRole('alert')).toHaveText('Google is having trouble.');
  await expect(box).toHaveValue('Thanks so much, Cathy.');

  await page.getByRole('button', { name: 'Send to Google' }).click();
  await expect(page.getByText('Your reply to Cathy H. is on Google.')).toBeVisible();
  await expect(page.getByText('Thanks so much, Cathy.')).toBeVisible();
  expect(calls.at(-1)).toEqual({ action: 'send', review_id: 'rev-1', comment: 'Thanks so much, Cathy.' });
  await expect(page.getByRole('button', { name: 'Change reply' })).toHaveCount(1);
});
