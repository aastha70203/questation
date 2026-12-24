-- Friends and Explore. Already run on the live project.
-- Shared: title, hobby, date and photos of finished quests. Never the place, plan or journal text.

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  code text not null unique,
  follow_mode text not null default 'approve' check (follow_mode in ('approve', 'open')),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy own_profile on public.profiles for select to authenticated using (user_id = (select auth.uid()));
grant select on public.profiles to authenticated;

create table public.follows (
  follower uuid not null references auth.users(id) on delete cascade,
  followee uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index follows_followee on public.follows (followee);
alter table public.follows enable row level security;
create policy see_own_follows on public.follows for select to authenticated using ((select auth.uid()) in (follower, followee));
create policy end_own_follows on public.follows for delete to authenticated using ((select auth.uid()) in (follower, followee));
grant select, delete on public.follows to authenticated;

create table public.shared_quests (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) <= 40),
  title text not null check (char_length(title) <= 200),
  hobby text not null default '' check (char_length(hobby) <= 40),
  done_at timestamptz not null,
  photos text[] not null default '{}' check (cardinality(photos) <= 30),
  explore boolean not null default false,
  author_name text not null default '' check (char_length(author_name) <= 40),
  primary key (user_id, id)
);
create index shared_explore on public.shared_quests (explore, done_at desc);
alter table public.shared_quests enable row level security;
create policy read_shared on public.shared_quests for select to authenticated using (
  user_id = (select auth.uid())
  or explore
  or exists (select 1 from public.follows f
             where f.follower = (select auth.uid()) and f.followee = shared_quests.user_id and f.status = 'accepted'));
create policy add_own_shared on public.shared_quests for insert to authenticated with check (user_id = (select auth.uid()));
create policy change_own_shared on public.shared_quests for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy remove_own_shared on public.shared_quests for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.shared_quests to authenticated;

-- a photo can be read by whoever can read a shared quest that lists it
create policy read_shared_photos on storage.objects for select to authenticated using (
  bucket_id = 'photos' and exists (
    select 1 from public.shared_quests s
    where s.user_id::text = (storage.foldername(name))[1] and storage.filename(name) = any (s.photos)));

create function public.ensure_profile(p_name text, p_mode text)
returns table (code text, display_name text, follow_mode text)
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); new_code text; b bytea;
begin
  if me is null then raise exception 'sign in first'; end if;
  if p_mode not in ('approve', 'open') then raise exception 'unknown follow setting'; end if;
  if not exists (select 1 from public.profiles p where p.user_id = me) then
    loop
      b := extensions.gen_random_bytes(8);
      new_code := (select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(b, i) % 31, 1), '') from generate_series(0, 7) i);
      exit when not exists (select 1 from public.profiles p where p.code = new_code);
    end loop;
    insert into public.profiles (user_id, display_name, code, follow_mode) values (me, left(coalesce(p_name, ''), 40), new_code, p_mode);
  else
    update public.profiles p set display_name = left(coalesce(p_name, ''), 40), follow_mode = p_mode, updated_at = now() where p.user_id = me;
  end if;
  return query select p.code, p.display_name, p.follow_mode from public.profiles p where p.user_id = me;
end $$;

create function public.follow_code(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); target_id uuid; target_mode text; result text;
begin
  if me is null then raise exception 'sign in first'; end if;
  select p.user_id, p.follow_mode into target_id, target_mode from public.profiles p
    where p.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if target_id is null then raise exception 'no one has that code'; end if;
  if target_id = me then raise exception 'that is your own code'; end if;
  insert into public.follows (follower, followee, status)
    values (me, target_id, case target_mode when 'open' then 'accepted' else 'pending' end)
    on conflict (follower, followee) do nothing;
  select f.status into result from public.follows f where f.follower = me and f.followee = target_id;
  return result;
end $$;

-- accepting a request makes it two-way: you both see each other's quests
create function public.answer_request(p_follower uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if p_accept then
    update public.follows set status = 'accepted' where follower = p_follower and followee = me and status = 'pending';
    if found then
      insert into public.follows (follower, followee, status) values (me, p_follower, 'accepted')
        on conflict (follower, followee) do update set status = 'accepted';
    end if;
  else
    delete from public.follows where follower = p_follower and followee = me and status = 'pending';
  end if;
end $$;

create function public.my_people()
returns table (user_id uuid, display_name text, direction text, status text)
language sql stable security definer set search_path = '' as $$
  select f.followee, coalesce(p.display_name, ''), 'following', f.status
    from public.follows f left join public.profiles p on p.user_id = f.followee where f.follower = auth.uid()
  union all
  select f.follower, coalesce(p.display_name, ''), 'follower', f.status
    from public.follows f left join public.profiles p on p.user_id = f.follower where f.followee = auth.uid()
$$;

revoke execute on function public.ensure_profile(text, text), public.follow_code(text), public.answer_request(uuid, boolean), public.my_people() from public, anon;
grant execute on function public.ensure_profile(text, text), public.follow_code(text), public.answer_request(uuid, boolean), public.my_people() to authenticated;
