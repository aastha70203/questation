-- Daily limit for the AI planning chat, so the API key cannot be run up.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null default current_date,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- counts one message for the caller and returns today's total
create or replace function public.ai_tick() returns int
language plpgsql security definer set search_path = public as $$
declare total int;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into ai_usage (user_id, day, count) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set count = ai_usage.count + 1
  returning count into total;
  return total;
end $$;
revoke all on function public.ai_tick() from public, anon;
grant execute on function public.ai_tick() to authenticated;
