/*
  # Posts on the Google Business Profile

  Whether a post from Admin > Facebook Posts also went on Google. Written only
  by publish-google-post (service role).
*/

alter table public.facebook_posts
  add column if not exists google_post_name text,
  add column if not exists google_post_url text,
  add column if not exists google_posted_at timestamptz,
  add column if not exists google_post_error text;
