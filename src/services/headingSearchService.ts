import { supabase } from '../lib/supabase';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/page-heading-searches`;

export interface HeadingSearch {
  query: string;
  clicks: number;
  impressions: number;
  position: number;
}

export type HeadingSearches = { connected: false } | { connected: true; days: number; searches: HeadingSearch[] };

export interface HeadingDraft {
  heading: string;
  reason: string;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Sign in again to see your Google searches.');
  const res = await fetch(FN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
    body: JSON.stringify(body),
  });
  const reply = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(reply?.error || 'Could not reach Google Search Console.');
  return reply as T;
}

/** Google searches that showed one page. */
export function getHeadingSearches(path: string): Promise<HeadingSearches> {
  return call({ page_path: path });
}

/** Headings drafted by Claude from those searches. Nothing is saved. */
export async function draftHeadings(input: {
  path: string;
  slot: string;
  current: string;
  existing: string[];
  otherH1s: string[];
}): Promise<HeadingDraft[]> {
  const reply = await call<{ headings?: HeadingDraft[] }>({
    suggest: true,
    page_path: input.path,
    slot: input.slot,
    current: input.current,
    existing: input.existing,
    other_h1s: input.otherH1s,
  });
  return reply.headings ?? [];
}
