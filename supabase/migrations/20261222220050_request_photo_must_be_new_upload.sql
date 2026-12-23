/*
  A request can only carry a photo that was just uploaded.

  The quote form uploads the photo and saves the request in the same moment.
  get-request-photo gives out links based on the path saved on the request, so
  that path has to be one the sender uploaded, not one typed in from elsewhere.

  A path that does not qualify is left off. The request itself is always kept,
  because losing a customer's request would be worse than losing the photo.

  created_at on the photo is set by storage, so the sender cannot choose it.
*/
CREATE OR REPLACE FUNCTION public.check_request_photo_is_new()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Rows written by the server or by hand are trusted.
  IF COALESCE(auth.role(), '') NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.furniture_image_path IS NOT DISTINCT FROM OLD.furniture_image_path THEN
    RETURN NEW;
  END IF;

  IF NEW.furniture_image_path IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM storage.objects o
    WHERE o.bucket_id = 'furniture-photos'
      AND o.name = NEW.furniture_image_path
      AND o.created_at > now() - interval '15 minutes'
  ) THEN
    NEW.furniture_image_path := NULL;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.check_request_photo_is_new() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS check_request_photo_is_new ON public.saved_requests;
CREATE TRIGGER check_request_photo_is_new
  BEFORE INSERT OR UPDATE OF furniture_image_path ON public.saved_requests
  FOR EACH ROW EXECUTE FUNCTION public.check_request_photo_is_new();
