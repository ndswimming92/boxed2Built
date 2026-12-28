import { test, expect, type Page } from '@playwright/test';

/**
 * The Christmas snow is decoration, so what matters is what it must never do:
 * show out of season, come back after someone switched it off, sit on top of
 * the quote form or a footer link, or eat a click meant for the page.
 */

const HARNESS = '/tests/harness/holiday-snow.html';

const snow = (page: Page) => page.getByTestId('holiday-snow');
const off = (page: Page) => page.getByRole('button', { name: 'Turn the snow off' });
const on = (page: Page) => page.getByRole('button', { name: 'Turn the snow on' });
const snowman = (page: Page) => page.getByRole('button', { name: /snowman/ });

async function open(page: Page, path = '/', day = '2026-12-20T12:00:00') {
  // Only the date is faked; timers and animation run as normal.
  await page.clock.setFixedTime(new Date(day));
  await page.goto(`${HARNESS}?path=${path}`);
  await expect(page.getByRole('heading', { name: 'Page' })).toBeVisible();
}

test('out of season there is no snow, no button and no download', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => requested.push(request.url()));
  await open(page, '/', '2026-11-30T12:00:00');
  await page.waitForTimeout(500);

  await expect(on(page)).toHaveCount(0);
  await expect(off(page)).toHaveCount(0);
  expect(requested.filter((url) => url.includes('HolidaySnow'))).toEqual([]);
});

test('switching it off removes the snow and it stays off next time', async ({ page }) => {
  await open(page);
  await expect(snow(page)).toBeVisible();
  await off(page).click();
  await expect(snow(page)).toHaveCount(0);

  await page.reload();
  await expect(on(page)).toBeVisible();
  await expect(snow(page)).toHaveCount(0);

  await on(page).click();
  await expect(snow(page)).toBeVisible();
});

test('it starts off for someone who asked for less motion, and they can still turn it on', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(on(page)).toBeVisible();
  await expect(snow(page)).toHaveCount(0);
  await on(page).click();
  await expect(snow(page)).toBeVisible();
});

test('a form page stays quiet until the visitor asks for snow there', async ({ page }) => {
  await open(page);
  await expect(snow(page)).toBeVisible();
  await page.getByRole('link', { name: 'Contact' }).click();
  await expect(snow(page)).toHaveCount(0);
  await on(page).click();
  await expect(snow(page)).toBeVisible();
});

test('it clears away for the quote form, for typing and for the footer links', async ({ page }) => {
  await open(page);
  await expect(snow(page)).toBeVisible();

  await page.evaluate(() => document.getElementById('contact-form-section')!.scrollIntoView({ behavior: 'instant' }));
  await expect(snow(page)).toBeHidden();

  // Past the form, with the email box below it still on screen so focusing it doesn't scroll.
  await page.evaluate(() => window.scrollTo({ top: 2250, behavior: 'instant' }));
  await expect(snow(page)).toBeVisible();
  await page.getByLabel('Email').focus();
  await expect(snow(page)).toBeHidden();
  await page.getByLabel('Email').blur();
  await expect(snow(page)).toBeVisible();

  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await expect(snow(page)).toBeHidden();
  await expect(off(page)).toBeHidden();
});

test('six caught snowflakes build the snowman, he is still there next time, and he can be rebuilt', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Catch a falling snowflake to build me!')).toBeVisible();

  // Sweep taps over an empty part of the page until one lands on a flake.
  await expect(async () => {
    for (let x = 700; x <= 1200; x += 50) {
      await page.mouse.click(x, 500);
    }
    await expect(page.getByText(/to go\./)).toBeVisible({ timeout: 700 });
  }).toPass();

  // The rest from the keyboard, which gathers the nearest flake.
  await expect(async () => {
    const label = await snowman(page).getAttribute('aria-label');
    if (label !== 'Say hello to the snowman') await snowman(page).press('Enter');
    await expect(snowman(page)).toHaveAccessibleName('Say hello to the snowman', { timeout: 700 });
  }).toPass();
  await expect(page.getByText('Fully assembled, and no leftover parts!')).toBeVisible();

  await page.reload();
  await expect(snowman(page)).toHaveAccessibleName('Say hello to the snowman');
  await snowman(page).press('Enter');
  await expect(page.getByText('Happy holidays from Boxed2Built!')).toBeVisible();
  await page.getByRole('button', { name: 'Build a new one' }).click();
  await expect(snowman(page)).toHaveAccessibleName(/0 of 6 parts built/);
});

test('the snow never gets between a click and a link', async ({ page }) => {
  await open(page);
  await expect(snow(page)).toBeVisible();
  const link = page.getByRole('link', { name: 'Services' });
  const box = (await link.boundingBox())!;
  for (let x = box.x + 20; x < box.x + box.width; x += 60) {
    await page.mouse.click(x, box.y + box.height / 2);
  }
  await expect(snowman(page)).toHaveAccessibleName(/0 of 6 parts built/);
  const topmost = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.tagName,
    [box.x + box.width / 2, box.y + box.height / 2],
  );
  expect(topmost).toBe('A');
});

test('the button and snowman stay on screen on a small phone, clear of each other', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  const button = (await off(page).boundingBox())!;
  const man = (await snowman(page).boundingBox())!;
  expect(button.x).toBeGreaterThanOrEqual(0);
  expect(button.x + button.width).toBeLessThanOrEqual(man.x);
  expect(man.x + man.width).toBeLessThan(260); // the Text us button's column
});
