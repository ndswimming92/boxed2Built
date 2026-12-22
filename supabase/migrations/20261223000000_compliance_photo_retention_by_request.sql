/*
  # Compliance page: count old photos from the end of their request

  get_compliance_facts counted a customer photo as past retention one year
  after it was uploaded. Section 8 of the privacy policy allows keeping it for
  the service request and up to one year after that, so photos that may still
  be kept could be reported. Only the 'photos' count changes. The function is
  repeated in full because Postgres cannot replace part of one.
*/

CREATE OR REPLACE FUNCTION public.get_compliance_facts(p_organization_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cutoff timestamptz := now() - interval '1 year';
BEGIN
  IF p_organization_id IS NULL
     OR NOT public.has_org_permission(p_organization_id, 'owner') THEN
    RAISE EXCEPTION 'Only the business owner can see compliance checks'
      USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'checked_at', now(),

    'tables_total', (
      SELECT count(*) FROM pg_catalog.pg_class c
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
    ),
    'tables_without_rls', (
      SELECT count(*) FROM pg_catalog.pg_class c
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
        AND NOT c.relrowsecurity
    ),

    -- Either one makes customer photos readable by strangers: a public bucket
    -- serves any file by URL, and a public SELECT policy lets anyone list them.
    'photos_public', COALESCE(
      (SELECT b.public FROM storage.buckets b WHERE b.id = 'furniture-photos'), false),
    'photos_listable', EXISTS (
      SELECT 1 FROM pg_catalog.pg_policies p
      WHERE p.schemaname = 'storage' AND p.tablename = 'objects'
        AND p.cmd IN ('SELECT', 'ALL')
        AND p.roles && ARRAY['public', 'anon']::name[]
        AND p.qual LIKE '%furniture-photos%'
    ),
    'photos_total', (
      SELECT count(*) FROM storage.objects o WHERE o.bucket_id = 'furniture-photos'
    ),
    'documents_public', COALESCE(
      (SELECT b.public FROM storage.buckets b WHERE b.id = 'portal-document-vault'), false),

    -- Older than the one year promised in section 8 of the privacy policy.
    'past_retention', jsonb_build_object(
      'inquiries', (
        SELECT count(*) FROM public.form_inquiries i
        WHERE i.organization_id = p_organization_id AND i.submission_date < v_cutoff
      ),
      'customers', (
        SELECT count(*) FROM public.clients c
        WHERE c.organization_id = p_organization_id
          AND COALESCE(GREATEST(c.last_job_date, c.last_contact_date), c.created_at) < v_cutoff
      ),
      'jobs', (
        SELECT count(*) FROM public.jobs j
        WHERE j.organization_id = p_organization_id
          AND COALESCE(
            j.date_completed::timestamptz,
            CASE WHEN j.job_status IN ('lost', 'cancelled') THEN j.status_changed_at END
          ) < v_cutoff
      ),
      'invoices', (
        SELECT count(*) FROM public.invoices v
        WHERE v.organization_id = p_organization_id AND v.invoice_date < v_cutoff::date
      ),
      -- The policy counts a photo's year from the end of its request, not from
      -- the upload. Keep it while any request that uses it is open or ended
      -- within the year. The end is the job's end when there is a job (an
      -- unfinished job is open), otherwise the date the request was sent, or
      -- the booking's date or the day it was declined or cancelled. A photo no
      -- request uses counts from its upload.
      'photos', (
        SELECT count(*) FROM storage.objects o
        WHERE o.bucket_id = 'furniture-photos' AND o.created_at < v_cutoff
          AND NOT EXISTS (
            SELECT 1
            FROM (
              SELECT i.furniture_image_path AS path, i.submission_date AS ended_at, i.converted_job_id AS job_id
              FROM public.form_inquiries i
              UNION ALL
              SELECT s.furniture_image_path, s.submission_date, si.converted_job_id
              FROM public.saved_requests s
              LEFT JOIN public.form_inquiries si ON si.id = s.inquiry_id
              UNION ALL
              SELECT p.path,
                COALESCE(b.declined_at, b.cancelled_at, b.booking_date::timestamptz),
                COALESCE(b.job_id, (
                  SELECT bj.id FROM public.jobs bj WHERE bj.booking_id = b.id
                  ORDER BY bj.created_at DESC LIMIT 1
                ))
              FROM public.bookings b
              CROSS JOIN LATERAL unnest(b.photo_paths) AS p(path)
            ) r
            LEFT JOIN public.jobs j ON j.id = r.job_id
            WHERE r.path = o.name
              AND CASE
                WHEN j.id IS NULL THEN r.ended_at
                ELSE COALESCE(
                  j.date_completed::timestamptz,
                  CASE WHEN j.job_status IN ('completed', 'lost', 'cancelled') THEN j.status_changed_at END,
                  'infinity'::timestamptz
                )
              END >= v_cutoff
          )
      )
    ),

    'admins', (
      SELECT jsonb_build_object(
        'total', count(*),
        'password_only', count(*) FILTER (
          WHERE COALESCE(u.encrypted_password, '') <> ''
            AND NOT EXISTS (
              SELECT 1 FROM auth.mfa_factors f
              WHERE f.user_id = u.id AND f.status = 'verified'
            )
        ),
        'with_passkey', count(*) FILTER (
          WHERE EXISTS (SELECT 1 FROM auth.webauthn_credentials w WHERE w.user_id = u.id)
        )
      )
      FROM auth.users u
      WHERE COALESCE((u.raw_app_meta_data ->> 'is_platform_admin')::boolean, false)
         OR EXISTS (
           SELECT 1 FROM public.organization_members m
           WHERE m.user_id = u.id AND m.organization_id = p_organization_id AND m.is_active
         )
    ),

    'privacy_requests', (
      SELECT jsonb_build_object(
        'open', count(*),
        'late', count(*) FILTER (WHERE r.requested_at < now() - interval '30 days')
      )
      FROM public.customer_privacy_requests r
      WHERE r.organization_id = p_organization_id
        AND r.status IN ('pending', 'scheduled', 'processing', 'failed')
    ),

    'last_audit_entry_at', (
      SELECT max(a.created_at) FROM public.admin_audit_logs a
      WHERE a.organization_id = p_organization_id AND a.user_id IS NOT NULL
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_compliance_facts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_compliance_facts(uuid) TO authenticated;
