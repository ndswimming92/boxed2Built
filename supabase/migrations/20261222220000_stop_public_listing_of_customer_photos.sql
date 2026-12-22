/*
  # Customer photos, step 1 of 2: only admins can list or read them through the API

  1. Changes
    - Replace the public SELECT policy on the furniture-photos bucket with one
      for admins. Admins need it to create expiring links.
    - Uploads are unaffected: the quote and booking forms only need INSERT.

  2. Order
    - Safe before or after the website change. Step 2
      (20261222220100_make_customer_photos_private.sql) is not: apply it only
      once the website and edge functions that use expiring links are live.
*/

DROP POLICY IF EXISTS "Public can read furniture photos by direct URL" ON storage.objects;
DROP POLICY IF EXISTS "Admins can read furniture photos" ON storage.objects;

CREATE POLICY "Admins can read furniture photos"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'furniture-photos' AND public.is_platform_admin());
