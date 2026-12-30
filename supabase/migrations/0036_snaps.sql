-- Snaps: a photo for a friend that opens once.
--
-- The picture is a file in a private bucket, reachable only by the person it is
-- for, and only for three minutes after they open it. Whatever is not opened
-- stops being openable after 24 hours. One upload can go to several friends;
-- each gets a row of their own, so one opening it says nothing about the others.
create table if not exists public.snaps (
  id         uuid primary key default gen_random_uuid(),
  sender     uuid not null references auth.users (id) on delete cascade,
  receiver   uuid not null references auth.users (id) on delete cascade,
  path       text not null check (length(path) between 40 and 120),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  opened_at  timestamptz,
  -- The picture has been deleted from storage; only "opened" is left to show.
  gone       boolean not null default false
);
create index if not exists snaps_receiver_idx on public.snaps (receiver, created_at desc);
create index if not exists snaps_sender_idx on public.snaps (sender, created_at desc);
create index if not exists snaps_path_idx on public.snaps (path);
create index if not exists snaps_expires_idx on public.snaps (expires_at);

-- Nobody reads or writes the table itself; everything goes through the functions below.
alter table public.snaps enable row level security;
revoke all on public.snaps from anon, authenticated;

-- Who has an app that can open one. A snap to anybody else would only be a puzzle.
create table if not exists public.snap_people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  seen_at timestamptz not null default now()
);
alter table public.snap_people enable row level security;
revoke all on public.snap_people from anon, authenticated;

-- ---------- the files ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('snaps', 'snaps', false, 3145728, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- For the storage rule: this file is a snap to me that I opened just now.
create or replace function public.can_see_snap(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.snaps s
    where s.path = p_path and s.receiver = auth.uid() and s.opened_at > now() - interval '3 minutes'
  );
$$;
revoke all on function public.can_see_snap(text) from public, anon;
grant execute on function public.can_see_snap(text) to authenticated;

drop policy if exists snaps_read on storage.objects;
create policy snaps_read on storage.objects for select to authenticated
  using (bucket_id = 'snaps' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.can_see_snap(name)));

-- Only into your own folder. There is no update rule: a sent picture cannot be swapped.
drop policy if exists snaps_write on storage.objects;
create policy snaps_write on storage.objects for insert to authenticated
  with check (bucket_id = 'snaps' and (storage.foldername(name))[1] = (select auth.uid())::text and public.is_allowed_email(auth.jwt() ->> 'email'));

drop policy if exists snaps_remove on storage.objects;
create policy snaps_remove on storage.objects for delete to authenticated
  using (bucket_id = 'snaps' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------- sending ----------

create or replace function public.snap_send(p_path text, p_to uuid[])
returns table (id uuid, receiver uuid)
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  people uuid[];
begin
  if me is null then raise exception 'not signed in'; end if;
  if split_part(p_path, '/', 1) <> me::text then raise exception 'not your file'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'snaps' and o.name = p_path) then raise exception 'no such file'; end if;
  if exists (select 1 from public.snaps s where s.path = p_path) then raise exception 'already sent'; end if;
  -- Friends only, nobody blocked either way. To yourself is fine: that is how you try it.
  select array_agg(distinct u) into people
  from unnest(p_to) u
  where u = me or (public.are_friends(me, u) and not public.is_blocked(me, u));
  if people is null then raise exception 'nobody to send to'; end if;
  if cardinality(people) > 30 then raise exception 'too many people'; end if;
  if (select count(*) from public.snaps s where s.sender = me and s.created_at > now() - interval '1 hour') + cardinality(people) > 200 then
    raise exception 'slow down';
  end if;
  return query
    insert into public.snaps (sender, receiver, path)
    select me, u, p_path from unnest(people) u
    returning snaps.id, snaps.receiver;
end $$;
revoke all on function public.snap_send(text, uuid[]) from public, anon;
grant execute on function public.snap_send(text, uuid[]) to authenticated;

-- ---------- opening ----------

-- The first call opens it and starts the three minutes. After that it is gone.
create or replace function public.snap_open(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  s public.snaps;
begin
  select * into s from public.snaps where id = p_id and receiver = auth.uid() for update;
  if s.id is null then raise exception 'gone'; end if;
  if s.opened_at is null then
    if s.expires_at <= now() then raise exception 'gone'; end if;
    update public.snaps set opened_at = now() where id = p_id;
  elsif s.opened_at <= now() - interval '3 minutes' then
    raise exception 'gone';
  end if;
  return s.path;
end $$;
revoke all on function public.snap_open(uuid) from public, anon;
grant execute on function public.snap_open(uuid) to authenticated;

-- ---------- what is waiting ----------

-- Snaps to me and from me in the last day. Never the path, and never when a
-- friend opened it beyond "opened": the time is only for me.
create or replace function public.snaps_mine()
returns table (id uuid, sender uuid, receiver uuid, created_at timestamptz, expires_at timestamptz, opened boolean)
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return; end if;
  insert into public.snap_people (user_id) values (me)
  on conflict (user_id) do update set seen_at = now() where snap_people.seen_at < now() - interval '1 hour';
  return query
    select s.id, s.sender, s.receiver, s.created_at, s.expires_at, s.opened_at is not null
    from public.snaps s
    where (s.receiver = me or s.sender = me) and s.expires_at > now()
      and not (s.receiver = me and s.sender <> me and public.is_blocked(me, s.sender))
    order by s.created_at desc
    limit 400;
end $$;
revoke all on function public.snaps_mine() from public, anon;
grant execute on function public.snaps_mine() to authenticated;

-- Which of my friends can open a snap.
create or replace function public.snap_friends()
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.user_id from public.snap_people p
  where public.are_friends(auth.uid(), p.user_id) and not public.is_blocked(auth.uid(), p.user_id);
$$;
revoke all on function public.snap_friends() from public, anon;
grant execute on function public.snap_friends() to authenticated;

-- ---------- throwing away ----------

-- My own pictures nobody can open any more, for the app to delete from storage.
create or replace function public.snap_trash()
returns setof text language sql stable security definer set search_path = public as $$
  select s.path from public.snaps s
  where s.sender = auth.uid() and not s.gone
  group by s.path
  having bool_and(s.expires_at <= now() or s.opened_at <= now() - interval '5 minutes')
  limit 100;
$$;
revoke all on function public.snap_trash() from public, anon;
grant execute on function public.snap_trash() to authenticated;

create or replace function public.snap_trashed(p_paths text[])
returns void language sql security definer set search_path = public as $$
  update public.snaps s set gone = true where s.sender = auth.uid() and s.path = any (p_paths);
$$;
revoke all on function public.snap_trashed(text[]) from public, anon;
grant execute on function public.snap_trashed(text[]) to authenticated;

-- The same for everybody's, run by the server (service role) now and then, for
-- people who never open the app again.
create or replace function public.snap_sweep()
returns setof text language sql stable security definer set search_path = public as $$
  select o.name from storage.objects o
  where o.bucket_id = 'snaps' and o.created_at < now() - interval '30 minutes'
    and not exists (
      select 1 from public.snaps s
      where s.path = o.name and s.expires_at > now() and (s.opened_at is null or s.opened_at > now() - interval '5 minutes')
    )
  limit 200;
$$;
revoke all on function public.snap_sweep() from public, anon, authenticated;
grant execute on function public.snap_sweep() to service_role;

create or replace function public.snaps_forget_old()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.snaps where expires_at < now() - interval '2 days';
  return null;
end $$;
revoke all on function public.snaps_forget_old() from public, anon, authenticated;
drop trigger if exists snaps_forget_old on public.snaps;
create trigger snaps_forget_old after insert on public.snaps for each statement execute function public.snaps_forget_old();
