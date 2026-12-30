-- Campus map: where your friends are on campus.
--
-- Nothing is kept unless a person switches the map on. The row holds the NAME
-- of a place (library, mess, n), never an address, and it stops being shown at
-- `until`. A hostel is only ever stored as 'hostel', never which one. x and y
-- are a spot on DockIn's own drawing, only while someone has live location on;
-- they are not GPS coordinates. Hiding deletes the row.
create table if not exists public.campus_places (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  place   text check (place ~ '^[a-z0-9]{1,24}$'),
  x       real check (x between -50 and 800),
  y       real check (y between -60 and 620),
  since   timestamptz not null default now(),
  until   timestamptz not null default now(),
  -- May friends see the block I have class in, from the timetable I share?
  classes boolean not null default true,
  -- The campus character they picked: hair-skin-shirt.
  look    text check (look ~ '^[0-4]-[0-3]-[0-4]$')
);
alter table public.campus_places enable row level security;
create index if not exists campus_places_until_idx on public.campus_places (until) where place is not null or x is not null;

-- The table itself opens only for its owner. Friends go through campus_people().
drop policy if exists campus_places_own on public.campus_places;
create policy campus_places_own on public.campus_places for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and until <= now() + interval '12 hours');

revoke all on public.campus_places from anon;
grant select, insert, update, delete on public.campus_places to authenticated;

-- Me and my accepted friends who have the map on. An expired place never leaves
-- the server: the person is listed, the place is null.
create or replace function public.campus_people()
returns table (user_id uuid, place text, x real, y real, since timestamptz, until timestamptz, classes boolean, look text)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id),
  who as (
    select me.id from me
    union
    select case when f.a = me.id then f.b else f.a end
    from public.friends f, me
    where f.status = 'accepted' and (f.a = me.id or f.b = me.id)
  )
  select p.user_id,
         case when p.until > now() then p.place end,
         case when p.until > now() then p.x end,
         case when p.until > now() then p.y end,
         p.since, p.until, p.classes, p.look
  from who
  join public.campus_places p on p.user_id = who.id
  cross join me
  where p.user_id = me.id or not public.is_blocked(me.id, p.user_id);
$$;
revoke all on function public.campus_people() from public, anon;
grant execute on function public.campus_people() to authenticated;

-- Old places are wiped, not just hidden: any write clears what ran out.
create or replace function public.campus_places_sweep()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  update public.campus_places set place = null, x = null, y = null
  where until < now() - interval '10 minutes' and (place is not null or x is not null);
  return null;
end $$;
revoke all on function public.campus_places_sweep() from public, anon, authenticated;
drop trigger if exists campus_places_sweep on public.campus_places;
create trigger campus_places_sweep after insert or update on public.campus_places
  for each statement execute function public.campus_places_sweep();
