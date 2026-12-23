import type { YearTotals } from './yearInReview';

/** Badges a year can earn. Each one is backed by a number shown on the badge. */

export type BadgeId = 'jobs' | 'best' | 'weekend' | 'cities' | 'months' | 'fives' | 'repeat' | 'hours' | 'free';

export interface Badge {
  id: BadgeId;
  name: string;
  detail: string;
  /** Means something to a customer, so it can go in the thank-you video. */
  forCustomers: boolean;
}

const JOB_MARKS = [10, 25, 50, 75, 100, 150, 200, 300, 500, 1000];
const HOUR_MARKS = [25, 50, 100, 150, 250, 500, 1000, 2000];
const NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** The biggest mark the count has reached. */
const reached = (count: number, marks: number[]) => marks.filter(mark => count >= mark).pop() ?? null;
const whole = (value: number) => Math.round(value).toLocaleString('en-US');

/** `bestBefore` is the most jobs in any earlier year, or null when there was none. */
export function earnBadges(year: YearTotals, bestBefore: number | null): Badge[] {
  const jobs = reached(year.jobs, JOB_MARKS);
  const hours = reached(year.hours, HOUR_MARKS);
  const cities = year.cities.length;
  const badges: Array<Badge | false> = [
    jobs !== null && { id: 'jobs', name: `${whole(jobs)} Jobs Built`, detail: `${whole(year.jobs)} jobs finished`, forCustomers: true },
    cities >= 3 && { id: 'cities', name: `${NUMBERS[cities] ?? cities}-City Club`, detail: `${cities} cities served`, forCustomers: true },
    year.weekendJobs >= 5 && { id: 'weekend', name: 'Weekend Warrior', detail: `${year.weekendJobs} weekend jobs`, forCustomers: true },
    year.reviews >= 3 && year.reviews === year.fiveStarReviews && {
      id: 'fives', name: 'Straight Fives', detail: `${year.reviews} of ${year.reviews} reviews`, forCustomers: true,
    },
    year.returningJobs >= 3 && { id: 'repeat', name: 'Welcome Back', detail: `${year.returningJobs} repeat jobs`, forCustomers: true },
    year.months.every(month => month.jobs > 0) && { id: 'months', name: 'All Year Long', detail: 'All 12 months', forCustomers: true },
    hours !== null && { id: 'hours', name: `${whole(hours)}-Hour Club`, detail: `${whole(year.hours)} hours saved`, forCustomers: false },
    bestBefore !== null && year.jobs > bestBefore && {
      id: 'best', name: 'Personal Best', detail: 'Most jobs yet', forCustomers: false,
    },
    year.freeJobs > 0 && {
      id: 'free', name: 'On the House', detail: `${year.freeJobs} free ${year.freeJobs === 1 ? 'job' : 'jobs'}`, forCustomers: false,
    },
  ];
  return badges.filter((badge): badge is Badge => badge !== false);
}
