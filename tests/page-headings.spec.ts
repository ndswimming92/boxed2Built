import { test, expect, type Page } from '@playwright/test';

/** Admin > Page Headings: the list of possible H1s per page, and which one is live. */

type Row = Record<string, unknown>;

const option = (id: string, page_path: string, heading: string, extra: Row = {}): Row => ({
  id,
  organization_id: 'org-1',
  page_path,
  slot: 'h1',
  heading,
  reason: null,
  is_live: false,
  went_live_at: null,
  created_at: '2026-12-21T12:00:00Z',
  updated_at: '2026-12-21T12:00:00Z',
  ...extra,
});

async function stub(page: Page, rows: Row[], searches: (body: Row) => unknown = () => ({ connected: false })) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'boxed2built.auth.token',
      JSON.stringify({
        access_token: 'test-token',
        refresh_token: 'test-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: { id: 'user-1', email: 'admin@example.com' },
      }),
    );
  });
  await page.route('**/functions/v1/page-heading-searches', (route) =>
    route.fulfill({ json: searches(route.request().postDataJSON() as Row) }),
  );
  const calls: { method: string; body: unknown }[] = [];
  await page.route(/\/rest\/v1\/(rpc\/set_live_page_heading|page_heading_options)(\?|$)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET') return route.fulfill({ json: rows });

    const body = request.postDataJSON() as Row | null;
    calls.push({ method: request.method(), body });
    if (url.pathname.includes('/rpc/')) {
      for (const row of rows) {
        if (row.page_path !== body!.p_page_path || row.slot !== body!.p_slot) continue;
        row.is_live = row.id === body!.p_option_id;
        if (row.is_live) row.went_live_at = '2026-12-21T18:00:00Z';
      }
      return route.fulfill({ status: 204 });
    }
    if (request.method() === 'POST') {
      if (rows.some((row) => row.heading === body!.heading)) {
        return route.fulfill({ status: 409, json: { code: '23505', message: 'duplicate key' } });
      }
      const row = option('new', body!.page_path as string, body!.heading as string, { slot: body!.slot, reason: body!.reason });
      rows.push(row);
      return route.fulfill({ status: 201, json: row });
    }
    const id = url.searchParams.get('id')?.replace('eq.', '');
    const index = rows.findIndex((row) => row.id === id);
    if (request.method() === 'DELETE') return route.fulfill({ json: rows.splice(index, 1) });
    return route.fulfill({ json: Object.assign(rows[index], body) });
  });
  return calls;
}

const seed = () => [
  option('a', '/', 'IKEA & Flat-Pack Assembly in Spring Hill, TN', { reason: 'Puts brand names in the heading.' }),
  option('b', '/', 'Furniture Assembly in Spring Hill & Middle Tennessee'),
  option('d', '/', 'Local Furniture Assembler vs. Marketplace Apps', { slot: 'h2:compare' }),
  option('c', '/gallery', 'Furniture Assembly Photos From Spring Hill, TN'),
];

test('makes an option live and goes back to the original', async ({ page }) => {
  const calls = await stub(page, seed());
  await page.goto('/tests/harness/page-headings.html');

  const live = page.getByRole('region', { name: 'Live now' });
  await expect(live).toContainText('Furniture Assembly in Spring Hill, TN');
  await expect(live).toContainText('original heading');
  await expect(live).toContainText('Targets the same search as');
  await expect(page.getByText('Furniture Assembly Photos From')).toHaveCount(0);

  await page.getByRole('listitem', { name: /^IKEA/ }).getByRole('button', { name: 'Make live' }).click();
  await expect(live).toContainText('IKEA & Flat-Pack Assembly in Spring Hill, TN');
  await expect(live).toContainText('since Dec 21, 2026');
  await page.screenshot({ path: 'test-results/page-headings-desktop.png', fullPage: true });

  await page.getByRole('button', { name: 'Go back to this' }).click();
  await expect(live).toContainText('original heading');
  expect(calls.map((call) => call.body)).toEqual([
    { p_organization_id: 'org-1', p_page_path: '/', p_slot: 'h1', p_option_id: 'a' },
    { p_organization_id: 'org-1', p_page_path: '/', p_slot: 'h1', p_option_id: null },
  ]);
});

test('adds, edits and deletes options', async ({ page }) => {
  await stub(page, seed());
  await page.goto('/tests/harness/page-headings.html');
  await page.getByLabel('Page', { exact: true }).selectOption('/gallery');

  const input = page.getByLabel('Add your own heading');
  await input.fill('Furniture Assembly Photos From Spring Hill, TN');
  await page.getByRole('button', { name: 'Add to list' }).click();
  await expect(page.getByRole('alert')).toContainText('already on the list');

  await input.fill('  Before &  After Assembly Photos ');
  await page.getByRole('button', { name: 'Add to list' }).click();
  const added = page.getByRole('listitem', { name: 'Before & After Assembly Photos' });
  await expect(added).toBeVisible();
  await expect(input).toHaveValue('');

  await added.getByRole('button', { name: /^Edit/ }).click();
  await page.getByLabel('Edit heading').fill('Assembly Photos in Franklin, TN');
  await page.getByRole('button', { name: 'Save' }).click();
  const edited = page.getByRole('listitem', { name: 'Assembly Photos in Franklin, TN' });
  await expect(edited).toBeVisible();

  page.on('dialog', (dialog) => dialog.accept());
  await edited.getByRole('button', { name: /^Delete/ }).click();
  await expect(edited).toHaveCount(0);
});

test('changes a section heading without touching the main one', async ({ page }) => {
  const calls = await stub(page, seed());
  await page.goto('/tests/harness/page-headings.html');
  await page.getByLabel('Heading', { exact: true }).selectOption('h2:compare');

  const live = page.getByRole('region', { name: 'Live now' });
  await expect(live).toContainText('Why Choose Boxed2Built Instead of a Marketplace App?');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Make live' }).click();
  await expect(live).toContainText('Local Furniture Assembler vs. Marketplace Apps');
  expect(calls[0].body).toEqual({ p_organization_id: 'org-1', p_page_path: '/', p_slot: 'h2:compare', p_option_id: 'd' });

  await page.getByLabel('Heading', { exact: true }).selectOption('h1');
  await expect(live).toContainText('original heading');
});

test('headings stop at 60 characters', async ({ page }) => {
  await stub(page, seed());
  await page.goto('/tests/harness/page-headings.html');
  const input = page.getByLabel('Add your own heading');
  await input.pressSequentially('x'.repeat(70));
  await expect(input).toHaveValue('x'.repeat(60));
  await expect(page.getByText('60 of 60 characters')).toBeVisible();
});

const searchData = (body: Row) =>
  body.suggest
    ? { headings: [{ heading: 'Furniture Assemblers Near Spring Hill, TN', reason: 'Based on "furniture assemblers near me".' }] }
    : {
        connected: true,
        days: 90,
        searches: [
          { query: 'furniture assemblers near me', clicks: 2, impressions: 1240, position: 14.2 },
          { query: 'ikea assembly spring hill tn', clicks: 6, impressions: 85, position: 5.1 },
        ],
      };

test('offers to connect Search Console', async ({ page }) => {
  await stub(page, seed());
  await page.route('**/functions/v1/google-business-oauth-start', (route) =>
    route.fulfill({ json: { url: '/tests/harness/page-headings.html?google' } }),
  );
  await page.goto('/tests/harness/page-headings.html');
  await page.getByRole('button', { name: 'Connect Search Console' }).click();
  await expect(page).toHaveURL(/\?google$/);
});

test('suggests headings from real searches and adds one, not live', async ({ page }) => {
  const sent: Row[] = [];
  const calls = await stub(page, seed(), (body) => {
    sent.push(body);
    return searchData(body);
  });
  await page.goto('/tests/harness/page-headings.html');
  await expect(page.getByRole('row', { name: /furniture assemblers near me 1,240 2 14.2/ })).toBeVisible();

  await page.getByRole('button', { name: 'Suggest headings from searches' }).click();
  const suggestions = page.getByRole('list', { name: 'Suggested headings' });
  await expect(suggestions).toContainText('Based on "furniture assemblers near me".');
  await page.screenshot({ path: 'test-results/page-headings-searches.png', fullPage: true });
  expect(sent.at(-1)).toMatchObject({ suggest: true, page_path: '/', slot: 'h1' });
  expect(sent.at(-1)!.existing).toContain('IKEA & Flat-Pack Assembly in Spring Hill, TN');

  await suggestions.getByRole('button', { name: /^Add Furniture Assemblers/ }).click();
  const added = page.getByRole('listitem', { name: 'Furniture Assemblers Near Spring Hill, TN' });
  await expect(added.getByRole('button', { name: 'Make live' })).toBeVisible();
  await expect(suggestions).toHaveCount(0);
  expect(calls[0].body).toMatchObject({ slot: 'h1', reason: 'Based on "furniture assemblers near me".' });
});

test('shows a Search Console failure and keeps the rest of the page working', async ({ page }) => {
  await stub(page, seed());
  await page.route('**/functions/v1/page-heading-searches', (route) =>
    route.fulfill({ status: 404, json: { error: 'No access to boxed2built.com in Search Console.' } }),
  );
  await page.goto('/tests/harness/page-headings.html');
  await expect(page.getByRole('alert')).toContainText('No access to boxed2built.com');
  await expect(page.getByRole('button', { name: 'Make live' }).first()).toBeEnabled();
});

test('fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await stub(page, seed(), searchData);
  await page.goto('/tests/harness/page-headings.html');
  await expect(page.getByRole('button', { name: 'Make live' }).first()).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: 'test-results/page-headings-phone.png', fullPage: true });
});

test('shows a load failure instead of an empty list', async ({ page }) => {
  await page.route(/\/rest\/v1\/page_heading_options/, (route) =>
    route.fulfill({ status: 403, json: { message: 'permission denied' } }),
  );
  await page.goto('/tests/harness/page-headings.html');
  await expect(page.getByRole('alert')).toContainText('permission denied');
});
