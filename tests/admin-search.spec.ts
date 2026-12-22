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
  const searches: string[] = [];
  const phones: string[] = [];
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/jobs*', (route) => {
    phones.push(new URL(route.request().url()).searchParams.get('client_phone') ?? '');
    return route.fulfill({ json: [{ id: DANA.job_id }] });
  });
  await page.route('**/rest/v1/job_completions*', (route) => {
    const or = new URL(route.request().url()).searchParams.get('or');
    if (or) searches.push(or);
    return route.fulfill({ json: or ? [DANA] : [DANA, PAT], headers: { 'content-range': '0-1/2' } });
  });
  await page.goto('/tests/harness/job-card.html?view=completions');
  await expect(page.getByText('Pat Jones')).toBeVisible();
  return { searches, phones, box: page.getByPlaceholder('Search by customer name or phone...') };
}

test('a phone search finds the jobs first, then their completions', async ({ page }) => {
  const { searches, phones, box } = await openCompletions(page);
  await box.fill('615-555');
  await expect(page.getByText('Pat Jones')).toHaveCount(0);
  await expect(page.getByText('Dana Ruiz')).toBeVisible();
  expect(phones.at(-1)).toBe('match.6[^0-9]*1[^0-9]*5[^0-9]*5[^0-9]*5[^0-9]*5');
  expect(searches.at(-1)).toBe(`(customer_name.ilike."%615-555%",job_id.in.(${DANA.job_id}))`);
});

test('a name search does not touch phone numbers, and a comma is just text', async ({ page }) => {
  const { searches, phones, box } = await openCompletions(page);
  await box.fill('Ruiz, Dana');
  await expect(page.getByText('Pat Jones')).toHaveCount(0);
  expect(searches.at(-1)).toBe('(customer_name.ilike."%Ruiz, Dana%")');
  expect(phones).toEqual([]);
});
