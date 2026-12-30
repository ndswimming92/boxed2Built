import { expect, test, type Page } from '@playwright/test';

/** Admin > Facebook Posts: a post is waiting, and one click puts it on the Page. */

type Row = Record<string, unknown>;

const PHOTO =
  'data:image/svg+xml,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#cbd5e1"/></svg>');

const post = (id: string, extra: Row = {}): Row => ({
  id,
  organization_id: 'org-1',
  topic: 'work',
  source_key: `gallery:${id}`,
  label: 'Gallery photo: Murphy Bed Assembly in Franklin',
  message: 'I built this Murphy bed for a family in Franklin.\n\n#Boxed2Built',
  image_url: PHOTO,
  image_alt: 'A closed Murphy bed cabinet',
  link_url: null,
  drafted_by_claude: true,
  status: 'draft',
  expires_at: null,
  facebook_post_id: null,
  posted_at: null,
  last_error: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...extra,
});

async function open(
  page: Page,
  options: { draft?: Row | null; history?: Row[]; next?: Row; publish?: { status: number; json: Row }; google?: { status: number; json: Row } },
) {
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
  const calls: { name: string; body: Row }[] = [];
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: { id: 'user-1', email: 'admin@example.com' } }));
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/facebook_posts**', (route) => {
    const drafts = route.request().url().includes('status=eq.draft');
    return route.fulfill({ json: drafts ? (options.draft ? [options.draft] : []) : (options.history ?? []) });
  });
  if (options.google) {
    await page.route('**/rest/v1/integration_connections**', (route) =>
      route.fulfill({ json: [{ external_resource_id: 'locations/2' }] }));
    await page.route('**/functions/v1/publish-google-post', (route) => {
      calls.push({ name: 'publish-google-post', body: route.request().postDataJSON() as Row });
      return route.fulfill(options.google);
    });
  }
  await page.route('**/functions/v1/*-facebook-post', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!;
    calls.push({ name, body: route.request().postDataJSON() as Row });
    if (name === 'draft-facebook-post') return route.fulfill({ json: { draft: options.next ?? post('next') } });
    return route.fulfill(options.publish ?? { status: 200, json: { post_id: '123_456' } });
  });
  await page.goto('/tests/harness/facebook-posts.html');
  return calls;
}

const box = (page: Page) => page.getByRole('textbox', { name: 'Post' });

test('a waiting post goes out with one click, edits included', async ({ page }) => {
  const calls = await open(page, { draft: post('a') });
  await expect(box(page)).toHaveValue(/Murphy bed/);
  await expect(page.getByRole('img', { name: 'A closed Murphy bed cabinet' })).toBeVisible();
  await page.screenshot({ path: 'test-results/facebook-posts-desktop.png', fullPage: true });

  await box(page).fill('My own words. #Boxed2Built');
  await page.getByRole('button', { name: 'Post to Facebook' }).click();

  await expect(page.getByText("It's on your Page.")).toBeVisible();
  await expect(page.getByRole('link', { name: 'See it on Facebook' })).toHaveAttribute('href', 'https://www.facebook.com/123_456');
  await expect(page.getByRole('region', { name: 'Recent posts' })).toContainText('My own words.');
  await expect(box(page)).toHaveCount(0);
  expect(calls).toEqual([{ name: 'publish-facebook-post', body: { id: 'a', message: 'My own words. #Boxed2Built' } }]);
});

test('opening the page with nothing waiting writes one', async ({ page }) => {
  const calls = await open(page, { draft: null });
  await expect(box(page)).toHaveValue(/Murphy bed/);
  expect(calls).toEqual([{ name: 'draft-facebook-post', body: { topic: null } }]);
});

test('a draft that is too old or has expired is written again', async ({ page }) => {
  const next = post('fresh', { message: 'A fresh post, written today. #Boxed2Built' });
  const calls = await open(page, { draft: post('old', { expires_at: '2020-01-01T00:00:00Z' }), next });
  await expect(box(page)).toHaveValue(/fresh post/);
  expect(calls).toHaveLength(1);
});

test('choosing a topic writes about it, and asks before losing edits', async ({ page }) => {
  const next = post('b', {
    topic: 'offers',
    label: 'Coupon NEWYEAR: 15% off',
    message: 'Start the year with those boxes finished. #Boxed2Built',
    image_url: null,
    link_url: 'https://boxed2built.com/contact?coupon=NEWYEAR',
    drafted_by_claude: false,
  });
  const calls = await open(page, { draft: post('a'), next });
  await box(page).fill('Half-finished edit');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: 'Services and offers' }).click();
  await expect(box(page)).toHaveValue('Half-finished edit');
  expect(calls).toHaveLength(0);

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Services and offers' }).click();
  await expect(box(page)).toHaveValue(/Start the year/);
  await expect(page.getByText('Goes out with a link to boxed2built.com/contact?coupon=NEWYEAR')).toBeVisible();
  await expect(page.getByText("Claude couldn't write this one")).toBeVisible();

  await page.getByRole('button', { name: 'Another idea' }).click();
  await expect.poll(() => calls.map((call) => call.body)).toEqual([{ topic: 'offers' }, { topic: 'offers' }]);
});

test('a post Facebook refuses stays put with the reason', async ({ page }) => {
  await open(page, {
    draft: post('a'),
    publish: { status: 502, json: { error: 'Facebook did not accept the post: Session expired' } },
  });
  await box(page).fill('Keep my edit');
  await page.getByRole('button', { name: 'Post to Facebook' }).click();
  await expect(page.getByRole('alert')).toContainText('Session expired');
  await expect(box(page)).toHaveValue('Keep my edit');
  await expect(page.getByRole('button', { name: 'Post to Facebook' })).toBeEnabled();
});

test('goes to Google as well, unless that is unticked', async ({ page }) => {
  const calls = await open(page, {
    draft: post('a'),
    google: { status: 200, json: { url: 'https://local.google.com/place?id=1' } },
  });
  await page.getByRole('button', { name: 'Post to Facebook and Google' }).click();
  await expect(page.getByText("It's on your Page and your Google profile.")).toBeVisible();
  await expect(page.getByRole('link', { name: 'View on Google' })).toHaveAttribute('href', 'https://local.google.com/place?id=1');
  expect(calls.map((call) => call.name)).toEqual(['publish-facebook-post', 'publish-google-post']);

  await page.getByRole('button', { name: 'Write the next one' }).click();
  await page.getByLabel('Also post to your Google profile').uncheck();
  await page.getByRole('button', { name: 'Post to Facebook', exact: true }).click();
  await expect(page.getByText("It's on your Page.")).toBeVisible();
  expect(calls.filter((call) => call.name === 'publish-google-post')).toHaveLength(1);
});

test('a post Google refuses says why and can be tried again', async ({ page }) => {
  const google = { status: 502, json: { error: 'Google said no.' } as Row };
  await open(page, {
    draft: post('a'),
    google,
    history: [post('ended', { status: 'posted', message: 'Old offer', expires_at: '2020-01-01T00:00:00Z' })],
  });
  await page.getByRole('button', { name: 'Post to Facebook and Google' }).click();
  await expect(page.getByText("It's on your Page.")).toBeVisible();
  await expect(page.getByText('Not on Google: Google said no.')).toBeVisible();

  // The ended offer has no button, so this is the refused one.
  Object.assign(google, { status: 200, json: { url: null } });
  await page.getByRole('button', { name: 'Post to Google', exact: true }).click();
  await expect(page.getByText('On Google', { exact: true })).toBeVisible();
  await expect(page.getByText('Not on Google')).toHaveCount(0);
});

test('fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, {
    draft: post('a'),
    history: [
      post('h1', { status: 'posted', facebook_post_id: '1_2', posted_at: '2026-12-20T15:00:00Z', message: 'An earlier post' }),
      post('h2', { status: 'posting', message: 'A post that was cut off' }),
    ],
  });
  await expect(page.getByRole('region', { name: 'Recent posts' })).toContainText('Check your Page before posting this again');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: 'test-results/facebook-posts-phone.png', fullPage: true });
});
