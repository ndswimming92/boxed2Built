/*
 * Turning a Facebook post into one for the Google Business Profile. Kept free of
 * Deno and npm imports so the unit tests can load it.
 */
import { describeDiscount } from './couponPromo.ts';

/** Google's limits, in characters. */
const SUMMARY_MAX = 1500;
const TITLE_MAX = 58;

export interface PostToShare {
  message: string;
  link_url: string | null;
}

export interface CouponOffer {
  code: string;
  discount_type: string;
  discount_value: number;
  starts_at: string | null;
  ends_at: string | null;
}

const URL_PATTERN = /https?:\/\/[^\s)]+/;

/** Google has a button for the link and no use for hashtags, so both come out of the text. */
export function googleSummary(message: string): string {
  return message
    .split('\n')
    .filter((line) => !/^\s*(#[\p{L}\p{N}_]+\s*)+$/u.test(line) && !/^\s*https?:\/\/\S+\s*$/.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function googleDate(at: Date) {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(at).split('-').map(Number);
  return { year, month, day };
}

/**
 * The body Google's localPosts endpoint takes. A coupon with an end date goes up
 * as an offer; Google will not take an offer without one, so any other coupon is
 * an ordinary post.
 */
export function buildLocalPost(
  post: PostToShare,
  options: { photoUrl?: string | null; coupon?: CouponOffer | null; now: Date },
): { body: Record<string, unknown> } | { error: string } {
  const summary = googleSummary(post.message);
  if (!summary) return { error: 'There is no text left to post once links and hashtags are taken out.' };
  if (summary.length > SUMMARY_MAX) return { error: `This post is too long for Google, which allows ${SUMMARY_MAX} characters.` };

  const link = post.link_url ?? post.message.match(URL_PATTERN)?.[0].replace(/[.,!?]+$/, '');
  const body: Record<string, unknown> = {
    languageCode: 'en-US',
    summary,
    topicType: 'STANDARD',
    ...(options.photoUrl ? { media: [{ mediaFormat: 'PHOTO', sourceUrl: options.photoUrl }] } : {}),
  };

  const { coupon } = options;
  if (coupon?.ends_at) {
    return {
      body: {
        ...body,
        topicType: 'OFFER',
        event: {
          title: `${describeDiscount(coupon)} furniture assembly`.slice(0, TITLE_MAX),
          schedule: {
            startDate: googleDate(coupon.starts_at ? new Date(coupon.starts_at) : options.now),
            // The stored end is the midnight after the last day.
            endDate: googleDate(new Date(Date.parse(coupon.ends_at) - 1)),
          },
        },
        offer: { couponCode: coupon.code, ...(link ? { redeemOnlineUrl: link } : {}) },
      },
    };
  }
  return { body: { ...body, ...(link ? { callToAction: { actionType: 'LEARN_MORE', url: link } } : {}) } };
}
