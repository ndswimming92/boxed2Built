/*
  # Google Business Profile photos and reviews

  gallery_items: whether a photo was added to the Google profile, and the last
  refusal if not. Written by publish-google-photo.

  customer_reviews: which Google review a row is a copy of. Written by
  sync-google-reviews, which runs every hour. A review that disappears from
  Google is hidden at once and deleted 30 days later, the longest Google's API
  policy allows a copy to be kept.
*/

alter table public.gallery_items
  add column if not exists google_media_name text,
  add column if not exists google_posted_at timestamptz,
  add column if not exists google_post_error text;

alter table public.customer_reviews
  add column if not exists google_review_id text,
  add column if not exists google_synced_at timestamptz,
  add column if not exists google_removed_at timestamptz;

-- Not partial: the sync upserts on this column. Nulls never clash.
create unique index if not exists customer_reviews_google_review_id_key
  on public.customer_reviews (google_review_id);

do $$
begin
  if exists (select 1 from cron.job where jobname = 'sync-google-reviews') then
    perform cron.unschedule('sync-google-reviews');
  end if;
end $$;

select cron.schedule(
  'sync-google-reviews',
  '20 * * * *',
  $cron$
  select net.http_post(
    url := 'https://nlqzjzxkqteihffptkah.supabase.co/functions/v1/sync-google-reviews',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key' limit 1
      )
    ),
    body := jsonb_build_object('trigger', 'cron')
  );
  $cron$
);
