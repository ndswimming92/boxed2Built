import { test, expect, type Page } from '@playwright/test';

/**
 * Admin > Site Design Review shows the weekly design review: scores, why, page
 * by page, and suggested changes the owner can approve. What these cover is that
 * the latest review is shown with its change from the week before, that
 * approving or dismissing writes only `status` (and the owner's note), that a
 * change already in a pull request cannot be touched, and that saved links are
 * never rendered as something dangerous.
 */

type Row = Record<string, unknown>;

const criteria = [
  { key: 'first_impression', label: 'First impression', weight: 15, score: 8, reason: 'The hero photo and headline say what the business does within a second.' },
  { key: 'layout', label: 'Layout & spacing', weight: 15, score: 7, reason: 'Sections are well spaced on desktop but crowd together on the services page.' },
  { key: 'typography', label: 'Typography', weight: 10, score: 8, reason: 'Two typefaces, consistent heading sizes.' },
  { key: 'color', label: 'Color & contrast', weight: 10, score: 6, reason: 'Gold text on white in the footer is hard to read.' },
  { key: 'imagery', label: 'Photos & imagery', weight: 10, score: 9, reason: 'Real job photos throughout.' },
  { key: 'call_to_action', label: 'Calls to action', weight: 15, score: 7, reason: 'Book buttons are clear but compete with three other buttons on the home page.' },
  { key: 'consistency', label: 'Consistency', weight: 10, score: 8, reason: 'Cards and buttons match across pages.' },
  { key: 'mobile', label: 'Phone experience', weight: 15, score: 6, reason: 'The sticky header covers a third of the screen on small phones.' },
];

const REVIEW_NEW: Row = {
  id: 'review-2',
  organization_id: 'org-1',
  reviewed_on: '2026-12-14',
  overall_score: 74,
  mobile_score: 69,
  desktop_score: 80,
  headline: 'Polished on desktop, cramped on phones',
  summary: 'The site looks professional and trustworthy with real job photos.\nOn phones the header and stacked buttons push the main message below the fold.',
  strengths: 'Real photos of finished jobs.\nConsistent navy and gold branding.',
  weaknesses: 'Sticky header too tall on phones.\nLow-contrast footer text.',
  score_change_note: 'Up 3: the gift cards page hero was fixed.',
  criteria,
  pages_reviewed: 14,
  source: 'live',
  source_note: null,
  commit_sha: 'fcbeb7d543b19c78cf0369ce50671ba602e4874f',
  created_at: '2026-12-14T11:50:00Z',
};

const REVIEW_OLD: Row = {
  ...REVIEW_NEW,
  id: 'review-1',
  reviewed_on: '2026-12-07',
  overall_score: 71,
  mobile_score: 66,
  desktop_score: 78,
  score_change_note: null,
  created_at: '2026-12-07T11:50:00Z',
};

const page = (path: string, page_name: string, device: string, score: number, notes: string | null): Row => ({
  id: `${path}-${device}`,
  organization_id: 'org-1',
  review_id: 'review-2',
  path,
  page_name,
  device,
  score,
  notes,
  created_at: '2026-12-14T11:50:00Z',
});

const PAGES: Row[] = [
  page('/', 'Home', 'mobile', 70, 'Header takes a third of the screen; the book button sits below the fold.'),
  page('/', 'Home', 'desktop', 84, 'Strong hero; four buttons compete for attention.'),
  page('/services', 'Services', 'mobile', 62, 'Service cards run together with no spacing.'),
  page('/services', 'Services', 'desktop', 76, null),
  page('/gift-cards', 'Gift cards', 'mobile', 78, null),
  page('/gift-cards', 'Gift cards', 'desktop', 82, null),
];

const suggestionBase = {
  organization_id: 'org-1',
  first_review_id: 'review-1',
  last_seen_review_id: 'review-2',
  device: 'both',
  effort: 'small',
  priority: 'medium',
  status: 'suggested',
  status_changed_at: null,
  status_changed_by: null,
  owner_note: null,
  pr_url: null,
  run_note: null,
  created_at: '2026-12-07T11:50:00Z',
  updated_at: '2026-12-14T11:50:00Z',
};

const S_HEADER: Row = {
  ...suggestionBase,
  id: 's-1',
  key: 'shorter-mobile-header',
  title: 'Make the phone header shorter',
  page_path: '/',
  device: 'mobile',
  area: 'mobile',
  why: 'The sticky header is 180px tall on a 667px screen.\nCustomers see less of the headline and the book button.',
  change: 'Hide the tagline under 640px.\nReduce logo height to 40px.',
  score_gain: 4,
  priority: 'high',
};

const S_FOOTER: Row = {
  ...suggestionBase,
  id: 's-2',
  key: 'footer-contrast',
  title: 'Darken the footer link color',
  page_path: '/',
  area: 'color',
  why: 'Gold on white measures 2.1:1 contrast.',
  change: 'Use the darker gold for footer links.',
  score_gain: 2,
};

const S_PR: Row = {
  ...suggestionBase,
  id: 's-3',
  key: 'services-card-spacing',
  title: 'Add space between service cards',
  page_path: '/services',
  area: 'layout',
  why: 'Cards touch on phones.',
  change: 'Add a 16px gap.',
  score_gain: 3,
  status: 'pr_open',
  pr_url: 'https://github.com/ndswimming92/boxed2built/pull/123',
  run_note: 'Opened a pull request on Dec 14. Build passed.',
};

const S_BAD_LINK: Row = {
  ...suggestionBase,
  id: 's-4',
  key: 'bad-link',
  title: 'Saved with a bad link',
  page_path: '//evil.example',
  area: 'content',
  why: 'x',
  change: 'y',
  score_gain: 0,
  status: 'done',
  pr_url: 'javascript:alert(1)',
};

interface Write {
  table: string;
  method: string;
  id: string | null;
  body: unknown;
}

async function stubReview(page: Page, data: { reviews?: Row[]; pages?: Row[]; suggestions?: Row[] }) {
  const writes: Write[] = [];
  const tables: Record<string, Row[]> = {
    site_reviews: (data.reviews ?? []).map((row) => ({ ...row })),
    site_review_pages: (data.pages ?? []).map((row) => ({ ...row })),
    site_review_suggestions: (data.suggestions ?? []).map((row) => ({ ...row })),
  };

  await page.route(/\/rest\/v1\/(site_reviews|site_review_pages|site_review_suggestions)(\?|$)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const table = url.pathname.split('/').pop() as string;
    const rows = tables[table];
    const eq = (name: string) => /^eq\.(.+)$/.exec(url.searchParams.get(name) ?? '')?.[1] ?? null;

    if (request.method() === 'GET') {
      const review = eq('review_id');
      return route.fulfill({
        json: rows.filter(
          (row) => row.organization_id === eq('organization_id') && (!review || row.review_id === review),
        ),
      });
    }

    const body = request.postDataJSON();
    writes.push({ table, method: request.method(), id: eq('id'), body });
    if (request.method() !== 'PATCH' || table !== 'site_review_suggestions') {
      return route.fulfill({ status: 403, json: { message: 'permission denied' } });
    }
    const row = rows.find((candidate) => candidate.id === eq('id'));
    if (!row) return route.fulfill({ json: null });
    Object.assign(row, body);
    return route.fulfill({ json: row });
  });

  return writes;
}

test('shows the latest score, why, and page scores', async ({ page }) => {
  await stubReview(page, { reviews: [REVIEW_OLD, REVIEW_NEW], pages: PAGES, suggestions: [S_HEADER, S_FOOTER, S_PR] });
  await page.goto('/tests/harness/site-review.html');

  await expect(page.getByRole('heading', { name: 'Polished on desktop, cramped on phones' })).toBeVisible();
  await expect(page.getByText('+3 since last review').first()).toBeVisible();
  await expect(page.getByText('Gold text on white in the footer is hard to read.')).toBeVisible();
  await expect(page.getByText('Service cards run together with no spacing.')).toBeVisible();
  await expect(page.getByText('could add about')).toContainText('9 points');
  await page.screenshot({ path: 'test-results/site-review-desktop.png', fullPage: true });
});

test('the link at the top jumps to the suggested changes', async ({ page }) => {
  await stubReview(page, { reviews: [REVIEW_NEW], pages: PAGES, suggestions: [S_HEADER, S_FOOTER, S_PR] });
  await page.goto('/tests/harness/site-review.html');

  const heading = page.getByRole('heading', { name: 'Suggested changes' });
  const jump = page.getByRole('link', { name: 'Jump to suggested changes' });
  await expect(jump).toBeInViewport();
  await expect(heading).not.toBeInViewport();
  await page.screenshot({ path: 'test-results/site-review-jump-before.png' });

  await jump.click();
  await expect(heading).toBeFocused();
  // Lands near the top, but clear of the admin's sticky top bar (about 80px).
  await expect.poll(async () => Math.round((await heading.boundingBox())!.y)).toBe(112);
  await page.screenshot({ path: 'test-results/site-review-jump-after.png' });
});

test('approving writes only the status, and a pull request is left alone', async ({ page }) => {
  const writes = await stubReview(page, { reviews: [REVIEW_NEW], pages: PAGES, suggestions: [S_HEADER, S_FOOTER, S_PR] });
  await page.goto('/tests/harness/site-review.html');

  const card = page.getByRole('listitem', { name: 'Make the phone header shorter' });
  await card.getByRole('button', { name: 'Approve this change' }).click();
  await expect(page.getByRole('tab', { name: /Approved/ })).toContainText('1');
  expect(writes).toEqual([{ table: 'site_review_suggestions', method: 'PATCH', id: 's-1', body: { status: 'approved' } }]);

  await page.getByRole('tab', { name: /Ready to merge/ }).click();
  const pr = page.getByRole('listitem', { name: 'Add space between service cards' });
  await expect(pr.getByRole('link', { name: 'Review & merge on GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/ndswimming92/boxed2built/pull/123',
  );
  await expect(pr.getByRole('button')).toHaveCount(0);
});

test('a note is saved with the approval', async ({ page }) => {
  const writes = await stubReview(page, { reviews: [REVIEW_NEW], suggestions: [S_FOOTER] });
  await page.goto('/tests/harness/site-review.html');
  const card = page.getByRole('listitem', { name: 'Darken the footer link color' });
  await card.getByRole('button', { name: 'Add a note on how you want it done' }).click();
  await card.getByLabel('Your notes on how to do it (optional)').fill('Use #8a6d1f');
  await card.getByRole('button', { name: 'Approve this change' }).click();
  await expect(page.getByRole('tab', { name: /Approved/ })).toContainText('1');
  expect(writes[0].body).toEqual({ status: 'approved', owner_note: 'Use #8a6d1f' });
});

test('saved links that are not web addresses are not rendered as links', async ({ page }) => {
  await stubReview(page, { reviews: [REVIEW_NEW], suggestions: [S_BAD_LINK] });
  await page.goto('/tests/harness/site-review.html');
  await page.getByRole('tab', { name: /Done/ }).click();
  const card = page.getByRole('listitem', { name: 'Saved with a bad link' });
  await expect(card).toBeVisible();
  await expect(card.getByRole('link')).toHaveCount(0);
});

test('phone layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await stubReview(page, { reviews: [REVIEW_OLD, REVIEW_NEW], pages: PAGES, suggestions: [S_HEADER, S_FOOTER, S_PR] });
  await page.goto('/tests/harness/site-review.html');
  await expect(page.getByRole('heading', { name: 'Polished on desktop, cramped on phones' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/site-review-phone.png', fullPage: true });
});

test('empty state before the first review', async ({ page }) => {
  await stubReview(page, {});
  await page.goto('/tests/harness/site-review.html');
  await expect(page.getByText('No reviews yet.')).toBeVisible();
});
