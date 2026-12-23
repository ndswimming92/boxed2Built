import { test, expect, type Page } from '@playwright/test';

/**
 * Searching Job Completions by name or phone. The database refused every search
 * here, because the filter named a column on another table. These check what is
 * asked of the database, since the answer comes from there.
 */

const completion = (id: string, name: string, phone: string) => ({
  id,
  job_id: `job-${id}`,
  customer_name: name,
  completed_at: '2026-10-01T15:00:00Z',
  is_customer_satisfied: true,
  final_price: 100,
  completion_checklist: [],
  photo_count: 0,
  job: { client_phone: phone, final_price: 100, payment_date: null, job_type: 'Furniture Assembly' },
});
const DANA = completion('1', 'Dana Ruiz', '(615) 555-0111');
const PAT = completion('2', 'Pat Jones', '(931) 555-0122');

async function openCompletions(page: Page) {
  const searches: URLSearchParams[] = [];
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/job_completions*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const searching = params.has('or') || params.has('job.client_phone');
    if (searching) searches.push(params);
    return route.fulfill({ json: searching ? [DANA] : [DANA, PAT], headers: { 'content-range': '0-1/2' } });
  });
  await page.goto('/tests/harness/job-card.html?view=completions');
  await expect(page.getByText('Pat Jones')).toBeVisible();
  return { searches, box: page.getByPlaceholder('Search by customer name or phone...') };
}

test('a phone search matches the number on the job, however many jobs there are', async ({ page }) => {
  const { searches, box } = await openCompletions(page);
  await box.fill('615-555');
  await expect(page.getByText('Pat Jones')).toHaveCount(0);
  await expect(page.getByText('Dana Ruiz')).toBeVisible();
  // The old list clears as soon as the search starts, before its request is seen.
  await expect.poll(() => searches.length).toBeGreaterThan(0);
  const search = searches.at(-1)!;
  expect(search.get('job.client_phone')).toBe('match.6[^0-9]*1[^0-9]*5[^0-9]*5[^0-9]*5[^0-9]*5');
  // Without !inner every completion comes back, with only its job left blank.
  expect(search.get('select')).toContain('job:jobs!job_id!inner(');
  expect(search.has('or')).toBe(false);
});

test('a name search does not touch phone numbers, and a comma is just text', async ({ page }) => {
  const { searches, box } = await openCompletions(page);
  await box.fill('Ruiz, Dana');
  await expect(page.getByText('Pat Jones')).toHaveCount(0);
  await expect.poll(() => searches.length).toBeGreaterThan(0);
  const search = searches.at(-1)!;
  expect(search.get('or')).toBe('(customer_name.ilike."%Ruiz, Dana%")');
  expect(search.has('job.client_phone')).toBe(false);
});
