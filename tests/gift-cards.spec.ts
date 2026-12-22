import { test, expect, type Page } from '@playwright/test';

/**
 * The gift card page exists to let someone watch their gift take shape. The
 * preview used to live in the hero, a full screen above the form, so every edit
 * happened out of sight. These pin the fix: whatever the customer is typing
 * into, the card showing it is on screen too, and checkout sends what it shows.
 */

async function openPage(page: Page) {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.goto('/tests/harness/gift-cards.html');
  await expect(page.getByLabel(/^Your name/)).toBeVisible();
}

const checkout = (page: Page) => page.getByRole('button', { name: 'Continue to Checkout' });

test('on a computer the card stays beside whichever field is being filled in', async ({ page }) => {
  await openPage(page);
  const card = page.getByTestId('gift-card-preview');

  await page.getByRole('radio', { name: /^\$100/ }).click();
  await expect(card.getByText('$100').first()).toBeInViewport({ ratio: 1 });

  await page.getByLabel(/^Your name/).fill('John Smith');
  await expect(card.getByText('John Smith')).toBeInViewport({ ratio: 1 });

  await page.getByLabel(/^Recipient's name/).fill('Jane Smith');
  await expect(card.getByText('Jane Smith')).toBeInViewport({ ratio: 1 });

  await page.getByLabel('Message', { exact: true }).fill('Congrats on the new house!');
  await expect(card.getByText('Congrats on the new house!')).toBeInViewport({ ratio: 1 });
  await expect(checkout(page)).toBeInViewport({ ratio: 1 });
});

for (const width of [320, 390]) {
  test(`on a ${width}px phone a slim card takes over once the full one scrolls away`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    await openPage(page);
    const full = page.getByTestId('gift-card-preview-phone');
    const slim = page.getByTestId('gift-card-slim');

    await full.scrollIntoViewIfNeeded();
    await expect(slim).toBeHidden();

    const name = page.getByLabel(/^Recipient's name/);
    await name.fill('Jane Smith');
    await expect(full).not.toBeInViewport();
    await expect(slim.getByText('Jane Smith')).toBeInViewport({ ratio: 1 });

    await page.getByLabel('Message', { exact: true }).fill('Congrats on the new house!');
    await expect(slim.getByText('Congrats on the new house!')).toBeInViewport();

    // The pinned card must not hide the field being typed into.
    await name.evaluate((el) => {
      el.blur();
      el.scrollIntoView({ block: 'start' });
    });
    await expect
      .poll(async () => (await name.boundingBox())!.y - ((await slim.boundingBox())!.y + (await slim.boundingBox())!.height))
      .toBeGreaterThanOrEqual(0);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // And it lets go once the form is behind the customer.
    await page.getByRole('heading', { name: 'Already have a code?' }).scrollIntoViewIfNeeded();
    await expect(slim).toBeHidden();
  });
}

test('checkout takes the customer to the first missing field, then sends what the card shows', async ({ page }) => {
  const sent: unknown[] = [];
  await openPage(page);
  await page.route('**/functions/v1/create-gift-card-checkout', (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { url: '/tests/harness/gift-cards.html?paid=1', gift_card_id: 'gc-1' } });
  });

  await checkout(page).click();
  await expect(page.getByLabel(/^Your name/)).toBeFocused();
  await expect(page.getByLabel(/^Your name/)).toBeInViewport({ ratio: 1 });
  expect(sent).toHaveLength(0);

  await page.getByRole('radio', { name: /^Custom/ }).click();
  await page.getByLabel(/^Custom amount/).fill('75');
  await page.getByLabel(/^Your name/).fill('John Smith');
  await page.getByLabel(/^Your email/).fill('john@example.com');
  await page.getByLabel(/^Recipient's name/).fill('Jane Smith');
  await expect(page.getByText("Next: add the recipient's email")).toBeVisible();
  await page.getByLabel(/^Recipient's email/).fill('jane@example.com');
  await page.getByLabel('Message', { exact: true }).fill('Enjoy!');
  await expect(page.getByText('Ready for checkout')).toBeVisible();

  await checkout(page).click();
  await page.waitForURL('**/gift-cards.html?paid=1');
  expect(sent).toEqual([
    {
      amount_cents: 7500,
      purchaser_name: 'John Smith',
      purchaser_email: 'john@example.com',
      delivery_type: 'recipient',
      recipient_name: 'Jane Smith',
      recipient_email: 'jane@example.com',
      personal_message: 'Enjoy!',
    },
  ]);
});

test('sending the card to yourself swaps the note for how it arrives', async ({ page }) => {
  await openPage(page);
  const card = page.getByTestId('gift-card-preview');
  await page.getByLabel('Message', { exact: true }).fill('Enjoy!');
  await page.getByRole('radio', { name: 'Send to me' }).click();
  await expect(card.getByText('Enjoy!')).toHaveCount(0);
  await expect(card.getByText(/hand it over yourself/)).toBeVisible();
});
