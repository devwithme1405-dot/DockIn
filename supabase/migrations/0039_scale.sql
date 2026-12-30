-- 0039 · The app's big reads, made for twenty thousand students.
--
-- Until now a phone asked for "every message I may see since yesterday" and the
-- database looked at everybody's messages, asking of each one "may she see it?".
-- With 20,000 students that was seconds of work per app opened. These functions
-- begin at the other end: who are my friends, which are my groups, and then only
-- those chats, each found by its index. One call per screen instead of five to
-- eight. The table rules stay as they are; they guard every other way in.
-- Run once in the Supabase SQL editor. Safe to re-run.

-- ---------- whose things I may see ----------

-- (rows: how many to expect, so the planner reaches for the index and not the whole table.)
-- Accepted friends, without anyone blocked either way.
create or replace function public.my_friend_ids()
returns setof uuid language sql stable security definer rows 40 set search_path = public as $$
  with f as (
    select b as id from public.friends where a = auth.uid() and status = 'accepted'
    union all
    select a from public.friends where b = auth.uid() and status = 'accepted'
  )
  select f.id from f
  where not exists (select 1 from public.blocks k where k.blocker = auth.uid() and k.blocked = f.id)
    and not exists (select 1 from public.blocks k where k.blocker = f.id and k.blocked = auth.uid());
$$;
create or replace function public.my_group_ids()
returns setof uuid language sql stable security definer rows 5 set search_path = public as $$
  select group_id from public.group_members where user_id = auth.uid();
$$;
-- Chats as the messages table names them: d:<smaller>:<larger> and g:<group>.
create or replace function public.my_threads()
returns setof text language sql stable security definer rows 45 set search_path = public as $$
  select 'd:' || least(auth.uid(), id) || ':' || greatest(auth.uid(), id) from public.my_friend_ids() id
  union all
  select 'g:' || id from public.my_group_ids() id;
$$;
-- Everyone whose name I need: friends, people who asked or were asked, and group mates.
create or replace function public.my_people_ids()
returns setof uuid language sql stable security definer rows 120 set search_path = public as $$
  select auth.uid()
  union select b from public.friends where a = auth.uid() and status = 'accepted'
  union select a from public.friends where b = auth.uid() and status = 'accepted'
  union select m.user_id from public.group_members m where m.group_id in (select public.my_group_ids());
$$;

-- ---------- chat ----------

create index if not exists group_members_user_idx on public.group_members (user_id);
create index if not exists thread_reads_thread_idx on public.thread_reads (thread);

-- What is new since `p_from`; with `p_full` the slower-moving parts as well.
create or replace function public.chat_pull(p_from timestamptz, p_full boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  mine text[];
  out jsonb;
begin
  if me is null then raise exception 'not signed in'; end if;
  select coalesce(array_agg(t), '{}') into mine from public.my_threads() t;

  select jsonb_build_object(
    'messages', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at) from (
        select m.* from unnest(mine) t
        cross join lateral (select * from public.messages where thread = t and created_at > p_from order by created_at limit 1000) m
        order by m.created_at limit 1000) x), '[]'),
    'changed', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select * from public.messages where thread = any (mine) and (edited_at > p_from or deleted_at > p_from) limit 500) x), '[]'),
    'marks', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'thread', r.thread, 'read_at', r.read_at, 'delivered_at', r.delivered_at, 'muted', r.muted, 'pinned', r.pinned))
      from (select * from public.thread_reads where thread = any (mine) union select * from public.thread_reads where user_id = me) r), '[]')
  ) into out;

  if p_full then
    out := out || jsonb_build_object(
      'reactions', coalesce((
        select jsonb_agg(jsonb_build_object('message_id', r.message_id, 'user_id', r.user_id, 'emoji', r.emoji))
        from public.message_reactions r join public.messages m on m.id = r.message_id where m.thread = any (mine)), '[]'),
      'votes', coalesce((
        select jsonb_agg(jsonb_build_object('message_id', v.message_id, 'user_id', v.user_id, 'choice', v.choice))
        from public.poll_votes v join public.messages m on m.id = v.message_id where m.thread = any (mine)), '[]'),
      'people', coalesce((
        select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.name, 'avatar', p.avatar))
        from public.profiles p where p.user_id in (select public.my_people_ids())), '[]'));
  end if;
  return out;
end $$;

-- The page before `p_before`, newest first, across all my chats.
create or replace function public.chat_older(p_before timestamptz, p_limit int default 500)
returns setof public.messages language sql stable security definer set search_path = public as $$
  select m.* from public.my_threads() t
  cross join lateral (
    select * from public.messages where thread = t and created_at < p_before order by created_at desc limit least(p_limit, 1000)
  ) m
  order by m.created_at desc limit least(p_limit, 1000);
$$;

-- ---------- friends, groups and shared work ----------

create or replace function public.social_pull()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  groups uuid[];
  seen uuid[];
begin
  if me is null then raise exception 'not signed in'; end if;
  select coalesce(array_agg(g), '{}') into groups from public.my_group_ids() g;
  -- The five hundred newest posts I wrote, was sent, or that are in my groups.
  select coalesce(array_agg(id), '{}') into seen from (
    select s.id from public.shares s
    where s.deleted_at is null and (s.author = me or s.group_id = any (groups)
      or s.id in (select share_id from public.share_targets where user_id = me))
    order by s.created_at desc limit 500) x;
  return jsonb_build_object(
    'people', coalesce((select jsonb_agg(to_jsonb(p)) from public.my_people() p), '[]'),
    'groups', coalesce((select jsonb_agg(to_jsonb(g)) from public.groups g where g.id = any (groups) and g.deleted_at is null), '[]'),
    'members', coalesce((select jsonb_agg(jsonb_build_object('group_id', m.group_id, 'user_id', m.user_id)) from public.group_members m where m.group_id = any (groups)), '[]'),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.name, 'avatar', p.avatar)) from public.profiles p where p.user_id in (select public.my_people_ids())), '[]'),
    'shares', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'author', s.author, 'group_id', s.group_id, 'data', s.data, 'created_at', s.created_at, 'updated_at', s.updated_at) order by s.created_at desc) from public.shares s where s.id = any (seen)), '[]'),
    'reactions', coalesce((select jsonb_agg(jsonb_build_object('share_id', r.share_id, 'user_id', r.user_id, 'emoji', r.emoji)) from public.share_reactions r where r.share_id = any (seen)), '[]'),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('share_id', r.share_id, 'user_id', r.user_id, 'done', r.done, 'submitted', r.submitted)) from public.share_progress r where r.share_id = any (seen)), '[]'),
    'blocks', coalesce((select jsonb_agg(jsonb_build_object('blocked', b.blocked)) from public.blocks b where b.blocker = me), '[]'));
end $$;

-- My friends' week, for "free now" and Compare.
create or replace function public.friend_stats_mine()
returns table (user_id uuid, data jsonb, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.user_id, s.data, s.updated_at from public.friend_stats s
  where s.user_id = auth.uid() or s.user_id in (select public.my_friend_ids());
$$;

-- ---------- snaps ----------

create or replace function public.snap_friends()
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.user_id from public.snap_people p where p.user_id in (select public.my_friend_ids());
$$;

create or replace function public.snap_stories_now()
returns table (id uuid, sender uuid, path text, key text, secs smallint, created_at timestamptz, expires_at timestamptz, seen boolean, views int)
language sql stable security definer set search_path = public as $$
  select s.id, s.sender, s.path, s.key, s.secs, s.created_at, s.expires_at,
         exists (select 1 from public.snap_story_views v where v.story = s.id and v.viewer = auth.uid()),
         case when s.sender = auth.uid() then (select count(*)::int from public.snap_story_views v where v.story = s.id) else 0 end
  from public.snap_stories s
  where s.expires_at > now() and (s.sender = auth.uid() or s.sender in (select public.my_friend_ids()))
  order by s.created_at
  limit 600;
$$;

-- ---------- who may call what ----------
do $$
declare f text;
begin
  foreach f in array array['my_friend_ids()', 'my_group_ids()', 'my_threads()', 'my_people_ids()', 'chat_pull(timestamptz, boolean)', 'chat_older(timestamptz, int)',
                           'social_pull()', 'friend_stats_mine()', 'snap_friends()', 'snap_stories_now()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- The one table read whole that is left: names. Its rule now asks once per read, not once per row.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (user_id in (select public.my_people_ids()));
