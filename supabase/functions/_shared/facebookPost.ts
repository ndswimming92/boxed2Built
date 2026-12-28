/*
 * What is worth posting on the Facebook Page, and how the post gets written.
 *
 * Everything here is plain data in, plain data out (no database, no Deno), so
 * the choosing and the fact checking are unit tested in
 * tests/unit/facebookPost.test.ts. The two edge functions do the reading,
 * saving and posting.
 */
import { BUSINESS_TIMEZONE, couponShareUrl, describeActiveWindow, describeDiscount } from './couponPromo.ts';

export const POST_TOPICS = ['work', 'offers', 'proof', 'tips'] as const;
export type PostTopic = (typeof POST_TOPICS)[number];

/** One thing that could be posted, with every fact the writer is allowed to use. */
export interface PostIdea {
  key: string;
  topic: PostTopic;
  /** Shown to the owner so they know where the post came from. */
  label: string;
  facts: string[];
  /** Posted as written if Claude is unavailable or keeps getting facts wrong. */
  fallback: string;
  imageUrl?: string;
  imageAlt?: string;
  linkUrl?: string;
  /** A review's exact words: anything quoted in the post must come from here. */
  quote?: string;
  /** Past this the post would be wrong, e.g. a coupon that has ended. */
  expiresAt?: string;
  /** Last time this went on Facebook some other way, e.g. from the Gallery page. */
  postedElsewhereAt?: string | null;
  priority?: number;
}

export interface PostHistory {
  source_key: string;
  topic: string;
  created_at: string;
}

export interface PostSources {
  siteUrl: string;
  hoursSaved: number | null;
  bookingOpen: boolean;
  gallery: {
    id: string;
    src: string;
    title: string;
    description: string | null;
    alt: string | null;
    location: string | null;
    facebook_posted_at: string | null;
  }[];
  /** Completed, real jobs. No names or addresses are ever loaded. */
  jobs: { job_type: string | null; location_city: string | null; date_completed: string }[];
  reviews: { id: string; review_body: string | null }[];
  services: { id: string; name: string; description: string | null; min_price: number | null }[];
  areas: string[];
  coupons: {
    id: string;
    code: string;
    description: string | null;
    discount_type: string;
    discount_value: number;
    starts_at: string | null;
    ends_at: string | null;
    facebook_posted_at: string | null;
  }[];
  products: { id: string; name: string; short_description: string | null; price_cents: number; image_url: string | null }[];
  sales: {
    id: string;
    title: string;
    summary: string;
    source_url: string;
    store_name: string | null;
    sale_scope: string | null;
    ends_on: string | null;
    published_at: string | null;
  }[];
}

const DAY = 86_400_000;
const RECENT_JOB_DAYS = 60;
const UNDATED_SALE_DAYS = 14;

/** Today's date in Spring Hill, as YYYY-MM-DD. */
export function businessDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIMEZONE }).format(now);
}

interface Tip {
  slug: string;
  label: string;
  tip: string;
  /** Months (1-12) this suits. Left out means any time of year. */
  months?: number[];
}

const TIPS: Tip[] = [
  { slug: 'new-year-storage', label: 'New year storage', months: [1], tip: 'Measure the wall, including baseboards and outlets, before ordering shelves or a closet system. It is the check people skip most often.' },
  { slug: 'patio-check', label: 'Patio furniture check', months: [3, 4, 5], tip: 'Before the first cookout, check every bolt on last year\'s patio furniture and tighten the loose ones. Winter weather works them loose.' },
  { slug: 'school-desk', label: 'Desk before school', months: [7, 8], tip: 'Set up a new desk a week or two before school starts, so there is time to replace a missing or damaged part.' },
  { slug: 'patio-storage', label: 'Putting patio furniture away', months: [10], tip: 'Before patio cushions go into storage, let them dry completely, and cover or bring in anything with bare metal.' },
  { slug: 'guest-bed', label: 'Guest bed before the holidays', months: [11], tip: 'Put the guest bed together and sleep-test it before family arrives, not the night they get there.' },
  { slug: 'gift-boxes', label: 'Check gift boxes early', months: [12], tip: 'If a gift comes flat-packed, open the box early and check the parts list. A missing bag of screws is easy to fix with time to spare.' },
  { slug: 'anchor', label: 'Anchor tall furniture', tip: 'Anchor dressers, bookcases and other tall furniture to the wall, especially with small children around. The kit is usually in the box and often gets left there.' },
  { slug: 'count-parts', label: 'Count the parts first', tip: 'Lay out and count the hardware against the parts list before step one. Finding a missing piece at step fourteen is much worse.' },
  { slug: 'tighten-last', label: 'Tighten at the end', tip: 'Start every bolt in a section by hand and leave them slightly loose until all of them are in. Tightening the first one fully is why the last hole does not line up.' },
  { slug: 'hand-tighten', label: 'Go easy with the drill', tip: 'Finish cam locks and screws in particleboard by hand. A power driver can strip the hole in a second.' },
  { slug: 'build-in-place', label: 'Build it where it lives', tip: 'Build big pieces in the room where they will stay. A finished wardrobe may not fit through the door, or stand up under the ceiling.' },
  { slug: 'retighten-bed', label: 'Re-tighten the bed frame', tip: 'Check the bolts on a new bed frame after a few weeks of use. A squeak is often just one that has worked loose.' },
  { slug: 'keep-the-key', label: 'Keep the spare parts', tip: 'Tape the Allen key, spare hardware and instructions in a labeled bag to the back of the furniture. You will want them on moving day.' },
];

function firstSentences(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > 0 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}...`;
}

function listOf(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const TAG = '#Boxed2Built';
const lines = (...parts: string[]) => parts.join('\n\n');

export function buildIdeas(sources: PostSources, now: Date): PostIdea[] {
  const site = sources.siteUrl.replace(/\/+$/, '');
  const quoteUrl = `${site}/contact`;
  const today = businessDate(now);
  const month = Number(today.slice(5, 7));
  const ideas: PostIdea[] = [];

  // --- Finished work -------------------------------------------------------
  for (const item of sources.gallery) {
    const description = item.description?.trim() || item.title;
    ideas.push({
      key: `gallery:${item.id}`,
      topic: 'work',
      label: `Gallery photo: ${item.title}`,
      facts: [
        `Photo title: ${item.title}`,
        `What the photo shows: ${description}`,
        ...(item.location ? [`City: ${item.location}`] : []),
        `Quote link: ${quoteUrl}`,
      ],
      fallback: lines(item.title, description, quoteUrl, TAG),
      imageUrl: item.src,
      imageAlt: item.alt ?? undefined,
      postedElsewhereAt: item.facebook_posted_at,
    });
  }

  const since = businessDate(new Date(now.getTime() - RECENT_JOB_DAYS * DAY));
  const recent = sources.jobs.filter((job) => job.date_completed >= since && job.date_completed <= today);
  const recentCities = [...new Set(recent.map((job) => job.location_city?.trim()).filter(Boolean))] as string[];
  if (recent.length >= 2 && recentCities.length > 0) {
    const kinds = [...new Set(recent.map((job) => job.job_type?.trim()).filter(Boolean))] as string[];
    ideas.push({
      key: 'jobs:recent',
      topic: 'work',
      label: `Your last ${recent.length} finished jobs`,
      facts: [
        `Jobs finished in the last ${RECENT_JOB_DAYS} days: ${recent.length}`,
        `Kinds of work: ${listOf(kinds) || 'furniture assembly'}`,
        `Cities: ${listOf(recentCities)}`,
      ],
      fallback: lines(`I've finished ${recent.length} jobs lately, in ${listOf(recentCities)}. If you have a box waiting, I'd be glad to help.`, TAG),
      linkUrl: quoteUrl,
    });
  }

  // --- Reviews and milestones ----------------------------------------------
  if (sources.hoursSaved && sources.hoursSaved >= 1) {
    const hours = Math.floor(sources.hoursSaved);
    ideas.push({
      key: 'milestone:hours',
      topic: 'proof',
      label: `Milestone: ${hours} hours saved for customers`,
      facts: [`Hours of assembly work done for local families so far: more than ${hours}`],
      fallback: lines(`I've now saved local families more than ${hours} hours of assembly time. Thank you for trusting me with your homes.`, TAG),
      linkUrl: site,
    });
  }
  for (const review of sources.reviews) {
    const body = review.review_body?.replace(/\s+/g, ' ').trim() ?? '';
    if (body.length < 40) continue;
    ideas.push({
      key: `review:${review.id}`,
      topic: 'proof',
      label: `Review: "${firstSentences(body, 70)}"`,
      facts: [`A customer left this five-star review: "${body}"`],
      fallback: lines(`"${firstSentences(body, 400)}"`, 'Thank you for the kind words. Reviews like this mean a lot to a small local business.', TAG),
      linkUrl: site,
      quote: body,
    });
  }
  const cities = [...new Set(sources.jobs.map((job) => job.location_city?.trim()).filter(Boolean))] as string[];
  if (sources.jobs.length >= 10 && cities.length > 1) {
    ideas.push({
      key: 'milestone:jobs',
      topic: 'proof',
      label: `Milestone: ${sources.jobs.length} jobs finished`,
      facts: [`Jobs finished since the business started: ${sources.jobs.length}`, `Cities worked in: ${listOf(cities)}`],
      fallback: lines(`${sources.jobs.length} jobs finished so far, across ${listOf(cities)}. Thank you to everyone who called, booked or told a neighbor.`, TAG),
      linkUrl: `${site}/gallery`,
    });
  }

  // --- Services and offers -------------------------------------------------
  for (const coupon of sources.coupons) {
    if (coupon.starts_at && new Date(coupon.starts_at) > now) continue;
    if (coupon.ends_at && new Date(coupon.ends_at) <= now) continue;
    const discount = describeDiscount(coupon);
    const window = describeActiveWindow(coupon.starts_at, coupon.ends_at);
    ideas.push({
      key: `coupon:${coupon.id}`,
      topic: 'offers',
      label: `Coupon ${coupon.code}: ${discount}`,
      facts: [
        `Coupon code, in caps exactly as written: ${coupon.code}`,
        `Discount: ${discount}`,
        `Active: ${window}`,
        ...(coupon.description?.trim() ? [`What it is for: ${coupon.description.trim()}`] : []),
      ],
      fallback: lines(`Take ${discount} your next assembly with code ${coupon.code}. Enter it when you request your quote.`, `Active: ${window}.`, TAG),
      linkUrl: couponShareUrl(coupon.code, site),
      expiresAt: coupon.ends_at ?? undefined,
      postedElsewhereAt: coupon.facebook_posted_at,
      priority: 1,
    });
  }
  for (const service of sources.services) {
    const price = service.min_price ? `$${Number(service.min_price)}` : null;
    const about = service.description?.trim() ?? '';
    ideas.push({
      key: `service:${service.id}`,
      topic: 'offers',
      label: `Service: ${service.name}`,
      facts: [
        `Service: ${service.name}`,
        ...(about ? [`What it covers: ${about}`] : []),
        ...(price ? [`Starting price: ${price}`] : []),
        ...(sources.areas.length ? [`Areas served: ${listOf(sources.areas)}`] : []),
      ],
      fallback: lines(`${service.name}${price ? `, starting at ${price}` : ''}.`, ...(about ? [about] : []), TAG),
      linkUrl: /\bTV\b/.test(service.name) ? `${site}/services/tv-mounting` : `${site}/services`,
    });
  }
  ideas.push(
    {
      key: 'gift-cards',
      topic: 'offers',
      label: 'Gift cards',
      facts: ['Gift cards for assembly work, from $25 to $200 or a custom amount', 'Delivered by email', 'The balance never expires'],
      fallback: lines('Know someone with a stack of boxes? My gift cards cover furniture assembly, arrive by email and never expire.', TAG),
      linkUrl: `${site}/gift-cards`,
    },
    {
      key: 'referrals',
      topic: 'offers',
      label: 'Referral program',
      facts: [
        'After a job, each customer gets a personal referral code',
        'A friend who uses it gets $25 off their first service',
        'The customer gets $25 off their next invoice once the friend\'s job is done',
      ],
      fallback: lines('Every customer gets a referral code. Your friend takes $25 off their first job, and you get $25 off your next one when theirs is done.', TAG),
      linkUrl: site,
    },
    {
      key: 'sales-email',
      topic: 'offers',
      label: 'Free furniture sales email',
      facts: [
        'A free list of current furniture sales, from stores around Spring Hill and online',
        'A free morning email on days there are new sales',
        'One click to unsubscribe',
      ],
      fallback: lines('Shopping for furniture? I keep a free list of current sales, local and online, and you can get new ones by email.', TAG),
      linkUrl: `${site}/news`,
    },
  );
  if (sources.bookingOpen) {
    ideas.push({
      key: 'booking',
      topic: 'offers',
      label: 'Online booking',
      facts: ['Customers can pick a day and time online'],
      fallback: lines('You can now book me online. Pick a day and time that works for you.', TAG),
      linkUrl: `${site}/book`,
    });
  }
  for (const product of sources.products) {
    const price = `$${(product.price_cents / 100).toFixed(2).replace(/\.00$/, '')}`;
    ideas.push({
      key: `product:${product.id}`,
      topic: 'offers',
      label: `Store: ${product.name}`,
      facts: [
        `Product in the Boxed2Built store: ${product.name}`,
        ...(product.short_description?.trim() ? [`Description: ${product.short_description.trim()}`] : []),
        `Price: ${price}`,
        `Store link: ${site}/store`,
      ],
      fallback: lines(`${product.name}, ${price} in my store.`, `${site}/store`, TAG),
      ...(product.image_url ? { imageUrl: product.image_url, imageAlt: product.name } : { linkUrl: `${site}/store` }),
      priority: -1,
    });
  }

  // --- Tips and sales ------------------------------------------------------
  for (const tip of TIPS) {
    if (tip.months && !tip.months.includes(month)) continue;
    ideas.push({
      key: `tip:${tip.slug}`,
      topic: 'tips',
      label: `Tip: ${tip.label}`,
      facts: [`Tip: ${tip.tip}`],
      fallback: lines(tip.tip, TAG),
      linkUrl: quoteUrl,
      priority: tip.months ? 1 : 0,
    });
  }
  const undatedSince = now.getTime() - UNDATED_SALE_DAYS * DAY;
  const sales = sources.sales
    .filter((sale) =>
      sale.ends_on ? sale.ends_on >= today : Boolean(sale.published_at && new Date(sale.published_at).getTime() >= undatedSince),
    )
    // Stores people can drive to are the ones worth telling neighbors about.
    .sort((a, b) => Number(b.sale_scope === 'local') - Number(a.sale_scope === 'local'));
  for (const sale of sales) {
    if (!/^https?:\/\//i.test(sale.source_url)) continue;
    ideas.push({
      key: `sale:${sale.id}`,
      topic: 'tips',
      label: `Furniture sale: ${sale.title}`,
      facts: [
        `Another store's sale, not a Boxed2Built offer: ${sale.title}`,
        `Details: ${sale.summary}`,
        ...(sale.store_name ? [`Store: ${sale.store_name}`] : []),
        ...(sale.ends_on ? [`Last day: ${sale.ends_on}`] : []),
        'Boxed2Built does not sell furniture. It can assemble what people buy.',
      ],
      fallback: lines(sale.title, sale.summary, TAG),
      linkUrl: sale.source_url,
      // Midnight in Spring Hill, or an hour before it in winter. Never late.
      expiresAt: sale.ends_on ? new Date(Date.parse(`${sale.ends_on}T05:00:00Z`) + DAY).toISOString() : undefined,
    });
  }

  return ideas;
}

/**
 * The next thing to post. Whatever has gone longest without being used wins, so
 * "another idea" always moves on and nothing repeats until the rest have had a
 * turn. With no topic asked for, the topic that has waited longest goes first.
 */
export function pickIdea(ideas: PostIdea[], history: PostHistory[], topic: PostTopic | null): PostIdea | null {
  const latest = (times: (string | null | undefined)[]) =>
    times.reduce<number>((max, time) => (time ? Math.max(max, new Date(time).getTime()) : max), 0);

  let pool = ideas;
  const wanted =
    topic ??
    POST_TOPICS.filter((name) => ideas.some((idea) => idea.topic === name))
      .map((name) => ({ name, used: latest(history.filter((row) => row.topic === name).map((row) => row.created_at)) }))
      .sort((a, b) => a.used - b.used)[0]?.name;
  pool = pool.filter((idea) => idea.topic === wanted);

  // Fresh sales arrive daily, so without this the tips would never get a turn.
  const lastInTopic = history
    .filter((row) => row.topic === wanted)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.source_key;
  const priority = (idea: PostIdea) =>
    idea.key.startsWith('sale:') && !lastInTopic?.startsWith('sale:') ? 2 : (idea.priority ?? 0);

  return (
    pool
      .map((idea, order) => ({
        idea,
        order,
        used: latest([
          idea.postedElsewhereAt,
          ...history.filter((row) => row.source_key === idea.key).map((row) => row.created_at),
        ]),
      }))
      .sort(
        (a, b) =>
          Number(a.used > 0) - Number(b.used > 0) ||
          (a.used === 0 ? priority(b.idea) - priority(a.idea) : a.used - b.used) ||
          a.order - b.order,
      )[0]?.idea ?? null
  );
}

const plain = (text: string) =>
  text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Why a draft cannot go out, or null when it is fine. The owner reads every post
 * first, but a wrong price or a reworded review is easy to skim past.
 */
export function findProblem(message: string, idea: PostIdea): string | null {
  if (message.length < 40) return 'The post is too short.';
  if (message.length > 1200) return 'The post is too long. Keep it under 700 characters.';

  const facts = idea.facts.join('\n');
  const numbers = (text: string) =>
    (text.match(/\$\s?\d[\d,]*(?:\.\d+)?|\d+(?:\.\d+)?\s?%/g) ?? []).map((n) => n.replace(/[\s,]/g, '').replace(/\.00$/, ''));
  const known = new Set(numbers(facts));
  const invented = numbers(message).find((n) => !known.has(n));
  if (invented) return `${invented} is not in the facts.`;

  const urls = message.match(/(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org)\b\S*/gi) ?? [];
  const badUrl = urls.map((url) => url.replace(/[).,!?]+$/, '')).find((url) => !facts.includes(url));
  if (badUrl) return `Do not write the link ${badUrl}.`;

  if (idea.quote) {
    const source = plain(idea.quote);
    for (const [, quoted] of plain(message).matchAll(/"([^"]+)"/g)) {
      const words = quoted.replace(/(?:\.\.\.|…)$/, '').replace(/[.,!?]+$/, '').trim();
      if (!source.includes(words)) return 'The review is not quoted word for word.';
    }
  }
  return null;
}

const SYSTEM_PROMPT =
  `You write Facebook posts for the business Page of Boxed2Built, a labor-only furniture assembly and mounting ` +
  `service in Spring Hill, Tennessee. Nicholas owns it and does the work himself, and the post is in his own voice: ` +
  `"I", never "we" or "our team". The readers are neighbors in and around Spring Hill.\n\n` +
  `Sound like a friendly neighbor who is good at this and proud of it. Plain, warm, specific. No sales talk, no ` +
  `hype words, no pressure, and no em dashes. One emoji at most, and none is fine.\n\n` +
  `Rules:\n` +
  `- 2 to 5 short sentences, in one or two short paragraphs, under 600 characters.\n` +
  `- Make the first line worth stopping for. Do not open the way the recent posts do.\n` +
  `- Use only the facts you are given. Never invent a price, date, place, brand, number, customer, conversation or ` +
  `story, and never say when a job happened unless a fact says so.\n` +
  `- Never name or describe a customer. "A family in Franklin" is fine when the facts give the city.\n` +
  `- Boxed2Built does not sell furniture.\n` +
  `- When you quote a review, copy the words exactly. You may quote only part of it.\n` +
  `- Finish with a hashtag line: #Boxed2Built and up to three more that fit, such as the service or the city.\n\n` +
  `Respond with the post text only, with no markdown, preamble or commentary.`;

export function buildPrompt(idea: PostIdea, recentPosts: string[], now: Date): string {
  const link = idea.imageUrl
    ? 'The post goes out with a photo. Put the link from the facts on its own line before the hashtags.'
    : 'Facebook adds a link card under the post, so do not write a link.';
  return [
    `Today is ${businessDate(now)}.`,
    `Facts:\n${idea.facts.map((fact) => `- ${fact}`).join('\n')}`,
    link,
    ...(recentPosts.length ? [`Recent posts, so you can sound different:\n${recentPosts.map((post) => `<post>${post}</post>`).join('\n')}`] : []),
    'Write the post.',
  ].join('\n\n');
}

/**
 * Writes the post. A draft that gets a fact wrong is sent back once with the
 * reason; after that the plain built-in version is used, so there is always
 * something to post. Never throws.
 */
export async function writePost(
  idea: PostIdea,
  recentPosts: string[],
  apiKey: string | undefined,
  now: Date,
): Promise<{ message: string; byClaude: boolean; error: string | null }> {
  const giveUp = (error: string) => ({ message: idea.fallback, byClaude: false, error });
  if (!apiKey) return giveUp('Claude API key not configured');

  const prompt = buildPrompt(idea, recentPosts, now);
  let problem: string | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'claude-opus-5-6',
          max_tokens: 4096,
          output_config: { effort: 'low' },
          system: SYSTEM_PROMPT,
          messages: [
            { role: 'user', content: problem ? `${prompt}\n\nAn earlier try was rejected: ${problem} Avoid that.` : prompt },
          ],
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return giveUp(body?.error?.message || `Claude returned ${res.status}`);
      if (body?.stop_reason !== 'end_turn') return giveUp(`Claude stopped early (${body?.stop_reason ?? 'unknown'})`);

      const message = (body?.content ?? [])
        .filter((block: { type?: string }) => block?.type === 'text')
        .map((block: { text?: string }) => block.text ?? '')
        .join('')
        .trim();
      problem = findProblem(message, idea);
      if (!problem) return { message, byClaude: true, error: null };
    } catch (error) {
      return giveUp(error instanceof Error ? error.message : 'Unknown error writing the post');
    }
  }
  return giveUp(`Draft rejected: ${problem}`);
}
