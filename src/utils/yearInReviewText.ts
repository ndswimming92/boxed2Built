import type { YearTotals } from './yearInReview';

/** Wording the story and the video share, so the two always say the same thing. */

export interface ReviewFormat {
  /** Whole dollars, hidden in privacy mode. */
  money: (value: number) => string;
}

export const whole = (value: number) => Math.round(value).toLocaleString('en-US');

export const plural = (count: number, one: string, many = `${one}s`) => `${whole(count)} ${count === 1 ? one : many}`;

/** "Up 90%", "Down 12%" or "Level". */
export const upOrDown = (change: number) => {
  const percent = Math.round(change);
  if (percent === 0) return 'Level';
  return `${percent > 0 ? 'Up' : 'Down'} ${Math.abs(percent)}%`;
};

/** Customers are never named, in the story or the video. */
export const biggestFan = (jobs: number) => `Your biggest fan came back for ${plural(jobs, 'job')}.`;

/** Who was ahead over the same dates. */
export const sameMonthsVerdict = (change: number) =>
  Math.abs(change) < 5 ? 'Neck and neck' : change > 0 ? 'You are ahead' : 'Last year was ahead';

/** As many lines as the receipt can hold on a small phone. */
const RECEIPT_LINES = 5;

/** One line too many folds the smallest ones together, so the sums still add up. */
export function receiptLines({ subscriptions }: YearTotals): Array<{ id: string; name: string; total: number }> {
  const listed = subscriptions.slice(0, subscriptions.length > RECEIPT_LINES ? RECEIPT_LINES - 1 : RECEIPT_LINES);
  const others = subscriptions.slice(listed.length);
  if (others.length === 0) return listed;
  return [...listed, { id: 'others', name: `${others.length} others`, total: others.reduce((sum, sub) => sum + sub.total, 0) }];
}
