import { supabase } from '../lib/supabase';
import type {
  SiteReview,
  SiteReviewPage,
  SiteReviewSuggestion,
  SuggestionStatus,
} from '../types/siteReview';

/** Reviews run weekly, so two years of them is far more than the page needs. */
const MAX_REVIEWS = 104;

/**
 * Every weekly review for one organization, newest first.
 *
 * The organization filter is not redundant with RLS: an admin of several
 * organizations (or a platform admin) could otherwise read them all at once.
 */
export async function getSiteReviews(organizationId: string): Promise<SiteReview[]> {
  const { data, error } = await supabase
    .from('site_reviews')
    .select('*')
    .eq('organization_id', organizationId)
    .order('reviewed_on', { ascending: false })
    .limit(MAX_REVIEWS);

  if (error) {
    console.error('Error fetching site reviews:', error);
    throw new Error(`Failed to load the reviews: ${error.message}`);
  }
  return (data || []) as SiteReview[];
}

/** The page-by-page scores of one review. */
export async function getSiteReviewPages(organizationId: string, reviewId: string): Promise<SiteReviewPage[]> {
  const { data, error } = await supabase
    .from('site_review_pages')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('review_id', reviewId)
    .order('path', { ascending: true });

  if (error) {
    console.error('Error fetching page scores:', error);
    throw new Error(`Failed to load the page scores: ${error.message}`);
  }
  return (data || []) as SiteReviewPage[];
}

/** Every suggestion ever made, in any status. Dismissed ones are kept so they are not suggested again. */
export async function getSiteReviewSuggestions(organizationId: string): Promise<SiteReviewSuggestion[]> {
  const { data, error } = await supabase
    .from('site_review_suggestions')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(1000);

  if (error) {
    console.error('Error fetching suggestions:', error);
    throw new Error(`Failed to load the suggestions: ${error.message}`);
  }
  return (data || []) as SiteReviewSuggestion[];
}

/**
 * Approve a suggestion, dismiss it, or put it back.
 *
 * The database only lets the browser write `status` and `owner_note`, and only
 * `suggested`, `approved` or `dismissed`. A suggestion already in a pull
 * request or done is changed by the weekly run alone.
 */
export async function updateSuggestion(
  suggestionId: string,
  organizationId: string,
  changes: { status?: SuggestionStatus; owner_note?: string | null },
): Promise<SiteReviewSuggestion> {
  const { data, error } = await supabase
    .from('site_review_suggestions')
    .update(changes)
    .eq('id', suggestionId)
    .eq('organization_id', organizationId)
    .select('*')
    .maybeSingle();

  if (error) {
    console.error('Error updating suggestion:', error);
    throw new Error(`Failed to save: ${error.message}`);
  }
  if (!data) throw new Error('Failed to save: you may not have permission to change this suggestion');
  return data as SiteReviewSuggestion;
}
