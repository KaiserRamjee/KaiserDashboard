-- KaiserDashboard: optional subsections between sections and items,
-- such as Math > Linear Algebra > Strang.
-- Paste this whole file into the Supabase SQL Editor and run it once, after 003.

begin;

create table public.subsections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  section_id  uuid not null,
  name        text not null check (length(trim(name)) > 0),
  sort_order  integer not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, section_id),
  foreign key (section_id, user_id) references public.sections (id, user_id) on delete cascade
);
create index subsections_section on public.subsections (section_id);

-- Existing items keep a blank subsection, which means directly in the section.
-- The pair makes sure an item's subsection is inside the item's own section.
alter table public.items add column subsection_id uuid;
alter table public.items add foreign key (subsection_id, section_id)
  references public.subsections (id, section_id) on delete set null (subsection_id);
create index items_subsection on public.items (subsection_id);

create trigger touch before update on public.subsections for each row execute function public.touch_updated_at();

create function public.reorder_subsections(p_ids uuid[]) returns void
language sql set search_path = '' as $$
  update public.subsections t set sort_order = o.n
    from unnest(p_ids) with ordinality as o (id, n) where t.id = o.id;
$$;

-- Security: signed-in owner only
alter table public.subsections enable row level security;
create policy "owner only" on public.subsections for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.subsections from anon, authenticated;
grant select, insert, update, delete on public.subsections to authenticated;
revoke execute on function public.reorder_subsections(uuid[]) from public, anon;
grant execute on function public.reorder_subsections(uuid[]) to authenticated;

-- Live syncing
alter publication supabase_realtime add table public.subsections;

commit;
