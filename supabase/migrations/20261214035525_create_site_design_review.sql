/*
  # Site Design Review: a weekly score of how the public website looks

  Applied to production through the Supabase connection under this version
  stamp. It is not idempotent, so do not re-run it by hand.

  1. New tables
    - `site_reviews` — one row per weekly review: an overall score out of 100,
      separate phone and desktop scores, a score and reason for each part of
      the rubric, and a short summary of what is working and what is not.
    - `site_review_pages` — the score for each public page on phone and on
      desktop for one review, with notes on why.
    - `site_review_suggestions` — changes the review suggests, each with why,
      what to change and the points it should add. A suggestion is kept across
      weeks under a stable `key`, so the same idea is never added twice.
    All three are written by the weekly "Boxed2Built site design review"
    scheduled task and shown under Admin > Site Design Review.

  2. Making a change
    - The owner approves a suggestion on the page (status `approved`) and can
      add a note on how they want it done (`owner_note`).
    - The next weekly run makes the change on a branch of the website repo and
      opens a pull request, then sets `pr_open` and `pr_url`. When the pull
      request is merged the run sets `done`; when it is closed without merging
      the suggestion goes back to `suggested`.
    - The browser may only move a suggestion between `suggested`, `approved`
      and `dismissed`. `pr_open` and `done` are set by the weekly run only.

  3. Security
    - RLS on. Owners and admins only (`can_manage_org_settings`). `anon` has no
      access. `authenticated` gets SELECT on all three tables plus UPDATE on
      `status` and `owner_note` of a suggestion, nothing else.
    - Who changed a status, and when, is set by trigger from the session.
*/

create table public.site_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  reviewed_on date not null default ((now() at time zone 'America/Chicago')::date),
  overall_score integer not null check (overall_score between 0 and 100),
  mobile_score integer not null check (mobile_score between 0 and 100),
  desktop_score integer not null check (desktop_score between 0 and 100),
  headline text not null check (char_length(headline) between 1 and 300),
  summary text not null check (char_length(summary) between 1 and 2000),
  strengths text check (strengths is null or char_length(strengths) between 1 and 1500),
  weaknesses text check (weaknesses is null or char_length(weaknesses) between 1 and 1500),
  score_change_note text check (score_change_note is null or char_length(score_change_note) between 1 and 1500),
  -- [{ "key": "layout", "label": "Layout & spacing", "weight": 15, "score": 7, "reason": "..." }]
  criteria jsonb not null default '[]'::jsonb
    check (jsonb_typeof(criteria) = 'array' and jsonb_array_length(criteria) <= 12),
  pages_reviewed integer not null default 0 check (pages_reviewed >= 0),
  source text not null default 'live' check (source in ('live', 'local_build')),
  source_note text check (source_note is null or char_length(source_note) between 1 and 1000),
  commit_sha text check (commit_sha is null or commit_sha ~ '^[0-9a-f]{7,40}$'),
  created_at timestamptz not null default now()
);

comment on table public.site_reviews is
  'Weekly visual design review of the public website, shown under Admin > Site Design Review. Written by the weekly scheduled task. Owners and admins only.';
comment on column public.site_reviews.source is
  'live = screenshots of boxed2built.com; local_build = screenshots of the site built from the repo, used when the live site could not be reached (sections that load data may be empty, which source_note says).';

create unique index site_reviews_org_day_key on public.site_reviews (organization_id, reviewed_on);

create table public.site_review_pages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  review_id uuid not null references public.site_reviews(id) on delete cascade,
  path text not null check (path ~ '^/' and char_length(path) <= 300),
  page_name text not null check (char_length(page_name) between 1 and 120),
  device text not null check (device in ('mobile', 'desktop')),
  score integer not null check (score between 0 and 100),
  notes text check (notes is null or char_length(notes) between 1 and 1500),
  created_at timestamptz not null default now()
);

create unique index site_review_pages_review_path_device_key
  on public.site_review_pages (review_id, path, device);
create index site_review_pages_org_idx on public.site_review_pages (organization_id, created_at desc);

create table public.site_review_suggestions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  first_review_id uuid references public.site_reviews(id) on delete set null,
  last_seen_review_id uuid references public.site_reviews(id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  page_path text check (page_path is null or (page_path ~ '^/' and char_length(page_path) <= 300)),
  device text not null default 'both' check (device in ('mobile', 'desktop', 'both')),
  area text not null check (area in (
    'first_impression', 'layout', 'typography', 'color', 'imagery',
    'call_to_action', 'consistency', 'mobile', 'accessibility', 'content'
  )),
  why text not null check (char_length(why) between 1 and 1500),
  change text not null check (char_length(change) between 1 and 2000),
  score_gain integer not null default 1 check (score_gain between 0 and 20),
  effort text not null default 'small' check (effort in ('small', 'medium', 'large')),
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  status text not null default 'suggested'
    check (status in ('suggested', 'approved', 'pr_open', 'done', 'dismissed')),
  status_changed_at timestamptz,
  status_changed_by uuid references auth.users(id) on delete set null,
  owner_note text check (owner_note is null or char_length(owner_note) <= 2000),
  pr_url text check (pr_url is null or pr_url ~ '^https://github\.com/'),
  run_note text check (run_note is null or char_length(run_note) between 1 and 1500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.site_review_suggestions is
  'Design changes suggested by the weekly site review. The owner approves or dismisses them under Admin > Site Design Review; the weekly run opens a pull request for each approved one.';
comment on column public.site_review_suggestions.status is
  'suggested = new; approved = owner wants it made (next weekly run opens a pull request); pr_open = pull request waiting to be merged; done = merged; dismissed = not wanted, never suggested again. The browser may only set suggested, approved or dismissed.';
comment on column public.site_review_suggestions.owner_note is
  'The owner''s own instructions for how to make the change. Read by the weekly run when it makes an approved change.';
comment on column public.site_review_suggestions.run_note is
  'What the weekly run did last with this suggestion, or why it could not make the change.';

create unique index site_review_suggestions_org_key on public.site_review_suggestions (organization_id, key);
create index site_review_suggestions_org_status_idx
  on public.site_review_suggestions (organization_id, status);

create function public.site_review_suggestions_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if old.status is distinct from new.status then
    -- A signed-in person (the browser) may only approve, dismiss or reset.
    if auth.uid() is not null and (
      new.status not in ('suggested', 'approved', 'dismissed')
      or old.status in ('pr_open', 'done')
    ) then
      raise exception 'This change is already in a pull request or done, so its status is set by the weekly review.';
    end if;
    new.status_changed_at := now();
    new.status_changed_by := auth.uid();
  end if;
  return new;
end;
$$;

revoke all on function public.site_review_suggestions_guard() from public, anon, authenticated;

create trigger site_review_suggestions_guard
  before update on public.site_review_suggestions
  for each row execute function public.site_review_suggestions_guard();

alter table public.site_reviews enable row level security;
alter table public.site_review_pages enable row level security;
alter table public.site_review_suggestions enable row level security;

revoke all on public.site_reviews from anon, authenticated;
revoke all on public.site_review_pages from anon, authenticated;
revoke all on public.site_review_suggestions from anon, authenticated;

grant select on public.site_reviews to authenticated;
grant select on public.site_review_pages to authenticated;
grant select on public.site_review_suggestions to authenticated;
grant update (status, owner_note) on public.site_review_suggestions to authenticated;

create policy "Org admins can read site reviews"
  on public.site_reviews for select to authenticated
  using (public.can_manage_org_settings(organization_id));

create policy "Org admins can read site review pages"
  on public.site_review_pages for select to authenticated
  using (public.can_manage_org_settings(organization_id));

create policy "Org admins can read site review suggestions"
  on public.site_review_suggestions for select to authenticated
  using (public.can_manage_org_settings(organization_id));

create policy "Org admins can approve or dismiss site review suggestions"
  on public.site_review_suggestions for update to authenticated
  using (public.can_manage_org_settings(organization_id))
  with check (public.can_manage_org_settings(organization_id));
