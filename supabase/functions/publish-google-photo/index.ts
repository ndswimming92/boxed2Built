import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { authorizeAdminOrService } from '../_shared/authorize.ts';
import { describeGoogleError, GOOGLE_V4_URL, googlePhotoSize, locationPath } from '../_shared/googleBusiness.ts';
import { readImageInfo, renderInstagramJpeg } from '../_shared/instagramImage.ts';
import { getGoogleAccessToken } from '../_shared/youtube.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey, X-Correlation-Id, X-Session-Correlation-Id',
};

const BUCKET = 'gallery-images';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Adds one gallery photo to the Google Business Profile. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const auth = await authorizeAdminOrService(req);
  if (!auth.ok) return json({ error: auth.error ?? 'Unauthorized' }, auth.status ?? 401);

  const { gallery_item_id: itemId } = await req.json().catch(() => ({}));
  if (typeof itemId !== 'string') return json({ error: 'gallery_item_id is required' }, 400);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const save = (changes: Record<string, unknown>) => admin.from('gallery_items').update(changes).eq('id', itemId);
  const fail = async (error: string, status = 502) => {
    await save({ google_post_error: error });
    return json({ error }, status);
  };

  let claimed = false;
  try {
    const { data: item } = await admin
      .from('gallery_items')
      .select('id, type, src, title, google_posted_at')
      .eq('id', itemId)
      .maybeSingle();
    if (!item) return json({ error: 'Gallery item not found' }, 404);
    if (item.type !== 'image') return json({ error: 'Only photos can be sent to Google.' }, 400);
    if (item.google_posted_at) return json({ error: 'This photo is already on Google.' }, 409);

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

    // Gallery photos are WebP, which Google does not take, so it gets a JPEG copy.
    const source = await fetch(item.src);
    if (!source.ok) return await fail(`Could not read the gallery photo (HTTP ${source.status}).`);
    const bytes = new Uint8Array(await source.arrayBuffer());
    const info = readImageInfo(bytes);
    if (!info) return await fail('Could not read the photo.', 400);
    const size = googlePhotoSize(info.width, info.height);
    if (!size) return await fail('This photo is too small for Google, which needs at least 250 pixels on each side.', 400);
    const jpeg = await renderInstagramJpeg(bytes, {
      compliant: false,
      reasons: [],
      canvasWidth: size.width,
      canvasHeight: size.height,
      photoWidth: size.width,
      photoHeight: size.height,
      padded: false,
    });
    const path = `google-ready/${item.id}.jpg`;
    const { error: uploadError } = await admin.storage
      .from(BUCKET)
      .upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: '60', upsert: true });
    if (uploadError) return await fail(`Could not prepare the photo for Google: ${uploadError.message}`);
    const sourceUrl = admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

    // Claimed before the call, so a double click cannot add the photo twice.
    const { data: claim } = await save({ google_posted_at: new Date().toISOString(), google_post_error: null })
      .is('google_posted_at', null)
      .select('id')
      .maybeSingle();
    if (!claim) return json({ error: 'This photo is already on Google.' }, 409);
    claimed = true;

    const res = await fetch(`${GOOGLE_V4_URL}/${location}/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mediaFormat: 'PHOTO',
        locationAssociation: { category: 'ADDITIONAL' },
        description: item.title,
        sourceUrl,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      await save({ google_posted_at: null });
      return await fail(describeGoogleError(res.status, body));
    }
    const { error: saveError } = await save({ google_media_name: body.name ?? null });
    if (saveError) console.error('publish-google-photo could not save the media name:', saveError);
    return json({ success: true });
  } catch (error) {
    console.error('publish-google-photo error:', error);
    if (claimed) await save({ google_posted_at: null });
    return await fail(error instanceof Error ? error.message : 'Unknown error', 500);
  }
});
