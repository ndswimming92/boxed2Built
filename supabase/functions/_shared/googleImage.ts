import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.1';
import { googlePhotoSize } from './googleBusiness.ts';
import { readImageInfo, renderInstagramJpeg } from './instagramImage.ts';

const BUCKET = 'gallery-images';

/** Photos here are WebP, which Google does not take. Stores a JPEG copy and returns its public address. */
export async function googleJpeg(
  admin: SupabaseClient,
  src: string,
  name: string,
): Promise<{ url: string } | { error: string }> {
  const source = await fetch(src);
  if (!source.ok) return { error: `Could not read the photo (HTTP ${source.status}).` };
  const bytes = new Uint8Array(await source.arrayBuffer());
  const info = readImageInfo(bytes);
  if (!info) return { error: 'Could not read the photo.' };
  const size = googlePhotoSize(info.width, info.height);
  if (!size) return { error: 'This photo is too small for Google, which needs at least 250 pixels on each side.' };
  const jpeg = await renderInstagramJpeg(bytes, {
    compliant: false,
    reasons: [],
    canvasWidth: size.width,
    canvasHeight: size.height,
    photoWidth: size.width,
    photoHeight: size.height,
    padded: false,
  });
  const path = `google-ready/${name}.jpg`;
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: '60', upsert: true });
  if (error) return { error: `Could not prepare the photo for Google: ${error.message}` };
  return { url: admin.storage.from(BUCKET).getPublicUrl(path).data.publicUrl };
}
