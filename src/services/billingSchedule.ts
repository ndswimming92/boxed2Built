/**
 * When a recurring bill lands. Date-only and in UTC, so a due date never slides
 * a day with the browser's timezone. Kept apart from burnRateService, which
 * talks to the database, so the date maths can be tested on its own.
 */

export type BillingCycle =
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'semiannually'
  | 'yearly';

export function parseDateOnly(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + n);
  return r;
}

export function addMonths(d: Date, n: number): Date {
  const r = new Date(d);
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + n);
  // Clamp to the last day of the resulting month (e.g. Jan 31 + 1mo -> Feb 28)
  const lastDay = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, lastDay));
  return r;
}

/**
 * The k-th occurrence after `anchor`. Always computed from the original anchor
 * (not by chaining) so a 31st-of-month bill returns to the 31st after short
 * months instead of drifting to the 28th.
 */
export function occurrence(anchor: Date, cycle: BillingCycle, k: number): Date {
  switch (cycle) {
    case 'weekly':
      return addDays(anchor, 7 * k);
    case 'biweekly':
      return addDays(anchor, 14 * k);
    case 'quarterly':
      return addMonths(anchor, 3 * k);
    case 'semiannually':
      return addMonths(anchor, 6 * k);
    case 'yearly':
      return addMonths(anchor, 12 * k);
    case 'monthly':
    default:
      return addMonths(anchor, k);
  }
}

export interface BilledSubscription {
  amount: number;
  billing_cycle: BillingCycle;
  next_due_date: string | null;
  is_active: boolean;
  /** For a cancelled subscription, the last edit: the day it was switched off. */
  updated_at: string;
}

/**
 * How many times a subscription was charged from `from` to `to`, both included.
 *
 * Only the current due date is stored, so earlier charges are found by stepping
 * the billing cycle back from it. A cancelled subscription stops counting on
 * the day it was switched off. With no due date there is no schedule to step
 * through, so the cycle is assumed to start at `from`.
 */
export function countCharges(sub: BilledSubscription, from: Date, to: Date): number {
  const switchedOff = sub.is_active ? null : parseDateOnly(sub.updated_at.slice(0, 10));
  const end = switchedOff && switchedOff < to ? switchedOff : to;
  if (end < from) return 0;

  const anchor = sub.next_due_date ? parseDateOnly(sub.next_due_date) : from;
  let k = 0;
  while (k > -5000 && occurrence(anchor, sub.billing_cycle, k) >= from) k -= 1;
  while (k < 5000 && occurrence(anchor, sub.billing_cycle, k) < from) k += 1;

  let charges = 0;
  for (; k < 5000 && occurrence(anchor, sub.billing_cycle, k) <= end; k += 1) charges += 1;
  return charges;
}
