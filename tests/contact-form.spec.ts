import { test, expect, type Page, type Route } from '@playwright/test';

/**
 * The quote form is the only way a customer asks for work, and it fails
 * quietly. Nothing about a broken submit shows up in a build, a typecheck or a
 * lint run: the page still renders, the button still clicks, and the leads
 * simply stop arriving — with no record of the ones that were lost.
 *
 * These pin the whole path a submission takes. A filled-in form has to reach
 * the database carrying what the customer actually typed, the customer has to
 * leave holding the same confirmation code that was stored for them, an
 * unusable submission has to be stopped before it can be mistaken for a lead,
 * and a write that fails has to say so rather than show the success screen
 * over a lead that was never saved.
 */

type Json = Record<string, unknown>;

/** What the form sent, captured in the order it sent it. */
interface Backend {
  inquiries: Json[];
  savedRequests: Json[];
  emails: Json[];
}

/** A lead with every field filled the way a thorough customer would. */
const LEAD = {
  name: 'Dana Ruiz',
  // Deliberately mixed case: the lookup row has to store this normalized or
  // the customer can never find their request again.
  email: 'Dana.Ruiz@Example.com',
  phone: '(763) 555-0142',
  // The tile picked, and how many of it. 'Bed' is the furniture_type it stores.
  tile: 'Bed Frames',
  furnitureType: 'Bed',
  pieces: 2,
  timeSlot: 'morning',
  notes: 'Second floor walk-up, no elevator.',
};

/** Local-time YYYY-MM-DD, as the date input reads and writes it. */
function localDate(daysFromToday: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Jobs need two days' notice, so the earliest date a customer can ask for.
const EARLIEST = localDate(2);

/**
 * Stubs everything the form talks to on its way to a saved lead and records
 * what it sent. `failTable` makes that one insert fail the way PostgREST does
 * when a policy refuses the write — the shape of the outage that actually
 * happens in production.
 */
async function stubBackend(
  page: Page,
  opts: { failTable?: 'form_inquiries' | 'saved_requests' } = {},
): Promise<Backend> {
  const backend: Backend = { inquiries: [], savedRequests: [], emails: [] };

  // The row every submission reads first. Without it the form has no business
  // to file the lead against and gives up before writing anything.
  await page.route('**/rest/v1/business_info*', (route) =>
    route.fulfill({ json: [{ id: 'biz-1', organization_id: 'org-1' }] }),
  );

  // Reads that shape the page but decide nothing about the lead.
  await page.route('**/rest/v1/services*', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/test_identifiers*', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/rpc/lookup_coupon_by_code', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/rpc/log_public_audit_event', (route) => route.fulfill({ json: null }));

  const capture =
    (bucket: Json[], table: 'form_inquiries' | 'saved_requests') => async (route: Route) => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: [] });

      if (opts.failTable === table) {
        return route.fulfill({
          status: 403,
          json: {
            message: 'new row violates row-level security policy',
            code: '42501',
            details: null,
            hint: null,
          },
        });
      }

      const body = JSON.parse(route.request().postData() || '{}');
      bucket.push(Array.isArray(body) ? body[0] : body);
      // An insert with no .select() expects 201 and an empty body back.
      return route.fulfill({ status: 201, body: '' });
    };

  await page.route('**/rest/v1/form_inquiries*', capture(backend.inquiries, 'form_inquiries'));
  await page.route('**/rest/v1/saved_requests*', capture(backend.savedRequests, 'saved_requests'));

  await page.route('**/functions/v1/send-form-email', async (route) => {
    backend.emails.push(JSON.parse(route.request().postData() || '{}'));
    return route.fulfill({ json: { success: true, emailResults: { owner: true, client: true } } });
  });

  return backend;
}

async function openForm(page: Page, query = '') {
  await page.goto(`/tests/harness/contact-form.html${query}`);
  await expect(page.getByLabel('Your Name')).toBeVisible();
}

// Tile names start with the label and may append a price/subtitle ("Bed Frames from $295").
const tile = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`) });

/** Picks a furniture tile and steps it up to `count`. */
async function pick(page: Page, name: string, count = 1) {
  await tile(page, name).click();
  for (let i = 1; i < count; i++) {
    await page.getByRole('button', { name: `More ${name}` }).click();
  }
}

/** Fills the four required answers: an item, a name, an email and a phone. */
async function fillRequired(page: Page, overrides: Partial<typeof LEAD> = {}) {
  const lead = { ...LEAD, ...overrides };
  if (lead.pieces > 0) await pick(page, lead.tile, lead.pieces);
  await page.getByLabel('Your Name').fill(lead.name);
  await page.getByLabel('Email Address').fill(lead.email);
  // Entered bare: the field masks it into shape, and the masked value is what
  // the lead has to carry.
  await page.locator('#phone').fill(lead.phone.replace(/\D/g, ''));
  if (lead.phone) await expect(page.locator('#phone')).toHaveValue(lead.phone);
}

const estimate = (page: Page) => page.getByTestId('quote-estimate');

/** Fills everything, required and optional, the way a thorough customer would. */
async function fillEverything(page: Page) {
  await fillRequired(page);

  // Two beds at $295, under the 4-item volume discount: $590 for 6 hours. That
  // number is the quote on screen, and it has to survive into the lead.
  await expect(estimate(page)).toContainText('$590');
  await expect(estimate(page)).toContainText('2 items · about 6 hrs on site');

  await page.getByRole('button', { name: /Scheduling preferences/i }).click();
  await page.getByLabel('Preferred date').fill(EARLIEST);
  await page.getByLabel('Preferred time').selectOption(LEAD.timeSlot);
  await page.getByLabel('Anything else we should know?').fill(LEAD.notes);
}

const submit = (page: Page) => page.getByRole('button', { name: 'Send Me My Free Quote' }).click();

const refused = (page: Page) => page.getByText('Please fix the highlighted fields before sending.');

const confirmation = (page: Page) => page.getByRole('heading', { name: 'Request Confirmed!' });

test('a completed form reaches the database and the customer leaves with a code', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);
  await fillEverything(page);

  await submit(page);

  await expect(confirmation(page)).toBeVisible();

  expect(backend.inquiries).toHaveLength(1);
  expect(backend.savedRequests).toHaveLength(1);

  // The code on screen is the one that was stored. The customer quotes it back
  // at the request lookup, so a mismatch strands them with a code for nothing.
  const stored = backend.savedRequests[0].confirmation_code as string;
  expect(stored).toMatch(/^SR-[A-Z0-9]{10}$/);
  await expect(page.getByText(stored, { exact: true })).toBeVisible();

  // The lead and the lookup row are tied together, or the admin opening one
  // cannot get to the other.
  expect(backend.savedRequests[0].inquiry_id).toBe(backend.inquiries[0].id);
});

test('the saved lead carries every answer the customer gave', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);
  await fillEverything(page);

  await submit(page);
  await expect(confirmation(page)).toBeVisible();

  expect(backend.inquiries[0]).toMatchObject({
    client_name: LEAD.name,
    client_email: LEAD.email,
    client_phone: LEAD.phone,
    // No ZIP is asked for any more; the column is nullable.
    user_city: null,
    furniture_type: LEAD.furnitureType,
    pieces: 2,
    preferred_date: EARLIEST,
    preferred_time_slot: LEAD.timeSlot,
    // The picker's breakdown leads, so the admin sees every item.
    notes: `Items: Bed Frames ×2\n\n${LEAD.notes}`,
    estimated_price: '$590',
    estimated_time: '6 hours',
    // Nothing the customer sees, but what the admin working list sorts,
    // filters and counts on.
    business_id: 'biz-1',
    organization_id: 'org-1',
    source: 'contact_form',
    status: 'pending',
    viewed: false,
    is_active: true,
    is_test: false,
  });

  // The row the confirmation code resolves against. Lookup normalizes the
  // address before matching, so this copy has to be stored normalized.
  expect(backend.savedRequests[0]).toMatchObject({
    client_name: LEAD.name,
    client_email: LEAD.email.toLowerCase(),
    client_phone: LEAD.phone,
    furniture_type: LEAD.furnitureType,
    pieces: 2,
    estimated_price: '$590',
  });
});

test('a saved lead also tells the business about it', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);
  await fillEverything(page);

  await submit(page);
  await expect(confirmation(page)).toBeVisible();

  // Sent without blocking the success screen, so it lands just after it.
  await expect.poll(() => backend.emails.length).toBe(1);
  expect(backend.emails[0]).toMatchObject({
    formType: 'contact',
    name: LEAD.name,
    email: LEAD.email,
    phone: LEAD.phone,
    furnitureType: LEAD.furnitureType,
    pieces: 2,
    estimatedPrice: '$590',
    confirmationCode: backend.savedRequests[0].confirmation_code,
  });
});

test('a form missing a required answer is stopped before it looks like a lead', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);

  // Everything but the phone, which is how the job actually gets booked.
  await fillRequired(page, { phone: '' });

  await submit(page);

  // Flagged on the field and refused at the form, rather than a dead button.
  await expect(page.locator('#phone')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#phone-error')).toBeVisible();
  await expect(refused(page)).toBeVisible();
  await expect(confirmation(page)).toHaveCount(0);
  expect(backend.inquiries).toHaveLength(0);
  expect(backend.savedRequests).toHaveLength(0);
});

test('a form with nothing to assemble is stopped', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);

  // Contact details are perfect, but the picker lives outside the field
  // validation, so it has to block on its own.
  await fillRequired(page, { pieces: 0 });

  await submit(page);

  await expect(page.getByText('Pick at least one item to assemble')).toBeVisible();
  await expect(refused(page)).toBeVisible();
  await expect(confirmation(page)).toHaveCount(0);
  expect(backend.inquiries).toHaveLength(0);
});

test('"Something Else" needs a description, which reaches the lead', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);
  await fillRequired(page, { pieces: 0 });
  await pick(page, 'Something Else');

  await submit(page);
  await expect(page.getByText('Tell us what the "Something Else" item is')).toBeVisible();
  expect(backend.inquiries).toHaveLength(0);

  await page.getByLabel('Describe the other item').fill('Peloton bike');
  await submit(page);
  await expect(confirmation(page)).toBeVisible();

  expect(backend.inquiries[0]).toMatchObject({
    furniture_type: 'Other',
    pieces: 1,
    notes: 'Items: Other (Peloton bike) ×1',
  });
});

test('several kinds of furniture file under the biggest one with the full list in notes', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);
  await fillRequired(page, { pieces: 0 });
  await pick(page, 'Chairs & Seating', 3);
  await pick(page, 'Tables & Desks', 1);

  // 3 × $85 + $185 = $440, less the 10% for four or more items.
  await expect(estimate(page)).toContainText('$396');
  await expect(estimate(page)).toContainText('Multi-item 10% discount applied');

  await submit(page);
  await expect(confirmation(page)).toBeVisible();

  expect(backend.inquiries[0]).toMatchObject({
    furniture_type: 'Chair',
    pieces: 4,
    estimated_price: '$396',
    notes: 'Items: Chairs & Seating ×3, Tables & Desks ×1',
  });
});

test('a date with less than two days notice is refused', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);
  await fillRequired(page);

  await page.getByRole('button', { name: /Scheduling preferences/i }).click();
  const date = page.getByLabel('Preferred date');
  // The picker itself greys out anything earlier.
  await expect(date).toHaveAttribute('min', EARLIEST);

  await date.fill(localDate(1));
  await submit(page);

  await expect(page.getByText('Please choose a date at least 2 days from today')).toBeVisible();
  await expect(confirmation(page)).toHaveCount(0);
  expect(backend.inquiries).toHaveLength(0);
});

test('an address that cannot receive a reply is refused', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);

  // A lead nobody can answer is worth no more than no lead at all.
  await fillRequired(page, { email: 'dana.ruiz@example' });

  await submit(page);

  await expect(page.getByLabel('Email Address')).toHaveAttribute('aria-invalid', 'true');
  await expect(refused(page)).toBeVisible();
  await expect(confirmation(page)).toHaveCount(0);
  expect(backend.inquiries).toHaveLength(0);
});

test('a write that fails says so instead of showing the success screen', async ({ page }) => {
  const backend = await stubBackend(page, { failTable: 'form_inquiries' });
  await openForm(page);
  await fillEverything(page);

  await submit(page);

  await expect(page.getByText('Submission Error')).toBeVisible();
  await expect(page.getByText(/could not send your request/i)).toBeVisible();

  // Never the success screen over a lead that was never saved.
  await expect(confirmation(page)).toHaveCount(0);
  expect(backend.savedRequests).toHaveLength(0);

  // Two ways out that do not depend on the thing that just broke.
  await expect(page.getByText('Try submitting again')).toBeVisible();
  await expect(page.getByText(/Email us at/)).toBeVisible();

  // Nothing was cleared: the customer can retry without typing it all again.
  await expect(page.getByLabel('Your Name')).toHaveValue(LEAD.name);
  await expect(page.getByLabel('Email Address')).toHaveValue(LEAD.email);

  // The policy failure stays in the console. Visitors get told what to do, not
  // which table refused the write.
  await expect(page.getByText(/row-level security/i)).toHaveCount(0);
});

/**
 * Campaign attribution. Several internal CTAs link here with UTM parameters
 * attached and the columns have always existed, but the form never read them,
 * so every campaign-driven lead was filed as untagged.
 */
test('a lead arriving from a campaign link carries its UTMs', async ({ page }) => {
  const backend = await stubBackend(page);
  // The shape a real CTA sends, extra parameters and all.
  await openForm(
    page,
    '?utm_id=B2B&utm_source=website&utm_medium=cta_button&utm_campaign=hours_given_back&utm_term=assembly',
  );
  await fillRequired(page);

  await submit(page);
  await expect(confirmation(page)).toBeVisible();

  expect(backend.inquiries[0]).toMatchObject({
    utm_source: 'website',
    utm_medium: 'cta_button',
    utm_campaign: 'hours_given_back',
  });
});

test('a lead with no campaign link records no attribution', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page);
  await fillRequired(page);

  await submit(page);
  await expect(confirmation(page)).toBeVisible();

  // Null, not an empty string: an untagged lead must not read as a campaign.
  expect(backend.inquiries[0]).toMatchObject({
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
  });
});

test('the campaign is held for the rest of the session', async ({ page }) => {
  await stubBackend(page);
  await openForm(page, '?utm_source=newsletter&utm_medium=email&utm_campaign=spring');

  // Stored on arrival, so wandering off the form and coming back later does
  // not lose the attribution. Polled because the capture runs in a mount
  // effect, which lands just after the form is on screen.
  await expect
    .poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem('boxed2built.utm') || 'null')))
    .toEqual({ utm_source: 'newsletter', utm_medium: 'email', utm_campaign: 'spring' });
});

test('a lead submitted without the campaign link still carries the campaign', async ({ page }) => {
  const backend = await stubBackend(page);

  // As if the campaign link had been followed earlier in the same session and
  // the customer arrived at the form by some other route.
  await page.addInitScript(() => {
    sessionStorage.setItem(
      'boxed2built.utm',
      JSON.stringify({ utm_source: 'newsletter', utm_medium: 'email', utm_campaign: 'spring' }),
    );
  });

  await openForm(page);
  await fillRequired(page);

  await submit(page);
  await expect(confirmation(page)).toBeVisible();

  expect(backend.inquiries[0]).toMatchObject({
    utm_source: 'newsletter',
    utm_medium: 'email',
    utm_campaign: 'spring',
  });
});

test('the referral code a scanned token supplies reaches the lead', async ({ page }) => {
  const backend = await stubBackend(page);
  await openForm(page, '?ref=B2B-ADRIA-4F7D');
  await fillRequired(page);

  await submit(page);
  await expect(confirmation(page)).toBeVisible();

  // The column the credit trigger reads to pay the referrer and record who
  // introduced this client.
  expect(backend.inquiries[0]).toMatchObject({ referral_code_used: 'B2B-ADRIA-4F7D' });
});

test('a coupon is spent with the request it was sent on', async ({ page }) => {
  const backend = await stubBackend(page);
  await page.route('**/rest/v1/rpc/lookup_coupon_by_code', (route) =>
    route.fulfill({
      json: [{ code: 'SAMPLE10', description: null, discount_type: 'percentage', discount_value: 10 }],
    }),
  );
  await openForm(page, '?coupon=SAMPLE10');
  await expect(page.getByText(/SAMPLE10 applied/)).toBeVisible();
  await fillRequired(page);
  await submit(page);
  await expect(confirmation(page)).toBeVisible();
  expect(backend.inquiries[0]).toMatchObject({ coupon_code: 'SAMPLE10' });

  // The form is blank again behind the confirmation, discount included.
  await expect(page.getByLabel('Your Name')).toHaveValue('');
  await expect(page.getByText(/SAMPLE10 applied/)).toHaveCount(0);
});

/**
 * Whether the close button is the element that would actually receive a click
 * at its own centre, sampled across several frames.
 *
 * The bounce animation on the success tick made this intermittent rather than
 * constant, so a single reading can pass over a button nobody can click.
 */
async function framesWhereCloseIsClickable(page: Page, samples = 6) {
  let reachable = 0;
  for (let i = 0; i < samples; i++) {
    reachable += await page.evaluate(() => {
      const btn = document.querySelector('[aria-label="Close modal"]');
      if (!btn) return 0;
      const r = btn.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return hit === btn || btn.contains(hit) ? 1 : 0;
    });
    await page.waitForTimeout(80);
  }
  return reachable;
}

/**
 * The success modal is the last thing a paying customer sees, and its only
 * dismiss control other than Escape is the × in the corner.
 *
 * It broke once because the × was absolutely positioned with no stacking
 * order of its own, while the tick above it animates on `transform` — which
 * makes that full-width block a stacking context painted over the button. The
 * × stayed perfectly visible and stopped responding to the pointer, leaving
 * the customer with a modal they could not close.
 *
 * Hence the hit test rather than a plain click: `click()` retries until
 * something lands, so an intermittently covered button can still satisfy it.
 * This asserts the button is what the pointer reaches on every frame, both
 * before and after the body scrolls.
 */
test('the customer can always close the confirmation modal with the corner X', async ({ page }) => {
  await stubBackend(page);
  await openForm(page);
  await fillEverything(page);

  await submit(page);
  await expect(confirmation(page)).toBeVisible();

  const close = page.getByRole('button', { name: 'Close modal' });
  await expect(close).toBeVisible();

  // Nothing in the modal body may cover the button.
  expect(await framesWhereCloseIsClickable(page)).toBe(6);

  // A comfortable target, not a sliver of one.
  const box = (await close.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(36);
  expect(box.height).toBeGreaterThanOrEqual(36);

  // The summary is longer than the modal, so the body scrolls. The button has
  // to stay put and stay reachable, or a customer who read to the bottom has
  // to scroll back up to find a way out.
  await page.mouse.move(box.x - 200, box.y + 300);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(200);

  const scrolled = (await close.boundingBox())!;
  expect(Math.abs(scrolled.y - box.y)).toBeLessThan(1);
  expect(Math.abs(scrolled.x - box.x)).toBeLessThan(1);
  expect(await framesWhereCloseIsClickable(page)).toBe(6);

  // And it closes the modal.
  await close.click();
  await expect(confirmation(page)).toHaveCount(0);
});
