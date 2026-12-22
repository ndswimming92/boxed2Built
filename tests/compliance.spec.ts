import { test, expect, type Page } from '@playwright/test';
import { signInAsPortalCustomer } from './support/jobCardStubs';

/**
 * Admin > Compliance. What these cover: live problems are shown first with what
 * to do, answers and statuses are saved with a date, editing a note does not
 * count as re-checking, and a failed load is never shown as a pass.
 */

type Row = Record<string, unknown>;

const FACTS = {
  checked_at: '2026-12-22T18:00:00Z',
  tables_total: 10,
  tables_without_rls: 0,
  photos_public: true,
  photos_listable: true,
  photos_total: 5,
  documents_public: false,
  past_retention: { inquiries: 0, customers: 0, jobs: 4, invoices: 0, photos: 0 },
  admins: { total: 3, password_only: 1, with_passkey: 2 },
  privacy_requests: { open: 0, late: 0 },
  last_audit_entry_at: new Date().toISOString(),
};

async function stub(page: Page, options: { rows?: Row[]; factsFail?: boolean; saveFails?: boolean } = {}) {
  const rows = (options.rows ?? []).map((row) => ({ ...row }));
  const writes: Row[] = [];
  const audit: Row[] = [];
  await page.route('**/rest/v1/admin_audit_logs*', (route) => {
    audit.push(route.request().postDataJSON() as Row);
    return route.fulfill({ status: 201, body: '' });
  });
  await page.route('**/rest/v1/rpc/get_compliance_facts', (route) =>
    options.factsFail
      ? route.fulfill({ status: 403, json: { message: 'not allowed' } })
      : route.fulfill({ json: FACTS }),
  );
  await page.route('**/rest/v1/compliance_item_status*', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') return route.fulfill({ json: rows });
    if (options.saveFails) return route.fulfill({ status: 403, json: { message: 'permission denied' } });
    const body = request.postDataJSON() as Row;
    writes.push(body);
    // As the database does it: columns that were not sent keep what they had.
    let row = rows.find((existing) => existing.item_key === body.item_key);
    if (!row) {
      row = { id: `row-${body.item_key}`, status: 'not_started', note: null, confirmed_at: null };
      rows.push(row);
    }
    Object.assign(row, body, { updated_at: new Date().toISOString() });
    return route.fulfill({ json: row });
  });
  return Object.assign(writes, { rows, audit });
}

const open = (page: Page) => page.goto('/tests/harness/compliance.html');

test('problems come first, with what to do', async ({ page }) => {
  await stub(page);
  await open(page);
  const checks = page.getByRole('region', { name: 'Live checks' }).getByRole('listitem');
  await expect(checks.first()).toContainText('Customer photos are private');
  await expect(checks.first()).toContainText('Fix now');
  await expect(checks.first()).toContainText('5 customer photos can be opened by anyone');
  await expect(page.getByText('3 of 7 need attention.')).toBeVisible();
  await expect(page.getByText('Probably does not apply')).toBeVisible();
  await page.screenshot({ path: 'test-results/compliance-desktop.png', fullPage: true });
});

test('answering the HIPAA question changes what is listed', async ({ page }) => {
  const writes = await stub(page);
  await open(page);
  const question = page.getByRole('listitem', { name: /patient information for a healthcare/ });
  const hipaaSection = page.getByRole('heading', { name: 'Needed for HIPAA' });
  await expect(hipaaSection).toHaveCount(0);

  await question.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(hipaaSection).toBeVisible();

  await question.getByRole('button', { name: 'No', exact: true }).click();
  await expect(hipaaSection).toHaveCount(0);
  await expect(page.getByText('Does not apply', { exact: true })).toBeVisible();
  expect(writes.map((write) => write.status)).toEqual(['done', 'not_applicable']);
  expect(writes[1].confirmed_at).toBeTruthy();
});

test('marking an item done dates it, and editing its note keeps that date', async ({ page }) => {
  const writes = await stub(page, {
    rows: [
      {
        id: 'row-access-review',
        organization_id: 'org-1',
        item_key: 'access-review',
        status: 'done',
        note: 'Two people',
        confirmed_at: '2026-01-05T18:00:00Z',
        updated_at: '2026-01-05T18:00:00Z',
      },
    ],
  });
  await open(page);

  const access = page.getByRole('listitem', { name: 'Everyone with access still needs it' });
  await expect(access.getByText('Check again', { exact: true })).toBeVisible();
  await access.getByLabel(/^Note/).fill('Three people');
  await access.getByRole('button', { name: 'Save note' }).click();
  await expect(access.getByRole('button', { name: 'Save note' })).toHaveCount(0);
  expect(writes[0].note).toBe('Three people');
  expect(writes.rows[0]).toMatchObject({ status: 'done', confirmed_at: '2026-01-05T18:00:00Z' });

  await access.getByRole('button', { name: 'I checked this today' }).click();
  await expect(access.getByText('Check again', { exact: true })).toHaveCount(0);
  expect(writes.rows[0]).toMatchObject({ status: 'done', note: 'Three people' });
  expect(writes[1].confirmed_at).not.toBe('2026-01-05T18:00:00Z');
});

const noted = (note: string | null) => ({
  id: 'row-access-review',
  organization_id: 'org-1',
  item_key: 'access-review',
  status: 'done',
  note,
  confirmed_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
});
const recheck = (page: Page) => page.getByRole('button', { name: 'Check again', exact: true }).click();

test('Check again shows a note that was changed somewhere else', async ({ page }) => {
  const writes = await stub(page, { rows: [noted(null)] });
  await open(page);
  const access = page.getByRole('listitem', { name: 'Everyone with access still needs it' });
  await expect(access.getByRole('button', { name: 'Add a note' })).toBeVisible();

  writes.rows[0].note = 'Added on my phone';
  await recheck(page);
  await expect(access.getByLabel(/^Note/)).toHaveValue('Added on my phone');

  writes.rows[0].note = 'Changed on my phone';
  await recheck(page);
  await expect(access.getByLabel(/^Note/)).toHaveValue('Changed on my phone');
  await expect(access.getByRole('button', { name: 'Save note' })).toHaveCount(0);
});

test('Check again keeps unsaved typing and warns about the newer note', async ({ page }) => {
  const writes = await stub(page, { rows: [noted('Old')] });
  await open(page);
  const access = page.getByRole('listitem', { name: 'Everyone with access still needs it' });
  await access.getByLabel(/^Note/).fill('Half typed');
  await expect(access.getByRole('status')).toHaveCount(0);

  writes.rows[0].note = 'Changed on my phone';
  await recheck(page);
  await expect(access.getByLabel(/^Note/)).toHaveValue('Half typed');
  await expect(access.getByRole('status')).toContainText('Changed on my phone');

  await access.getByRole('button', { name: 'Use the newer note' }).click();
  await expect(access.getByLabel(/^Note/)).toHaveValue('Changed on my phone');
  await expect(access.getByRole('status')).toHaveCount(0);
  await expect(access.getByRole('button', { name: 'Save note' })).toHaveCount(0);
});

test('changing a status on an old page keeps a newer note, and a note keeps a newer status', async ({ page }) => {
  const writes = await stub(page, { rows: [noted('Old')] });
  await open(page);
  const access = page.getByRole('listitem', { name: 'Everyone with access still needs it' });
  await expect(access.getByLabel(/^Note/)).toHaveValue('Old');

  writes.rows[0].note = 'Changed on my phone';
  await access.getByRole('combobox').selectOption('in_progress');
  await expect(access.getByLabel(/^Note/)).toHaveValue('Changed on my phone');
  expect(writes.rows[0]).toMatchObject({ status: 'in_progress', note: 'Changed on my phone', confirmed_at: null });

  writes.rows[0].status = 'not_started';
  await access.getByLabel(/^Note/).fill('Typed here');
  await access.getByRole('button', { name: 'Save note' }).click();
  await expect(access.getByRole('combobox')).toHaveValue('not_started');
  expect(writes.rows[0]).toMatchObject({ status: 'not_started', note: 'Typed here' });
});

test('a change is logged under the organization on screen, not the first one', async ({ page }) => {
  await signInAsPortalCustomer(page);
  await page.route('**/rest/v1/organization_members*', (route) =>
    route.fulfill({ json: [{ organization_id: 'org-other' }] }),
  );
  const writes = await stub(page);
  await open(page);
  const backups = page.getByRole('listitem', { name: 'The database is backed up automatically' });
  await backups.getByRole('combobox').selectOption('done');
  await expect.poll(() => writes.audit.length).toBe(1);
  expect(writes.audit[0]).toMatchObject({ organization_id: 'org-1', table_name: 'compliance_item_status' });
});

test('a failed check is an error, not a pass, and the checklist still works', async ({ page }) => {
  await stub(page, { factsFail: true });
  await open(page);
  await expect(page.getByRole('alert')).toContainText('Failed to run the live checks');
  await expect(page.getByText('items in place')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Security basics' })).toBeVisible();
});

test('a failed save says so and leaves the status alone', async ({ page }) => {
  await stub(page, { saveFails: true });
  await open(page);
  const backups = page.getByRole('listitem', { name: 'The database is backed up automatically' });
  await backups.getByRole('combobox').selectOption('done');
  await expect(page.getByRole('alert')).toContainText('Failed to save');
  await expect(backups.getByRole('combobox')).toHaveValue('not_started');
});

test('nothing runs off the side of a phone', async ({ page }) => {
  await stub(page);
  await page.setViewportSize({ width: 320, height: 780 });
  await open(page);
  await expect(page.getByRole('heading', { name: 'Live checks' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/compliance-phone.png', fullPage: true });
});
