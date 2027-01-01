-- KaiserDashboard: time on a section or subsection itself, not on one item.
-- Paste this whole file into the Supabase SQL Editor and run it once, after 005.
-- The site keeps working with the old code after this runs.

begin;

-- Time always belongs to an item, so each section and subsection gets a hidden
-- one, called General, the first time it's needed.
alter table public.items add column general boolean not null default false;

-- At most one in each place. A blank subsection means directly in the section.
create unique index items_general on public.items
  (section_id, coalesce(subsection_id, '00000000-0000-0000-0000-000000000000')) where general;

-- Finds the one in a place, or makes it.
create function public.general_item(p_section uuid, p_subsection uuid default null)
returns public.items
language plpgsql set search_path = '' as $$
declare
  result public.items;
begin
  insert into public.items (section_id, subsection_id, name, general)
    values (p_section, p_subsection, 'General', true)
    on conflict do nothing;
  select * into strict result from public.items
    where user_id = auth.uid() and general
      and section_id = p_section and subsection_id is not distinct from p_subsection;
  return result;
end $$;

revoke execute on function public.general_item(uuid, uuid) from public, anon, authenticated;
grant execute on function public.general_item(uuid, uuid) to authenticated;

-- Tells Supabase's API about the new function right away.
notify pgrst, 'reload schema';

commit;
