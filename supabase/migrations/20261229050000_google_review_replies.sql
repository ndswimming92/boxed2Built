/*
  # Replies to Google reviews

  The owner's reply as it stands on Google. Written by reply-google-review when
  one is sent, and kept in step by sync-google-reviews.
*/

alter table public.customer_reviews
  add column if not exists google_reply text,
  add column if not exists google_replied_at timestamptz;
