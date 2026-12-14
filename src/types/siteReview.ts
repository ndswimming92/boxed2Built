/** One part of the scoring rubric, as the weekly review scored it. */
export interface SiteReviewCriterion {
  key: string;
  label: string;
  /** How much this part counts toward the overall score, out of 100 across all parts. */
  weight: number;
  /** 0 to 10. */
  score: number;
  reason: string;
}

/** Where the screenshots came from. Mirrors the check constraint on `source`. */
export type SiteReviewSource = 'live' | 'local_build';

/** One row of `site_reviews`, written by the weekly site design review. */
export interface SiteReview {
  id: string;
  organization_id: string;
  /** The Central-time day of the review (YYYY-MM-DD). */
  reviewed_on: string;
  overall_score: number;
  mobile_score: number;
  desktop_score: number;
  headline: string;
  summary: string;
  /** List fields are written one point per line. */
  strengths: string | null;
  weaknesses: string | null;
  /** Why the score moved since the last review. */
  score_change_note: string | null;
  /** Written by an automated process, so the shape is checked before use. */
  criteria: unknown;
  pages_reviewed: number;
  source: SiteReviewSource;
  source_note: string | null;
  commit_sha: string | null;
  created_at: string;
}

export type SiteReviewDevice = 'mobile' | 'desktop';

/** One row of `site_review_pages`: a page's score on one kind of screen. */
export interface SiteReviewPage {
  id: string;
  organization_id: string;
  review_id: string;
  path: string;
  page_name: string;
  device: SiteReviewDevice;
  score: number;
  notes: string | null;
  created_at: string;
}

export type SuggestionStatus = 'suggested' | 'approved' | 'pr_open' | 'done' | 'dismissed';
export type SuggestionArea =
  | 'first_impression'
  | 'layout'
  | 'typography'
  | 'color'
  | 'imagery'
  | 'call_to_action'
  | 'consistency'
  | 'mobile'
  | 'accessibility'
  | 'content';
export type SuggestionEffort = 'small' | 'medium' | 'large';
export type SuggestionPriority = 'high' | 'medium' | 'low';

/** One row of `site_review_suggestions`. */
export interface SiteReviewSuggestion {
  id: string;
  organization_id: string;
  key: string;
  first_review_id: string | null;
  last_seen_review_id: string | null;
  title: string;
  page_path: string | null;
  device: SiteReviewDevice | 'both';
  area: SuggestionArea;
  why: string;
  change: string;
  /** Points the overall score should gain once the change is made. */
  score_gain: number;
  effort: SuggestionEffort;
  priority: SuggestionPriority;
  status: SuggestionStatus;
  status_changed_at: string | null;
  status_changed_by: string | null;
  owner_note: string | null;
  pr_url: string | null;
  run_note: string | null;
  created_at: string;
  updated_at: string;
}
