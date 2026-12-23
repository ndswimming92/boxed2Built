import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildYearInReview,
  defaultReviewYear,
  jobsPerBox,
  percentChange,
  reviewYears,
} from '../../src/utils/yearInReview.ts';
import { countCharges } from '../../src/services/billingSchedule.ts';
import { findTown } from '../../src/data/tennesseeTowns.ts';
import { planRoadTrip } from '../../src/utils/roadTrip.ts';
import { receiptLines } from '../../src/utils/yearInReviewText.ts';
import { pickQuotes, shortenReview } from '../../src/utils/yearInReviewQuotes.ts';

let nextId = 0;
const job = (date: string | null, price: number | null, hours: number | null, over: Record<string, unknown> = {}) =>
  ({
    id: `job-${nextId++}`,
    client_id: null,
    client_name: `Customer ${nextId}`,
    job_type: 'Furniture Assembly',
    location_city: 'Franklin',
    referral_source: 'Friend',
    repeat_client: false,
    is_free: false,
    date_completed: date,
    final_price: price,
    hours_worked: hours,
    ...over,
  }) as never;

const sub = (over: Record<string, unknown> = {}) => ({
  id: 'sub-1',
  name: 'Sample hosting',
  amount: 10,
  billing_cycle: 'monthly' as const,
  next_due_date: '2026-08-01',
  is_active: true,
  updated_at: '2026-07-16T12:00:00Z',
  ...over,
});

const source = (jobs: never[], over: Record<string, unknown> = {}) => ({ jobs, reviews: [], subscriptions: [], ...over });
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

const NOW = new Date(2026, 11, 23, 15, 0);

test('each year counts only the jobs completed in it, first and last day included', () => {
  const review = buildYearInReview(
    source([
      job('2025-01-01', 100, 1),
      job('2025-12-31', 200, 2),
      job('2026-01-01', 400, 4),
      job(null, 9999, 9),
    ]),
    2026,
    NOW,
  );
  assert.equal(review.current.jobs, 1);
  assert.equal(review.current.revenue, 400);
  assert.equal(review.previous?.jobs, 2);
  assert.equal(review.previous?.revenue, 300);
  assert.equal(review.current.months[0].revenue, 400);
});

test('free jobs keep their hours but stay out of the hourly rate and the average job', () => {
  const { current } = buildYearInReview(
    source([job('2026-03-01', 200, 2), job('2026-04-01', null, 6, { is_free: true })]),
    2026,
    NOW,
  );
  assert.equal(current.jobs, 2);
  assert.equal(current.freeJobs, 1);
  assert.equal(current.hours, 8);
  assert.equal(current.hourlyRate, 100);
  assert.equal(current.averageJob, 200);
});

test('a first job partway through last year is compared over the same dates', () => {
  const review = buildYearInReview(
    source([
      job('2025-08-17', 250, 3),
      job('2025-12-28', 500, 5), // after today's date last year
      job('2026-02-01', 900, 9), // before last year had started
      job('2026-08-17', 300, 2),
      job('2026-12-23', 100, 1),
    ]),
    2026,
    NOW,
  );
  assert.equal(review.previousStarted, 'Aug 17');
  assert.equal(review.sameMonths?.label, 'Aug 17 to Dec 23');
  assert.deepEqual(review.sameMonths?.previous, { jobs: 1, revenue: 250, hours: 3 });
  assert.deepEqual(review.sameMonths?.current, { jobs: 2, revenue: 400, hours: 3 });
});

test('two full, finished years need no same-dates comparison', () => {
  const jobs = [job('2025-08-17', 1, 1), job('2026-01-05', 1, 1), job('2027-01-05', 1, 1)];
  const review = buildYearInReview(source(jobs), 2027, new Date(2028, 1, 1));
  assert.equal(review.inProgress, false);
  assert.equal(review.previousStarted, null);
  assert.equal(review.sameMonths, null);
});

test('early in the year there is no shared stretch yet with a year that started in August', () => {
  const review = buildYearInReview(
    source([job('2025-08-17', 250, 3), job('2026-01-10', 100, 1)]),
    2026,
    new Date(2026, 2, 1),
  );
  assert.equal(review.sameMonths, null);
});

test('the first year in business has nothing to compare with', () => {
  const review = buildYearInReview(source([job('2025-08-17', 250, 3)]), 2025, NOW);
  assert.equal(review.previous, null);
  assert.equal(review.sameMonths, null);
  assert.equal(review.inProgress, false);
});

test('a job with two services counts toward both, and blank cities are left out', () => {
  const { current } = buildYearInReview(
    source([
      job('2026-03-01', 1, 1, { job_type: 'Furniture Assembly + Wall Mounting', location_city: '' }),
      job('2026-03-02', 1, 1, { job_type: 'furniture assembly ', location_city: 'Columbia' }),
    ]),
    2026,
    NOW,
  );
  assert.deepEqual(current.services, [
    { name: 'Furniture Assembly', jobs: 2 },
    { name: 'Wall Mounting', jobs: 1 },
  ]);
  assert.deepEqual(current.cities, [{ name: 'Columbia', jobs: 1 }]);
});

test('customers are counted once, and the top one needs more than a single job', () => {
  const linked = { client_id: 'client-1', client_name: 'Sample Person' };
  const twice = buildYearInReview(
    source([job('2026-03-01', 50, 1, linked), job('2026-04-01', 50, 1, linked), job('2026-05-01', 900, 1)]),
    2026,
    NOW,
  ).current;
  assert.equal(twice.customers, 2);
  assert.equal(twice.topCustomerJobs, 2);
  assert.doesNotMatch(JSON.stringify(twice), /Sample Person/, 'no customer name reaches the story');

  const once = buildYearInReview(source([job('2026-03-01', 50, 1), job('2026-04-01', 50, 1)]), 2026, NOW).current;
  assert.equal(once.topCustomerJobs, null);
});

test('only five-star reviews from that year are counted', () => {
  const { current } = buildYearInReview(
    source([job('2026-03-01', 1, 1)], {
      reviews: [
        { rating_value: 5, date_published: '2026-01-01' },
        { rating_value: 4, date_published: '2026-02-01' },
        { rating_value: 5, date_published: '2025-12-31' },
        { rating_value: 5, date_published: null },
      ],
    }),
    2026,
    NOW,
  );
  assert.equal(current.fiveStarReviews, 1);
});

test('subscriptions are charged from the first job on, and not past today', () => {
  const review = buildYearInReview(
    source([job('2025-08-17', 250, 3), job('2026-02-01', 900, 9)], { subscriptions: [sub()] }),
    2026,
    NOW,
  );
  // Sep 1 to Dec 1.
  assert.equal(review.previous?.subscriptionTotal, 40);
  // Jan 1 to Dec 1.
  assert.equal(review.current.subscriptionTotal, 120);
});

test('a cancelled subscription stops costing money the day it was switched off', () => {
  const cancelled = sub({ is_active: false, updated_at: '2026-11-10T15:00:00Z' });
  assert.equal(countCharges(cancelled, utc('2026-01-01'), utc('2026-12-23')), 11);
  assert.equal(countCharges(cancelled, utc('2027-01-01'), utc('2027-12-31')), 0);
});

test('charges are found on both sides of the saved due date', () => {
  const yearly = sub({ billing_cycle: 'yearly', next_due_date: '2027-04-15' });
  assert.equal(countCharges(yearly, utc('2026-01-01'), utc('2026-12-31')), 1);
  assert.equal(countCharges(yearly, utc('2025-08-17'), utc('2025-12-31')), 0);
  assert.equal(countCharges(yearly, utc('2026-04-15'), utc('2026-04-15')), 1);

  // A bill on the 31st still lands once in every shorter month.
  const monthEnd = sub({ next_due_date: '2026-01-31' });
  assert.equal(countCharges(monthEnd, utc('2026-01-01'), utc('2026-12-31')), 12);

  const undated = sub({ next_due_date: null });
  assert.equal(countCharges(undated, utc('2026-01-01'), utc('2026-12-31')), 12);
});

test('the builder type is one the numbers back up', () => {
  const faster = buildYearInReview(source([job('2025-03-01', 100, 2), job('2026-03-01', 100, 1)]), 2026, NOW);
  assert.equal(faster.builderType.tool, 'drill');
  assert.match(faster.builderType.reason, /100% more/);

  const plain = buildYearInReview(source([job('2026-03-01', 100, 1)]), 2026, NOW);
  assert.equal(plain.builderType.tool, 'level');
});

test('January opens on the year that just ended, every other month on the newest', () => {
  const years = reviewYears([job('2025-08-17', 1, 1), job('2027-01-02', 1, 1), job('2026-05-01', 1, 1), job(null, 1, 1)]);
  assert.deepEqual(years, [2027, 2026, 2025]);
  assert.equal(defaultReviewYear(years, new Date(2027, 0, 15)), 2026);
  assert.equal(defaultReviewYear(years, new Date(2027, 1, 1)), 2027);
  assert.equal(defaultReviewYear([], NOW), null);
});

test('nothing to compare against gives no percentage', () => {
  assert.equal(percentChange(100, 0), null);
  assert.equal(percentChange(100, null), null);
  assert.equal(percentChange(null, 100), null);
  assert.equal(percentChange(150, 100), 50);
});

test('a big year groups jobs so the pile of boxes stays on screen', () => {
  assert.equal(jobsPerBox(25), 1);
  assert.equal(jobsPerBox(48), 1);
  assert.equal(jobsPerBox(49), 2);
});

const tripFor = (jobs: never[]) => planRoadTrip(buildYearInReview(source(jobs), 2026, NOW).current.cityVisits);

test('the road trip follows the order cities were first worked in, then goes home', () => {
  const trip = tripFor([
    job('2026-05-12', 1, 1, { location_city: 'Columbia' }),
    job('2026-03-24', 1, 1, { location_city: 'Franklin' }),
    job('2026-02-01', 1, 1, { location_city: 'Columbia ' }),
    job('2026-06-01', 1, 1, { location_city: 'Atlantis' }),
    job('2025-01-01', 1, 1, { location_city: 'Nashville' }),
    job('2026-07-16', 1, 1, { location_city: '' }),
  ])!;
  assert.deepEqual(
    trip.stops.map(stop => [stop.town.name, stop.visit?.jobs ?? null, stop.visit?.first ?? null]),
    [['Columbia', 2, '2026-02-01'], ['Franklin', 1, '2026-03-24'], ['Spring Hill', null, null]],
  );
  assert.deepEqual(trip.unmapped, ['Atlantis']);
});

test('a trip that ends on a Spring Hill job is already home', () => {
  const trip = tripFor([
    job('2026-02-01', 1, 1, { location_city: 'Franklin' }),
    job('2026-03-01', 1, 1, { location_city: 'Spring Hill' }),
  ])!;
  assert.deepEqual(trip.stops.map(stop => stop.visit?.name), ['Franklin', 'Spring Hill']);
});

test('there is no road trip without somewhere to drive', () => {
  assert.equal(tripFor([job('2026-02-01', 1, 1, { location_city: 'Spring Hill' })]), null);
  assert.equal(tripFor([job('2026-02-01', 1, 1, { location_city: 'Atlantis' })]), null);
  assert.equal(tripFor([]), null);
});

test('towns are found however they were typed', () => {
  assert.equal(findTown('Thompson\u2019s Station')?.name, "Thompson's Station");
  assert.equal(findTown(' spring hill, TN')?.name, 'Spring Hill');
  assert.equal(findTown('Mt. Juliet')?.name, 'Mount Juliet');
  assert.equal(findTown('Mt Pleasant')?.name, 'Mount Pleasant');
  assert.equal(findTown('Atlantis'), null);
});

test('a long receipt folds its smallest lines together and still adds up', () => {
  const subscriptions = [6, 5, 4, 3, 2, 1].map(total => ({ id: `s${total}`, name: `S${total}`, charges: 1, total }));
  const lines = receiptLines({ subscriptions } as never);
  assert.deepEqual(lines.map(line => line.name), ['S6', 'S5', 'S4', 'S3', '2 others']);
  assert.equal(lines.reduce((sum, line) => sum + line.total, 0), 21);
  assert.equal(receiptLines({ subscriptions: subscriptions.slice(0, 5) } as never).length, 5);
});

test("the site's security policy lets the page play a video it just made", () => {
  const policy = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');
  assert.match(policy, /media-src [^;]*blob:/);
});

const review = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  rating_value: 5,
  date_published: '2026-05-01',
  review_body: 'Great work.',
  ...over,
});

test('only written five-star reviews from the year are quoted, longest first', () => {
  const quotes = pickQuotes(
    [
      review({ id: 'short' }),
      review({ id: 'long', review_body: '  On time,\nand   very tidy. ', date_published: '2026-01-31' }),
      review({ id: 'silent', review_body: '  ' }),
      review({ id: 'none', review_body: null }),
      review({ id: 'four', rating_value: 4 }),
      review({ id: 'last-year', date_published: '2025-12-31' }),
      review({ id: 'undated', date_published: null }),
    ],
    2026,
  );
  assert.deepEqual(quotes.map(quote => quote.id), ['long', 'short']);
  assert.equal(quotes[0].text, 'On time, and very tidy.');
  assert.equal(quotes[0].when, 'January 2026');
});

test('a long review is cut between sentences, never inside one unless it has to be', () => {
  assert.equal(shortenReview('One two. Three four! Five six?', 20), 'One two. Three four!');
  assert.equal(shortenReview('One two. Three four!', 20), 'One two. Three four!');
  assert.equal(shortenReview('A single, very long sentence', 12), 'A single…');
});

const badgeIds = (jobs: never[], over: Record<string, unknown> = {}, year = 2026) =>
  buildYearInReview(source(jobs, over), year, NOW).badges.map(badge => badge.id);

test('a quiet year earns nothing it did not', () => {
  assert.deepEqual(badgeIds([job('2026-03-03', 100, 1)]), []);
});

test('badges come from the numbers and show them', () => {
  // The 3rd of each month in 2026: three of them land on a weekend. Two more in January make five.
  const jobs = [
    job('2025-03-03', 100, 1),
    ...Array.from({ length: 12 }, (_, month) =>
      job(`2026-${String(month + 1).padStart(2, '0')}-03`, 100, 2, {
        location_city: ['Franklin', 'Columbia', 'Spring Hill'][month % 3],
        repeat_client: month < 3,
        is_free: month === 0,
      })),
    job('2026-01-04', 100, 2),
    job('2026-01-10', 100, 2),
  ];
  const reviews = ['a', 'b', 'c'].map(id => review({ id }));
  const { badges } = buildYearInReview(source(jobs, { reviews }), 2026, NOW);
  assert.deepEqual(badges.map(badge => `${badge.name}: ${badge.detail}`), [
    '10 Jobs Built: 14 jobs finished',
    'Three-City Club: 3 cities served',
    'Weekend Warrior: 5 weekend jobs',
    'Straight Fives: 3 of 3 reviews',
    'Welcome Back: 3 repeat jobs',
    'All Year Long: All 12 months',
    '25-Hour Club: 28 hours saved',
    'Personal Best: Most jobs yet',
    'On the House: 1 free job',
  ]);
  assert.deepEqual(badges.filter(badge => !badge.forCustomers).map(badge => badge.id), ['hours', 'best', 'free']);
});

test('one review short of five stars loses Straight Fives', () => {
  const reviews = [review({ id: 'a' }), review({ id: 'b' }), review({ id: 'c' }), review({ id: 'd', rating_value: 4, review_body: null })];
  assert.ok(!badgeIds([job('2026-03-03', 100, 1)], { reviews }).includes('fives'));
});

test('a personal best has to beat every earlier year, not just the last one', () => {
  const jobs = [
    ...['2024-03-04', '2024-03-05', '2024-03-06'].map(date => job(date, 1, 1)),
    job('2025-03-04', 1, 1),
    ...['2026-03-03', '2026-03-04', '2026-03-05'].map(date => job(date, 1, 1)),
  ];
  assert.ok(!badgeIds(jobs).includes('best'));
  assert.ok(badgeIds([...jobs, job('2026-03-06', 1, 1)]).includes('best'));
  assert.ok(!badgeIds(jobs, {}, 2024).includes('best'), 'a first year has nothing to beat');
});
