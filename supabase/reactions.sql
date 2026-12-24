-- Likes and comments on shared quests. Run once in the Supabase SQL editor, after social.sql.
-- Anyone who can see a post (it is on Explore, or you follow its author) can like it and comment on it.
-- You can remove your own like or comment; the post's author can remove any comment on their post.
-- A post that stops being shared takes its likes and comments with it.

create table public.post_likes (
  post_user uuid not null,
  post_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_user, post_id, user_id),
  foreign key (post_user, post_id) references public.shared_quests(user_id, id) on delete cascade
);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_user uuid not null,
  post_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null default '',
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now(),
  foreign key (post_user, post_id) references public.shared_quests(user_id, id) on delete cascade
);
create index post_comments_post on public.post_comments (post_user, post_id, created_at);

-- the signed-in person is always the author, with their current display name; nobody can post as someone else
create function public.stamp_reaction() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.user_id := coalesce((select auth.uid()), new.user_id);
  new.created_at := now();
  if tg_table_name = 'post_comments' then
    new.author_name := coalesce((select p.display_name from public.profiles p where p.user_id = new.user_id), '');
    new.body := btrim(new.body);
  end if;
  return new;
end $$;
create trigger stamp_like before insert on public.post_likes for each row execute function public.stamp_reaction();
create trigger stamp_comment before insert on public.post_comments for each row execute function public.stamp_reaction();
revoke execute on function public.stamp_reaction() from public, anon, authenticated;

alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

-- "can see the post" reuses the shared_quests rules: the subquery only finds posts this person may read
create policy see_likes on public.post_likes for select to authenticated using (
  exists (select 1 from public.shared_quests s where s.user_id = post_likes.post_user and s.id = post_likes.post_id));
create policy add_like on public.post_likes for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.shared_quests s where s.user_id = post_likes.post_user and s.id = post_likes.post_id));
create policy remove_like on public.post_likes for delete to authenticated using (user_id = (select auth.uid()));

create policy see_comments on public.post_comments for select to authenticated using (
  exists (select 1 from public.shared_quests s where s.user_id = post_comments.post_user and s.id = post_comments.post_id));
create policy add_comment on public.post_comments for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.shared_quests s where s.user_id = post_comments.post_user and s.id = post_comments.post_id));
create policy remove_comment on public.post_comments for delete to authenticated using (
  (select auth.uid()) in (user_id, post_user));

grant select, insert, delete on public.post_likes to authenticated;
grant select, insert, delete on public.post_comments to authenticated;
