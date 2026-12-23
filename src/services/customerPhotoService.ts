import { supabase } from '../lib/supabase';

/**
 * Photos customers send with a quote or booking request. They are often taken
 * inside someone's home, so the storage is private: there is no permanent web
 * address for one, only links that expire.
 *
 * Gallery photos are separate (the gallery-images bucket) and stay public.
 */
const BUCKET = 'furniture-photos';
const LINK_SECONDS = 60 * 60;

/** What the lookup page holds after a customer finds their own request. */
export interface RequestPhotoLookup {
  requestId: string;
  email: string;
  confirmationCode: string;
}

/** For signed-in admins. The storage rules refuse everyone else. */
export async function getAdminPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
  if (error || !data?.signedUrl) throw new Error(error?.message ?? 'No link came back');
  return data.signedUrl;
}

/** For a customer who is not signed in, on the request lookup page. */
export async function getRequestPhotoUrl(lookup: RequestPhotoLookup): Promise<string> {
  const { data, error } = await supabase.functions.invoke('get-request-photo', { body: lookup });
  if (error || typeof data?.url !== 'string') throw new Error(error?.message ?? 'No link came back');
  return data.url;
}
