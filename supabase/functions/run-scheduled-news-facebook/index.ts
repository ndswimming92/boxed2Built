import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { authorizeAdminOrService } from '../_shared/authorize.ts';

/**
 * Posts one published Deals & News item to the Facebook Page at each of the
 * day's posting slots (Central time). A pg_cron job calls this every 15
 * minutes; outside a slot window it does nothing.
 *
 * Order: local store sales first, then online sales, then news. Items that
 * already have a Facebook post (including ones posted early from Admin > News)
 * are never posted again, and a sale whose end date has passed is skipped.
 * The actual post goes through publish-news-to-facebook so the record-keeping
 * and safety checks stay in one place.
 */

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const TIME_ZONE = 'America/Chicago';
/** Posting slots, Central time, as minutes after midnight. */
const SLOTS = [11 * 60 + 30, 13 * 60, 19 * 60 + 30];
/** How long after a slot starts a run still counts as that slot. */
const SLOT_WINDOW_MINUTES = 14;
/**
 * Only items the daily check found this recently are queued, so a batch of
 * older items approved by hand later is not flooded onto the Page.
 */
const QUEUE_DAYS = 2;
/** A failed item is not retried until this long after the failure. */
const RETRY_AFTER_HOURS = 6;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function chicagoNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function rank(item: { topic: string; sale_scope: string | null }) {
  if (item.topic === 'deals' && item.sale_scope === 'local') return 0;
  if (item.topic === 'deals') return 1;
  return 2;
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const auth = await authorizeAdminOrService(req);
    if (!auth.ok) return json({ error: auth.error ?? 'Unauthorized' }, auth.status ?? 401);

    const body = await req.json().catch(() => ({}));
    const force = body?.force === true && auth.user != null; // admin test run

    const now = chicagoNow();
    const slot = SLOTS.find((s) => now.minutes >= s && now.minutes < s + SLOT_WINDOW_MINUTES);
    if (slot === undefined && !force) return json({ skipped: 'outside posting slot' });

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // One post per slot: if anything went out in the last hour (an earlier
    // run of this slot, or a manual post), wait for the next slot.
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: recent } = await admin
      .from('news_facebook_posts')
      .select('news_item_id', { count: 'exact', head: true })
      .gte('posted_at', hourAgo);
    if ((recent ?? 0) > 0 && !force) return json({ skipped: 'posted within the last hour' });

    const since = new Date(Date.now() - QUEUE_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data: items, error: itemsErr } = await admin
      .from('news_items')
      .select('id, title, topic, sale_scope, ends_on, created_at')
      .eq('status', 'published')
      .gte('created_at', since)
      .or(`ends_on.is.null,ends_on.gte.${now.date}`)
      .order('created_at', { ascending: true })
      .limit(100);
    if (itemsErr) throw itemsErr;
    if (!items?.length) return json({ skipped: 'nothing queued' });

    const { data: posts, error: postsErr } = await admin
      .from('news_facebook_posts')
      .select('news_item_id, post_id, last_error, updated_at')
      .in('news_item_id', items.map((i) => i.id));
    if (postsErr) throw postsErr;

    const retryCutoff = Date.now() - RETRY_AFTER_HOURS * 60 * 60 * 1000;
    const blocked = new Set(
      (posts ?? [])
        .filter((p) => p.post_id || (p.last_error && new Date(p.updated_at).getTime() > retryCutoff))
        .map((p) => p.news_item_id),
    );

    const queue = items
      .filter((i) => !blocked.has(i.id))
      .sort((a, b) => rank(a) - rank(b));
    const next = queue[0];
    if (!next) return json({ skipped: 'everything queued is already posted' });

    const res = await fetch(`${SUPABASE_URL}/functions/v1/publish-news-to-facebook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({ news_item_id: next.id }),
    });
    const result = await res.json().catch(() => ({}));

    return json({
      slot: slot ?? 'forced',
      posted: next.title,
      result,
      still_queued: queue.length - 1,
    });
  } catch (error) {
    console.error('run-scheduled-news-facebook error:', error);
    return json({ error: error instanceof Error ? error.message : 'Unknown error' }, 500);
  }
});
