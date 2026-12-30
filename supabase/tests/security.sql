-- What a hostile student could try with their own sign-in. Every line must hold.
-- Run by scripts/db-check.sh on a throwaway local database, never on the real one.
\set ON_ERROR_STOP 1
\set QUIET 1
create schema if not exists t;
grant usage on schema t to authenticated, anon;
create or replace function t.id(n int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function t.dm(a int, b int) returns text language sql immutable as $$ select 'd:' || t.id(least(a, b)) || ':' || t.id(greatest(a, b)) $$;
-- Runs `q` as student `u` and says what came of it: the number of rows, or the refusal.
create or replace function t.try(u int, q text, who text default 'authenticated') returns text language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', t.id(u)::text, true), set_config('request.jwt.claims', json_build_object('email', 'u' || u || '@dockin.app')::text, true);
  begin
    execute 'set local role ' || who;
    execute q;
    get diagnostics n = row_count;
  exception when others then
    reset role;
    perform set_config('request.jwt.claim.sub', '', true);
    return 'refused: ' || sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
  return n::text;
end $$;
create or replace function t.must(what text, got text, want text) returns void language plpgsql as $$
begin
  if got not like want then raise exception 'NOT SAFE: % (got "%", wanted "%")', what, got, want; end if;
  raise notice 'ok   %', what;
end $$;

begin;
insert into auth.users (id, email) select t.id(i), 'u' || i || '@dockin.app' from generate_series(1, 9) i;
insert into public.profiles (user_id, code, name) select t.id(i), 'CODE000' || i, 'User' || i from generate_series(1, 9) i;
-- 1 and 2 are friends. 3, a second account of 2, has asked 2. 6 knows nobody. 1 and 6 share a group. 4 has blocked 1.
insert into public.friends (a, b, requested_by, status) values (t.id(1), t.id(2), t.id(1), 'accepted'), (t.id(2), t.id(3), t.id(3), 'pending');
insert into public.blocks values (t.id(4), t.id(1));
insert into public.groups (id, name, code, owner) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Secret', 'GRPC01', t.id(6));
insert into public.group_members (group_id, user_id) values ('aaaaaaaa-0000-4000-8000-000000000001', t.id(6)), ('aaaaaaaa-0000-4000-8000-000000000001', t.id(1));
insert into public.messages (id, thread, author, body) values ('bbbbbbbb-0000-4000-8000-000000000001', t.dm(1, 2), t.id(2), 'hi'), ('bbbbbbbb-0000-4000-8000-000000000002', 'g:aaaaaaaa-0000-4000-8000-000000000001', t.id(6), 'secret');
insert into public.shares (id, author, data) values ('cccccccc-0000-4000-8000-000000000001', t.id(2), '{}');
insert into public.push_tokens (token, user_id) values ('phone-of-6-aaaaaaaaaaaa', t.id(6));
insert into public.sync_records (user_id, kind, id, updated_at, data) values (t.id(6), 'task', 'x', 1, '{}');
insert into public.camu_creds (user_id, email, pwd_enc) values (t.id(6), 'a@b.c', 'x');

-- friendship
select t.must('a request cannot be turned into friendship with a stranger', t.try(2, format('update public.friends set a = %L, b = %L, status = ''accepted'' where status = ''pending''', t.id(2), t.id(6))), 'refused%');
select t.must('nobody writes a friendship directly', t.try(2, format('insert into public.friends (a, b, requested_by, status) values (%L, %L, %L, ''accepted'')', t.id(2), t.id(6), t.id(6))), 'refused%');
select t.must('the one who asked cannot accept', t.try(3, 'update public.friends set status = ''accepted'' where status = ''pending'''), '0');
select t.must('the one who was asked can', t.try(2, 'update public.friends set status = ''accepted'', updated_at = 5 where status = ''pending'''), '1');
select t.must('a stranger''s profile is not readable', t.try(2, 'select 1 from public.profiles where code = ''CODE0006'''), '0');
select t.must('a blocked person cannot ask again', t.try(1, 'select public.add_friend(''CODE0004'')'), 'refused%');
-- messages
select t.must('a group of others cannot be read', t.try(2, 'select 1 from public.messages where body = ''secret'''), '0');
select t.must('nor written to', t.try(2, 'insert into public.messages (thread, body) values (''g:aaaaaaaa-0000-4000-8000-000000000001'', ''x'')'), 'refused%');
select t.must('a message cannot be moved into it', t.try(2, 'update public.messages set thread = ''g:aaaaaaaa-0000-4000-8000-000000000001'''), 'refused%');
select t.must('nobody writes in another''s name', t.try(2, format('insert into public.messages (thread, author, body) values (%L, %L, ''x'')', t.dm(1, 2), t.id(1))), 'refused%');
select t.must('nobody edits another''s message', t.try(1, 'update public.messages set body = ''x'' where body = ''hi'''), '0');
select t.must('own words can be edited', t.try(2, 'update public.messages set body = ''hello'', edited_at = now() where body = ''hi'''), '1');
select t.must('a message is no file store', t.try(2, format('insert into public.messages (thread, kind, data) values (%L, ''task'', jsonb_build_object(''x'', repeat(''a'', 100000)))', t.dm(1, 2))), 'refused%');
select t.must('no flood of messages', t.try(2, format('insert into public.messages (thread, body) select %L, ''x'' from generate_series(1, 500)', t.dm(1, 2))), 'refused%slow_down%');
select t.must('no message from the future', t.try(2, format('insert into public.messages (thread, body, created_at) values (%L, ''late'', ''2099-01-01'')', t.dm(1, 2))), '1');
select t.must('  its time is the server''s', (select count(*)::text from public.messages where created_at > now()), '0');
-- shared work, reactions
select t.must('own work cannot be pushed into a group of others', t.try(2, 'update public.shares set group_id = ''aaaaaaaa-0000-4000-8000-000000000001'''), 'refused%');
select t.must('a reaction', t.try(2, format('insert into public.message_reactions (message_id, user_id, emoji) values (''bbbbbbbb-0000-4000-8000-000000000001'', %L, ''x'')', t.id(2))), '1');
select t.must('  cannot move to a message they cannot see', t.try(2, 'update public.message_reactions set message_id = ''bbbbbbbb-0000-4000-8000-000000000002'''), 'refused%');
-- private data
select t.must('another''s backup', t.try(2, 'select 1 from public.sync_records'), '0');
select t.must('another''s phone', t.try(2, 'select 1 from public.push_tokens'), '0');
select t.must('saved MyCamu sign-ins', t.try(6, 'select 1 from public.camu_creds'), 'refused%');
select t.must('saved LMS sign-ins', t.try(6, 'select 1 from public.lms_creds'), 'refused%');
select t.must('who confirmed which enrollment', t.try(2, 'select 1 from public.identities'), '0');
select t.must('claiming an enrollment directly', t.try(2, format('insert into public.identities values (%L, ''S25CSEU0001'', repeat(''a'', 24), ''x'')', t.id(2))), 'refused%');
select t.must('making oneself admin', t.try(2, format('insert into public.admins (user_id, role) values (%L, ''owner'')', t.id(2))), 'refused%');
select t.must('lifting one''s own ban', t.try(2, 'delete from public.bans'), '0');
select t.must('the server''s own counter', t.try(2, 'select public.rate_ok(''x'', 1, 1)'), 'refused%');
-- floods
select t.must('no flood of reports', t.try(2, format('insert into public.reports (reason, target) select ''spam'', %L from generate_series(1, 500)', t.id(6))), 'refused%');
select t.must('no flood of error notes', t.try(2, 'insert into public.client_errors (message) select ''x'' from generate_series(1, 5000)'), '%');
select t.must('  only the first are kept', (select (count(*) <= 40)::text from public.client_errors), 'true');
-- a phone changes hands
select t.must('a phone follows who is signed in on it', t.try(2, 'select public.take_push_token(''phone-of-6-aaaaaaaaaaaa'')'), '1');
select t.must('  and no longer rings for the last one', (select user_id::text from public.push_tokens), t.id(2)::text);

-- every function, as nobody; every admin function, as a plain student
do $$
declare f record; got text; open text := '';
begin
  for f in select p.oid::regprocedure as name, p.proname, p.proargtypes from pg_proc p where pronamespace = 'public'::regnamespace and prokind = 'f' and prorettype <> 'trigger'::regtype loop
    if has_function_privilege('anon', f.name, 'execute') and f.proname not in ('log_notice', 'ping_device', 'allowed_domain', 'is_allowed_email') then open := open || ' anon:' || f.proname; end if;
    if f.proname like 'admin\_%' and f.proname <> 'admin_role' then
      got := t.try(2, format('select public.%I(%s)', f.proname, (select coalesce(string_agg('null::' || format_type(x, null), ',' order by o), '') from unnest(f.proargtypes) with ordinality y (x, o))));
      if got not like 'refused%not allowed%' then open := open || ' student:' || f.proname; end if;
    end if;
  end loop;
  perform t.must('functions open to the wrong people', coalesce(nullif(open, ''), 'none'), 'none');
end $$;
-- every table is behind its rules
select t.must('tables without row level security', (select coalesce(string_agg(relname, ' '), 'none') from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity), 'none');
rollback;
begin;
-- one counter
do $$ declare ok int := 0; begin for i in 1..10 loop if public.rate_ok('test', 3, 60) then ok := ok + 1; end if; end loop; perform t.must('a limit of 3 lets 3 through', ok::text, '3'); end $$;
rollback;
drop schema t cascade;
