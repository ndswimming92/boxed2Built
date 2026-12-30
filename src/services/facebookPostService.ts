import { supabase } from '../lib/supabase';
import type { FacebookPost, FacebookPostTopic } from '../types/facebookPost';
import { logAction } from './auditLogService';

const HISTORY_SIZE = 10;

/** The waiting draft, and the latest posts that went out. */
export async function getFacebookPosts(
  organizationId: string,
): Promise<{ draft: FacebookPost | null; history: FacebookPost[] }> {
  const table = () => supabase.from('facebook_posts').select('*').eq('organization_id', organizationId);
  const [draft, history] = await Promise.all([
    table().eq('status', 'draft').maybeSingle(),
    table().in('status', ['posted', 'posting']).order('updated_at', { ascending: false }).limit(HISTORY_SIZE),
  ]);
  const error = draft.error ?? history.error;
  if (error) {
    console.error('Error fetching Facebook posts:', error);
    throw new Error(`Failed to load your Facebook posts: ${error.message}`);
  }
  return { draft: draft.data as FacebookPost | null, history: (history.data ?? []) as FacebookPost[] };
}

async function callFunction<T>(name: string, body: unknown, failure: string): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error('Not authenticated');

  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(result?.error || failure);
  return result as T;
}

/** Writes a new post and makes it the waiting draft. Null lets it pick the topic. */
export async function draftFacebookPost(topic: FacebookPostTopic | null): Promise<FacebookPost> {
  const { draft } = await callFunction<{ draft: FacebookPost }>(
    'draft-facebook-post',
    { topic },
    'Failed to write a post',
  );
  return draft;
}

export async function publishFacebookPost(post: FacebookPost, message: string): Promise<string | null> {
  const { post_id } = await callFunction<{ post_id: string | null }>(
    'publish-facebook-post',
    { id: post.id, message },
    'Failed to post to Facebook',
  );
  await logAction({
    actionType: 'UPDATE',
    tableName: 'facebook_posts',
    recordId: post.id,
    recordIdentifier: post.label,
    newValues: { status: 'posted', facebook_post_id: post_id },
    organizationId: post.organization_id,
  });
  return post_id ?? null;
}

/** Puts a post that is already on Facebook on the Google profile too. */
export async function publishGooglePost(post: FacebookPost): Promise<string | null> {
  const { url } = await callFunction<{ url: string | null }>(
    'publish-google-post',
    { id: post.id },
    'Failed to post to Google',
  );
  await logAction({
    actionType: 'UPDATE',
    tableName: 'facebook_posts',
    recordId: post.id,
    recordIdentifier: post.label,
    newValues: { posted_to_google: true },
    organizationId: post.organization_id,
  });
  return url;
}
