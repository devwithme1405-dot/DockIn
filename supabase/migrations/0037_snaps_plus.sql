-- Snaps, second part: instant to open, stories, and how many days in a row.
--
-- The picture is now locked on the sender's phone (AES) before it is uploaded.
-- That lets the receiver's phone fetch it ahead of time, still locked: what makes
-- it readable is the key, and the key is handed out only when they open it. So
-- opening takes a moment instead of a download, and storage holds nothing anybody
-- can look at.
alter table public.snaps add column if not exists key text check (length(key) <= 80);
-- How long it stays on screen; 0 is until they close it.
alter table public.snaps add column if not exists secs smallint not null default 10 check (secs between 0 and 30);

create table if not exists public.snap_stories (
  id         uuid primary key default gen_random_uuid(),
  sender     uuid not null references auth.users (id) on delete cascade,
  path       text not null check (length(path) between 40 and 120),
  key        text not null check (length(key) <= 80),
  secs       smallint not null default 10 check (secs between 0 and 30),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index if not exists snap_stories_sender_idx on public.snap_stories (sender, created_at desc);
create index if not exists snap_stories_expires_idx on public.snap_stories (expires_at);
create index if not exists snap_stories_path_idx on public.snap_stories (path);
alter table public.snap_stories enable row level security;
revoke all on public.snap_stories from anon, authenticated;

create table if not exists public.snap_story_views (
  story  uuid not null references public.snap_stories (id) on delete cascade,
  viewer uuid not null references auth.users (id) on delete cascade,
  at     timestamptz not null default now(),
  primary key (story, viewer)
);
alter table public.snap_story_views enable row level security;
revoke all on public.snap_story_views from anon, authenticated;

-- Which days two friends both sent each other one. a < b. Only the day, never what.
create table if not exists public.snap_days (
  a uuid not null references auth.users (id) on delete cascade,
  b uuid not null references auth.users (id) on delete cascade,
  day date not null,
  by_a boolean not null default false,
  by_b boolean not null default false,
  primary key (a, b, day)
);
create index if not exists snap_days_b_idx on public.snap_days (b);
alter table public.snap_days enable row level security;
revoke all on public.snap_days from anon, authenticated;

-- ---------- the files ----------

-- To me and still waiting (locked), opened just now, or a friend's story of today.
create or replace function public.can_see_snap(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.snaps s
    where s.path = p_path and s.receiver = auth.uid() and s.expires_at > now()
      and (s.opened_at > now() - interval '3 minutes' or (s.opened_at is null and s.key is not null))
      and not public.is_blocked(auth.uid(), s.sender)
  ) or exists (
    select 1 from public.snap_stories s
    where s.path = p_path and s.expires_at > now()
      and public.are_friends(auth.uid(), s.sender) and not public.is_blocked(auth.uid(), s.sender)
  );
$$;
revoke all on function public.can_see_snap(text) from public, anon;
grant execute on function public.can_see_snap(text) to authenticated;

-- Locked pictures are plain bytes.
update storage.buckets set allowed_mime_types = array['image/webp', 'image/jpeg', 'application/octet-stream'] where id = 'snaps';

-- ---------- sending ----------

drop function if exists public.snap_send(text, uuid[]);
create or replace function public.snap_send(p_path text, p_to uuid[], p_key text default null, p_secs int default 10, p_story boolean default false)
returns table (id uuid, receiver uuid)
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  people uuid[];
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if me is null then raise exception 'not signed in'; end if;
  if split_part(p_path, '/', 1) <> me::text then raise exception 'not your file'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'snaps' and o.name = p_path) then raise exception 'no such file'; end if;
  if exists (select 1 from public.snaps s where s.path = p_path) or exists (select 1 from public.snap_stories s where s.path = p_path) then raise exception 'already sent'; end if;
  select array_agg(distinct u) into people
  from unnest(p_to) u
  where u = me or (public.are_friends(me, u) and not public.is_blocked(me, u));
  if people is null and not p_story then raise exception 'nobody to send to'; end if;
  if cardinality(people) > 30 then raise exception 'too many people'; end if;
  if (select count(*) from public.snaps s where s.sender = me and s.created_at > now() - interval '1 hour') + coalesce(cardinality(people), 0) > 200 then
    raise exception 'slow down';
  end if;
  if p_story then
    if p_key is null then raise exception 'a story needs its key'; end if;
    if (select count(*) from public.snap_stories s where s.sender = me and s.expires_at > now()) >= 30 then raise exception 'slow down'; end if;
    insert into public.snap_stories (sender, path, key, secs) values (me, p_path, p_key, least(greatest(p_secs, 0), 30));
  end if;
  if people is not null then
    insert into public.snap_days as d (a, b, day, by_a, by_b)
    select least(me, u), greatest(me, u), today, me < u, me > u from unnest(people) u where u <> me
    on conflict (a, b, day) do update set by_a = d.by_a or excluded.by_a, by_b = d.by_b or excluded.by_b;
  end if;
  return query
    insert into public.snaps (sender, receiver, path, key, secs)
    select me, u, p_path, p_key, least(greatest(p_secs, 0), 30) from unnest(people) u
    returning snaps.id, snaps.receiver;
end $$;
revoke all on function public.snap_send(text, uuid[], text, int, boolean) from public, anon;
grant execute on function public.snap_send(text, uuid[], text, int, boolean) to authenticated;

-- ---------- opening ----------

-- The first call uses it up and gives the key; the same call works for three more minutes, for a bad line.
create or replace function public.snap_view(p_id uuid)
returns table (path text, key text, secs smallint)
language plpgsql security definer set search_path = public as $$
declare
  p text := public.snap_open(p_id);
begin
  return query select p, s.key, s.secs from public.snaps s where s.id = p_id;
end $$;
revoke all on function public.snap_view(uuid) from public, anon;
grant execute on function public.snap_view(uuid) to authenticated;

-- ---------- what is waiting ----------

drop function if exists public.snaps_mine();
create or replace function public.snaps_mine()
returns table (id uuid, sender uuid, receiver uuid, created_at timestamptz, expires_at timestamptz, opened boolean, path text)
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return; end if;
  insert into public.snap_people (user_id) values (me)
  on conflict (user_id) do update set seen_at = now() where snap_people.seen_at < now() - interval '1 hour';
  return query
    select s.id, s.sender, s.receiver, s.created_at, s.expires_at, s.opened_at is not null,
           -- Where the locked picture is, to fetch it ahead. The key is not here.
           case when s.receiver = me and s.opened_at is null and s.key is not null then s.path end
    from public.snaps s
    where (s.receiver = me or s.sender = me) and s.expires_at > now()
      and not (s.receiver = me and s.sender <> me and public.is_blocked(me, s.sender))
    order by s.created_at desc
    limit 400;
end $$;
revoke all on function public.snaps_mine() from public, anon;
grant execute on function public.snaps_mine() to authenticated;

-- ---------- stories ----------

create or replace function public.snap_stories_now()
returns table (id uuid, sender uuid, path text, key text, secs smallint, created_at timestamptz, expires_at timestamptz, seen boolean, views int)
language sql stable security definer set search_path = public as $$
  select s.id, s.sender, s.path, s.key, s.secs, s.created_at, s.expires_at,
         exists (select 1 from public.snap_story_views v where v.story = s.id and v.viewer = auth.uid()),
         case when s.sender = auth.uid() then (select count(*)::int from public.snap_story_views v where v.story = s.id) else 0 end
  from public.snap_stories s
  where s.expires_at > now()
    and (s.sender = auth.uid() or (public.are_friends(auth.uid(), s.sender) and not public.is_blocked(auth.uid(), s.sender)))
  order by s.created_at
  limit 600;
$$;
revoke all on function public.snap_stories_now() from public, anon;
grant execute on function public.snap_stories_now() to authenticated;

create or replace function public.snap_story_seen(p_id uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.snap_story_views (story, viewer)
  select s.id, auth.uid() from public.snap_stories s
  where s.id = p_id and s.expires_at > now() and s.sender <> auth.uid()
    and public.are_friends(auth.uid(), s.sender) and not public.is_blocked(auth.uid(), s.sender)
  on conflict do nothing;
$$;
revoke all on function public.snap_story_seen(uuid) from public, anon;
grant execute on function public.snap_story_seen(uuid) to authenticated;

-- Who saw mine.
create or replace function public.snap_story_viewers(p_id uuid)
returns table (viewer uuid, at timestamptz) language sql stable security definer set search_path = public as $$
  select v.viewer, v.at from public.snap_story_views v join public.snap_stories s on s.id = v.story
  where s.id = p_id and s.sender = auth.uid() order by v.at desc limit 500;
$$;
revoke all on function public.snap_story_viewers(uuid) from public, anon;
grant execute on function public.snap_story_viewers(uuid) to authenticated;

create or replace function public.snap_story_delete(p_id uuid)
returns text language sql security definer set search_path = public as $$
  delete from public.snap_stories where id = p_id and sender = auth.uid() returning path;
$$;
revoke all on function public.snap_story_delete(uuid) from public, anon;
grant execute on function public.snap_story_delete(uuid) to authenticated;

-- ---------- days in a row ----------

-- Per friend: the days in a row both sent one, up to today, or to yesterday while today is still open.
create or replace function public.snap_streaks()
returns table (friend uuid, days int, today_done boolean)
language sql stable security definer set search_path = public as $$
  with t as (select (now() at time zone 'Asia/Kolkata')::date as d),
  mine as (
    select case when a = auth.uid() then b else a end as friend, day
    from public.snap_days, t
    where (a = auth.uid() or b = auth.uid()) and by_a and by_b and day > t.d - 400
  ),
  runs as (select friend, day, day - (row_number() over (partition by friend order by day))::int as run from mine),
  last as (select friend, count(*)::int as days, max(day) as til from runs group by friend, run)
  select l.friend, l.days, l.til = t.d from last l, t
  where l.til >= t.d - 1 and public.are_friends(auth.uid(), l.friend);
$$;
revoke all on function public.snap_streaks() from public, anon;
grant execute on function public.snap_streaks() to authenticated;

-- ---------- throwing away ----------

create or replace function public.snap_trash()
returns setof text language sql stable security definer set search_path = public as $$
  select s.path from public.snaps s
  where s.sender = auth.uid() and not s.gone
    and not exists (select 1 from public.snap_stories t where t.path = s.path and t.expires_at > now())
  group by s.path
  having bool_and(s.expires_at <= now() or s.opened_at <= now() - interval '5 minutes')
  limit 100;
$$;

create or replace function public.snap_sweep()
returns setof text language sql stable security definer set search_path = public as $$
  select o.name from storage.objects o
  where o.bucket_id = 'snaps' and o.created_at < now() - interval '30 minutes'
    and not exists (
      select 1 from public.snaps s
      where s.path = o.name and s.expires_at > now() and (s.opened_at is null or s.opened_at > now() - interval '5 minutes')
    )
    and not exists (select 1 from public.snap_stories t where t.path = o.name and t.expires_at > now())
  limit 200;
$$;

create or replace function public.snaps_forget_old()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.snaps where expires_at < now() - interval '2 days';
  delete from public.snap_stories where expires_at < now() - interval '1 hour';
  return null;
end $$;
