/*
 * Matching Google reviews to the ones on the site. Kept free of Deno and npm
 * imports so the unit tests can load it.
 */

export interface GoogleReview {
  reviewId: string;
  reviewer?: { displayName?: string; isAnonymous?: boolean };
  starRating?: string;
  comment?: string;
  createTime: string;
  reviewReply?: { comment?: string; updateTime?: string };
}

export interface StoredReview {
  id: string;
  author_name: string;
  review_body: string;
  rating_value: number;
  date_published: string;
  source: string | null;
  is_active: boolean | null;
  google_review_id: string | null;
  google_synced_at: string | null;
  google_removed_at: string | null;
  google_reply: string | null;
  google_replied_at: string | null;
}

export interface NewReview {
  google_review_id: string;
  author_name: string;
  review_body: string;
  rating_value: number;
  date_published: string;
  google_reply: string | null;
  google_replied_at: string | null;
}

export interface ReviewSyncPlan {
  inserts: NewReview[];
  updates: { id: string; changes: Record<string, unknown> }[];
  /** Gone from Google: hidden now, deleted a month after they were last seen there. */
  hide: string[];
  remove: string[];
  /** Hand-typed reviews with no match on Google, so the owner can look for doubles. */
  unmatched: string[];
}

const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
const DAY_MS = 86_400_000;
/** Google's API policy: stored copies are kept no longer than this. */
const KEEP_REMOVED_DAYS = 30;

/** "Cathy Hill" -> "Cathy H.", the way names already appear on the site. */
export function publicName(reviewer: GoogleReview['reviewer']): string {
  const parts = (reviewer?.displayName ?? '').trim().split(/\s+/).filter(Boolean);
  if (reviewer?.isAnonymous || parts.length === 0) return 'Google user';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${[...parts[parts.length - 1]][0].toUpperCase()}.`;
}

/** Google adds its own translation around the text. Keep what the customer wrote. */
export function originalText(comment: string | undefined): string {
  const text = (comment ?? '').trim();
  const original = text.split('(Original)');
  if (text.startsWith('(Translated by Google)') && original.length > 1) return original.slice(1).join('(Original)').trim();
  return text.split('(Translated by Google)')[0].trim() || text;
}

/** The calendar day in Tennessee, not in UTC. */
function localDay(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(iso));
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function fromGoogle(review: GoogleReview): NewReview | null {
  const rating = STARS[review.starRating ?? ''];
  if (!review.reviewId || !rating) return null;
  return {
    google_review_id: review.reviewId,
    author_name: publicName(review.reviewer),
    review_body: originalText(review.comment),
    rating_value: rating,
    date_published: localDay(review.createTime),
    google_reply: originalText(review.reviewReply?.comment) || null,
    google_replied_at: review.reviewReply?.updateTime ?? null,
  };
}

/**
 * `complete` is true only when Google returned every review it says exists.
 * Nothing is ever hidden or deleted on the strength of a partial list.
 */
export function planReviewSync(
  google: GoogleReview[],
  stored: StoredReview[],
  complete: boolean,
  now: Date,
): ReviewSyncPlan {
  const plan: ReviewSyncPlan = { inserts: [], updates: [], hide: [], remove: [], unmatched: [] };
  const incoming = google.map(fromGoogle).filter((review) => review !== null);
  const linked = new Map(stored.filter((row) => row.google_review_id).map((row) => [row.google_review_id, row]));
  // A comment taken at job sign-off is its own thing, not a copy of a Google review.
  const handTyped = new Set(stored.filter((row) => !row.google_review_id && row.source === 'manual'));

  const adopt = (review: NewReview, matches: (row: StoredReview) => boolean) => {
    if (linked.has(review.google_review_id)) return;
    const row = [...handTyped].find(matches);
    if (!row) return;
    handTyped.delete(row);
    linked.set(review.google_review_id, row);
  };
  // Same words first; only then the weaker match on name and stars.
  for (const review of incoming) {
    const text = plain(review.review_body);
    if (text) adopt(review, (row) => plain(row.review_body) === text);
  }
  for (const review of incoming) {
    if (review.author_name === 'Google user') continue;
    adopt(review, (row) =>
      plain(row.author_name) === plain(review.author_name) && row.rating_value === review.rating_value);
  }

  for (const review of incoming) {
    const row = linked.get(review.google_review_id);
    if (!row) {
      plan.inserts.push(review);
      continue;
    }
    const changes: Record<string, unknown> = {};
    if (!row.google_review_id) Object.assign(changes, { google_review_id: review.google_review_id, source: 'google', is_verified: true });
    if (row.review_body !== review.review_body) changes.review_body = review.review_body;
    if (row.rating_value !== review.rating_value) changes.rating_value = review.rating_value;
    if (row.date_published !== review.date_published) changes.date_published = review.date_published;
    // A reply sent from here in the last day may not be in Google's list yet.
    const justReplied = row.google_replied_at && now.getTime() - Date.parse(row.google_replied_at) < DAY_MS;
    if (row.google_reply !== review.google_reply && !justReplied) {
      Object.assign(changes, { google_reply: review.google_reply, google_replied_at: review.google_replied_at });
    }
    // Only ever set on reviews this sync hid itself, so one the owner hid stays hidden.
    if (row.google_removed_at) Object.assign(changes, { google_removed_at: null, is_active: true });
    const syncedAt = row.google_synced_at ? Date.parse(row.google_synced_at) : 0;
    if (Object.keys(changes).length > 0 || now.getTime() - syncedAt > DAY_MS) {
      plan.updates.push({ id: row.id, changes: { ...changes, google_synced_at: now.toISOString() } });
    }
  }

  if (complete) {
    const present = new Set(google.map((review) => review.reviewId));
    for (const row of stored) {
      if (!row.google_review_id || present.has(row.google_review_id)) continue;
      const lastSeen = row.google_synced_at ? Date.parse(row.google_synced_at) : 0;
      if (now.getTime() - lastSeen > KEEP_REMOVED_DAYS * DAY_MS) plan.remove.push(row.id);
      else if (row.is_active) plan.hide.push(row.id);
    }
    plan.unmatched = [...handTyped].map((row) => row.author_name);
  }
  return plan;
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function reviewAlertEmail(reviews: NewReview[], adminUrl: string) {
  const [first] = reviews;
  const subject = reviews.length === 1
    ? `New ${first.rating_value}-star Google review from ${first.author_name}`
    : `${reviews.length} new Google reviews`;
  const line = (r: NewReview) => `${'★'.repeat(r.rating_value)}${'☆'.repeat(5 - r.rating_value)} ${r.author_name}`;
  const words = (r: NewReview) => r.review_body || 'Stars only, no written review.';
  return {
    subject,
    text: `${reviews.map((r) => `${line(r)}\n${words(r)}`).join('\n\n')}\n\nAlready on your website. See all reviews: ${adminUrl}`,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#0f172a">${
      reviews.map((r) => `<p><strong>${escapeHtml(line(r))}</strong><br>${escapeHtml(words(r)).replace(/\n/g, '<br>')}</p>`).join('')
    }<p>Already on your website. <a href="${escapeHtml(adminUrl)}">See all reviews</a></p></div>`,
  };
}
