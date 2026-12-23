/*
  # Customer photos, step 2 of 2: make the storage private

  Permanent public links to customer photos stop working. Photos open only
  through expiring links from now on.

  Apply ONLY after the website and the get-request-photo and send-form-email
  edge functions are live. Before that, the old pages would show broken photos.
*/

UPDATE storage.buckets SET public = false WHERE id = 'furniture-photos';
