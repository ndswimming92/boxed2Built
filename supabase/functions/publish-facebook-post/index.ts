import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.1';
import { authorizeAdminOrService } from '../_shared/authorize.ts';
import { postTextToFacebook, postToFacebook, type FacebookTokens } from '../_shared/socialPublish.ts';

/* Puts the waiting draft from Admin > Facebook Posts on the business Page. */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, X-Client-Info, Apikey, X-Correlation-Id, X-Session-Correlation-Id',
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// The most the shared Facebook helpers send; anything past it would be cut off.
const MAX_LENGTH = 2000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

interface Draft {
  id: string;
  organization_id: string;
  source_key: string;
  image_url: string | null;
  image_alt: string | null;
  link_url: string | null;
  expires_at: string | null;
  created_at: string;
}

/** Things that changed since the draft was written and make it wrong to post. */
async function staleReason(admin: SupabaseClient, draft: Draft): Promise<string | null> {
  if (draft.expires_at && new Date(draft.expires_at) <= new Date()) {
    return 'This offer has ended since the post was written. Get another idea.';
  }
  const [kind, id] = draft.source_key.split(':');
  const postedSince = (at: string | null | undefined) => Boolean(at && new Date(at) > new Date(draft.created_at));

  if (kind === 'coupon') {
    const { data, error } = await admin.from('coupons').select('is_active, facebook_posted_at').eq('id', id).maybeSingle();
    if (error) throw new Error(`Could not check the coupon: ${error.message}`);
    if (!data?.is_active) return 'This coupon has been switched off. Get another idea.';
    if (postedSince(data.facebook_posted_at)) return 'This coupon was already posted from the Coupons page. Get another idea.';
  }
  if (kind === 'gallery') {
    const { data, error } = await admin
      .from('gallery_items')
      .select('is_active, eligible_for_social, facebook_posted_at')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`Could not check the photo: ${error.message}`);
    if (!data?.is_active || !data.eligible_for_social) return 'This photo is no longer available for social posts. Get another idea.';
    if (postedSince(data.facebook_posted_at)) return 'This photo was already posted from the Gallery page. Get another idea.';
  }
  if (kind === 'sale') {
    const { data, error } = await admin.from('news_items').select('status').eq('id', id).maybeSingle();
    if (error) throw new Error(`Could not check the sale: ${error.message}`);
    if (data?.status !== 'published') return 'This sale is no longer published in your News Feed. Get another idea.';
    const { data: post, error: postErr } = await admin
      .from('news_facebook_posts')
      .select('posted_at')
      .eq('news_item_id', id)
      .maybeSingle();
    if (postErr) throw new Error(`Could not check the sale: ${postErr.message}`);
    if (postedSince(post?.posted_at)) return 'This sale was already posted from the News Feed page. Get another idea.';
  }
  return null;
}

/** Lets the Gallery, Coupons and News Feed pages show that this went out. */
async function recordOnSource(admin: SupabaseClient, draft: Draft, postId: string | undefined, postedAt: string) {
  const [kind, id] = draft.source_key.split(':');
  const posted = { facebook_post_id: postId, facebook_posted_at: postedAt, facebook_post_error: null };
  let error: { message: string } | null = null;
  if (kind === 'gallery') {
    ({ error } = await admin
      .from('gallery_items')
      .update({ ...posted, facebook_post_removed_at: null, facebook_post_removed_reason: null })
      .eq('id', id));
  } else if (kind === 'coupon') {
    ({ error } = await admin.from('coupons').update(posted).eq('id', id));
  } else if (kind === 'sale') {
    ({ error } = await admin.from('news_facebook_posts').upsert(
      {
        news_item_id: id,
        organization_id: draft.organization_id,
        post_id: postId,
        posted_at: postedAt,
        last_error: null,
        updated_at: postedAt,
      },
      { onConflict: 'news_item_id' },
    ));
  }
  if (error) console.error(`publish-facebook-post: could not mark ${draft.source_key} as posted`, error);
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 200, headers: corsHeaders });
    }
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const auth = await authorizeAdminOrService(req);
    if (!auth.ok) return json({ error: auth.error ?? 'Unauthorized' }, auth.status ?? 401);

    const body = await req.json().catch(() => ({}));
    const id = body?.id as string | undefined;
    // What is in the box is what the owner just read, so it is what goes out.
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!id) return json({ error: 'id is required' }, 400);
    if (!message) return json({ error: 'The post is empty.' }, 400);
    if (message.length > MAX_LENGTH) return json({ error: `Keep the post under ${MAX_LENGTH} characters.` }, 400);

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: draft, error: draftErr } = await admin
      .from('facebook_posts')
      .select('id, organization_id, source_key, image_url, image_alt, link_url, expires_at, created_at')
      .eq('id', id)
      .eq('status', 'draft')
      .maybeSingle<Draft>();
    if (draftErr) throw new Error(`Could not load the post: ${draftErr.message}`);
    if (!draft) return json({ error: 'This post has already been sent or replaced. Reload the page.' }, 409);

    const stale = await staleReason(admin, draft);
    if (stale) return json({ error: stale }, 409);

    const { data: connection, error: connErr } = await admin
      .from('integration_connections')
      .select('vault_secret_name')
      .eq('provider', 'facebook')
      .eq('status', 'connected')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (connErr || !connection?.vault_secret_name) {
      return json({ error: 'Facebook is not connected. Connect it under Admin → Connections first.' }, 400);
    }
    const { data: secretJson, error: secretErr } = await admin.rpc('read_vault_secret', {
      p_name: connection.vault_secret_name,
    });
    if (secretErr || !secretJson) {
      return json({ error: 'Could not load the stored Facebook credentials. Try reconnecting.' }, 500);
    }
    const tokens = JSON.parse(secretJson) as FacebookTokens;

    // Claim it before calling Facebook, so a double click or a second tab
    // cannot post the same thing twice.
    const { data: claimed, error: claimErr } = await admin
      .from('facebook_posts')
      .update({ status: 'posting', message, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'draft')
      .select('id');
    if (claimErr) throw new Error(`Could not start posting: ${claimErr.message}`);
    if (!claimed?.length) return json({ error: 'This post has already been sent or replaced. Reload the page.' }, 409);

    const result = draft.image_url
      ? await postToFacebook(tokens, draft.image_url, message, draft.image_alt)
      : await postTextToFacebook(tokens, message, draft.link_url);

    const at = new Date().toISOString();
    const { error: saveErr } = await admin
      .from('facebook_posts')
      .update(
        result.success
          ? { status: 'posted', facebook_post_id: result.post_id, posted_at: at, last_error: null, updated_at: at }
          : { status: 'draft', last_error: result.error, updated_at: at },
      )
      .eq('id', id);
    if (saveErr) console.error('publish-facebook-post: failed to record the result', saveErr);

    if (!result.success) return json({ error: `Facebook did not accept the post: ${result.error}` }, 502);

    await recordOnSource(admin, draft, result.post_id, at);
    return json({ post_id: result.post_id });
  } catch (error) {
    console.error('publish-facebook-post error:', error);
    return json({ error: error instanceof Error ? error.message : 'Unknown error' }, 500);
  }
});
