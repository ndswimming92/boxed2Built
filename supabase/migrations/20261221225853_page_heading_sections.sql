/*
  # Page headings: section headings (H2s) and a 60-character limit

  Applied to production through the Supabase connection under this version
  stamp, after 20261221225045_page_heading_options.sql. Not idempotent (it seeds
  rows), so do not re-run it by hand.

  1. `page_heading_options.slot`
    - Which heading a row is for: `h1`, or `h2:<section>` with a section name
      from src/constants/pageH2s.ts. Existing rows are H1s. At most one row is
      live per heading.

  2. Length
    - Headings are limited to 60 characters. Google publishes no limit for
      headings, but it often uses the H1 as the result title and cuts titles
      off at around that length. The five longer starting suggestions are
      replaced with shorter ones.

  3. `set_live_page_heading`
    - Now also takes the slot. Same rules: runs as the caller, admins only.

  4. Seed
    - Starting H2 suggestions. None are live.
*/

alter table public.page_heading_options
  add column slot text not null default 'h1' check (slot ~ '^(h1|h2:[a-z]{2,30})$');

comment on column public.page_heading_options.slot is
  'h1 = the main heading; h2:<section> = one section heading, named in src/constants/pageH2s.ts.';

drop index public.page_heading_options_one_live;
create unique index page_heading_options_one_live
  on public.page_heading_options (organization_id, page_path, slot) where is_live;
drop index public.page_heading_options_no_repeats;
create unique index page_heading_options_no_repeats
  on public.page_heading_options (organization_id, page_path, slot, lower(heading));

grant select (slot) on public.page_heading_options to anon;
grant insert (slot) on public.page_heading_options to authenticated;

update public.page_heading_options o
set heading = s.shorter, reason = s.reason
from (
  values
    ('/', 'IKEA, Wayfair & Flat-Pack Furniture Assembly in Spring Hill, TN', 'Flat-Pack Furniture Assembly in Spring Hill, TN', 'Adds "flat-pack", which covers IKEA, Wayfair and Amazon furniture in one word.'),
    ('/services/furniture-assembly', 'IKEA, Wayfair, Target & Amazon Furniture Assembly in Spring Hill, TN', 'IKEA, Wayfair & Target Furniture Assembly in Spring Hill', 'This page has the same heading as your home page today. Brand names give it searches of its own.'),
    ('/services/garage-organization', 'Garage Shelving, Cabinet & Workbench Assembly in Spring Hill, TN', 'Garage Shelving & Cabinet Assembly in Spring Hill, TN', 'Names two products people buy and then need built.'),
    ('/services/home-gym-equipment-assembly', 'Home Gym, Trampoline & Basketball Hoop Assembly in Spring Hill, TN', 'Home Gym & Trampoline Assembly in Spring Hill, TN', 'Swaps the vague "backyard equipment" for a product people search for.'),
    ('/partners', 'Furniture Assembly for Realtors, Hosts & Movers in Spring Hill, TN', 'Furniture Assembly for Realtors & Hosts in Spring Hill, TN', 'The current heading does not say what you do, who it is for or where.')
) as s(page_path, longer, shorter, reason)
where o.page_path = s.page_path and o.heading = s.longer;

alter table public.page_heading_options
  drop constraint page_heading_options_heading_check,
  add constraint page_heading_options_heading_check
    check (heading = btrim(heading) and char_length(heading) between 1 and 60);

drop function public.set_live_page_heading(uuid, text, uuid);

create function public.set_live_page_heading(
  p_organization_id uuid,
  p_page_path text,
  p_slot text,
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
    and slot = p_slot
    and is_live
    and id is distinct from p_option_id;

  if p_option_id is not null then
    update public.page_heading_options
    set is_live = true
    where id = p_option_id
      and organization_id = p_organization_id
      and page_path = p_page_path
      and slot = p_slot;
    if not found then
      raise exception 'That heading is no longer on the list for this page.';
    end if;
  end if;
end;
$$;

revoke all on function public.set_live_page_heading(uuid, text, text, uuid) from public, anon;
grant execute on function public.set_live_page_heading(uuid, text, text, uuid) to authenticated;

insert into public.page_heading_options (organization_id, page_path, slot, heading, reason)
select b.organization_id, s.page_path, s.slot, s.heading, s.reason
from public.business_info b
cross join (
  values
    ('/', 'h2:why', 'Why Spring Hill Families Choose Boxed2Built', 'Adds your city to a heading that names no place or service.'),
    ('/', 'h2:visit', 'Furniture Unboxed, Built & Placed in One Visit', 'Says what you do. The current line is fun but has no search words.'),
    ('/', 'h2:compare', 'Local Furniture Assembler vs. Marketplace Apps', 'Uses the words someone comparing the two would search.'),
    ('/services', 'h2:services', 'IKEA, Wayfair & Target Assembly, TV Mounting & More', 'Names the brands and jobs in this section.'),
    ('/services', 'h2:why', 'Why Hire a Local Furniture Assembler?', 'Reads like a question people ask, and says "local".'),
    ('/services/furniture-assembly', 'h2:why', 'Why Hire a Pro to Assemble Your Furniture?', 'Speaks to people deciding between hiring and doing it themselves.'),
    ('/services/furniture-assembly', 'h2:pricing', 'How Much Does Furniture Assembly Cost?', 'Matches a question people ask Google, and this section answers it.'),
    ('/services/furniture-assembly', 'h2:process', 'How Furniture Assembly Works, Step by Step', 'Describes the section in plain search words.'),
    ('/services/furniture-assembly', 'h2:brands', 'IKEA, Wayfair, Target & Amazon Furniture We Assemble', 'Puts the brand names in the heading, not only the list.'),
    ('/services/furniture-assembly', 'h2:items', 'Beds, Dressers, Desks & More We Assemble', 'Names the furniture. "What We Assemble" says nothing on its own.'),
    ('/services/tv-mounting', 'h2:pricing', 'How Much Does TV Mounting Cost?', 'Matches a question people ask Google, and this section answers it.'),
    ('/services/tv-mounting', 'h2:process', 'How TV Mounting Works, Step by Step', 'Describes the section in plain search words.'),
    ('/service-areas', 'h2:cities', 'Middle Tennessee Cities We Serve', 'Adds the region.'),
    ('/about', 'h2:expect', 'What to Expect From Your Furniture Assembly', 'Adds the service to a heading that could be about anything.'),
    ('/about', 'h2:community', 'Serving Spring Hill & Middle Tennessee', 'Names the community.'),
    ('/partners', 'h2:realtors', 'Furniture Assembly for Realtors & Home Buyers', 'Says what you offer realtors.'),
    ('/partners', 'h2:hosts', 'Furniture Assembly for Airbnb Hosts & Landlords', 'Shorter than the current heading, and adds the service.'),
    ('/gift-cards', 'h2:how', 'How Furniture Assembly Gift Cards Work', 'Says what works, instead of "How It Works".'),
    ('/services/ikea-furniture-assembly', 'h2:benefits', 'What''s Included in IKEA Assembly', 'Adds the service. "What You Get" says nothing on its own.'),
    ('/services/ikea-furniture-assembly', 'h2:pricing', 'How Much Does IKEA Assembly Cost?', 'Matches a question people ask Google, and this section answers it.'),
    ('/services/ikea-furniture-assembly', 'h2:showcase', 'PAX, MALM, KALLAX & Other IKEA Lines We Build', 'Names products people search for.'),
    ('/services/nursery-setup', 'h2:benefits', 'What''s Included in Nursery Setup', 'Adds the service. "What You Get" says nothing on its own.'),
    ('/services/nursery-setup', 'h2:pricing', 'How Much Does Crib & Nursery Assembly Cost?', 'Matches a question people ask Google, and this section answers it.'),
    ('/services/nursery-setup', 'h2:showcase', 'Cribs, Changing Tables & Dressers We Assemble', 'Names products people search for.'),
    ('/services/garage-organization', 'h2:benefits', 'What''s Included in Garage Storage Assembly', 'Adds the service. "What You Get" says nothing on its own.'),
    ('/services/garage-organization', 'h2:pricing', 'How Much Does Garage Storage Assembly Cost?', 'Matches a question people ask Google, and this section answers it.'),
    ('/services/garage-organization', 'h2:showcase', 'Garage Racks, Shelving & Cabinets We Install', 'Names products people search for.'),
    ('/services/home-gym-equipment-assembly', 'h2:benefits', 'What''s Included in Home Gym Assembly', 'Adds the service. "What You Get" says nothing on its own.'),
    ('/services/home-gym-equipment-assembly', 'h2:pricing', 'How Much Does Home Gym Assembly Cost?', 'Matches a question people ask Google, and this section answers it.'),
    ('/services/home-gym-equipment-assembly', 'h2:showcase', 'Treadmills, Power Racks & Trampolines We Assemble', 'Names products people search for.'),
    ('/service-areas/spring-hill-tn', 'h2:services', 'Assembly & Mounting Services in Spring Hill, TN', 'Says which services, next to the city.'),
    ('/service-areas/spring-hill-tn', 'h2:popular', 'Popular Furniture Assembly Jobs in Spring Hill', 'Adds "furniture assembly" next to the city.'),
    ('/service-areas/franklin-tn', 'h2:services', 'Assembly & Mounting Services in Franklin, TN', 'Says which services, next to the city.'),
    ('/service-areas/franklin-tn', 'h2:popular', 'Popular Furniture Assembly Jobs in Franklin', 'Adds "furniture assembly" next to the city.'),
    ('/service-areas/brentwood-tn', 'h2:services', 'Assembly & Mounting Services in Brentwood, TN', 'Says which services, next to the city.'),
    ('/service-areas/brentwood-tn', 'h2:popular', 'Popular Furniture Assembly Jobs in Brentwood', 'Adds "furniture assembly" next to the city.'),
    ('/service-areas/thompsons-station-tn', 'h2:services', 'Assembly & Mounting Services in Thompson''s Station, TN', 'Says which services, next to the city.'),
    ('/service-areas/thompsons-station-tn', 'h2:popular', 'Popular Furniture Assembly Jobs in Thompson''s Station', 'Adds "furniture assembly" next to the city.'),
    ('/service-areas/nolensville-tn', 'h2:services', 'Assembly & Mounting Services in Nolensville, TN', 'Says which services, next to the city.'),
    ('/service-areas/nolensville-tn', 'h2:popular', 'Popular Furniture Assembly Jobs in Nolensville', 'Adds "furniture assembly" next to the city.'),
    ('/service-areas/columbia-tn', 'h2:services', 'Assembly & Mounting Services in Columbia, TN', 'Says which services, next to the city.'),
    ('/service-areas/columbia-tn', 'h2:popular', 'Popular Furniture Assembly Jobs in Columbia', 'Adds "furniture assembly" next to the city.'),
    ('/service-areas/nashville-tn', 'h2:services', 'Assembly & Mounting Services in Nashville, TN', 'Says which services, next to the city.'),
    ('/service-areas/nashville-tn', 'h2:popular', 'Popular Furniture Assembly Jobs in Nashville', 'Adds "furniture assembly" next to the city.'),
    ('/service-areas/mount-pleasant-tn', 'h2:services', 'Assembly & Mounting Services in Mount Pleasant, TN', 'Says which services, next to the city.'),
    ('/service-areas/mount-pleasant-tn', 'h2:popular', 'Popular Furniture Assembly Jobs in Mount Pleasant', 'Adds "furniture assembly" next to the city.'),
    ('/service-areas/chapel-hill-tn', 'h2:services', 'Assembly & Mounting Services in Chapel Hill, TN', 'Says which services, next to the city.'),
    ('/service-areas/chapel-hill-tn', 'h2:popular', 'Popular Furniture Assembly Jobs in Chapel Hill', 'Adds "furniture assembly" next to the city.')
) as s(page_path, slot, heading, reason)
where b.is_active;
