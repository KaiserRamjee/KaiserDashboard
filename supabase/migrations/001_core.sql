-- KaiserDashboard step 1: sections, items, subtasks, sessions, and the stopwatch.
-- Paste this whole file into the Supabase SQL Editor and run it once.

begin;

-- Tables ---------------------------------------------------------------------
-- Every row has an owner. The composite foreign keys, such as
-- (section_id, user_id), make it impossible to attach a row to someone else's.

create table public.sections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  sort_order  integer not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id)
);

create table public.items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  section_id  uuid not null,
  name        text not null check (length(trim(name)) > 0),
  notes       text not null default '',
  links       jsonb not null default '[]' check (jsonb_typeof(links) = 'array'),
  due_date    date,
  sort_order  integer not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (section_id, user_id) references public.sections (id, user_id) on delete cascade
);

create table public.subtasks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id    uuid not null,
  name       text not null check (length(trim(name)) > 0),
  done       boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, item_id),
  foreign key (item_id, user_id) references public.items (id, user_id) on delete cascade
);

-- A session with no ended_at is the running stopwatch.
create table public.sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id    uuid not null,
  subtask_id uuid,
  started_at timestamptz not null default now(),
  ended_at   timestamptz check (ended_at >= started_at),
  note       text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (item_id, user_id) references public.items (id, user_id) on delete cascade,
  -- Deleting a subtask keeps the time and only clears the tag.
  foreign key (subtask_id, item_id) references public.subtasks (id, item_id)
    on delete set null (subtask_id)
);

-- Only one stopwatch can run at a time.
create unique index sessions_one_running on public.sessions (user_id) where ended_at is null;

create index items_section on public.items (section_id);
create index subtasks_item on public.subtasks (item_id);
create index sessions_item on public.sessions (item_id);
create index sessions_started on public.sessions (user_id, started_at);

-- updated_at -----------------------------------------------------------------

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger touch before update on public.sections for each row execute function public.touch_updated_at();
create trigger touch before update on public.items    for each row execute function public.touch_updated_at();
create trigger touch before update on public.subtasks for each row execute function public.touch_updated_at();
create trigger touch before update on public.sessions for each row execute function public.touch_updated_at();

-- Stopwatch ------------------------------------------------------------------
-- Times come from the database clock, so it doesn't matter if a device's is off.

create function public.start_timer(p_item uuid, p_subtask uuid default null)
returns public.sessions
language plpgsql set search_path = '' as $$
declare
  result public.sessions;
begin
  update public.sessions set ended_at = greatest(now(), started_at)
    where user_id = auth.uid() and ended_at is null;
  insert into public.sessions (item_id, subtask_id) values (p_item, p_subtask)
    returning * into result;
  return result;
end $$;

-- Takes the session id so a stale tab can't stop a newer stopwatch.
create function public.stop_timer(p_session uuid)
returns setof public.sessions
language sql set search_path = '' as $$
  update public.sessions set ended_at = greatest(now(), started_at)
    where id = p_session and user_id = auth.uid() and ended_at is null
    returning *;
$$;

-- Reordering: pass the ids in their new order --------------------------------

create function public.reorder_sections(p_ids uuid[]) returns void
language sql set search_path = '' as $$
  update public.sections t set sort_order = o.n
    from unnest(p_ids) with ordinality as o (id, n) where t.id = o.id;
$$;

create function public.reorder_items(p_ids uuid[]) returns void
language sql set search_path = '' as $$
  update public.items t set sort_order = o.n
    from unnest(p_ids) with ordinality as o (id, n) where t.id = o.id;
$$;

create function public.reorder_subtasks(p_ids uuid[]) returns void
language sql set search_path = '' as $$
  update public.subtasks t set sort_order = o.n
    from unnest(p_ids) with ordinality as o (id, n) where t.id = o.id;
$$;

-- Security: signed-in owner only ---------------------------------------------

alter table public.sections enable row level security;
alter table public.items    enable row level security;
alter table public.subtasks enable row level security;
alter table public.sessions enable row level security;

create policy "owner only" on public.sections for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.subtasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.sessions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.sections, public.items, public.subtasks, public.sessions from anon, authenticated;
grant select, insert, update, delete
  on public.sections, public.items, public.subtasks, public.sessions to authenticated;

revoke execute on function
  public.start_timer(uuid, uuid), public.stop_timer(uuid),
  public.reorder_sections(uuid[]), public.reorder_items(uuid[]), public.reorder_subtasks(uuid[]),
  public.touch_updated_at()
  from public, anon, authenticated;
grant execute on function
  public.start_timer(uuid, uuid), public.stop_timer(uuid),
  public.reorder_sections(uuid[]), public.reorder_items(uuid[]), public.reorder_subtasks(uuid[])
  to authenticated;

-- Live syncing ---------------------------------------------------------------

alter publication supabase_realtime
  add table public.sections, public.items, public.subtasks, public.sessions;

commit;
