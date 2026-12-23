/** Reviews worth quoting. Who wrote them is never loaded, let alone shown. */

export interface ReviewRow {
  id: string;
  rating_value: number;
  date_published: string | null;
  review_body: string | null;
}

export interface Quote {
  id: string;
  /** The whole review. */
  text: string;
  /** As much of it as fits on one screen. */
  short: string;
  /** e.g. "April 2026" */
  when: string;
}

/** Room for this many characters on a small phone. */
const SHORT = 180;

/** Whole sentences from the start, so a quote never says something its writer did not. */
export function shortenReview(text: string, max = SHORT): string {
  if (text.length <= max) return text;
  const sentences = text.split(/(?<=[.!?])\s+/);
  let kept = sentences[0];
  for (const sentence of sentences.slice(1)) {
    if (`${kept} ${sentence}`.length > max) break;
    kept = `${kept} ${sentence}`;
  }
  if (kept.length <= max) return kept;
  return `${kept.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:–—-]+$/, '')}…`;
}

/** The year's five-star reviews with something written in them, the ones with most to say first. */
export function pickQuotes(reviews: ReviewRow[], year: number): Quote[] {
  return reviews
    .filter(review => Number(review.rating_value) === 5 && review.date_published?.slice(0, 4) === String(year) && review.review_body?.trim())
    .map(review => {
      const text = review.review_body!.trim().replace(/\s+/g, ' ');
      const month = new Date(year, Number(review.date_published!.slice(5, 7)) - 1, 1).toLocaleDateString('en-US', { month: 'long' });
      return { id: review.id, text, short: shortenReview(text), when: `${month} ${year}` };
    })
    .sort((a, b) => b.short.length - a.short.length || a.id.localeCompare(b.id));
}

/** How many quotes the story and a video have time for. */
export const MAX_QUOTES = 3;

/** Seconds to leave a quote up: a beat to take it in, then a comfortable reading pace. */
export const quoteSeconds = (text: string) => Math.min(10, Math.max(5, 2.5 + text.split(' ').length * 0.24));
