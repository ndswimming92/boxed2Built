import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalPost, googleSummary } from '../../supabase/functions/_shared/googlePost.ts';

const NOW = new Date('2026-12-30T04:00:00Z');
const coupon = {
  code: 'NEWYEAR', discount_type: 'fixed', discount_value: 40,
  starts_at: '2026-12-26T06:00:00Z', ends_at: '2027-01-11T06:00:00Z',
};
const built = (...args: Parameters<typeof buildLocalPost>) => {
  const result = buildLocalPost(...args);
  assert.ok('body' in result);
  return result.body;
};

test('links on their own line and hashtag lines are left out', () => {
  assert.equal(
    googleSummary('A desk.\n\nReach me here:\nhttps://boxed2built.com/contact\n\n#Boxed2Built #FranklinTN'),
    'A desk.\n\nReach me here:',
  );
  assert.equal(googleSummary('We are #1 in town.'), 'We are #1 in town.');
});

test('an ordinary post gets its photo and a button to the link in the text', () => {
  const body = built(
    { message: 'A desk.\nhttps://boxed2built.com/contact.\n#Boxed2Built', link_url: null },
    { photoUrl: 'https://x/p.jpg', now: NOW },
  );
  assert.deepEqual(body, {
    languageCode: 'en-US',
    summary: 'A desk.',
    topicType: 'STANDARD',
    media: [{ mediaFormat: 'PHOTO', sourceUrl: 'https://x/p.jpg' }],
    callToAction: { actionType: 'LEARN_MORE', url: 'https://boxed2built.com/contact' },
  });
});

test('a coupon is an offer that ends on its last good day in Tennessee', () => {
  const body = built({ message: 'Use NEWYEAR.', link_url: 'https://b/contact?coupon=NEWYEAR' }, { coupon, now: NOW });
  assert.equal(body.topicType, 'OFFER');
  assert.deepEqual(body.event, {
    title: '$40 off furniture assembly',
    schedule: { startDate: { year: 2026, month: 12, day: 26 }, endDate: { year: 2027, month: 1, day: 10 } },
  });
  assert.deepEqual(body.offer, { couponCode: 'NEWYEAR', redeemOnlineUrl: 'https://b/contact?coupon=NEWYEAR' });
  assert.ok(!('callToAction' in body));
});

test('a coupon with no end date is an ordinary post, which Google allows', () => {
  assert.equal(built({ message: 'Use it.', link_url: null }, { coupon: { ...coupon, ends_at: null }, now: NOW }).topicType, 'STANDARD');
});

test('too long, or nothing but links, is refused before Google sees it', () => {
  assert.ok('error' in buildLocalPost({ message: 'a'.repeat(1501), link_url: null }, { now: NOW }));
  assert.ok('error' in buildLocalPost({ message: '#Boxed2Built', link_url: null }, { now: NOW }));
});
