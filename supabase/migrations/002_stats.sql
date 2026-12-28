-- KaiserDashboard step 2: custom stats, and saving a session with its stats.
-- Paste this whole file into the Supabase SQL Editor and run it once, after 001.

begin;

-- Tables ---------------------------------------------------------------------

-- Lets a stat entry point at a session and its item together.
alter table public.sessions add unique (id, item_id);

create table public.stat_definitions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id    uuid not null,
  name       text not null check (length(trim(name)) > 0),
  unit       text not null default '',
  -- 'sum' adds every entry up. 'latest' shows the newest one.
  mode       text not null default 'sum' check (mode in ('sum', 'latest')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, item_id),
  foreign key (item_id, user_id) references public.items (id, user_id) on delete cascade
);
create unique index stat_definitions_name on public.stat_definitions (item_id, lower(trim(name)));

-- One value for one stat in one session. Its date is the session's date.
-- item_id makes sure the stat and the session belong to the same item.
create table public.stat_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id    uuid not null,
  stat_id    uuid not null,
  session_id uuid not null,
  value      numeric not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (stat_id, session_id),
  foreign key (item_id, user_id) references public.items (id, user_id) on delete cascade,
  foreign key (stat_id, item_id) references public.stat_definitions (id, item_id) on delete cascade,
  foreign key (session_id, item_id) references public.sessions (id, item_id) on delete cascade
);
create index stat_entries_session on public.stat_entries (session_id);

create trigger touch before update on public.stat_definitions for each row execute function public.touch_updated_at();
create trigger touch before update on public.stat_entries     for each row execute function public.touch_updated_at();

-- Saving a session -----------------------------------------------------------
-- Adds a session (p_id null) or changes one. The session and its stats are
-- saved together or not at all.
--   p_values: only the fields to change
--   p_stats:  {"stat id": value} for every stat, or null to leave them alone

create function public.save_session(p_id uuid, p_values jsonb, p_stats jsonb default null)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  s public.sessions;
begin
  if p_id is null then
    if p_values ->> 'ended_at' is null then
      raise exception 'a logged session needs a stop time';
    end if;
    insert into public.sessions (item_id, subtask_id, started_at, ended_at, note)
    values (
      (p_values ->> 'item_id')::uuid,
      (p_values ->> 'subtask_id')::uuid,
      (p_values ->> 'started_at')::timestamptz,
      (p_values ->> 'ended_at')::timestamptz,
      coalesce(p_values ->> 'note', '')
    ) returning * into s;
  else
    if p_stats is not null then
      delete from public.stat_entries where session_id = p_id and not (p_stats ? stat_id::text);
    end if;
    update public.sessions t set
      item_id    = case when p_values ? 'item_id'    then (p_values ->> 'item_id')::uuid           else t.item_id end,
      subtask_id = case when p_values ? 'subtask_id' then (p_values ->> 'subtask_id')::uuid        else t.subtask_id end,
      started_at = case when p_values ? 'started_at' then (p_values ->> 'started_at')::timestamptz else t.started_at end,
      ended_at   = case when p_values ? 'ended_at'   then (p_values ->> 'ended_at')::timestamptz   else t.ended_at end,
      note       = case when p_values ? 'note'       then p_values ->> 'note'                      else t.note end
    where t.id = p_id
    returning * into s;
    if s.id is null then
      raise exception 'session not found';
    end if;
  end if;

  insert into public.stat_entries as e (item_id, stat_id, session_id, value)
  select s.item_id, x.key::uuid, s.id, x.value::numeric
    from jsonb_each_text(coalesce(p_stats, '{}')) as x
  on conflict (stat_id, session_id) do update set value = excluded.value
    where e.value is distinct from excluded.value;

  return jsonb_build_object(
    'session', to_jsonb(s),
    'entries', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from public.stat_entries e where e.session_id = s.id)
  );
end $$;

-- Security: signed-in owner only ---------------------------------------------

alter table public.stat_definitions enable row level security;
alter table public.stat_entries     enable row level security;

create policy "owner only" on public.stat_definitions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.stat_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.stat_definitions, public.stat_entries from anon, authenticated;
grant select, insert, update, delete on public.stat_definitions, public.stat_entries to authenticated;

revoke execute on function public.save_session(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_session(uuid, jsonb, jsonb) to authenticated;

-- Live syncing ---------------------------------------------------------------

alter publication supabase_realtime add table public.stat_definitions, public.stat_entries;

commit;
