-- 0040 · DockIn Admin at 20,000 students.
--
--   risk_table()     every account's warning signs worked out together. The list of
--                    suspicious accounts used to ask ten questions per student.
--   admin_social()   chat, friends, snaps, the campus map: how many, never what.
--   flags            + 'map' and 'snaps', two more switches the apps obey.
--
-- Run once in the Supabase SQL editor (after 0039). Safe to run again.

-- ============================================================== warning signs, all at once

/** The same signals, weights and words as risk_signals(uid), for everybody in one go. */
create or replace function public.risk_table()
returns table (uid uuid, signals jsonb)
language sql stable security definer set search_path = public, auth as $$
  with att as (
    select user_id, count(*) as n from public.identity_events where kind in ('already_linked', 'conflict') and user_id is not null group by 1
  ), rep as (
    select target, count(distinct reporter) as n from public.reports where status = 'open' group by 1
  ), msg as (
    select author, count(*) filter (where created_at > now() - interval '1 hour') as h, count(*) as d
    from public.messages where created_at > now() - interval '1 day' group by 1
  ), b as (
    select u.id, u.created_at, split_part(u.email, '@', 1) as username, i.enrollment, i.camu_name, p.name, p.year,
           public.name_words(p.name) as pw, public.name_words(i.camu_name) as cw,
           nullif(substring(i.enrollment from '^[A-Z]{1,2}([0-9]{2})'), '')::int as batch,
           (extract(year from public.ist_today())::int - 2000) + case when extract(month from public.ist_today()) >= 7 then 1 else 0 end as yr,
           coalesce(att.n, 0) as attempts, coalesce(rep.n, 0) as reporters,
           coalesce(msg.h, 0) >= 60 or coalesce(msg.d, 0) >= 400 as spam,
           exists (select 1 from public.bans x where x.user_id = u.id and x.until is not null and x.until <= now()) as before,
           s.last_seen
    from auth.users u
    left join public.identities i on i.user_id = u.id
    left join public.profiles p on p.user_id = u.id
    left join public.user_seen s on s.user_id = u.id
    left join att on att.user_id = u.id
    left join rep on rep.target = u.id
    left join msg on msg.author = u.id
  )
  select b.id,
    case when b.enrollment is not null and coalesce(b.camu_name, '') <> '' and coalesce(b.name, '') <> ''
              and cardinality(b.pw) > 0 and cardinality(b.cw) > 0 and not (b.pw && b.cw)
      then jsonb_build_array(jsonb_build_object('id', 'name_mismatch', 'w', 35,
        'text', format('Profile says "%s" but MyCamu says %s is "%s"', b.name, b.enrollment, b.camu_name))) else '[]'::jsonb end
    || case when b.attempts > 0
      then jsonb_build_array(jsonb_build_object('id', 'link_attempt', 'w', 40,
        'text', format('Tried to verify with someone else''s MyCamu or enrollment %s time%s', b.attempts, case when b.attempts = 1 then '' else 's' end))) else '[]'::jsonb end
    || case when b.enrollment is null and b.created_at < now() - interval '1 day'
      then jsonb_build_array(jsonb_build_object('id', 'unverified', 'w', 20, 'text', 'Never confirmed with MyCamu')) else '[]'::jsonb end
    || case when b.enrollment is not null and lower(b.username) <> lower(b.enrollment)
      then jsonb_build_array(jsonb_build_object('id', 'username_mismatch', 'w', 15,
        'text', format('Verified as %s but the username is %s', b.enrollment, b.username))) else '[]'::jsonb end
    || case when b.batch is not null and b.year is not null and abs(b.year - (b.yr - b.batch)) >= 2
      then jsonb_build_array(jsonb_build_object('id', 'year_mismatch', 'w', 10,
        'text', format('Says year %s, but batch 20%s should be in year %s', b.year, lpad(b.batch::text, 2, '0'), b.yr - b.batch))) else '[]'::jsonb end
    || case when b.reporters > 0
      then jsonb_build_array(jsonb_build_object('id', 'reported', 'w', least(45, 15 * b.reporters),
        'text', format('Reported by %s student%s (open)', b.reporters, case when b.reporters = 1 then '' else 's' end))) else '[]'::jsonb end
    || case when b.spam then jsonb_build_array(jsonb_build_object('id', 'spam', 'w', 25, 'text', 'Sending messages unusually fast')) else '[]'::jsonb end
    || case when b.before then jsonb_build_array(jsonb_build_object('id', 'banned_before', 'w', 10, 'text', 'Was suspended before')) else '[]'::jsonb end
    || case when b.last_seen is null and b.created_at < now() - interval '3 days'
      then jsonb_build_array(jsonb_build_object('id', 'ghost', 'w', 5, 'text', 'Signed up but never opened the app')) else '[]'::jsonb end
  from b
$$;
revoke all on function public.risk_table() from public, anon, authenticated;

/** Every account with at least one signal, worst first, plus how many have each. */
create or replace function public.admin_risk(p_min int default 1, p_limit int default 200)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare r jsonb;
begin
  perform public.assert_admin();
  with scored as (
    select u.id, split_part(u.email, '@', 1) as username, u.created_at,
           coalesce(p.name, '') as name, i.enrollment, i.camu_name, s.last_seen, s.platform, s.app_version,
           rt.signals,
           exists (select 1 from public.bans b where b.user_id = u.id and (b.until is null or b.until > now())) as banned
    from public.risk_table() rt
    join auth.users u on u.id = rt.uid
    left join public.profiles p on p.user_id = u.id
    left join public.identities i on i.user_id = u.id
    left join public.user_seen s on s.user_id = u.id
  ), ranked as (
    select *, public.risk_score(signals) as score from scored
  )
  select jsonb_build_object(
    'checked', (select count(*) from ranked),
    'flagged', (select count(*) from ranked where score >= greatest(p_min, 1)),
    'high', (select count(*) from ranked where score >= 50),
    'medium', (select count(*) from ranked where score >= 25 and score < 50),
    'by_signal', (
      select coalesce(jsonb_object_agg(sid, n), '{}'::jsonb) from (
        select s->>'id' as sid, count(*) as n from ranked, jsonb_array_elements(signals) s group by 1) x),
    'rows', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select id, username, name, enrollment, camu_name, created_at, last_seen, platform, app_version, banned, score, signals
      from ranked where score >= greatest(p_min, 1)
      order by score desc, last_seen desc nulls last
      limit least(greatest(p_limit, 1), 500)) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;
grant execute on function public.admin_risk(int, int) to authenticated;

create or replace function public.admin_users2(
  p_q text default '', p_filter text default 'all', p_sort text default 'recent', p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare
  r jsonb;
  q text := lower(coalesce(trim(p_q), ''));
  latest int[];
begin
  perform public.assert_admin();
  select max(public.version_key(app_version)) into latest
  from public.user_seen where platform = 'android' and coalesce(channel, 'stable') <> 'preview' and app_version is not null;
  with base as (
    select
      u.id, split_part(u.email, '@', 1) as username, u.created_at, u.last_sign_in_at,
      coalesce(p.name, '') as name, p.code, p.branch, p.year, p.section, p.avatar,
      i.enrollment, i.camu_name, i.verified_at,
      s.last_seen, s.first_seen, s.opens, s.platform, s.app_version, s.channel, s.camu, s.lms, s.notifications,
      exists (select 1 from public.push_tokens t where t.user_id = u.id) as push,
      exists (select 1 from public.push_tokens t where t.user_id = u.id and t.caps like '%data1%') as push_instant,
      (select count(*) from public.reports rp where rp.target = u.id and rp.status = 'open') as reports,
      b.reason as ban_reason, b.until as ban_until,
      (b.user_id is not null and (b.until is null or b.until > now())) as banned,
      (s.platform = 'android' and coalesce(s.channel, 'stable') <> 'preview' and s.app_version is not null
        and latest is not null and public.version_key(s.app_version) < latest) as outdated
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.identities i on i.user_id = u.id
    left join public.user_seen s on s.user_id = u.id
    left join public.bans b on b.user_id = u.id
  ), picked as (
    select * from base
    where (q = '' or lower(username) like '%' || q || '%' or lower(name) like '%' || q || '%'
           or lower(coalesce(code, '')) like '%' || q || '%' or lower(coalesce(enrollment, '')) like '%' || q || '%'
           or lower(coalesce(camu_name, '')) like '%' || q || '%' or id::text = q)
      and case p_filter
        when 'online' then last_seen > now() - interval '5 minutes'
        when 'active' then last_seen > now() - interval '7 days'
        when 'inactive' then last_seen is null or last_seen < now() - interval '7 days'
        when 'new' then created_at > now() - interval '7 days'
        when 'android' then platform = 'android'
        when 'web' then platform = 'web'
        when 'verified' then enrollment is not null
        when 'unverified' then enrollment is null
        when 'no_camu' then camu is not true
        when 'no_push' then not push
        when 'outdated' then outdated
        when 'reported' then reports > 0
        when 'banned' then banned
        when 'risky' then id in (select rt.uid from public.risk_table() rt where public.risk_score(rt.signals) >= 25)
        else true end
  ), ordered as (
    select picked.*, row_number() over (
      order by
        case when p_sort = 'name' then lower(name) end asc nulls last,
        case when p_sort = 'joined' then created_at end desc nulls last,
        case when p_sort = 'opens' then opens end desc nulls last,
        coalesce(last_seen, created_at) desc,
        id) as ord
    from picked
  ), page as (
    select * from ordered
    where ord > greatest(p_offset, 0) and ord <= greatest(p_offset, 0) + least(greatest(p_limit, 1), 200)
  )
  select jsonb_build_object(
    'total', (select count(*) from picked),
    'latest_version', (select app_version from public.user_seen where public.version_key(app_version) = latest limit 1),
    'rows', coalesce((select jsonb_agg((to_jsonb(x) - 'ord') || jsonb_build_object('risk', public.risk_score(public.risk_signals(x.id))) order by x.ord)
      from page x), '[]'::jsonb)
  ) into r;
  return r;
end $$;
grant execute on function public.admin_users2(text, text, text, int, int) to authenticated;

-- ============================================================== the social side

/**
 * Chats, friends, snaps and the map, as counts. Never who wrote what, where
 * anybody is, or what a snap shows.
 */
create or replace function public.admin_social(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare
  today date := public.ist_today();
  span int := least(greatest(p_days, 1), 90);
  since timestamptz := public.ist_start(today - span + 1);
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'days', span,
    'messages', (select count(*) from public.messages where created_at >= since),
    'writers', (select count(distinct author) from public.messages where created_at >= since),
    'friendships', (select count(*) from public.friends where status = 'accepted'),
    'groups', (select count(distinct group_id) from public.group_members),
    'snappers', (select count(*) from public.snap_people),
    'snaps_2d', (select count(*) from public.snaps),
    'snaps_opened_2d', (select count(*) from public.snaps where opened_at is not null),
    'stories', (select count(*) from public.snap_stories where expires_at > now()),
    'streak_pairs', (select count(distinct (a, b)) from public.snap_days where day > today - span and by_a and by_b),
    'map_on', (select count(*) from public.campus_places),
    'map_now', (select count(*) from public.campus_places where until > now() and (place is not null or x is not null)),
    'web_push', (select count(distinct user_id) from public.web_push_subs),
    'camu_links', (select count(*) from public.camu_creds),
    'camu_ok_7d', (select count(*) from public.camu_creds where last_ok > now() - interval '7 days'),
    'lms_links', (select count(*) from public.lms_creds),
    'lms_ok_7d', (select count(*) from public.lms_creds where last_ok > now() - interval '7 days'),
    'series', (
      select jsonb_agg(jsonb_build_object('d', d.d, 'n', coalesce(m.n, 0), 'people', coalesce(m.people, 0)) order by d.d)
      from (select today - g as d from generate_series(0, span - 1) g) d
      left join (select (created_at at time zone 'Asia/Kolkata')::date as d, count(*) n, count(distinct author) people
                 from public.messages where created_at >= since group by 1) m on m.d = d.d)
  );
end $$;
revoke all on function public.admin_social(int) from public, anon;
grant execute on function public.admin_social(int) to authenticated;

-- ============================================================== two more switches

/** Kill-switches → true/false. Owner only. Anything left out stays on. */
create or replace function public.admin_set_flags(p_value jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare clean jsonb := '{}'::jsonb; k text;
begin
  perform public.assert_admin(true);
  foreach k in array array['outpass', 'self_approval', 'lms_submit', 'voice', 'map', 'snaps'] loop
    if jsonb_typeof(p_value->k) = 'boolean' then clean := clean || jsonb_build_object(k, p_value->k); end if;
  end loop;
  insert into public.app_config (key, value, updated_at) values ('flags', clean, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.audit('flags.set', null, clean);
  return clean;
end $$;
grant execute on function public.admin_set_flags(jsonb) to authenticated;
