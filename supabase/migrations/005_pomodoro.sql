-- KaiserDashboard: a Pomodoro mode for the stopwatch.
-- Paste this whole file into the Supabase SQL Editor and run it once, after 004.
-- The site keeps working with the old code after this runs.

begin;

-- Null is the plain stopwatch. 'focus' is a stretch of Pomodoro work. 'break'
-- is one that ended in a break that's still going. Breaks aren't saved as time.
alter table public.sessions add column pomodoro text check (pomodoro in ('focus', 'break'));

alter table public.settings
  add column focus_minutes int not null default 25 check (focus_minutes between 1 and 600),
  add column break_minutes int not null default 5  check (break_minutes between 1 and 600);

-- Replaced, not added beside the old ones, so a call can't match two versions.
drop function public.start_timer(uuid, uuid);
drop function public.stop_timer(uuid);

create function public.start_timer(p_item uuid, p_subtask uuid default null, p_pomodoro boolean default false)
returns public.sessions
language plpgsql set search_path = '' as $$
declare
  result public.sessions;
begin
  update public.sessions set ended_at = greatest(now(), started_at)
    where user_id = auth.uid() and ended_at is null;
  -- Starting work ends any break.
  update public.sessions set pomodoro = 'focus'
    where user_id = auth.uid() and pomodoro = 'break';
  insert into public.sessions (item_id, subtask_id, pomodoro)
    values (p_item, p_subtask, case when p_pomodoro then 'focus' end)
    returning * into result;
  return result;
end $$;

-- Takes the session id so a stale tab can't stop a newer stopwatch.
create function public.stop_timer(p_session uuid, p_break boolean default false)
returns setof public.sessions
language sql set search_path = '' as $$
  update public.sessions set
      ended_at = greatest(now(), started_at),
      pomodoro = case when p_break then 'break' else pomodoro end
    where id = p_session and user_id = auth.uid() and ended_at is null
    returning *;
$$;

revoke execute on function
  public.start_timer(uuid, uuid, boolean), public.stop_timer(uuid, boolean)
  from public, anon, authenticated;
grant execute on function
  public.start_timer(uuid, uuid, boolean), public.stop_timer(uuid, boolean)
  to authenticated;

-- Tells Supabase's API about the new versions right away.
notify pgrst, 'reload schema';

commit;
