import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { authorizeAdminOrService } from '../_shared/authorize.ts';
import { daysAgo, getGoogleAccessToken, googleErrorMessage, googleGet, isoDate } from '../_shared/youtube.ts';
import {
  HEADING_SCHEMA,
  HEADING_SYSTEM_PROMPT,
  SEARCH_CONSOLE_SCOPE,
  cleanDrafts,
  headingRequest,
  isPagePath,
  pageRegex,
  pickProperty,
  toSearchRows,
  type SearchRow,
} from '../_shared/searchConsole.ts';

/*
 * Admin > Page Headings: the Google searches that showed a page, and, when asked
 * with `suggest: true`, headings Claude drafts from them. Saves nothing.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, X-Client-Info, Apikey, X-Correlation-Id, X-Session-Correlation-Id',
};

const API = 'https://www.googleapis.com/webmasters/v3/sites';
const DAYS = 90;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function searches(property: string, accessToken: string, limit: number, path?: string): Promise<SearchRow[]> {
  const res = await fetch(`${API}/${encodeURIComponent(property)}/searchAnalytics/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startDate: isoDate(daysAgo(DAYS)),
      endDate: isoDate(daysAgo(1)),
      dimensions: ['query'],
      rowLimit: 1000,
      ...(path && {
        dimensionFilterGroups: [
          { filters: [{ dimension: 'page', operator: 'includingRegex', expression: pageRegex(path) }] },
        ],
      }),
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(googleErrorMessage(body, `Search Console returned ${res.status}`));
  return toSearchRows(body.rows, limit);
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v) => typeof v === 'string').slice(0, 60).map((v) => v.slice(0, 200)) : [];

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const auth = await authorizeAdminOrService(req);
    if (!auth.ok) return json({ error: auth.error ?? 'Unauthorized' }, auth.status ?? 401);

    const body = await req.json().catch(() => ({}));
    const path = body?.page_path;
    if (!isPagePath(path)) return json({ error: 'page_path is not a page on the website' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: connection, error: connectionError } = await admin
      .from('integration_connections')
      .select('scopes')
      .eq('provider', 'google_business')
      .eq('status', 'connected')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (connectionError) throw new Error(connectionError.message);
    if (!connection?.scopes?.includes(SEARCH_CONSOLE_SCOPE)) return json({ connected: false });

    const google = await getGoogleAccessToken('google_business', 'Google');
    if (!google.ok) return json({ error: google.error }, google.status);

    const sites = await googleGet(API, google.accessToken);
    if (!sites.ok) return json({ error: googleErrorMessage(sites.body, `Search Console returned ${sites.status}`) }, 502);
    const property = pickProperty(sites.body.siteEntry ?? []);
    if (!property) {
      return json({ error: 'The connected Google account has no access to boxed2built.com in Search Console.' }, 404);
    }

    if (body.suggest !== true) {
      return json({ connected: true, days: DAYS, searches: await searches(property, google.accessToken, 15, path) });
    }

    const [pageRows, siteRows] = await Promise.all([
      searches(property, google.accessToken, 40, path),
      searches(property, google.accessToken, 60),
    ]);
    if (siteRows.length === 0) return json({ headings: [] });

    const apiKey = Deno.env.get('Claude_Page_Headings') ?? Deno.env.get('Claude_Gallery_Image_Creation');
    if (!apiKey) return json({ error: 'Claude API key not configured' }, 500);

    const existing = strings(body.existing);
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-opus-5-6',
        max_tokens: 16000,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: HEADING_SCHEMA } },
        system: HEADING_SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: headingRequest({
              path,
              slot: String(body.slot ?? 'h1').slice(0, 60),
              current: String(body.current ?? '').slice(0, 200),
              existing,
              otherH1s: strings(body.other_h1s),
              pageRows,
              siteRows,
            }),
          },
        ],
      }),
    });
    const reply = await res.json().catch(() => ({}));
    if (!res.ok) return json({ error: reply?.error?.message || `Claude returned ${res.status}` }, 502);
    if (reply.stop_reason !== 'end_turn') {
      console.error('page-heading-searches: unfinished draft', reply.stop_reason);
      return json({ error: 'Claude could not finish the suggestions. Try again.' }, 502);
    }
    const text = (reply.content ?? [])
      .filter((block: { type?: string }) => block?.type === 'text')
      .map((block: { text?: string }) => block.text ?? '')
      .join('');
    return json({ headings: cleanDrafts(JSON.parse(text).headings, existing) });
  } catch (error) {
    console.error('page-heading-searches error:', error);
    return json({ error: error instanceof Error ? error.message : 'Unknown error' }, 500);
  }
});
