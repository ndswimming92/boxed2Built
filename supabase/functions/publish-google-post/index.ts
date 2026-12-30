import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { authorizeAdminOrService } from '../_shared/authorize.ts';
import { describeGoogleError, GOOGLE_V4_URL, locationPath } from '../_shared/googleBusiness.ts';
import { googleJpeg } from '../_shared/googleImage.ts';
import { buildLocalPost, type CouponOffer } from '../_shared/googlePost.ts';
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

/** Puts a post that already went out on Facebook on the Google Business Profile too. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await authorizeAdminOrService(req);
  if (!auth.ok) return json({ error: auth.error ?? 'Unauthorized' }, auth.status ?? 401);

  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== 'string') return json({ error: 'id is required' }, 400);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const save = (changes: Record<string, unknown>) => admin.from('facebook_posts').update(changes).eq('id', id);
  const fail = async (error: string, status = 502) => {
    await save({ google_post_error: error });
    return json({ error }, status);
  };

  let claimed = false;
  try {
    const { data: post } = await admin
      .from('facebook_posts')
      .select('id, source_key, message, image_url, link_url, expires_at, google_posted_at')
      .eq('id', id)
      .eq('status', 'posted')
      .maybeSingle();
    if (!post) return json({ error: 'Post not found.' }, 404);
    if (post.google_posted_at) return json({ error: 'This post is already on Google.' }, 409);
    if (post.expires_at && new Date(post.expires_at) <= new Date()) return await fail('This offer has ended.', 409);

    const [kind, sourceId] = post.source_key.split(':');
    let coupon: (CouponOffer & { is_active: boolean }) | null = null;
    if (kind === 'coupon') {
      const { data, error } = await admin
        .from('coupons')
        .select('code, discount_type, discount_value, starts_at, ends_at, is_active')
        .eq('id', sourceId)
        .maybeSingle();
      if (error) throw new Error(`Could not check the coupon: ${error.message}`);
      if (!data?.is_active) return await fail('This coupon has been switched off.', 409);
      coupon = data;
    }

    const { data: connection } = await admin
      .from('integration_connections')
      .select('account_identifier, external_resource_id')
      .eq('provider', 'google_business')
      .eq('status', 'connected')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const location = locationPath(connection);
    if (!location) return await fail('Google Business Profile is not fully connected. Press "Check again" under Admin → Connections.', 400);
    const token = await getGoogleAccessToken('google_business', 'Google Business Profile');
    if (!token.ok) return await fail(token.error, token.status);

    let photoUrl: string | null = null;
    if (post.image_url) {
      const photo = await googleJpeg(admin, post.image_url, kind === 'gallery' ? sourceId : `post-${post.id}`);
      if ('error' in photo) return await fail(photo.error);
      photoUrl = photo.url;
    }
    const built = buildLocalPost(post, { photoUrl, coupon, now: new Date() });
    if ('error' in built) return await fail(built.error, 400);

    // Claimed before the call, so a double click cannot post it twice.
    const { data: claim } = await save({ google_posted_at: new Date().toISOString(), google_post_error: null })
      .is('google_posted_at', null)
      .select('id')
      .maybeSingle();
    if (!claim) return json({ error: 'This post is already on Google.' }, 409);
    claimed = true;

    const res = await fetch(`${GOOGLE_V4_URL}/${location}/localPosts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(built.body),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.state === 'REJECTED') {
      await save({ google_posted_at: null });
      return await fail(res.ok ? 'Google turned this post down. Try different wording.' : describeGoogleError(res.status, body));
    }
    const { error: saveError } = await save({ google_post_name: body.name ?? null, google_post_url: body.searchUrl ?? null });
    if (saveError) console.error('publish-google-post could not save the post name:', saveError);
    return json({ url: body.searchUrl ?? null });
  } catch (error) {
    console.error('publish-google-post error:', error);
    if (claimed) await save({ google_posted_at: null });
    return await fail(error instanceof Error ? error.message : 'Unknown error', 500);
  }
});
