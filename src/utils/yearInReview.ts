import type { Job } from '../lib/supabase';
import { isPaidJob, parseJobDate } from '../services/analyticsCalculations.ts';
import { countCharges, type BilledSubscription } from '../services/billingSchedule.ts';
import { earnBadges, type Badge } from './yearInReviewBadges.ts';
import { pickQuotes, type Quote, type ReviewRow } from './yearInReviewQuotes.ts';

/**
 * The numbers behind Admin > Year in Review. Pure functions only, so the maths
 * can be tested without a browser and the slides stay about drawing.
 *
 * "Completed" means the job has a completion date, the same rule the Dashboard
 * and Analytics pages use, so the totals here always match theirs.
 */

export interface ReviewSubscription extends BilledSubscription {
  id: string;
  name: string;
}

export interface YearInReviewSource {
  jobs: Job[];
  reviews: ReviewRow[];
  subscriptions: ReviewSubscription[];
}

export interface Ranked {
  name: string;
  jobs: number;
}

/** A city, with the day of the year's first job there. */
export interface CityVisit extends Ranked {
  /** YYYY-MM-DD */
  first: string;
}

export interface MonthTotal {
  /** 0 for January. */
  month: number;
  label: string;
  fullLabel: string;
  jobs: number;
  revenue: number;
}

export interface SubscriptionCost {
  id: string;
  name: string;
  charges: number;
  total: number;
}

export interface YearTotals {
  year: number;
  jobs: number;
  freeJobs: number;
  revenue: number;
  hours: number;
  /** Revenue per paid hour, or null when no paid hours were logged. */
  hourlyRate: number | null;
  /** Revenue per paid job. */
  averageJob: number | null;
  /** Average hours on a job, counting only jobs with hours logged. */
  hoursPerJob: number | null;
  customers: number;
  returningJobs: number;
  /** Jobs for the customer who came back most, or null when nobody did. Never who it was: this gets shared. */
  topCustomerJobs: number | null;
  services: Ranked[];
  cities: Ranked[];
  /** The same cities in the order the year first reached them. */
  cityVisits: CityVisit[];
  sources: Ranked[];
  months: MonthTotal[];
  bestMonth: MonthTotal | null;
  /** Jobs finished on a Saturday or Sunday. */
  weekendJobs: number;
  /** Every review, whatever its stars and with or without words. */
  reviews: number;
  fiveStarReviews: number;
  quotes: Quote[];
  subscriptions: SubscriptionCost[];
  subscriptionTotal: number;
}

export interface SameMonths {
  /** e.g. "Aug 17 to Dec 23" */
  label: string;
  current: { jobs: number; revenue: number; hours: number };
  previous: { jobs: number; revenue: number; hours: number };
}

export interface BuilderType {
  tool: 'drill' | 'key' | 'box' | 'tape' | 'level';
  name: string;
  reason: string;
}

export interface YearInReview {
  year: number;
  /** The year is not over yet, so its totals are still growing. */
  inProgress: boolean;
  current: YearTotals;
  /** null when there was no completed work the year before. */
  previous: YearTotals | null;
  /** Set when the first job ever fell partway through the previous year, e.g. "Aug 17". */
  previousStarted: string | null;
  /** The stretch both years cover. null when the full years already match up. */
  sameMonths: SameMonths | null;
  builderType: BuilderType;
  badges: Badge[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const monthDay = (date: Date) => `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const isoDay = (date: Date) => `${date.getFullYear()}-${monthDay(date)}`;
const utcDay = (date: Date) => new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));

/** "08-17" as "Aug 17". A leap year, so Feb 29 survives. */
const monthDayLabel = (value: string) =>
  new Date(2024, Number(value.slice(0, 2)) - 1, Number(value.slice(3))).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

const sum = (values: Array<number | null | undefined>) =>
  values.reduce<number>((total, value) => total + (Number(value) || 0), 0);

function completedOn(job: Job): Date | null {
  return parseJobDate(job.date_completed);
}

function firstJobDate(jobs: Job[]): Date | null {
  return jobs.reduce<Date | null>((first, job) => {
    const date = completedOn(job);
    return date && (!first || date < first) ? date : first;
  }, null);
}

/** Percent change, or null when there is nothing to compare against. */
export function percentChange(current: number | null, previous: number | null | undefined): number | null {
  if (current === null || !previous || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

/** Past this many boxes the pile on the jobs slide no longer fits a phone. */
const MAX_BOXES = 48;

/** How many jobs each box in the pile stands for: one, until the pile gets too big. */
export function jobsPerBox(count: number): number {
  return Math.max(1, Math.ceil(count / MAX_BOXES));
}

/** Years with completed work, newest first. */
export function reviewYears(jobs: Job[]): number[] {
  const years = new Set<number>();
  for (const job of jobs) {
    const date = completedOn(job);
    if (date) years.add(date.getFullYear());
  }
  return [...years].sort((a, b) => b - a);
}

/** The newest year, except in January, when last year is the one worth reviewing. */
export function defaultReviewYear(years: number[], now: Date = new Date()): number | null {
  const lastYear = now.getFullYear() - 1;
  if (now.getMonth() === 0 && years.includes(lastYear)) return lastYear;
  return years[0] ?? null;
}

/** Counts names ignoring case and stray spaces, most common first. */
function rank(names: Array<string | null | undefined>): Ranked[] {
  const byKey = new Map<string, Ranked>();
  for (const raw of names) {
    const name = raw?.trim();
    if (!name) continue;
    const entry = byKey.get(name.toLowerCase());
    if (entry) entry.jobs += 1;
    else byKey.set(name.toLowerCase(), { name, jobs: 1 });
  }
  return [...byKey.values()].sort((a, b) => b.jobs - a.jobs || a.name.localeCompare(b.name));
}

function visitsInOrder(jobs: Job[], cities: Ranked[]): CityVisit[] {
  return cities
    .map(city => {
      const there = jobs.filter(job => job.location_city?.trim().toLowerCase() === city.name.toLowerCase());
      return { ...city, first: isoDay(firstJobDate(there)!) };
    })
    .sort((a, b) => a.first.localeCompare(b.first) || b.jobs - a.jobs);
}

const customerKey = (job: Job) => job.client_id ?? job.client_name.trim().toLowerCase();

function mostJobsForOneCustomer(jobs: Job[]): number | null {
  const counts = new Map<string, number>();
  for (const job of jobs) counts.set(customerKey(job), (counts.get(customerKey(job)) ?? 0) + 1);
  const most = Math.max(0, ...counts.values());
  // One job each is not a favorite, it is a tie.
  return most > 1 ? most : null;
}

function totalsForYear(source: YearInReviewSource, year: number, firstJob: Date | null, now: Date): YearTotals {
  const jobs = source.jobs.filter(job => completedOn(job)?.getFullYear() === year);
  const paid = jobs.filter(isPaidJob);
  const timed = jobs.filter(job => (Number(job.hours_worked) || 0) > 0);
  const revenue = sum(jobs.map(job => job.final_price));
  const hours = sum(jobs.map(job => job.hours_worked));
  const paidHours = sum(paid.map(job => job.hours_worked));

  const months: MonthTotal[] = Array.from({ length: 12 }, (_, month) => {
    const inMonth = jobs.filter(job => completedOn(job)?.getMonth() === month);
    const date = new Date(year, month, 1);
    return {
      month,
      label: date.toLocaleDateString('en-US', { month: 'short' }),
      fullLabel: date.toLocaleDateString('en-US', { month: 'long' }),
      jobs: inMonth.length,
      revenue: sum(inMonth.map(job => job.final_price)),
    };
  });
  const bestMonth = months.reduce((best, month) => (month.revenue > best.revenue ? month : best));

  // Bills count from the first job on, and only once their due date has come.
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31);
  const from = firstJob && firstJob > yearStart ? firstJob : yearStart;
  const to = now < yearEnd ? now : yearEnd;
  const subscriptions = source.subscriptions
    .map(sub => {
      const charges = countCharges(sub, utcDay(from), utcDay(to));
      return { id: sub.id, name: sub.name, charges, total: charges * (Number(sub.amount) || 0) };
    })
    .filter(sub => sub.total > 0)
    .sort((a, b) => b.total - a.total);

  const cities = rank(jobs.map(job => job.location_city));
  const reviews = source.reviews.filter(review => parseJobDate(review.date_published)?.getFullYear() === year);

  return {
    year,
    jobs: jobs.length,
    freeJobs: jobs.filter(job => job.is_free === true).length,
    revenue,
    hours,
    hourlyRate: paidHours > 0 ? revenue / paidHours : null,
    averageJob: paid.length > 0 ? revenue / paid.length : null,
    hoursPerJob: timed.length > 0 ? hours / timed.length : null,
    customers: new Set(jobs.map(customerKey)).size,
    returningJobs: jobs.filter(job => job.repeat_client).length,
    topCustomerJobs: mostJobsForOneCustomer(jobs),
    // "Furniture Assembly + Wall Mounting" is one job that included both.
    services: rank(jobs.flatMap(job => (job.job_type ?? '').split('+'))),
    cities,
    cityVisits: visitsInOrder(jobs, cities),
    sources: rank(jobs.map(job => job.referral_source)),
    months,
    bestMonth: bestMonth.revenue > 0 ? bestMonth : null,
    weekendJobs: jobs.filter(job => [0, 6].includes(completedOn(job)!.getDay())).length,
    reviews: reviews.length,
    fiveStarReviews: reviews.filter(review => Number(review.rating_value) === 5).length,
    quotes: pickQuotes(reviews, year),
    subscriptions,
    subscriptionTotal: sum(subscriptions.map(sub => sub.total)),
  };
}

function findSameMonths(jobs: Job[], year: number, started: string | null, now: Date): SameMonths | null {
  const start = started ?? '01-01';
  const end = now.getFullYear() === year ? monthDay(now) : '12-31';
  if ((start === '01-01' && end === '12-31') || end < start) return null;

  const within = (target: number) => {
    const inWindow = jobs.filter(job => {
      const date = completedOn(job);
      return date !== null && date.getFullYear() === target && monthDay(date) >= start && monthDay(date) <= end;
    });
    return {
      jobs: inWindow.length,
      revenue: sum(inWindow.map(job => job.final_price)),
      hours: sum(inWindow.map(job => job.hours_worked)),
    };
  };

  const previous = within(year - 1);
  if (previous.jobs === 0) return null;
  return { label: `${monthDayLabel(start)} to ${monthDayLabel(end)}`, current: within(year), previous };
}

/** A lighthearted label, but always one the year's own numbers back up. */
export function pickBuilderType(current: YearTotals, previous: YearTotals | null): BuilderType {
  const rateChange = percentChange(current.hourlyRate, previous?.hourlyRate);
  if (rateChange !== null && rateChange >= 25) {
    return {
      tool: 'drill',
      name: 'The Power Drill',
      reason: `Every paid hour earned ${Math.round(rateChange)}% more than the year before. Less wobble, more torque.`,
    };
  }
  if (current.jobs >= 5 && current.returningJobs / current.jobs >= 0.4) {
    return {
      tool: 'key',
      name: 'The Trusty Allen Key',
      reason: `${current.returningJobs} of your ${current.jobs} jobs were for people who already knew you. They keep reaching for you.`,
    };
  }
  const jobChange = percentChange(current.jobs, previous?.jobs);
  if (jobChange !== null && jobChange >= 50) {
    return {
      tool: 'box',
      name: 'The Extra-Large Box',
      reason: `You finished ${current.jobs - (previous?.jobs ?? 0)} more jobs than the year before. Lift with your legs.`,
    };
  }
  if (current.cities.length >= 4) {
    return {
      tool: 'tape',
      name: 'The Tape Measure',
      reason: `You stretched across ${current.cities.length} cities and still snapped back home every night.`,
    };
  }
  return {
    tool: 'level',
    name: 'The Spirit Level',
    reason: 'Steady, straight and dependable. No leftover screws here.',
  };
}

export function buildYearInReview(source: YearInReviewSource, year: number, now: Date = new Date()): YearInReview {
  const firstJob = firstJobDate(source.jobs);
  const current = totalsForYear(source, year, firstJob, now);
  const before = totalsForYear(source, year - 1, firstJob, now);
  const previous = before.jobs > 0 ? before : null;

  const earlier = reviewYears(source.jobs)
    .filter(other => other < year)
    .map(other => source.jobs.filter(job => completedOn(job)?.getFullYear() === other).length);

  // A first job in January is as good as a full year.
  const started = firstJob && firstJob.getFullYear() === year - 1 && firstJob.getMonth() > 0 ? monthDay(firstJob) : null;

  return {
    year,
    inProgress: isoDay(now) < `${year}-12-31`,
    current,
    previous,
    previousStarted: started ? monthDayLabel(started) : null,
    sameMonths: findSameMonths(source.jobs, year, started, now),
    builderType: pickBuilderType(current, previous),
    badges: earnBadges(current, earlier.length > 0 ? Math.max(...earlier) : null),
  };
}
