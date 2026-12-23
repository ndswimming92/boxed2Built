/*
  # Clear the delivery network's copies of customer photos

  Storage is served through a delivery network that keeps a copy of each file
  for as long as it can. Making the bucket private did not remove the copies
  already kept for the old permanent links, so some of those still opened.

  Supabase also documents that a copy made for an expiring link can outlive the
  link. That did not happen when tried, but clearing every 15 minutes covers it.

  The photos themselves are not touched. The next visit through a valid link
  simply loads the photo again.

  Only furniture-photos is cleared. Gallery photos are public and keep theirs.

  Uses the Vault secret `service_role_key`, like the other scheduled jobs.

  Verify after a run:

      select status_code, content from net._http_response order by created desc limit 5;
      -- expect 200 and {"message":"success"}

  Rollback: select cron.unschedule('clear-customer-photo-copies');
*/

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'clear-customer-photo-copies') THEN
    PERFORM cron.unschedule('clear-customer-photo-copies');
  END IF;
END $$;

SELECT cron.schedule(
  'clear-customer-photo-copies',
  '*/15 * * * *',
  $cron$
  SELECT net.http_delete(
    url := 'https://nlqzjzxkqteihffptkah.supabase.co/storage/v1/cdn/furniture-photos',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (
        SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key' LIMIT 1
      )
    )
  ) AS request_id;
  $cron$
);
