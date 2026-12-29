import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { authorizeAdminOrService } from '../_shared/authorize.ts';
import { describeGoogleError, GOOGLE_V4_URL, locationPath } from '../_shared/googleBusiness.ts';
import { draftReply, replyProblem } from '../_shared/reviewReply.ts';
import { getGoogleAccessToken } from '../_shared/youtube.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey, X-Correlation-Id, X-Session-Correlation-Id',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/**
 * `action: 'draft'` returns a suggested reply and changes nothing.
 * `action: 'send'` puts `comment` on Google, replacing any earlier reply.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await authorizeAdminOrService(req);
  if (!auth.ok) return json({ error: auth.error ?? 'Unauthorized' }, auth.status ?? 401);

  try {
    const { review_id: reviewId, action, comment } = await req.json().catch(() => ({}));
    if (typeof reviewId !== 'string') return json({ error: 'review_id is required' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: review } = await admin
      .from('customer_reviews')
      .select('id, author_name, review_body, rating_value, google_review_id')
      .eq('id', reviewId)
      .maybeSingle();
    if (!review?.google_review_id) return json({ error: 'This review is not on Google.' }, 404);

    if (action === 'draft') {
      const apiKey = Deno.env.get('Claude_Review_Replies') ?? Deno.env.get('Claude_Gallery_Image_Creation');
      if (!apiKey) return json({ error: 'Claude is not set up, so there is no draft. You can write your own.' }, 500);
      const result = await draftReply(review, apiKey);
      return 'error' in result ? json(result, 502) : json(result);
    }
    if (action !== 'send') return json({ error: 'Unknown action' }, 400);

    const problem = replyProblem(comment);
    if (problem) return json({ error: problem }, 400);

    const { data: connection } = await admin
      .from('integration_connections')
      .select('account_identifier, external_resource_id')
      .eq('provider', 'google_business')
      .eq('status', 'connected')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const location = locationPath(connection);
    if (!location) {
      return json({ error: 'Google Business Profile is not fully connected. Press "Check again" under Admin → Connections.' }, 400);
    }
    const token = await getGoogleAccessToken('google_business', 'Google Business Profile');
    if (!token.ok) return json({ error: token.error }, token.status);

    const reply = comment.trim();
    const res = await fetch(`${GOOGLE_V4_URL}/${location}/reviews/${encodeURIComponent(review.google_review_id)}/reply`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment: reply }),
    });
    if (!res.ok) return json({ error: describeGoogleError(res.status, await res.json().catch(() => ({}))) }, 502);

    const saved = { google_reply: reply, google_replied_at: new Date().toISOString() };
    const { error: saveError } = await admin.from('customer_reviews').update(saved).eq('id', review.id);
    // It is on Google either way, and the hourly sync will copy it back.
    if (saveError) console.error('reply-google-review could not save the reply:', saveError);
    return json(saved);
  } catch (error) {
    console.error('reply-google-review error:', error);
    return json({ error: error instanceof Error ? error.message : 'Unknown error' }, 500);
  }
});
