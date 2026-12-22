import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

/**
 * Gives a customer a link, good for one hour, to the photo on their own request.
 *
 * Customer photos are in private storage and the lookup page has no signed-in
 * user, so it cannot create the link itself. The caller must send the
 * request's id, email and confirmation code, and all three must match. The id
 * is a random UUID that only a successful lookup returns, so this cannot be
 * used to guess codes around that lookup's rate limit.
 *
 * The photo's path is trusted because a database trigger,
 * check_request_photo_is_new, only lets a request carry a photo that was just
 * uploaded.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey, X-Correlation-Id, X-Session-Correlation-Id',
};

const BUCKET = 'furniture-photos';
const LINK_SECONDS = 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const body = await req.json().catch(() => null);
    const id = text(body?.requestId);
    const email = text(body?.email).toLowerCase();
    const code = text(body?.confirmationCode).toUpperCase();
    if (!UUID.test(id) || !email || !code) return json({ error: 'Not found' }, 404);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: request, error } = await admin
      .from('saved_requests')
      .select('client_email, confirmation_code, furniture_image_path')
      .eq('id', id)
      .eq('is_active', true)
      .maybeSingle();
    if (error) throw error;

    // One answer for every mismatch, so it does not reveal which part was wrong.
    if (
      !request?.furniture_image_path ||
      text(request.client_email).toLowerCase() !== email ||
      text(request.confirmation_code).toUpperCase() !== code
    ) {
      return json({ error: 'Not found' }, 404);
    }

    const { data: link, error: linkError } = await admin.storage
      .from(BUCKET)
      .createSignedUrl(request.furniture_image_path, LINK_SECONDS);
    if (linkError) throw linkError;

    return json({ url: link.signedUrl });
  } catch (error) {
    console.error('get-request-photo error:', error);
    return json({ error: 'The photo could not be loaded' }, 500);
  }
});
