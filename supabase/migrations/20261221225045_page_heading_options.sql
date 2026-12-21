/*
  # Page headings: a list of possible H1s for each public page

  Applied to production through the Supabase connection under this version
  stamp. It is not idempotent (it seeds rows), so do not re-run it by hand.

  1. New table `page_heading_options`
    - One row per possible H1 for one public page, with a reason. At most one
      row per page is live. A page with no live row shows its built-in heading
      (src/constants/pageH1s.ts and the service/location content files).
    - Managed under Admin > Page Headings.

  2. New function `set_live_page_heading`
    - Swaps which option is live in one step, or with a null option goes back
      to the built-in heading. Runs as the caller, so RLS decides who may.

  3. Security
    - RLS on. Owners and admins (`can_manage_org_settings`) manage the list.
    - `anon` can read only the page and wording of live headings, which are
      already public on the website.

  4. Seed
    - Starting suggestions for the active business. None are live, so the
      website does not change until the owner picks one.
*/

create table public.page_heading_options (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  page_path text not null check (page_path ~ '^/' and char_length(page_path) <= 300),
  heading text not null check (heading = btrim(heading) and char_length(heading) between 1 and 120),
  reason text check (reason is null or char_length(reason) between 1 and 500),
  is_live boolean not null default false,
  went_live_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.page_heading_options is
  'Possible H1 headings for each public page, managed under Admin > Page Headings. At most one per page is live; with none live the page shows its built-in heading.';
comment on column public.page_heading_options.went_live_at is
  'When this heading last went live, or was last reworded while live. Kept after it is replaced. Set by trigger.';

create unique index page_heading_options_one_live
  on public.page_heading_options (organization_id, page_path) where is_live;
create unique index page_heading_options_no_repeats
  on public.page_heading_options (organization_id, page_path, lower(heading));

create function public.page_heading_options_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.went_live_at := case when new.is_live then now() end;
  elsif new.is_live and (not old.is_live or new.heading is distinct from old.heading) then
    new.went_live_at := now();
  else
    new.went_live_at := old.went_live_at;
  end if;
  return new;
end;
$$;

revoke all on function public.page_heading_options_stamp() from public, anon, authenticated;

create trigger page_heading_options_stamp
  before insert or update on public.page_heading_options
  for each row execute function public.page_heading_options_stamp();

alter table public.page_heading_options enable row level security;

revoke all on public.page_heading_options from anon, authenticated;
grant select (organization_id, page_path, heading, is_live) on public.page_heading_options to anon;
grant select, delete on public.page_heading_options to authenticated;
grant insert (organization_id, page_path, heading, reason) on public.page_heading_options to authenticated;
grant update (heading, reason, is_live) on public.page_heading_options to authenticated;

create policy "Anyone can read live page headings"
  on public.page_heading_options for select to anon
  using (is_live);

-- Live rows too: a signed-in customer browsing the website must see the same heading.
create policy "Org admins read all page headings, others the live ones"
  on public.page_heading_options for select to authenticated
  using (is_live or public.can_manage_org_settings(organization_id));

create policy "Org admins can add page headings"
  on public.page_heading_options for insert to authenticated
  with check (public.can_manage_org_settings(organization_id));

create policy "Org admins can change page headings"
  on public.page_heading_options for update to authenticated
  using (public.can_manage_org_settings(organization_id))
  with check (public.can_manage_org_settings(organization_id));

create policy "Org admins can delete page headings"
  on public.page_heading_options for delete to authenticated
  using (public.can_manage_org_settings(organization_id));

create function public.set_live_page_heading(
  p_organization_id uuid,
  p_page_path text,
  p_option_id uuid default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.can_manage_org_settings(p_organization_id) then
    raise exception 'You do not have permission to change page headings.' using errcode = '42501';
  end if;

  update public.page_heading_options
  set is_live = false
  where organization_id = p_organization_id
    and page_path = p_page_path
    and is_live
    and id is distinct from p_option_id;

  if p_option_id is not null then
    update public.page_heading_options
    set is_live = true
    where id = p_option_id
      and organization_id = p_organization_id
      and page_path = p_page_path;
    if not found then
      raise exception 'That heading is no longer on the list for this page.';
    end if;
  end if;
end;
$$;

revoke all on function public.set_live_page_heading(uuid, text, uuid) from public, anon;
grant execute on function public.set_live_page_heading(uuid, text, uuid) to authenticated;

insert into public.page_heading_options (organization_id, page_path, heading, reason)
select b.organization_id, s.page_path, s.heading, s.reason
from public.business_info b
cross join (
  values
    ('/', 'Furniture Assembly in Spring Hill & Middle Tennessee', 'Keeps your main search and adds the wider area you drive to.'),
    ('/', 'IKEA, Wayfair & Flat-Pack Furniture Assembly in Spring Hill, TN', 'Puts the brand names people type into the main heading.'),

    ('/services', 'Furniture Assembly, TV Mounting & Home Setup Services', 'Covers everything on the page, so it stops competing with your home page for one search.'),
    ('/services', 'Assembly & Mounting Services Across Middle Tennessee', 'Presents the page as your full service list for the whole area.'),

    ('/services/furniture-assembly', 'IKEA, Wayfair, Target & Amazon Furniture Assembly in Spring Hill, TN', 'This page has the same heading as your home page today. Brand names give it searches of its own.'),
    ('/services/furniture-assembly', 'Bed, Dresser & Desk Assembly in Spring Hill, TN', 'Targets the pieces people search for by name, which no other page does.'),

    ('/services/ikea-furniture-assembly', 'IKEA Assembly Service in Spring Hill, TN', 'Shorter, and closer to how people type it.'),
    ('/services/ikea-furniture-assembly', 'IKEA PAX, BESTÅ & Bed Assembly in Spring Hill, TN', 'Names big IKEA builds that people often hire out.'),
    ('/services/nursery-setup', 'Crib & Nursery Furniture Assembly in Spring Hill, TN', 'Leads with "crib" and adds "furniture assembly", which the current heading leaves out.'),
    ('/services/nursery-setup', 'Crib Assembly & Nursery Setup in Spring Hill, TN', 'Covers both "crib assembly" and "nursery setup" in plain words.'),
    ('/services/garage-organization', 'Garage Shelving & Storage Rack Assembly in Spring Hill, TN', 'Says what you build. "Garage organization" also attracts people who want decluttering.'),
    ('/services/garage-organization', 'Garage Shelving, Cabinet & Workbench Assembly in Spring Hill, TN', 'Names three products people buy and then need built.'),
    ('/services/home-gym-equipment-assembly', 'Treadmill & Home Gym Assembly in Spring Hill, TN', 'Shorter, and names the machine people often need help with.'),
    ('/services/home-gym-equipment-assembly', 'Home Gym, Trampoline & Basketball Hoop Assembly in Spring Hill, TN', 'Swaps the vague "backyard equipment" for the products people search for.'),
    ('/services/tv-mounting', 'TV Mounting in Spring Hill, TN', 'Shortest version of the exact search.'),
    ('/services/tv-mounting', 'TV Wall Mounting & Cable Management in Spring Hill, TN', 'Adds cable management, which the page already says is included.'),

    ('/service-areas', 'Furniture Assembly in Williamson & Maury County, TN', 'Uses the county names people and Google both know.'),
    ('/service-areas', 'Furniture Assembly Near You in Middle Tennessee', 'Friendlier, for visitors checking whether you come to them.'),

    ('/service-areas/spring-hill-tn', 'Local Furniture Assembler Based in Spring Hill, TN', 'Stresses that you are based here, so it differs from your home page.'),
    ('/service-areas/franklin-tn', 'Furniture Assembly in Franklin, TN', 'Shortest match for the main search in this city.'),
    ('/service-areas/franklin-tn', 'IKEA & Wayfair Furniture Assembly in Franklin, TN', 'Adds the brand names people search with their city.'),
    ('/service-areas/brentwood-tn', 'Furniture Assembly in Brentwood, TN', 'Shortest match for the main search in this city.'),
    ('/service-areas/brentwood-tn', 'IKEA & Wayfair Furniture Assembly in Brentwood, TN', 'Adds the brand names people search with their city.'),
    ('/service-areas/thompsons-station-tn', 'Furniture Assembly in Thompson''s Station, TN', 'Shortest match for the main search in this city.'),
    ('/service-areas/thompsons-station-tn', 'IKEA & Wayfair Furniture Assembly in Thompson''s Station, TN', 'Adds the brand names people search with their city.'),
    ('/service-areas/nolensville-tn', 'Furniture Assembly in Nolensville, TN', 'Shortest match for the main search in this city.'),
    ('/service-areas/nolensville-tn', 'IKEA & Wayfair Furniture Assembly in Nolensville, TN', 'Adds the brand names people search with their city.'),
    ('/service-areas/columbia-tn', 'Furniture Assembly in Columbia, TN', 'Shortest match for the main search in this city.'),
    ('/service-areas/columbia-tn', 'IKEA & Wayfair Furniture Assembly in Columbia, TN', 'Adds the brand names people search with their city.'),
    ('/service-areas/nashville-tn', 'IKEA Furniture Assembly in Nashville, TN', 'Narrower than plain "furniture assembly", which is a crowded search in Nashville.'),
    ('/service-areas/nashville-tn', 'Furniture Assembly in Nashville, TN', 'Shortest match for the main search in this city.'),
    ('/service-areas/mount-pleasant-tn', 'Furniture Assembly in Mount Pleasant, TN', 'Shortest match for the main search in this city.'),
    ('/service-areas/chapel-hill-tn', 'Furniture Assembly in Chapel Hill, TN', 'Shortest match for the main search in this city.'),

    ('/about', 'Meet Boxed2Built, Spring Hill''s Local Furniture Assembler', 'Reads like an About page and still says what you do and where.'),
    ('/contact', 'Get a Free Furniture Assembly Quote in Spring Hill, TN', 'Matches why people open this page and leaves the service searches to your service pages.'),
    ('/faq', 'Furniture Assembly Cost, Timing & Booking Questions', 'Uses the words people put in their questions.'),
    ('/gallery', 'Furniture Assembly Photos & Videos From Spring Hill, TN', 'The current heading has no city in it.'),
    ('/partners', 'Furniture Assembly for Realtors, Hosts & Movers in Spring Hill, TN', 'The current heading does not say what you do, who it is for or where.'),
    ('/gift-cards', 'Furniture Assembly Gift Cards in Spring Hill, TN', 'The current heading never says "gift card" or "furniture assembly".'),
    ('/news', 'Furniture Sales Near Spring Hill, TN', 'Shorter, and leads with the main search.'),
    ('/store', '3D Printed Organizers & Gifts Made in Spring Hill, TN', 'The current heading does not mention 3D printing.')
) as s(page_path, heading, reason)
where b.is_active;
