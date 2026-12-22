/*
  # Require organization access on the account link review queue

  1. Problem
    - The only policy on customer_identity_review_queue passes when
      organization_id IS NULL. Any signed-in user, portal customers included,
      could read, change or delete a queued row that has no organization, and
      those rows hold a customer email address.
    - No such rows exist today. The column is nullable, so one could appear.

  2. Solution
    - Always require can_manage_org_settings(organization_id). That is false
      for a null organization unless the caller is a platform admin, so
      platform admins can still work through rows with no organization.
    - The functions that queue rows are SECURITY DEFINER and are unaffected.
*/

DROP POLICY IF EXISTS "Org admins can manage customer identity review queue"
  ON public.customer_identity_review_queue;

CREATE POLICY "Org admins can manage customer identity review queue"
  ON public.customer_identity_review_queue FOR ALL
  TO authenticated
  USING (public.can_manage_org_settings(organization_id))
  WITH CHECK (public.can_manage_org_settings(organization_id));
