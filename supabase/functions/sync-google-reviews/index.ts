import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { authorizeAdminOrService } from '../_shared/authorize.ts';
import { describeGoogleError, GOOGLE_V4_URL, locationPath } from '../_shared/googleBusiness.ts';
import {
  planReviewSync,
  reviewAlertEmail,
  type GoogleReview,
  type NewReview,
  type StoredReview,
} from '../_shared/googleReviews.ts';
import { getGoogleAccessToken } from '../_shared/youtube.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey, X-Correlation-Id, X-Session-Correlation-Id',
};

const ADMIN_REVIEWS_URL = 'https://boxed2built.com/admin/reviews';
/** Marks a connection error as ours, so a good run clears it and nothing else. */
const ERROR_PREFIX = 'Reviews: ';
const MAX_PAGES = 40;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function fetchReviews(location: string, accessToken: string) {
  const reviews: GoogleReview[] = [];
  let total: number | undefined;
  let pageToken = '';
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = new URLSearchParams({ pageSize: '50', ...(pageToken ? { pageToken } : {}) });
    const res = await fetch(`${GOOGLE_V4_URL}/${location}/reviews?${query}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(describeGoogleError(res.status, body));
    reviews.push(...(body.reviews ?? []));
    total = body.totalReviewCount ?? total;
    pageToken = body.nextPageToken ?? '';
    if (!pageToken) break;
  }
  return { reviews, complete: !pageToken && total === reviews.length };
}

async function emailOwner(to: string, reviews: NewReview[]) {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return console.error('sync-google-reviews: RESEND_API_KEY is missing, no alert sent');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Boxed2Built <team@boxed2built.com>',
      to: [to],
      reply_to: 'replies@reply.boxed2built.com',
      ...reviewAlertEmail(reviews, ADMIN_REVIEWS_URL),
    }),
  });
  if (!res.ok) console.error('sync-google-reviews: alert not sent', res.status, await res.text());
}

/** Copies Google reviews into customer_reviews. Runs hourly and from Admin → Reviews. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await authorizeAdminOrService(req);
  if (!auth.ok) return json({ error: auth.error ?? 'Unauthorized' }, auth.status ?? 401);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: connection } = await admin
    .from('integration_connections')
    .select('id, account_identifier, external_resource_id, sync_error, metadata')
    .eq('provider', 'google_business')
    .eq('status', 'connected')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const location = locationPath(connection);
  if (!connection || !location) {
    return json({ error: 'Google Business Profile is not fully connected. Press "Check again" under Admin → Connections.' }, 400);
  }

  try {
    const token = await getGoogleAccessToken('google_business', 'Google Business Profile');
    if (!token.ok) throw new Error(token.error);
    const { reviews, complete } = await fetchReviews(location, token.accessToken);

    const { data: business, error: businessError } = await admin
      .from('business_info')
      .select('id, organization_id, email')
      .eq('is_active', true)
      .limit(1)
      .single();
    if (businessError) throw new Error(businessError.message);

    const { data: stored, error: storedError } = await admin
      .from('customer_reviews')
      .select('id, author_name, review_body, rating_value, date_published, source, is_active, google_review_id, google_synced_at, google_removed_at, google_reply, google_replied_at')
      .eq('business_id', business.id)
      .returns<StoredReview[]>();
    if (storedError) throw new Error(storedError.message);

    const now = new Date();
    const plan = planReviewSync(reviews, stored, complete, now);
    const check = ({ error }: { error: { message: string } | null }) => {
      if (error) throw new Error(error.message);
    };

    for (const { id, changes } of plan.updates) {
      check(await admin.from('customer_reviews').update(changes).eq('id', id));
    }
    let added: NewReview[] = [];
    if (plan.inserts.length > 0) {
      // Two runs at once: the second one's copies are ignored, and not emailed.
      const { data, error } = await admin
        .from('customer_reviews')
        .upsert(
          plan.inserts.map((review) => ({
            ...review,
            business_id: business.id,
            organization_id: business.organization_id,
            source: 'google',
            is_verified: true,
            is_active: true,
            google_synced_at: now.toISOString(),
          })),
          { onConflict: 'google_review_id', ignoreDuplicates: true },
        )
        .select('google_review_id, author_name, review_body, rating_value, date_published')
        .returns<NewReview[]>();
      check({ error });
      added = data ?? [];
    }
    if (plan.hide.length > 0) {
      check(await admin.from('customer_reviews').update({ is_active: false, google_removed_at: now.toISOString() }).in('id', plan.hide));
    }
    if (plan.remove.length > 0) check(await admin.from('customer_reviews').delete().in('id', plan.remove));

    // The first run brings in old reviews, which are not news.
    const imported = Boolean(connection.metadata?.reviews_imported_at);
    const firstRun = !imported && !stored.some((row) => row.google_review_id);
    if (added.length > 0 && !firstRun && business.email) {
      await emailOwner(business.email, added).catch((error) => console.error('sync-google-reviews: alert failed', error));
    }
    const settled = {
      ...(connection.sync_error?.startsWith(ERROR_PREFIX) ? { sync_error: null } : {}),
      ...(imported ? {} : { metadata: { ...connection.metadata, reviews_imported_at: now.toISOString() } }),
    };
    if (Object.keys(settled).length > 0) {
      check(await admin.from('integration_connections').update(settled).eq('id', connection.id));
    }
    return json({ total: reviews.length, added: added.length, hidden: plan.hide.length, unmatched: plan.unmatched });
  } catch (error) {
    console.error('sync-google-reviews error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    // The hourly run has no one watching, so leave the reason on the Connections page.
    await admin.from('integration_connections').update({ sync_error: `${ERROR_PREFIX}${message}` }).eq('id', connection.id);
    return json({ error: message }, 502);
  }
});
