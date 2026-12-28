import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { authorizeAdminOrService } from '../_shared/authorize.ts';
import {
  buildIdeas,
  businessDate,
  pickIdea,
  POST_TOPICS,
  writePost,
  type PostHistory,
  type PostSources,
  type PostTopic,
} from '../_shared/facebookPost.ts';

/*
 * Picks something worth posting, writes it, and leaves it as the waiting draft.
 * Nothing goes to Facebook from here: publish-facebook-post does that.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, X-Client-Info, Apikey, X-Correlation-Id, X-Session-Correlation-Id',
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://boxed2built.com';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** The rows of a query, or a clear failure instead of a post built on half the facts. */
async function rows<T>(what: string, query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(`Could not load ${what}: ${error.message}`);
  return (data ?? []) as T[];
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 200, headers: corsHeaders });
    }
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    // Every call pays for a Claude draft, so it is admin-only.
    const auth = await authorizeAdminOrService(req);
    if (!auth.ok) return json({ error: auth.error ?? 'Unauthorized' }, auth.status ?? 401);

    const body = await req.json().catch(() => ({}));
    const topic = (body?.topic ?? null) as PostTopic | null;
    if (topic !== null && !POST_TOPICS.includes(topic)) return json({ error: 'Unknown topic' }, 400);

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const now = new Date();

    const [business] = await rows<{ organization_id: string; total_client_hours_saved: number | null }>(
      'the business details',
      admin.from('business_info').select('organization_id, total_client_hours_saved').eq('is_active', true).limit(1),
    );
    if (!business?.organization_id) return json({ error: 'No active business found.' }, 500);
    const org = business.organization_id;

    // Only columns that are safe to publish are ever read: no customer names,
    // addresses, prices paid or job-completion photos.
    const [gallery, jobs, reviews, services, areas, coupons, products, sales, salesPosted, booking, history, recent] =
      await Promise.all([
        // Other categories also hold promo graphics whose numbers go out of date.
        rows<PostSources['gallery'][number]>(
          'the gallery',
          admin
            .from('gallery_items')
            .select('id, src, title, description, alt, location, facebook_posted_at')
            .eq('organization_id', org)
            .eq('type', 'image')
            .eq('is_active', true)
            .eq('eligible_for_social', true)
            .in('category', ['completed-work', 'before-after'])
            .is('social_scheduled_at', null)
            .order('created_at', { ascending: false }),
        ),
        rows<PostSources['jobs'][number]>(
          'finished jobs',
          admin
            .from('jobs')
            .select('job_type, location_city, date_completed')
            .eq('organization_id', org)
            .eq('job_status', 'completed')
            .eq('is_active', true)
            .eq('is_test', false)
            .not('date_completed', 'is', null),
        ),
        rows<PostSources['reviews'][number]>(
          'reviews',
          admin
            .from('customer_reviews')
            .select('id, review_body')
            .eq('organization_id', org)
            .eq('is_active', true)
            .eq('rating_value', 5)
            .order('date_published', { ascending: false }),
        ),
        rows<PostSources['services'][number]>(
          'services',
          admin
            .from('services')
            .select('id, name, description, min_price')
            .eq('organization_id', org)
            .eq('is_active', true)
            .order('display_order'),
        ),
        rows<{ city_name: string }>(
          'service areas',
          admin.from('service_areas').select('city_name').eq('organization_id', org).eq('is_active', true).order('priority'),
        ),
        // Most coupons are private referral codes. Only ones ticked "Promote"
        // or "Show on home page" were meant for the public.
        rows<PostSources['coupons'][number]>(
          'coupons',
          admin
            .from('coupons')
            .select('id, code, description, discount_type, discount_value, starts_at, ends_at, facebook_posted_at')
            .eq('organization_id', org)
            .eq('is_active', true)
            .or('promote.eq.true,show_on_home.eq.true')
            .order('ends_at', { ascending: true, nullsFirst: false }),
        ),
        rows<PostSources['products'][number]>(
          'store products',
          admin
            .from('shop_products')
            .select('id, name, short_description, price_cents, image_url')
            .eq('organization_id', org)
            .eq('is_active', true),
        ),
        rows<PostSources['sales'][number]>(
          'furniture sales',
          admin
            .from('news_items')
            .select('id, title, summary, source_url, store_name, sale_scope, ends_on, published_at')
            .eq('organization_id', org)
            .eq('status', 'published')
            .eq('topic', 'deals')
            .or(`ends_on.is.null,ends_on.gte.${businessDate(now)}`)
            .order('published_at', { ascending: false })
            .limit(50),
        ),
        rows<{ news_item_id: string }>(
          'sales already posted',
          admin
            .from('news_facebook_posts')
            .select('news_item_id')
            .eq('organization_id', org)
            .not('post_id', 'is', null)
            .order('posted_at', { ascending: false }),
        ),
        rows<{ is_enabled: boolean }>(
          'booking settings',
          admin.from('booking_settings').select('is_enabled').eq('organization_id', org).limit(1),
        ),
        rows<PostHistory>(
          'earlier posts',
          admin
            .from('facebook_posts')
            .select('source_key, topic, created_at')
            .eq('organization_id', org)
            .order('created_at', { ascending: false })
            .limit(1000),
        ),
        rows<{ message: string }>(
          'recent posts',
          admin
            .from('facebook_posts')
            .select('message')
            .eq('organization_id', org)
            .in('status', ['posted', 'draft'])
            .order('created_at', { ascending: false })
            .limit(5),
        ),
      ]);

    const posted = new Set(salesPosted.map((row) => row.news_item_id));
    const ideas = buildIdeas(
      {
        siteUrl: SITE_URL,
        hoursSaved: business.total_client_hours_saved === null ? null : Number(business.total_client_hours_saved),
        bookingOpen: booking[0]?.is_enabled === true,
        gallery,
        jobs,
        reviews,
        services,
        areas: areas.map((area) => area.city_name),
        coupons,
        products,
        sales: sales.filter((sale) => !posted.has(sale.id)),
      },
      now,
    );
    const idea = pickIdea(ideas, history, topic);
    if (!idea) return json({ error: 'There is nothing to post about on that topic yet. Try another one.' }, 404);

    const apiKey =
      Deno.env.get('Claude_Facebook_Posts') ??
      Deno.env.get('Claude_Coupon_Promo') ??
      Deno.env.get('Claude_Gallery_Image_Creation');
    const written = await writePost(idea, recent.map((row) => row.message), apiKey, now);
    if (written.error) console.error(`draft-facebook-post ${idea.key}: ${written.error}`);

    const { data: draft, error: saveErr } = await admin.rpc('replace_facebook_draft', {
      p_organization_id: org,
      p_draft: {
        topic: idea.topic,
        source_key: idea.key,
        label: idea.label,
        message: written.message,
        image_url: idea.imageUrl ?? null,
        image_alt: idea.imageAlt ?? null,
        link_url: idea.linkUrl ?? null,
        drafted_by_claude: written.byClaude,
        expires_at: idea.expiresAt ?? null,
      },
    });
    if (saveErr) throw new Error(`Wrote a post but could not save it: ${saveErr.message}`);

    return json({ draft });
  } catch (error) {
    console.error('draft-facebook-post error:', error);
    return json({ error: error instanceof Error ? error.message : 'Unknown error' }, 500);
  }
});
