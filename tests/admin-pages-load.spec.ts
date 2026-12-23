import { expect, test } from '@playwright/test';
import { signInAsAdmin, stubNetwork } from './support/jobCardStubs';

/**
 * Every admin page has to ask for its data as soon as it opens, and then show
 * it. A page that forgets to ask looks exactly like a page with nothing saved,
 * and an owner who saves from that empty form overwrites what was there.
 */

const row = (values: Record<string, unknown>) => ({
  id: 'row-1',
  business_id: 'biz-1',
  organization_id: 'org-1',
  is_active: true,
  created_at: '2026-12-01T12:00:00Z',
  updated_at: '2026-12-01T12:00:00Z',
  ...values,
});

interface PageCase {
  page: string;
  table: string;
  rows: Record<string, unknown>[];
  /** Text the row puts on the page. */
  text?: string;
  /** Or a value it puts in one of the page's boxes. */
  value?: string;
}

const PAGES: PageCase[] = [
  {
    page: 'AccountLinkReviewQueuePage',
    table: 'customer_identity_review_queue',
    rows: [
      row({
        candidate_email: 'pat@example.com',
        reason: 'ambiguous_portal_account_match',
        status: 'pending',
        payload: {},
      }),
    ],
    text: 'pat@example.com',
  },
  {
    page: 'AnalyticsPage',
    table: 'jobs',
    rows: [],
    text: 'Analytics',
  },
  {
    page: 'ApiKeysPage',
    table: 'api_keys',
    rows: [
      row({
        name: 'Scheduler key',
        key_prefix: 'b2b_test',
        scopes: ['jobs:read'],
        rate_limit_per_minute: 60,
        expires_at: null,
        revoked_at: null,
        last_used_at: null,
      }),
    ],
    text: 'Scheduler key',
  },
  {
    page: 'AttributesPage',
    table: 'business_attributes',
    rows: [row({ attribute_name: 'Veteran led', attribute_value: 'Yes' })],
    text: 'Veteran led',
  },
  {
    page: 'BusinessHoursPage',
    table: 'business_hours',
    rows: [row({ day_of_week: 'Tuesday', opens: '07:15', closes: '18:45', is_closed: false })],
    value: '07:15',
  },
  {
    page: 'BusinessInfoPage',
    table: 'business_address',
    rows: [row({ street_address: '10 Sample Way', address_locality: 'Sampletown' })],
    value: '10 Sample Way',
  },
  {
    page: 'ContractorsPage',
    table: 'contractors',
    rows: [row({ name: 'Sam Sample', email: 'sam@example.com' })],
    text: 'Sam Sample',
  },
  {
    page: 'InvoiceSettingsPage',
    table: 'invoice_settings',
    rows: [
      row({
        invoice_prefix: 'SMPL',
        next_invoice_number: 4321,
        default_payment_terms: 'Net 15',
        default_due_days: 15,
        default_tax_rate: 0,
        enable_late_fees: false,
        late_fee_grace_days: 5,
        late_fee_type: 'fixed',
        late_fee_amount: 25,
      }),
    ],
    value: 'SMPL',
  },
  {
    page: 'MileageSettingsPage',
    table: 'mileage_settings',
    rows: [row({ effective_date: '2026-01-01', rate_per_mile: 0.71, notes: 'Sample rate' })],
    text: 'Sample rate',
  },
  {
    page: 'NotificationBarPage',
    table: 'notification_bar',
    rows: [
      row({
        message: 'Closed on Friday',
        background_color: '#3B82F6',
        text_color: '#FFFFFF',
        is_enabled: true,
        enable_scroll_animation: false,
        scroll_speed: 'medium',
      }),
    ],
    value: 'Closed on Friday',
  },
  {
    page: 'PaymentMethodsPage',
    table: 'payment_methods',
    rows: [row({ method_name: 'Sample Pay', display_order: 1 })],
    text: 'Sample Pay',
  },
  {
    page: 'PrivacyRequestsPage',
    table: 'customer_privacy_requests',
    rows: [row({ status: 'pending', request_type: 'account_deletion', customer_id: 'customer-77' })],
    text: 'customer-77',
  },
  {
    page: 'ReviewsPage',
    table: 'customer_reviews',
    rows: [
      row({ author_name: 'Pat Sample', review_body: 'Great desk', rating_value: 5, date_published: '2026-11-01' }),
    ],
    text: 'Great desk',
  },
  {
    page: 'ServiceAreasPage',
    table: 'service_areas',
    rows: [row({ city_name: 'Sampleville', region: 'TN', radius_miles: 15, priority: 1 })],
    text: 'Sampleville',
  },
  {
    page: 'ServicesPage',
    table: 'services',
    rows: [
      row({
        name: 'Desk building',
        description: 'Desks',
        base_price: 95,
        min_price: null,
        max_price: null,
        included_items: [],
        display_order: 1,
      }),
    ],
    text: 'Desk building',
  },
  {
    page: 'SocialMediaPage',
    table: 'social_media',
    rows: [row({ platform: 'Facebook', profile_url: 'https://example.com/sample', display_order: 1 })],
    text: 'https://example.com/sample',
  },
  {
    page: 'TaxSettingsPage',
    table: 'tax_settings',
    rows: [
      row({
        filing_status: 'single',
        use_standard_deduction: true,
        estimated_itemized_deductions: 0,
        estimated_annual_business_expenses: 1234,
        q1_payment_goal: 0,
        q2_payment_goal: 0,
        q3_payment_goal: 0,
        q4_payment_goal: 0,
        include_health_insurance_deduction: false,
        health_insurance_annual_cost: 0,
        include_retirement_contributions: false,
        retirement_contribution_annual: 0,
        tax_year: 2026,
      }),
    ],
    value: '1234',
  },
  {
    page: 'TestIdentifiersPage',
    table: 'test_identifiers',
    rows: [row({ type: 'name', value: 'Sample Tester', notes: null })],
    text: 'Sample Tester',
  },
  {
    page: 'ActivityLogsPage',
    table: 'admin_audit_logs',
    rows: [row({ action_type: 'UPDATE', table_name: 'sample_table', status: 'success', metadata: {} })],
    text: 'sample table',
  },
  {
    page: 'BookingAvailabilityPage',
    table: 'booking_availability_rules',
    rows: [row({ day_of_week: 2, start_time: '07:15:00', end_time: '11:45:00' })],
    value: '07:15',
  },
  {
    page: 'BookingsPage',
    table: 'bookings',
    rows: [
      row({
        customer_name: 'Bo Sample',
        customer_email: 'bo@example.com',
        status: 'pending',
        booking_date: '2026-12-28',
        start_time: '09:00:00',
        end_time: '10:00:00',
        starts_at: '2026-12-28T15:00:00Z',
        ends_at: '2026-12-28T16:00:00Z',
        photo_paths: [],
      }),
    ],
    text: 'Bo Sample',
  },
  {
    page: 'BrandingPage',
    table: 'app_branding',
    rows: [
      row({
        scope: 'admin',
        theme_color: '#123456',
        mark_color: '#FEDCBA',
        mark_text: 'Smpl',
        title: 'Sample Admin',
        short_name: 'Smp',
      }),
    ],
    value: 'Sample Admin',
  },
  {
    page: 'BurnRatePage',
    table: 'business_subscriptions',
    rows: [
      row({ name: 'Sample hosting', amount: 20, billing_cycle: 'monthly', next_due_date: '2027-01-05', category: null }),
    ],
    text: 'Sample hosting',
  },
  {
    page: 'EmailActivityPage',
    table: 'email_events',
    rows: [
      row({
        message_id: 'message-1',
        event_type: 'email.sent',
        recipient: 'pat@example.com',
        subject: 'Your sample quote',
        occurred_at: '2026-12-02T12:00:00Z',
        payload: {},
      }),
    ],
    text: 'Your sample quote',
  },
  {
    page: 'InvoicesPage',
    table: 'invoices',
    rows: [
      row({
        invoice_number: 'SMPL-1',
        invoice_type: 'invoice',
        client_name: 'Jo Sample',
        client_email: 'jo@example.com',
        status: 'sent',
        total_amount: 250,
        amount_paid: 0,
        balance_due: 250,
        subtotal: 250,
        tax_amount: 0,
        invoice_date: '2026-12-02',
        due_date: '2026-12-20',
        line_items: [],
        is_test: false,
      }),
    ],
    text: 'SMPL-1',
  },
  {
    page: 'ModelStudioPage',
    table: 'print_models',
    rows: [row({ name: 'Sample bracket', prompt: 'A bracket', summary: 'Bracket', status: 'draft', tags: [] })],
    text: 'Sample bracket',
  },
  {
    page: 'QRCodesPage',
    table: 'qr_codes',
    rows: [
      row({
        title: 'Sample flyer',
        description: '',
        slug: 'sample',
        default_destination_url: 'https://example.com',
        status: 'active',
        schedules: [],
      }),
    ],
    text: 'Sample flyer',
  },
  {
    page: 'RemindersPage',
    table: 'job_completion_reminders',
    rows: [
      row({
        job_id: 'job-1',
        reminder_type: 'follow_up_call',
        scheduled_date: '2026-12-10',
        status: 'pending',
        admin_notes: 'Ask about the desk',
        outcome_notes: '',
        job: { id: 'job-1', client_name: 'Jo Sample', job_type: 'assembly' },
        job_completion: null,
      }),
    ],
    text: 'Ask about the desk',
  },
  {
    page: 'StoreProductsPage',
    table: 'shop_products',
    rows: [
      row({
        name: 'Sample hook',
        slug: 'sample-hook',
        price_cents: 1500,
        category: 'Hooks',
        lead_time_days: 3,
        image_urls: [],
        track_inventory: false,
        stock_quantity: 0,
        display_order: 1,
      }),
    ],
    text: 'Sample hook',
  },
  {
    page: 'portal/JobsPage',
    table: 'jobs',
    rows: [
      row({ job_type: 'assembly', job_description: 'Sample bookcase', job_status: 'scheduled', quoted_price: 250 }),
    ],
    text: 'Sample bookcase',
  },
];

for (const { page: name, table, rows, text, value } of PAGES) {
  test(`${name} loads what is saved as soon as it opens`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    let reads = 0;
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (request.method() === 'GET' && url.pathname.endsWith(`/rest/v1/${table}`)) reads += 1;
    });

    const tables = await signInAsAdmin(page);
    await stubNetwork(page, { jobs: [], tables: { ...tables, [table]: rows } });
    await page.goto(`/tests/harness/admin-page.html?page=${name}`);

    if (text) await expect(page.getByText(text).first()).toBeVisible();
    if (value) {
      await expect
        .poll(() =>
          page.locator('input, textarea').evaluateAll((boxes) => boxes.map((box) => (box as HTMLInputElement).value)),
        )
        .toContain(value);
    }

    expect(reads, 'the page asks for its data').toBeGreaterThan(0);
    // Asking over and over is how a loading mistake shows up in the browser.
    expect(reads, 'the page does not keep asking').toBeLessThan(4);
    expect(errors).toEqual([]);
  });
}
