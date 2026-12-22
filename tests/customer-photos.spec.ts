import { test, expect, type Page } from '@playwright/test';

/**
 * Customer photos are in private storage. Each place that shows one has to ask
 * for a link that expires, and none may use a permanent public address: once
 * the storage is private, that is a broken picture.
 */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const PATH = 'biz-1/photo-1.jpg';
const SIGNED = `/object/sign/furniture-photos/${PATH}?token=short-lived`;

/** Serves signed links and the picture behind them, and records any use of a permanent address. */
async function stubStorage(page: Page, options: { signFails?: boolean } = {}) {
  const permanent: string[] = [];
  const signed: Array<Record<string, unknown>> = [];
  await page.route('**/storage/v1/object/**', (route) => {
    const request = route.request();
    if (request.url().includes('/object/public/furniture-photos')) {
      permanent.push(request.url());
      return route.fulfill({ status: 400, json: { message: 'Bucket not found' } });
    }
    if (request.method() === 'POST') {
      signed.push(request.postDataJSON());
      return options.signFails
        ? route.fulfill({ status: 400, json: { message: 'Object not found' } })
        : route.fulfill({ json: { signedURL: SIGNED } });
    }
    return route.fulfill({ contentType: 'image/png', body: PNG });
  });
  return { permanent, signed };
}

const inquiry = {
  id: 'i-1',
  business_id: 'biz-1',
  organization_id: 'org-1',
  client_id: null,
  client_name: 'Dana Ruiz',
  client_email: 'dana@example.com',
  client_phone: '(763) 555-0100',
  furniture_type: 'Desk',
  pieces: 1,
  preferred_date: null,
  preferred_time_slot: null,
  notes: null,
  user_city: 'Spring Hill',
  estimated_price: '$185',
  estimated_time: '2 hours',
  submission_date: new Date().toISOString(),
  status: 'pending',
  source: 'contact_form',
  viewed: true,
  converted_job_id: null,
  last_contact_date: null,
  contact_notes: null,
  response_count: 0,
  first_responded_at: null,
  is_active: true,
  furniture_photo_url: null,
  furniture_image_path: PATH,
};

async function openInquiry(page: Page) {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/business_info*', (route) => route.fulfill({ json: [{ id: 'biz-1' }] }));
  await page.route('**/rest/v1/form_inquiries*', (route) => route.fulfill({ json: [inquiry] }));
  await page.goto('/tests/harness/inquiries.html');
  await page.getByRole('heading', { level: 3, name: 'Dana Ruiz' }).click();
}

test('an inquiry photo opens through a link that expires', async ({ page }) => {
  const storage = await stubStorage(page);
  await openInquiry(page);
  const photo = page.getByRole('img', { name: 'Customer furniture photo' });
  await expect(photo).toBeVisible();
  await expect(photo).toHaveAttribute('src', /object\/sign\/furniture-photos\/.*token=/);
  expect(storage.signed[0]).toMatchObject({ expiresIn: 3600 });
  expect(storage.permanent).toEqual([]);
});

test('a photo with no link says so instead of showing a broken picture', async ({ page }) => {
  await stubStorage(page, { signFails: true });
  await openInquiry(page);
  await expect(page.getByText('Photo could not be loaded.')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Customer furniture photo' })).toHaveCount(0);
});

test('booking photos open through links that expire', async ({ page }) => {
  const storage = await stubStorage(page);
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/business_info*', (route) => route.fulfill({ json: [{ id: 'biz-1' }] }));
  await page.route('**/rest/v1/bookings*', (route) =>
    route.fulfill({
      json: [
        {
          id: 'booking-1',
          status: 'pending',
          booking_date: '2099-10-10',
          start_time: '10:00:00',
          end_time: '12:00:00',
          duration_minutes: 120,
          customer_name: 'Pat Jones',
          customer_email: 'pat@example.com',
          photo_paths: ['bookings/a.jpg', 'bookings/b.jpg'],
          created_at: '2026-10-01T12:00:00Z',
        },
      ],
    }),
  );
  await page.goto('/tests/harness/job-card.html?view=bookings');
  await expect(page.getByRole('img', { name: 'Furniture the customer attached' })).toHaveCount(2);
  expect(storage.permanent).toEqual([]);
});

test('a customer who looks up their request sees their photo', async ({ page }) => {
  const storage = await stubStorage(page);
  const asked: unknown[] = [];
  const request = {
    ...inquiry,
    id: '3f2b8c1e-5a4d-4e6f-8b7a-9c0d1e2f3a4b',
    confirmation_code: 'ABC12345',
  };
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/rpc/get_saved_request_by_code', (route) => route.fulfill({ json: [request] }));
  await page.route('**/functions/v1/get-request-photo', (route) => {
    asked.push(route.request().postDataJSON());
    return route.fulfill({ json: { url: `http://127.0.0.1:5173/storage/v1${SIGNED}` } });
  });

  await page.goto('/tests/harness/request-lookup.html?code=ABC12345&email=dana@example.com');
  await page.locator('form').getByRole('button').first().click();
  await expect(page.getByRole('img', { name: 'Furniture photo you uploaded' })).toBeVisible();
  expect(asked[0]).toEqual({
    requestId: request.id,
    email: 'dana@example.com',
    confirmationCode: 'ABC12345',
  });
  expect(storage.permanent).toEqual([]);
});
