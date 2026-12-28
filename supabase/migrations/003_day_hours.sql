-- KaiserDashboard step 3: wake and sleep times, used to work out unlogged time.
-- Paste this whole file into the Supabase SQL Editor and run it once, after 002.

begin;

-- A sleep time earlier than the wake time, such as wake 08:00 and sleep
-- 01:00, means the next day.

-- The usual day. One row per account. Without a row the app uses 8am to 10pm.
create table public.settings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  wake       time not null default '08:00',
  sleep      time not null default '22:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (wake <> sleep)
);

-- Different times for one day.
create table public.day_overrides (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  wake       time not null,
  sleep      time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day),
  check (wake <> sleep)
);

create trigger touch before update on public.settings      for each row execute function public.touch_updated_at();
create trigger touch before update on public.day_overrides for each row execute function public.touch_updated_at();

-- Security: signed-in owner only
alter table public.settings      enable row level security;
alter table public.day_overrides enable row level security;

create policy "owner only" on public.settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "owner only" on public.day_overrides for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.settings, public.day_overrides from anon, authenticated;
grant select, insert, update, delete on public.settings, public.day_overrides to authenticated;

-- Live syncing
alter publication supabase_realtime add table public.settings, public.day_overrides;

commit;
