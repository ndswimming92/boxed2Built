import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIdeas,
  buildPrompt,
  findProblem,
  pickIdea,
  writePost,
  type PostIdea,
  type PostSources,
} from '../../supabase/functions/_shared/facebookPost.ts';

const NOW = new Date('2026-12-28T18:00:00Z');

const sources = (extra: Partial<PostSources> = {}): PostSources => ({
  siteUrl: 'https://boxed2built.com',
  hoursSaved: null,
  bookingOpen: false,
  gallery: [],
  jobs: [],
  reviews: [],
  services: [],
  areas: [],
  coupons: [],
  products: [],
  sales: [],
  ...extra,
});

const photo = (id: string, facebook_posted_at: string | null = null) => ({
  id,
  src: `https://img.example/${id}.webp`,
  title: `Bed ${id}`,
  description: 'A platform bed, built and ready to sleep on.',
  alt: 'A bed',
  location: 'Franklin, TN',
  facebook_posted_at,
});

const coupon = (id: string, starts_at: string | null, ends_at: string | null) => ({
  id,
  code: id.toUpperCase(),
  description: null,
  discount_type: 'percentage',
  discount_value: 15,
  starts_at,
  ends_at,
  facebook_posted_at: null,
});

const sale = (id: string, ends_on: string | null, published_at: string, sale_scope = 'online') => ({
  id,
  title: `Sale ${id}`,
  summary: 'Sofas and beds marked down.',
  source_url: `https://store.example/${id}`,
  store_name: 'A Store',
  sale_scope,
  ends_on,
  published_at,
});

const keys = (ideas: PostIdea[], prefix: string) =>
  ideas.filter((idea) => idea.key.startsWith(prefix)).map((idea) => idea.key);

test('every idea can be posted as it stands, without Claude', () => {
  const ideas = buildIdeas(
    sources({
      hoursSaved: 112.45,
      bookingOpen: true,
      gallery: [photo('a')],
      jobs: Array.from({ length: 12 }, (_, i) => ({
        job_type: 'Furniture Assembly',
        location_city: i % 2 ? 'Franklin' : 'Columbia',
        date_completed: '2026-12-08',
      })),
      reviews: [{ id: 'r', review_body: 'Showed up on time and did a great job with the whole bedroom set!' }],
      services: [{ id: 's', name: 'Beds & Frames Assembly', description: 'Platform and storage beds.', min_price: 295 }],
      areas: ['Franklin', 'Columbia'],
      coupons: [coupon('newyear', '2026-12-26T06:00:00Z', '2027-01-11T06:00:00Z')],
      products: [{ id: 'p', name: 'Logo', short_description: null, price_cents: 500, image_url: null }],
      sales: [sale('x', '2026-12-31', '2026-12-20T12:00:00Z')],
    }),
    NOW,
  );
  assert.deepEqual([...new Set(ideas.map((idea) => idea.topic))].sort(), ['offers', 'proof', 'tips', 'work']);
  for (const idea of ideas) {
    // The coupon's fallback names its code and dates, all of which are facts.
    assert.equal(findProblem(idea.fallback, idea), null, idea.key);
    assert.ok(idea.imageUrl || idea.linkUrl, `${idea.key} has no photo or link`);
    assert.match(idea.fallback, /#Boxed2Built/);
  }
});

test('coupons only show inside their dates, and sales until their last day', () => {
  const ideas = buildIdeas(
    sources({
      coupons: [
        coupon('live', '2026-12-26T06:00:00Z', '2027-01-11T06:00:00Z'),
        coupon('later', '2027-02-01T06:00:00Z', '2027-02-15T06:00:00Z'),
        coupon('over', '2026-12-01T06:00:00Z', '2026-12-20T06:00:00Z'),
      ],
      sales: [
        sale('today', '2026-12-28', '2026-12-01T12:00:00Z'),
        sale('ended', '2026-12-27', '2026-12-20T12:00:00Z'),
        sale('undated-new', null, '2026-12-20T12:00:00Z'),
        sale('undated-old', null, '2026-11-20T12:00:00Z'),
        sale('local', '2026-12-31', '2026-12-10T12:00:00Z', 'local'),
      ],
    }),
    NOW,
  );
  assert.deepEqual(keys(ideas, 'coupon:'), ['coupon:live']);
  assert.deepEqual(keys(ideas, 'sale:'), ['sale:local', 'sale:today', 'sale:undated-new']);
});

test('booking is only offered while it is switched on', () => {
  assert.deepEqual(keys(buildIdeas(sources(), NOW), 'booking'), []);
  assert.deepEqual(keys(buildIdeas(sources({ bookingOpen: true }), NOW), 'booking'), ['booking']);
});

test('seasonal tips only come up in their months', () => {
  assert.ok(keys(buildIdeas(sources(), NOW), 'tip:').includes('tip:gift-boxes'));
  assert.ok(!keys(buildIdeas(sources(), NOW), 'tip:').includes('tip:patio-check'));
});

test('photos never posted go first, then the one posted longest ago', () => {
  const ideas = buildIdeas(
    sources({ gallery: [photo('recent', '2026-12-01T00:00:00Z'), photo('old', '2026-02-01T00:00:00Z'), photo('new')] }),
    NOW,
  );
  const history = [];
  const picks: string[] = [];
  for (let day = 1; day <= 4; day++) {
    const idea = pickIdea(ideas, history, 'work')!;
    picks.push(idea.key);
    history.push({ source_key: idea.key, topic: 'work', created_at: `2026-12-${20 + day}T00:00:00Z` });
  }
  assert.deepEqual(picks, ['gallery:new', 'gallery:old', 'gallery:recent', 'gallery:new']);
});

test('with no topic asked for, the topic that has waited longest goes next', () => {
  const ideas = buildIdeas(sources({ gallery: [photo('a')], hoursSaved: 50 }), NOW);
  const history = [
    { source_key: 'gallery:a', topic: 'work', created_at: '2026-12-01T00:00:00Z' },
    { source_key: 'gift-cards', topic: 'offers', created_at: '2026-12-02T00:00:00Z' },
    { source_key: 'milestone:hours', topic: 'proof', created_at: '2026-12-03T00:00:00Z' },
  ];
  assert.equal(pickIdea(ideas, history, null)!.topic, 'tips');
  history.push({ source_key: 'tip:anchor', topic: 'tips', created_at: '2026-12-04T00:00:00Z' });
  assert.equal(pickIdea(ideas, history, null)!.topic, 'work');
});

test('sales and tips take turns', () => {
  const ideas = buildIdeas(
    sources({ sales: [sale('a', null, '2026-12-27T00:00:00Z'), sale('b', null, '2026-12-27T00:00:00Z')] }),
    NOW,
  );
  const history: { source_key: string; topic: string; created_at: string }[] = [];
  const kinds: string[] = [];
  for (let day = 1; day <= 4; day++) {
    const idea = pickIdea(ideas, history, 'tips')!;
    kinds.push(idea.key.split(':')[0]);
    history.push({ source_key: idea.key, topic: 'tips', created_at: `2026-12-2${day}T00:00:00Z` });
  }
  assert.deepEqual(kinds, ['sale', 'tip', 'sale', 'tip']);
});

const review: PostIdea = {
  key: 'review:r',
  topic: 'proof',
  label: 'Review',
  facts: ['A customer left this five-star review: "He’s punctual, and he put two pieces together in 2 hours."'],
  fallback: 'Fallback wording that is long enough to post. #Boxed2Built',
  quote: 'He’s punctual, and he put two pieces together in 2 hours.',
};

test('a post with an invented price, link or quote is caught', () => {
  const offer: PostIdea = { ...review, quote: undefined, facts: ['Starting price: $1,295', 'Discount: 15% off'] };
  const ok = 'I build beds, starting at $1295, and it is 15% off this week. #Boxed2Built';
  assert.equal(findProblem(ok, offer), null);
  assert.match(findProblem(ok.replace('15%', '20%'), offer)!, /20%/);
  assert.match(findProblem(ok.replace('$1295', '$95'), offer)!, /\$95/);
  assert.match(findProblem(`${ok} See boxed2built.com/book`, offer)!, /boxed2built\.com\/book/);
  assert.equal(
    findProblem('This made my week: “he put two pieces together in 2 hours.” Thank you! #Boxed2Built', review),
    null,
  );
  assert.match(
    findProblem('This made my week: "he built two pieces in 2 hours." Thank you! #Boxed2Built', review)!,
    /word for word/,
  );
});

test('the prompt asks for a link only when there is a photo to go with it', () => {
  const [withPhoto] = buildIdeas(sources({ gallery: [photo('a')] }), NOW);
  assert.match(buildPrompt(withPhoto, [], NOW), /Put the link from the facts/);
  assert.match(buildPrompt(review, ['An earlier post'], NOW), /do not write a link[\s\S]*An earlier post/);
});

test('a bad draft gets one more try, then the built-in wording is used', async (t) => {
  const reply = (text: string, stop_reason = 'end_turn') =>
    new Response(JSON.stringify({ stop_reason, content: [{ type: 'text', text }] }));
  const good = 'Two pieces built in one evening. Thank you for having me over! #Boxed2Built';
  const bad = 'Two pieces built for only $49, and I would love to do yours. #Boxed2Built';
  let replies: Response[] = [];
  const sent: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    sent.push(String(init.body));
    return replies.shift()!;
  });

  replies = [reply(bad), reply(good)];
  assert.deepEqual(await writePost(review, [], 'key', NOW), { message: good, byClaude: true, error: null });
  assert.match(sent[1], /\$49 is not in the facts/);

  replies = [reply(bad), reply(bad)];
  assert.equal((await writePost(review, [], 'key', NOW)).message, review.fallback);

  replies = [reply('', 'refusal')];
  assert.equal((await writePost(review, [], 'key', NOW)).byClaude, false);

  replies = [new Response('{"error":{"message":"Overloaded"}}', { status: 529 })];
  assert.equal((await writePost(review, [], 'key', NOW)).error, 'Overloaded');

  assert.equal((await writePost(review, [], undefined, NOW)).message, review.fallback);
});
