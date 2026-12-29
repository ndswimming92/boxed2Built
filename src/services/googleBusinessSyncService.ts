import { supabase, type Job } from '../lib/supabase';
import { normalizeImageFile, optimizeImage } from '../utils/imageOptimizationUpload';
import { GalleryService } from './galleryService';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

export interface GoogleBusinessSyncResult {
  success?: boolean;
  error?: string;
  /** Account name Google returned, when the call resolved one. */
  accountLabel?: string | null;
}

async function callFunction(name: string, body: Record<string, unknown>) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not authenticated');

  const res = await fetch(`${FN_URL}/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, payload: await res.json().catch(() => ({})) };
}

async function callSyncFunction(
  body: Record<string, unknown>,
  fallbackError: string,
): Promise<GoogleBusinessSyncResult> {
  const { ok, payload } = await callFunction('sync-google-business-profile', body);
  if (!ok) {
    return { success: false, error: payload?.error || fallbackError };
  }
  return { success: true, accountLabel: payload?.account_label ?? null };
}

export async function syncGoogleBusinessProfile(): Promise<GoogleBusinessSyncResult> {
  return callSyncFunction({}, 'Failed to sync to Google Business Profile');
}

/**
 * Re-checks the connection without pushing anything to Google. This is how a
 * connection recovers the account details its connect-time lookup missed while
 * Google's Basic API Access approval was still pending — no reconnect needed.
 */
export async function checkGoogleBusinessConnection(): Promise<GoogleBusinessSyncResult> {
  return callSyncFunction({ probe: true }, 'Failed to check the Google Business Profile connection');
}

export async function isGoogleBusinessConnected(): Promise<boolean> {
  const { data } = await supabase
    .from('integration_connections')
    .select('external_resource_id')
    .eq('provider', 'google_business')
    .eq('status', 'connected')
    .limit(1);
  return Boolean(data?.[0]?.external_resource_id);
}

/** Adds one gallery photo to the Google profile. */
export async function publishPhotoToGoogle(galleryItemId: string): Promise<void> {
  const { ok, payload } = await callFunction('publish-google-photo', { gallery_item_id: galleryItemId });
  if (!ok) throw new Error(payload?.error || 'Google did not take the photo');
}

/**
 * Puts the chosen job photos on Google. Each is kept in the gallery, off the
 * website, so one that fails can be sent again from there. Re-encoding drops
 * the location a phone stores in the file, which is the customer's home.
 */
export async function shareJobPhotosOnGoogle(job: Job, files: File[]): Promise<{ failed: number; error?: string }> {
  const title = `${job.job_type || 'Furniture assembly'}${job.location_city ? ` in ${job.location_city}` : ''}`;
  let failed = 0;
  let error: string | undefined;
  let order = await GalleryService.getMaxDisplayOrder(job.business_id);

  for (const file of files) {
    try {
      const photo = await optimizeImage(await normalizeImageFile(file));
      const item = await GalleryService.createGalleryItem({
        business_id: job.business_id,
        type: 'image',
        src: await GalleryService.uploadImage(photo, job.business_id),
        title,
        alt: title,
        category: 'completed-work',
        width: photo.width,
        height: photo.height,
        display_order: ++order,
        show_on_website: false,
      });
      await publishPhotoToGoogle(item.id);
    } catch (err) {
      failed++;
      error ??= err instanceof Error ? err.message : undefined;
    }
  }
  return { failed, error };
}

export interface GoogleReviewSyncResult {
  total: number;
  added: number;
  hidden: number;
  /** Hand-typed reviews that were not found on Google. */
  unmatched: string[];
}

export async function syncGoogleReviews(): Promise<GoogleReviewSyncResult> {
  const { ok, payload } = await callFunction('sync-google-reviews', {});
  if (!ok) throw new Error(payload?.error || 'Could not get your Google reviews');
  return payload as GoogleReviewSyncResult;
}

/** A suggested reply. Nothing is sent. */
export async function draftReviewReply(reviewId: string): Promise<string> {
  const { ok, payload } = await callFunction('reply-google-review', { action: 'draft', review_id: reviewId });
  if (!ok) throw new Error(payload?.error || 'Could not write a draft');
  return payload.draft;
}

/** Puts the reply on Google, replacing any earlier one. */
export async function sendReviewReply(reviewId: string, comment: string): Promise<void> {
  const { ok, payload } = await callFunction('reply-google-review', { action: 'send', review_id: reviewId, comment });
  if (!ok) throw new Error(payload?.error || 'Google did not take the reply');
}
