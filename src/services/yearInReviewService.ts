import { supabase, type Job } from '../lib/supabase';
import { fetchAllRows } from '../utils/fetchAllRows';
import type { YearInReviewSource } from '../utils/yearInReview';

/**
 * Everything the Year in Review page counts. Throws when any read fails: a
 * missing table would otherwise show up as a very bad year.
 */
export async function loadYearInReview(): Promise<YearInReviewSource> {
  const { data: business, error: businessError } = await supabase
    .from('business_info')
    .select('id')
    .eq('is_active', true)
    .maybeSingle();
  if (businessError) throw new Error(businessError.message);
  if (!business) return { jobs: [], reviews: [], subscriptions: [] };

  const [jobs, reviews, subscriptions] = await Promise.all([
    // Every year at once, so this is the read that outgrows a single request.
    fetchAllRows<Job>(
      (from, to) =>
        supabase
          .from('jobs')
          .select('*')
          .eq('business_id', business.id)
          .eq('is_active', true)
          .eq('is_test', false)
          .not('date_completed', 'is', null)
          .order('id')
          .range(from, to),
      'jobs',
    ),
    supabase
      .from('customer_reviews')
      .select('rating_value, date_published')
      .eq('business_id', business.id)
      .eq('is_active', true),
    // Cancelled subscriptions too: they were still paid for until they stopped.
    supabase
      .from('business_subscriptions')
      .select('id, name, amount, billing_cycle, next_due_date, is_active, updated_at')
      .eq('business_id', business.id),
  ]);

  const failed = reviews.error ?? subscriptions.error;
  if (failed) throw new Error(failed.message);

  return { jobs, reviews: reviews.data ?? [], subscriptions: subscriptions.data ?? [] };
}
