/*
  # Remove Print Model Studio

  The Model Studio admin page is gone, so this drops what
  `20260824120000_create_print_model_studio.sql` created: both tables (with
  their indexes, policies and trigger), the trigger function, and the four
  storage policies for the `print-models` bucket.

  The bucket itself is not dropped here. Supabase blocks SQL deletes on
  storage tables because they would leave the real files behind, so the bucket
  is deleted from the dashboard (Storage -> print-models -> Delete bucket).
*/

-- The two tables reference each other, so break the loop first.
ALTER TABLE IF EXISTS public.print_models
  DROP CONSTRAINT IF EXISTS print_models_current_version_fkey;

DROP TABLE IF EXISTS public.print_model_versions;
DROP TABLE IF EXISTS public.print_models;

DROP FUNCTION IF EXISTS public.update_print_model_updated_at();

DROP POLICY IF EXISTS "Admins can read print model files" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload print model files" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update print model files" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete print model files" ON storage.objects;
