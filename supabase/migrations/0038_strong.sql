-- 0038 · Closing what a hostile student could still do with their own sign-in,
-- and limits that hold across every server. Run once in the Supabase SQL
-- editor. Safe to re-run. supabase/tests/security.sql tries each of these
-- attacks again and must find them all refused.

-- ---------- 1. A friendship can only be accepted, never pointed elsewhere ----------
-- Before: answering a request could also rewrite who it was between, so two
-- accounts of one person were enough to become "friends" with anybody.
drop policy if exists friends_update on public.friends;
create policy friends_update on public.friends for update to authenticated
  using ((a = (select auth.uid()) or b = (select auth.uid())) and requested_by <> (select auth.uid()))
  with check ((a = (select auth.uid()) or b = (select auth.uid())) and requested_by <> (select auth.uid()) and status = 'accepted');
revoke update, insert on public.friends from authenticated;
grant update (status, updated_at) on public.friends to authenticated;

-- A request costs nothing to send, so there is a number a day no real person reaches.
create index if not exists friends_requested_by_idx on public.friends (requested_by, created_at desc);
create or replace function public.friends_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and (
    select count(*) from public.friends
    where requested_by = auth.uid() and created_at > (extract(epoch from now() - interval '1 day') * 1000)::bigint
  ) >= 150 then
    raise exception 'slow_down';
  end if;
  return new;
end $$;
drop trigger if exists friends_limit on public.friends;
create trigger friends_limit before insert on public.friends for each row execute function public.friends_limit();

-- ---------- 2. A message stays where it was sent ----------
-- Only its words, and whether it is deleted, may change afterwards.
revoke update on public.messages from authenticated;
grant update (body, edited_at, deleted_at) on public.messages to authenticated;

-- The server says when it was sent, it is not a place to store files, and nobody types 90 in a minute.
create or replace function public.messages_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- the server itself
  new.created_at := now();
  new.edited_at := null;
  new.deleted_at := null;
  if new.data is not null and octet_length(new.data::text) > 60000 then
    raise exception 'message too large' using errcode = '22001';
  end if;
  if (select count(*) from (
        select 1 from public.messages where author = auth.uid() and created_at > now() - interval '1 minute' limit 90
      ) x) >= 90 then
    raise exception 'slow_down' using errcode = '54000';
  end if;
  return new;
end $$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before insert on public.messages for each row execute function public.messages_guard();

-- ---------- 3. Shared work stays with whom it was shared ----------
revoke update on public.shares from authenticated;
grant update (data, updated_at, deleted_at) on public.shares to authenticated;

-- Reactions, votes and progress: only on something the person can see, also when changed later.
drop policy if exists message_reactions_update on public.message_reactions;
drop policy if exists poll_votes_update on public.poll_votes;
drop policy if exists share_progress_update on public.share_progress;
drop policy if exists share_reactions_update on public.share_reactions;
do $$
declare
  r record;
begin
  -- Whatever the older update policies were called, these replace them.
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and cmd = 'UPDATE' and tablename in ('message_reactions', 'poll_votes', 'share_progress', 'share_reactions') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;
create policy message_reactions_update on public.message_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.can_see_message(message_id, (select auth.uid())));
create policy poll_votes_update on public.poll_votes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.can_see_message(message_id, (select auth.uid())));
create policy share_progress_update on public.share_progress for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.can_see_share(share_id, (select auth.uid())));
create policy share_reactions_update on public.share_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.can_see_share(share_id, (select auth.uid())));

-- ---------- 4. Reports and error notes cannot be used to fill the database ----------
create index if not exists reports_reporter_idx on public.reports (reporter, created_at desc);
create or replace function public.reports_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now();
  if (select count(*) from public.reports where reporter = new.reporter and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You have sent many reports today. Try again tomorrow.';
  end if;
  return new;
end $$;
drop trigger if exists reports_limit on public.reports;
create trigger reports_limit before insert on public.reports for each row execute function public.reports_limit();

create or replace function public.client_errors_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.at := now();
  -- Quietly dropped: a phone in a crash loop must not be told off as well.
  if (select count(*) from (
        select 1 from public.client_errors where user_id = new.user_id and at > now() - interval '1 hour' limit 40
      ) x) >= 40 then
    return null;
  end if;
  return new;
end $$;
drop trigger if exists client_errors_limit on public.client_errors;
create trigger client_errors_limit before insert on public.client_errors for each row execute function public.client_errors_limit();

-- ---------- 5. A phone's notifications follow whoever is signed in on it ----------
-- Before: on a phone handed to someone else, the old owner's messages kept ringing.
create or replace function public.take_push_token(p_token text, p_caps text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if char_length(coalesce(p_token, '')) not between 20 and 4096 then raise exception 'bad token'; end if;
  insert into public.push_tokens (token, user_id, caps, updated_at)
  values (p_token, auth.uid(), left(p_caps, 40), now())
  on conflict (token) do update set user_id = excluded.user_id, caps = excluded.caps, updated_at = excluded.updated_at;
end $$;
revoke all on function public.take_push_token(text, text) from public, anon;
grant execute on function public.take_push_token(text, text) to authenticated;

-- ---------- 6. One counter for every server ----------
-- The website runs on many machines at once; a limit kept in one machine's
-- memory is no limit. Server only.
create table if not exists public.rate_hits (
  key    text primary key check (char_length(key) <= 200),
  n      int not null,
  until  timestamptz not null
);
create index if not exists rate_hits_until_idx on public.rate_hits (until);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from anon, authenticated;

-- True while `p_key` has been used at most `p_limit` times in its window.
create or replace function public.rate_ok(p_key text, p_limit int, p_secs int)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  used int;
begin
  insert into public.rate_hits as r (key, n, until)
  values (left(p_key, 200), 1, now() + make_interval(secs => p_secs))
  on conflict (key) do update set
    n     = case when r.until < now() then 1 else r.n + 1 end,
    until = case when r.until < now() then excluded.until else r.until end
  returning n into used;
  if random() < 0.005 then delete from public.rate_hits where until < now() - interval '1 hour'; end if;
  return used <= p_limit;
end $$;
revoke all on function public.rate_ok(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_ok(text, int, int) to service_role;

-- ---------- 7. Nobody who is not signed in calls anything ----------
-- Every function already checks; this takes away the door itself.
do $$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
             and p.proname not in ('log_notice', 'ping_device', 'allowed_domain', 'is_allowed_email') loop
    execute format('grant execute on function %s to authenticated, service_role', f);
    execute format('revoke execute on function %s from public, anon', f);
  end loop;
  -- A function that names no schema path could be led to somebody else's table.
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proconfig is null and p.prokind = 'f' loop
    execute format('alter function %s set search_path = public', f);
  end loop;
end $$;
alter default privileges in schema public revoke execute on functions from public, anon;
-- These are for the server and the admin functions only.
revoke all on public.admins, public.admin_audit, public.allowed_emails, public.broadcasts, public.broadcast_receipts,
  public.downloads, public.events, public.identity_events, public.user_days, public.user_seen from anon, authenticated;

-- ---------- 8. Deleting an account does not read whole tables ----------
create index if not exists message_reactions_user_idx on public.message_reactions (user_id);
create index if not exists poll_votes_user_idx on public.poll_votes (user_id);
create index if not exists share_reactions_user_idx on public.share_reactions (user_id);
create index if not exists share_progress_user_idx on public.share_progress (user_id);
create index if not exists practice_submissions_user_idx on public.practice_submissions (user_id);
create index if not exists practice_assignments_by_idx on public.practice_assignments (created_by);
create index if not exists snap_story_views_viewer_idx on public.snap_story_views (viewer);
create index if not exists groups_owner_idx on public.groups (owner);
create index if not exists blocks_blocked_idx on public.blocks (blocked);
