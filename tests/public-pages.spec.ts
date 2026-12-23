import { expect, test, type Page } from '@playwright/test';

/**
 * Public pages that load something when they open: booking a time, the cart,
 * the pages a customer lands on after paying, and the notice bar.
 */

const open = (page: Page, query: string) => page.goto(`/tests/harness/public-page.html?page=${query}`);

const pad = (value: number) => String(value).padStart(2, '0');

/** The 15th of a month, counted from this one, as the calendar names it. */
function midMonth(offset: number) {
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth() + offset, 15);
  return {
    key: `${day.getFullYear()}-${pad(day.getMonth() + 1)}-15`,
    label: day.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }),
    title: day.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  };
}

/** Everything the pages ask for that a test has nothing to say about. */
async function stubSite(page: Page) {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/functions/v1/**', (route) => route.fulfill({ json: {} }));
}

interface BookingStubs {
  /** Resolves when the booking settings may be sent. */
  settings?: Promise<void>;
  /** Resolves when open times starting from this date may be sent. */
  slots?: (from: string) => Promise<void> | undefined;
}

async function openBooking(page: Page, stubs: BookingStubs = {}) {
  await stubSite(page);
  const user = {
    id: 'user-1',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'jo@example.com',
    app_metadata: { provider: 'google' },
    user_metadata: { full_name: 'Jo Sample' },
    created_at: '2026-09-11T12:00:00Z',
  };
  await page.addInitScript(
    (session) => localStorage.setItem('boxed2built.auth.token', JSON.stringify(session)),
    {
      access_token: 'test-access-token',
      refresh_token: 'test-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user,
    },
  );
  await page.route('**/auth/v1/user', (route) => route.fulfill({ json: user }));

  const now = new Date();
  await page.route('**/rest/v1/rpc/get_booking_page_config', async (route) => {
    await stubs.settings;
    await route.fulfill({
      json: {
        is_enabled: true,
        page_heading: 'Pick a time',
        default_duration_minutes: 120,
        max_advance_days: 90,
        today: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
        services: [],
      },
    });
  });
  await page.route('**/rest/v1/rpc/get_available_booking_slots', async (route) => {
    const from = route.request().postDataJSON().p_from as string;
    await stubs.slots?.(from);
    await route.fulfill({
      json: [{ slot_date: `${from.slice(0, 8)}15`, start_time: '09:00:00', end_time: '11:00:00' }],
    });
  });

  await open(page, 'BookingPage');
}

test('a customer can clear the name filled in for them and type another', async ({ page }) => {
  await openBooking(page);
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: new RegExp(`${midMonth(1).label}.*open`) }).click();
  await page.getByRole('button', { name: /9:00/ }).click();

  const name = page.getByLabel(/Your name/);
  await expect(name).toHaveValue('Jo Sample');
  await name.fill('');
  await expect(name).toHaveValue('');
  await name.pressSequentially('Di');
  await expect(name).toHaveValue('Di');
});

test('a slow answer for one month does not replace the open days of another', async ({ page }) => {
  let sendNextMonth = () => {};
  const held = new Promise<void>((resolve) => (sendNextMonth = resolve));
  await openBooking(page, {
    slots: (from) => (from.startsWith(midMonth(1).key.slice(0, 7)) ? held : undefined),
  });

  await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { name: midMonth(2).title })).toBeVisible();
  const openDay = page.getByRole('button', { name: new RegExp(`${midMonth(2).label}.*open`) });
  await expect(openDay).toBeVisible();

  const late = page.waitForResponse(
    (response) =>
      response.url().includes('get_available_booking_slots') &&
      (response.request().postData() ?? '').includes(midMonth(1).key.slice(0, 7)),
  );
  sendNextMonth();
  await (await late).finished();
  await page.waitForTimeout(200);
  await expect(openDay).toBeVisible();
});

test('the booking page never says booking is closed while it is still finding out', async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver(() => seen.push(document.body?.innerText ?? '')).observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
  let send = () => {};
  await openBooking(page, { settings: new Promise<void>((resolve) => (send = resolve)) });

  await expect(page.getByText('Checking availability…')).toBeVisible();
  send();
  await expect(page.getByRole('heading', { name: 'Pick a time' })).toBeVisible();

  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen.filter((text) => text.includes('closed right now'))).toEqual([]);
});

const line = (id: string, requiresShipping: boolean) => ({
  productId: id,
  slug: id,
  name: `Sample ${id}`,
  priceCents: 1500,
  imageUrl: null,
  quantity: 1,
  maxPerOrder: 10,
  requiresShipping,
});

async function openCart(page: Page, lines: ReturnType<typeof line>[], settings: Record<string, unknown> = {}) {
  await stubSite(page);
  await page.route('**/rest/v1/shop_settings*', (route) =>
    route.fulfill({
      json: [{ id: 'shop-1', shipping_enabled: true, local_pickup_enabled: true, flat_shipping_cents: 700, ...settings }],
    }),
  );
  // The re-check when the cart opens is not what these are about.
  await page.route('**/rest/v1/shop_products*', (route) => route.fulfill({ status: 500, json: {} }));
  await page.addInitScript(
    (cart) => localStorage.setItem('boxed2built.store.cart', JSON.stringify(cart)),
    lines,
  );
  await open(page, 'RedeemGiftCardPage');
  await page.getByRole('button', { name: 'Open the cart' }).click();
}

const shippingAddress = (page: Page) => page.getByRole('dialog', { name: 'Cart' }).getByText(/Street address|Address line 1|^Address/i).first();

test('the cart asks for an address only when something is being shipped', async ({ page }) => {
  await openCart(page, [line('hook', true)]);
  await expect(page.getByRole('button', { name: /Ship it.*\$7/ })).toBeEnabled();
  await expect(shippingAddress(page)).toBeVisible();

  await page.getByRole('button', { name: /Local pickup/ }).click();
  await expect(shippingAddress(page)).toHaveCount(0);
});

test('a cart of pickup-only items is set to pickup', async ({ page }) => {
  await openCart(page, [line('shelf', false)]);
  await expect(page.getByRole('button', { name: /Ship it/ })).toBeDisabled();
  await expect(shippingAddress(page)).toHaveCount(0);
});

test('a store that does not offer pickup is set to shipping', async ({ page }) => {
  await openCart(page, [line('shelf', false)], { local_pickup_enabled: false });
  await expect(page.getByRole('button', { name: /Local pickup/ })).toBeDisabled();
  await expect(shippingAddress(page)).toBeVisible();
});

test('a dismissed notice stays away, and a new one still shows', async ({ page }) => {
  await stubSite(page);
  await open(page, 'RedeemGiftCardPage&notice=first');
  const notice = page.getByText('Closed for the holiday').first();
  await expect(notice).toBeVisible();
  await page.getByRole('button', { name: /dismiss|close/i }).first().click();
  await expect(notice).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Redeem your gift card' })).toBeVisible();
  await expect(notice).toHaveCount(0);

  await open(page, 'RedeemGiftCardPage&notice=second');
  await expect(notice).toBeVisible();
});

test('the page after buying a gift card shows the code to the buyer', async ({ page }) => {
  await stubSite(page);
  await page.route('**/functions/v1/get-gift-card-confirmation*', (route) =>
    route.fulfill({
      json: {
        status: 'active',
        delivery_type: 'self',
        amount_cents: 5000,
        recipient_first_name: null,
        purchaser_first_name: 'Jo',
        code: 'B2B-ABCD-EFGH',
      },
    }),
  );
  await open(page, 'GiftCardSuccessPage&query=session_id%3Dcs_1');
  await expect(page.getByText('B2B-ABCD-EFGH')).toBeVisible();
});

test('a gift card link checks the balance straight away', async ({ page }) => {
  await stubSite(page);
  const asked: string[] = [];
  await page.route('**/rest/v1/rpc/lookup_gift_card_by_code', (route) => {
    asked.push(route.request().postDataJSON().p_code);
    return route.fulfill({ json: [] });
  });
  await open(page, 'RedeemGiftCardPage&query=code%3DB2B-ABCD-EFGH');
  await expect.poll(() => asked).toEqual(['B2B-ABCD-EFGH']);
});
