import { test, expect, type Page } from '@playwright/test';

/**
 * The scroll rail beside the news cards. It must sit in the empty margin and
 * never cover a card, whatever the window width.
 */

const COUNT = 24;
const ROWS = Array.from({ length: COUNT }, (_, i) => ({
  id: String(i + 1),
  organization_id: 'org-1',
  title: `Store ${i + 1}: 20% off orders of $4,000 or more, through the end of the month`,
  summary: 'The sale takes 20% off larger orders. Some exclusions apply. Confirm details with the store. '.repeat(3),
  source_name: `Store ${i + 1}`,
  source_url: `https://example.com/${i + 1}`,
  topic: 'deals',
  source_published_on: '2026-10-06',
  ends_on: null,
  store_name: `Store ${i + 1}`,
  store_slug: `store-${i + 1}`,
  sale_scope: 'local',
  furniture_types: [],
  status: 'published',
  published_at: '2026-10-01T12:00:00Z',
  created_at: '2026-10-01T11:00:00Z',
  updated_at: '2026-10-01T11:00:00Z',
}));

async function open(page: Page, width: number, rows = ROWS) {
  await page.setViewportSize({ width, height: 900 });
  await page.route('**/rest/v1/rpc/news_sale_filter_options*', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/news_items*', (route) => {
    // Today's items are asked for on their own; these are all older.
    const today = new URL(route.request().url()).searchParams.get('published_at')?.startsWith('gte.');
    const json = today ? [] : rows;
    return route.fulfill({
      json,
      headers: { 'content-range': `0-${Math.max(json.length - 1, 0)}/${json.length}` },
    });
  });
  await page.goto('/tests/harness/news-public.html?topic=all');
  // Longer lists open with only their first cards showing.
  if (rows.length > 12) await page.getByRole('button', { name: `Show all ${rows.length}` }).click();
  await expect(page.locator('[data-news-card]')).toHaveCount(rows.length);
  await page.evaluate(() => window.scrollTo(0, 0));
}

const rail = (page: Page) =>
  page.locator('[role="progressbar"][aria-label="Scroll progress through news"]');

const scrollToCard = (page: Page, index: number) =>
  page.locator('[data-news-card]').nth(index).evaluate((el) => el.scrollIntoView({ block: 'center' }));

/** The rail starts hidden and fades in, so a look straight after scrolling would always pass. */
async function expectStaysHidden(page: Page) {
  await page.waitForTimeout(700);
  await expect(rail(page)).toHaveCSS('opacity', '0');
}

for (const width of [900, 1280, 1520, 1920]) {
  test(`the rail sits clear of the cards at ${width}px`, async ({ page }) => {
    await open(page, width);
    await scrollToCard(page, COUNT / 2);
    await expect(rail(page)).toHaveCSS('opacity', '1');

    const railBox = (await rail(page).boundingBox())!;
    const cardRight = await page
      .locator('[data-news-card]')
      .evaluateAll((els) => Math.max(...els.map((el) => el.getBoundingClientRect().right)));
    expect(railBox.x).toBeGreaterThanOrEqual(cardRight + 8);
    expect(railBox.x + railBox.width).toBeLessThanOrEqual(width);
  });
}

test('the rail is not shown when the margin is too narrow for it', async ({ page }) => {
  await open(page, 1050);
  await scrollToCard(page, COUNT / 2);
  await expectStaysHidden(page);
});

test('the rail is not shown for a list that fits on the screen', async ({ page }) => {
  await open(page, 1520, ROWS.slice(0, 2));
  await scrollToCard(page, 0);
  await expectStaysHidden(page);
});

test('the rail counts from the first story to the last', async ({ page }) => {
  await open(page, 1520);
  await expect(rail(page)).toHaveAttribute('aria-valuetext', `Story 1 of ${COUNT}`);
  await page
    .locator('[data-news-card]')
    .last()
    .evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await expect(rail(page)).toHaveAttribute('aria-valuetext', `Story ${COUNT} of ${COUNT}`);
});
