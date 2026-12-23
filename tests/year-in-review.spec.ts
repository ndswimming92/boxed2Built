import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { job, signInAsAdmin, stubNetwork, type Row, type Stubs } from './support/jobCardStubs';

/**
 * Admin > Year in Review: a full-screen story that ends on a recap page. The
 * maths is covered by tests/unit/yearInReview.test.ts. These pin down what only
 * a browser can show: the story plays and lets go of the page again, privacy
 * mode hides money and names in both halves, the shared picture is a real
 * file, and a failed load never passes for a bad year.
 */

const NOW = new Date('2026-12-23T18:00:00Z');

const done = (id: string, date: string, price: number, hours: number, over: Row = {}) =>
  job({ id, date_completed: date, final_price: price, hours_worked: hours, client_id: id, client_name: `Sample ${id}`, ...over });

const JOBS = [
  done('a', '2025-08-17', 300, 6),
  done('b', '2025-10-11', 200, 4),
  done('c', '2026-02-14', 500, 5),
  done('d', '2026-07-18', 700, 5, { client_id: 'c', client_name: 'Sample c', repeat_client: true }),
  done('e', '2026-10-24', 600, 5, { location_city: 'Columbia' }),
];

const TABLES: Record<string, Row[]> = {
  business_info: [{ id: 'biz-1', name: 'Boxed2Built', phone: '+16155550123', website: 'https://example.com/', is_active: true }],
  customer_reviews: [
    'Four pieces built before lunch, and he took every scrap of cardboard with him. Our nursery is finally ready. Would book again without thinking twice.',
    'On time, tidy and kind.',
    'The TV wall looks perfect.',
    'Quick and careful.',
  ].map((review_body, i) => ({
    id: `r${i}`,
    business_id: 'biz-1',
    author_name: `Sample Reviewer ${i}`,
    rating_value: 5,
    date_published: `2026-0${i + 5}-01`,
    review_body,
    is_active: true,
  })),
  business_subscriptions: [
    {
      id: 's1',
      business_id: 'biz-1',
      name: 'Sample hosting',
      amount: 20,
      billing_cycle: 'monthly',
      next_due_date: '2026-08-01',
      is_active: true,
      updated_at: '2026-07-16T12:00:00Z',
    },
  ],
};

async function open(page: Page, stubs: Stubs = {}) {
  const admin = await signInAsAdmin(page);
  await page.clock.setFixedTime(NOW);
  await stubNetwork(page, { jobs: JOBS, ...stubs, tables: { ...admin, ...TABLES, ...stubs.tables } });
  await page.goto('/tests/harness/admin-page.html?page=YearInReviewPage');
}

const story = (page: Page) => page.getByRole('dialog', { name: 'Your 2026, unboxed' });

/** Steps through every slide and returns the text each one showed. */
async function readStory(page: Page): Promise<string[]> {
  await page.getByRole('button', { name: 'Play your 2026' }).click();
  const texts: string[] = [];
  const next = story(page).getByRole('button', { name: 'Next slide' });
  for (let slide = 1; ; slide += 1) {
    await expect(story(page).getByText(`Slide ${slide} of`)).toBeVisible();
    texts.push(await story(page).innerText());
    if (await next.isDisabled()) return texts;
    await next.click();
  }
}

test.describe('with less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('the recap puts this year next to last year', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('heading', { name: 'Your 2026, unboxed', level: 1 })).toBeVisible();
    await expect(page.getByText('$500 in 2025').first()).toBeVisible();
    await expect(page.getByText('2025 was a short year.')).toBeVisible();
    await expect(page.getByText('Aug 17 to Dec 23 in 2025 and in 2026')).toBeVisible();

    // $1,800 less twelve $20 charges, and $500 less the four after the first job.
    await expect(page.getByRole('row', { name: 'Kept $420 $1,560' })).toBeVisible();

    await page.getByRole('button', { name: '2025', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your 2025, unboxed', level: 1 })).toBeVisible();
    await expect(page.getByText('2025 was a short year.')).toHaveCount(0);
  });

  test('the story tells the year and ends on the recap', async ({ page }) => {
    await open(page);
    const slides = await readStory(page);
    const all = slides.join('\n');
    expect(all).toContain('$1,800');
    expect(all).toContain('July was your heavyweight');
    expect(all).toContain('Up 140% from $50 in 2025');
    expect(all).toContain('Your biggest fan came back for 2 jobs.');
    expect(all).not.toMatch(/Sample [a-e]\b/);
    expect(all).toContain('“On time, tidy and kind.”');
    expect(all).not.toContain('Quick and careful.');
    expect(all).not.toContain('Reviewer');
    expect(all).toContain('You earned 2 badges');
    expect(all).toContain('Straight Fives');
    expect(all).toContain('The Power Drill');
    const logo = story(page).getByRole('img', { name: 'Boxed2Built' }).last();
    expect(await logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    await story(page).getByRole('button', { name: 'See the full recap' }).click();
    await expect(story(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Play your 2026' })).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
  });

  test('every slide fits a small phone, with every badge earned and a quote as long as they get', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    const cities = ['Franklin', 'Columbia', 'Spring Hill', "Thompson's Station"];
    const busy = Array.from({ length: 24 }, (_, i) =>
      done(`x${i}`, `2026-${String((i % 12) + 1).padStart(2, '0')}-${i < 12 ? '03' : '17'}`, 100, 4, {
        repeat_client: i < 6,
        is_free: i === 0,
        location_city: cities[i % 4],
      }));
    const [first, ...rest] = TABLES.customer_reviews;
    const longest = { ...first, review_body: `${'Wonderful work from start to finish. '.repeat(4)}Highly recommended to all my neighbors.` };
    await open(page, { jobs: [...JOBS, ...busy], tables: { customer_reviews: [longest, ...rest] } });
    await expect(page.getByText('On the House')).toBeVisible();
    await expect(page.getByText('All Year Long')).toBeVisible();
    await page.getByRole('button', { name: 'Play your 2026' }).click();
    const next = story(page).getByRole('button', { name: 'Next slide' });
    for (let slide = 1; ; slide += 1) {
      await expect(story(page).getByText(`Slide ${slide} of`)).toBeVisible();
      const overflow = await story(page).locator('[aria-live="polite"]').evaluate(el => {
        const box = el.getBoundingClientRect();
        const parts = [...el.children].map(child => child.getBoundingClientRect());
        return Math.max(
          box.top - Math.min(...parts.map(p => p.top)),
          Math.max(...parts.map(p => p.bottom)) - box.bottom,
          Math.max(...parts.map(p => p.right)) - box.right,
        );
      });
      expect(overflow, `slide ${slide}`).toBeLessThanOrEqual(1);
      if (await next.isDisabled()) break;
      await next.click();
    }
  });

  test('privacy mode hides money and names in the story and the recap', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('admin-privacy-mode-enabled', 'true'));
    await open(page);
    await expect(page.getByText('$••••').first()).toBeVisible();
    expect(await page.locator('#root').innerText()).not.toMatch(/\$\d/);
    await expect(page.getByLabel('Include dollar amounts')).toHaveCount(0);

    const all = (await readStory(page)).join('\n');
    expect(all).not.toMatch(/\$\d/);
    expect(all).not.toContain('Sample c');
  });
});

test('slides move on by themselves, stop when paused, and Escape closes them', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Play your 2026' }).click();
  await expect(story(page).getByText('Slide 2 of')).toBeVisible();

  await story(page).getByRole('button', { name: 'Pause' }).click();
  const running = await story(page).locator('[data-state="playing"]').evaluate(el => getComputedStyle(el).animationPlayState);
  expect(running).toBe('paused');

  await page.keyboard.press('ArrowLeft');
  await expect(story(page).getByText('Slide 1 of')).toBeVisible();
  // The left third goes back and the rest goes on.
  await page.mouse.click(1000, 450);
  await expect(story(page).getByText('Slide 2 of')).toBeVisible();
  await page.mouse.click(100, 450);
  await expect(story(page).getByText('Slide 1 of')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(story(page)).toHaveCount(0);
});

test('the picture downloads as a 4:5 image and mentions no money', async ({ page }) => {
  await open(page);
  const picture = page.getByRole('img', { name: /Picture to share/ });
  await expect(picture).toHaveAttribute('aria-label', /3 jobs done, 15 hours given back, 2 cities served, 4 five-star reviews/);
  await expect(picture).not.toHaveAttribute('aria-label', /\$|Sample/);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download picture' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('boxed2built-2026-year-in-review.png');
  const png = readFileSync(await file.path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
});

test('the picture cannot be saved until this year is drawn on it', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/boxed2built_logo_white.png', async route => {
    await held;
    await route.continue();
  });
  await open(page);

  const button = page.getByRole('button', { name: 'Download picture' });
  await expect(button).toBeDisabled();
  // Switching years while the first picture is still loading must not free the button.
  await page.getByRole('button', { name: '2025', exact: true }).click();
  await expect(button).toBeDisabled();

  release();
  await expect(button).toBeEnabled();
  const download = page.waitForEvent('download');
  await button.click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('boxed2built-2025-year-in-review.png');
  // A canvas nobody has drawn on is 300 x 150.
  expect(readFileSync(await file.path()).readUInt32BE(16)).toBe(1080);
});

test('jobs past the first thousand are counted', async ({ page }) => {
  const many = Array.from({ length: 1203 }, (_, i) => done(`job-${i}`, '2026-03-02', 1, 1));
  await open(page);
  // The API hands back 1,000 rows at most, whatever is asked for.
  await page.route('**/rest/v1/jobs?**', route => {
    const query = new URL(route.request().url()).searchParams;
    const from = Number(query.get('offset') ?? 0);
    return route.fulfill({ json: many.slice(from, from + Math.min(1000, Number(query.get('limit') ?? 1000))) });
  });
  await page.reload();
  await expect(page.getByText('$1,203', { exact: true }).first()).toBeVisible();
});

/** Keeps every piece of text drawn on any canvas, which is the only way to read a video. */
const recordCanvasText = (page: Page) =>
  page.addInitScript(() => {
    const seen = new Set<string>();
    (window as unknown as { canvasText: Set<string> }).canvasText = seen;
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      seen.add(text);
      return fillText.call(this, text, ...rest);
    };
  });
const canvasText = (page: Page) => page.evaluate(() => [...(window as unknown as { canvasText: Set<string> }).canvasText].join('\n'));

test('the video downloads as a phone-shaped MP4 with no money or names in it', async ({ page }) => {
  // Software encoding on a shared runner is far slower than a phone.
  test.setTimeout(240_000);
  await recordCanvasText(page);
  await open(page);
  await page.getByRole('button', { name: 'Make my video' }).click();
  await expect(page.getByRole('progressbar', { name: 'Making your 2026 video' })).toBeVisible();
  const button = page.getByRole('button', { name: /Download video/ });
  await expect(button).toBeVisible({ timeout: 200_000 });

  const drawn = await canvasText(page);
  expect(drawn).toContain('The Power Drill');
  expect(drawn).toContain('Your biggest fan came back for 2 jobs.');
  expect(drawn).toContain('Straight Fives');
  expect(drawn).not.toMatch(/\$\d|Sample|Reviewer/);

  const video = page.getByLabel('Your 2026 video');
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => [el.videoWidth, el.videoHeight])).toEqual([1080, 1920]);
  expect(await video.evaluate((el: HTMLVideoElement) => el.duration)).toBeGreaterThan(30);

  const download = page.waitForEvent('download');
  await button.click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('boxed2built-2026-year-in-review.mp4');
  expect(readFileSync(await file.path()).toString('latin1', 4, 8)).toBe('ftyp');
});

test('the thank-you video speaks to customers, with the reviews picked for it', async ({ page }) => {
  test.setTimeout(240_000);
  await recordCanvasText(page);
  await open(page);
  // Three are picked to begin with, and that is as many as fit.
  const picked = page.getByRole('group', { name: /Reviews to quote/ });
  await expect(picked.getByRole('checkbox', { checked: true })).toHaveCount(3);
  await expect(picked.getByLabel(/Quick and careful/)).toBeDisabled();
  await picked.getByLabel(/On time, tidy/).uncheck();
  await picked.getByLabel(/Quick and careful/).check();
  await expect(picked.getByLabel(/On time, tidy/)).toBeDisabled();

  await page.getByRole('button', { name: 'Make the thank-you video' }).click();
  const button = page.getByRole('button', { name: /Download video/ });
  await expect(button).toBeVisible({ timeout: 200_000 });

  // Quotes are drawn a word at a time.
  const drawn = await canvasText(page);
  expect(drawn).toContain('Thank you for 2026');
  expect(drawn).toContain('You trusted us with');
  expect(drawn).toContain('example.com');
  expect(drawn).toContain('Call or text (615) 555-0123');
  expect(drawn).toContain('careful.”');
  expect(drawn).not.toContain('kind.”');
  // Nothing meant for the owner: money, last year, private badges or anyone's name.
  expect(drawn).not.toMatch(/\$\d|2025|Personal Best|Sample|Reviewer/);

  const download = page.waitForEvent('download');
  await button.click();
  expect((await download).suggestedFilename()).toBe('boxed2built-thank-you-2026.mp4');

  // A different pick is a different video, so the old one is put away.
  await picked.getByLabel(/Quick and careful/).uncheck();
  await expect(page.getByRole('button', { name: 'Make the thank-you video' })).toBeVisible();
});

test('a review\'s author is never even asked for', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', request => { if (request.url().includes('/customer_reviews')) asked.push(decodeURIComponent(request.url())); });
  await open(page);
  await expect(page.getByRole('heading', { name: 'In their words' })).toBeVisible();
  const ours = asked.filter(url => url.includes('review_body'));
  expect(ours.length).toBeGreaterThan(0);
  for (const url of ours) expect(url).not.toContain('author_name');
});

test('money goes in the video only when asked for, and making it can be cancelled', async ({ page }) => {
  await recordCanvasText(page);
  await open(page);
  await page.getByLabel('Include dollar amounts').check();
  await page.getByRole('button', { name: 'Make my video' }).click();
  await expect.poll(() => canvasText(page), { timeout: 60_000 }).toContain('$1,800');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Make my video' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the van visits each city in order and can drive it again', async ({ page }) => {
  await recordCanvasText(page);
  await open(page);
  const map = page.getByRole('img', { name: /Map of a van driving from Spring Hill/ });
  await expect(map).toHaveAttribute('aria-label', /Franklin, 2 jobs; Columbia, 1 job/);
  await map.scrollIntoViewIfNeeded();
  await expect.poll(() => canvasText(page)).toContain('Oct 24: first job in Columbia');
  await expect.poll(() => canvasText(page)).toContain('And home again');
  await page.getByRole('button', { name: 'Drive it again' }).click();
  await expect(map).toBeVisible();
});

test('pausing the map slide holds the van where it is', async ({ page }) => {
  await recordCanvasText(page);
  await open(page);
  await page.getByRole('button', { name: 'Play your 2026' }).click();
  while (!(await story(page).getByText('On the road').isVisible())) await page.keyboard.press('ArrowRight');
  await expect.poll(() => canvasText(page)).toContain('first job in Franklin');

  const forget = () => page.evaluate(() => (window as unknown as { canvasText: Set<string> }).canvasText.clear());
  for (const name of ['Pause', 'Resume']) {
    await forget();
    await story(page).getByRole('button', { name }).click();
    await expect.poll(() => canvasText(page)).toMatch(/first job in|home again/);
    await page.waitForTimeout(500);
    expect(await canvasText(page), name).not.toContain('Setting out');
  }
});

test('a failed load says so and can be retried', async ({ page }) => {
  let broken = true;
  await open(page, {
    rejectRead: table => (broken && table === 'business_subscriptions' ? { status: 500, json: { message: 'Subscriptions are down' } } : undefined),
  });
  await expect(page.getByRole('alert')).toContainText('Subscriptions are down');
  broken = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Play your 2026' })).toBeVisible();
});

test('a business with no finished jobs gets a friendly empty page', async ({ page }) => {
  await open(page, { jobs: [] });
  await expect(page.getByText('once you complete your first job')).toBeVisible();
});
