/*
  # Facebook Posts (Admin > Facebook Posts)

  One row per suggested post. `draft` is the one waiting on the page, `posted`
  is the history, and `skipped` is an idea the owner passed on. The posted and
  skipped rows are what stop the same photo or review coming up again too soon.
  `posting` only lasts while Facebook is being called; a row left in it means the
  run was cut off and the Page should be checked before posting again.

  Written only by the draft-facebook-post and publish-facebook-post edge
  functions (service role). Admin-only: last_error can hold raw Facebook messages.
*/

create table if not exists public.facebook_posts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  topic text not null check (topic in ('work', 'proof', 'offers', 'tips')),
  source_key text not null,
  label text not null,
  message text not null,
  image_url text,
  image_alt text,
  link_url text,
  drafted_by_claude boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'posting', 'posted', 'skipped')),
  expires_at timestamptz,
  facebook_post_id text,
  posted_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.facebook_posts is
  'Suggested and published Facebook Page posts, shown under Admin > Facebook Posts. Written only by edge functions. Owners and admins only.';

-- Two tabs opening the page at once must not leave two drafts waiting.
create unique index if not exists facebook_posts_one_draft_per_org
  on public.facebook_posts (organization_id) where status = 'draft';
create index if not exists facebook_posts_org_created
  on public.facebook_posts (organization_id, created_at desc);

alter table public.facebook_posts enable row level security;

revoke all on public.facebook_posts from anon, authenticated;
grant select on public.facebook_posts to authenticated;
grant all on public.facebook_posts to service_role;

drop policy if exists "Org admins can select facebook posts" on public.facebook_posts;
create policy "Org admins can select facebook posts"
  on public.facebook_posts for select to authenticated
  using (public.can_manage_org_settings(organization_id));

-- Swaps the waiting draft for a new one in a single step, so a failure can
-- never leave the page with no draft or trip the one-draft index.
create or replace function public.replace_facebook_draft(p_organization_id uuid, p_draft jsonb)
returns public.facebook_posts
language plpgsql
security invoker
set search_path to ''
as $$
declare
  v_row public.facebook_posts;
begin
  perform pg_advisory_xact_lock(hashtext('facebook_draft:' || p_organization_id::text));

  update public.facebook_posts
     set status = 'skipped', updated_at = now()
   where organization_id = p_organization_id and status = 'draft';

  insert into public.facebook_posts
    (organization_id, topic, source_key, label, message, image_url, image_alt, link_url, drafted_by_claude, expires_at)
  values
    (p_organization_id, p_draft->>'topic', p_draft->>'source_key', p_draft->>'label', p_draft->>'message',
     p_draft->>'image_url', p_draft->>'image_alt', p_draft->>'link_url',
     coalesce((p_draft->>'drafted_by_claude')::boolean, false), (p_draft->>'expires_at')::timestamptz)
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.replace_facebook_draft(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_facebook_draft(uuid, jsonb) to service_role;
