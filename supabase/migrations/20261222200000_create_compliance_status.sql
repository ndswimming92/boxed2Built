/*
  # Compliance status page (Admin > Compliance)

  1. New table: compliance_item_status
    - What the owner recorded for each checklist item: status, note, and when
      it was last confirmed. The items themselves (wording, how often to
      re-check) live in src/utils/compliance.ts. An item with no row here has
      not been started.
    - Owners only. No delete policy: an item is set back, not erased. Changes
      are also written to admin_audit_logs by the page.

  2. New function: get_compliance_facts(p_organization_id)
    - The live checks. Returns counts and yes/no answers only, never customer
      or account details, because it reads auth and storage tables the API does
      not otherwise expose.
    - SECURITY DEFINER for that reason, so it checks for the owner role itself.
*/

CREATE TABLE IF NOT EXISTS public.compliance_item_status (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  item_key text NOT NULL CHECK (item_key ~ '^[a-z0-9-]{1,60}$'),
  status text NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'in_progress', 'done', 'not_applicable')),
  note text CHECK (char_length(note) <= 2000),
  confirmed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid DEFAULT auth.uid(),
  UNIQUE (organization_id, item_key)
);

ALTER TABLE public.compliance_item_status ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.compliance_item_status FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.compliance_item_status TO authenticated;

CREATE POLICY "Owners can read compliance items"
  ON public.compliance_item_status FOR SELECT TO authenticated
  USING (public.has_org_permission(organization_id, 'owner'));

CREATE POLICY "Owners can add compliance items"
  ON public.compliance_item_status FOR INSERT TO authenticated
  WITH CHECK (public.has_org_permission(organization_id, 'owner'));

CREATE POLICY "Owners can update compliance items"
  ON public.compliance_item_status FOR UPDATE TO authenticated
  USING (public.has_org_permission(organization_id, 'owner'))
  WITH CHECK (public.has_org_permission(organization_id, 'owner'));

-- Who changed it and when come from the server, not the browser.
CREATE OR REPLACE FUNCTION public.stamp_compliance_item_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.stamp_compliance_item_status() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS stamp_compliance_item_status ON public.compliance_item_status;
CREATE TRIGGER stamp_compliance_item_status
  BEFORE INSERT OR UPDATE ON public.compliance_item_status
  FOR EACH ROW EXECUTE FUNCTION public.stamp_compliance_item_status();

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
      'photos', (
        SELECT count(*) FROM storage.objects o
        WHERE o.bucket_id = 'furniture-photos' AND o.created_at < v_cutoff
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
