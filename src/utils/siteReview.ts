import type {
  SiteReview,
  SiteReviewCriterion,
  SiteReviewPage,
  SiteReviewSuggestion,
  SuggestionArea,
  SuggestionEffort,
  SuggestionPriority,
  SuggestionStatus,
} from '../types/siteReview';
// The explicit .ts is for the unit tests, which run this file on node directly.
import { daysBetween } from './grants.ts';

export const AREA_LABELS: Record<SuggestionArea, string> = {
  first_impression: 'First impression',
  layout: 'Layout & spacing',
  typography: 'Typography',
  color: 'Color & contrast',
  imagery: 'Photos & imagery',
  call_to_action: 'Calls to action',
  consistency: 'Consistency',
  mobile: 'Phone experience',
  accessibility: 'Accessibility',
  content: 'Content',
};

export const EFFORT_LABELS: Record<SuggestionEffort, string> = {
  small: 'Quick change',
  medium: 'Some work',
  large: 'Bigger project',
};

export const PRIORITY_LABELS: Record<SuggestionPriority, string> = {
  high: 'High impact',
  medium: 'Medium impact',
  low: 'Low impact',
};

export const STATUS_LABELS: Record<SuggestionStatus, string> = {
  suggested: 'Suggested',
  approved: 'Approved',
  pr_open: 'Ready to merge',
  done: 'Done',
  dismissed: 'Dismissed',
};

/** The review runs weekly; past this many days without one the page says so. */
export const STALE_AFTER_DAYS = 10;

/** A plain word for a score out of 100. */
export function scoreGrade(score: number): { label: string; tone: 'great' | 'good' | 'fair' | 'poor' } {
  if (score >= 90) return { label: 'Excellent', tone: 'great' };
  if (score >= 80) return { label: 'Strong', tone: 'good' };
  if (score >= 70) return { label: 'Good', tone: 'good' };
  if (score >= 60) return { label: 'Fair', tone: 'fair' };
  return { label: 'Needs work', tone: 'poor' };
}

/** Reviews newest first. */
export function sortReviews(reviews: SiteReview[]): SiteReview[] {
  return [...reviews].sort(
    (a, b) => b.reviewed_on.localeCompare(a.reviewed_on) || b.created_at.localeCompare(a.created_at),
  );
}

/** How much a score moved from the review before, or null when there is none to compare. */
export function scoreChange(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined) return null;
  return current - previous;
}

/**
 * The rubric saved with a review, keeping only well-formed parts. The column
 * is written by an automated run, so anything malformed is dropped rather
 * than shown.
 */
export function parseCriteria(value: unknown): SiteReviewCriterion[] {
  if (!Array.isArray(value)) return [];
  const result: SiteReviewCriterion[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const score = Number(item.score);
    const weight = Number(item.weight);
    if (typeof item.label !== 'string' || !item.label.trim() || !Number.isFinite(score)) continue;
    result.push({
      key: typeof item.key === 'string' ? item.key : item.label,
      label: item.label.trim(),
      weight: Number.isFinite(weight) ? weight : 0,
      score: Math.max(0, Math.min(10, score)),
      reason: typeof item.reason === 'string' ? item.reason.trim() : '',
    });
  }
  return result;
}

/** One line per page, with its phone and desktop scores side by side. */
export interface PageScoreRow {
  path: string;
  page_name: string;
  mobile: SiteReviewPage | null;
  desktop: SiteReviewPage | null;
  /** The lower of the two scores, used to list the weakest pages first. */
  low: number;
}

export function pageScoreRows(pages: SiteReviewPage[]): PageScoreRow[] {
  const byPath = new Map<string, PageScoreRow>();
  for (const page of pages) {
    const row = byPath.get(page.path) ?? {
      path: page.path,
      page_name: page.page_name,
      mobile: null,
      desktop: null,
      low: 100,
    };
    row[page.device] = page;
    row.low = Math.min(row.low, page.score);
    byPath.set(page.path, row);
  }
  return [...byPath.values()].sort((a, b) => a.low - b.low || a.path.localeCompare(b.path));
}

const PRIORITY_ORDER: Record<SuggestionPriority, number> = { high: 0, medium: 1, low: 2 };
const EFFORT_ORDER: Record<SuggestionEffort, number> = { small: 0, medium: 1, large: 2 };

/** Biggest gain first, then highest impact, then quickest, then newest. */
export function sortSuggestions(items: SiteReviewSuggestion[]): SiteReviewSuggestion[] {
  return [...items].sort(
    (a, b) =>
      b.score_gain - a.score_gain ||
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      EFFORT_ORDER[a.effort] - EFFORT_ORDER[b.effort] ||
      b.created_at.localeCompare(a.created_at),
  );
}

/** The points the approved and suggested changes together should add, capped at what is left to 100. */
export function potentialGain(items: SiteReviewSuggestion[], currentScore: number): number {
  const total = items
    .filter((item) => item.status === 'suggested' || item.status === 'approved' || item.status === 'pr_open')
    .reduce((sum, item) => sum + Math.max(0, item.score_gain), 0);
  return Math.max(0, Math.min(total, 100 - currentScore));
}

/** True when the newest review is older than the weekly schedule allows. */
export function isReviewStale(lastReviewedOn: string | null, today: string): boolean {
  if (!lastReviewedOn) return false;
  const days = daysBetween(lastReviewedOn, today);
  return days !== null && days > STALE_AFTER_DAYS;
}

/** Statuses the owner can set from the page, for a suggestion in the given status. */
export function ownerActions(status: SuggestionStatus): SuggestionStatus[] {
  switch (status) {
    case 'suggested':
      return ['approved', 'dismissed'];
    case 'approved':
    case 'dismissed':
      return ['suggested'];
    default:
      return [];
  }
}

/** A link to the page on the live site, for a saved path like "/services". */
export function livePageUrl(path: string | null): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return null;
  return `https://boxed2built.com${path}`;
}
