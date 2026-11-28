-- Server-side LMS (Moodle) link: a student connects their LMS id/password once,
-- and DockIn's server fetches their to-do list and hands assignments in on their
-- behalf — so iPhone and any browser get the LMS feature, not just Android.
--
-- The password is stored ENCRYPTED (AES-256-GCM, same server key as MyCamu,
-- CAMU_ENC_KEY), and so is the web-service token. RLS is on with NO policies, so
-- only the service role (the API routes) can ever read a row — no client can.

create table if not exists public.lms_creds (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  username    text not null,
  -- AES-256-GCM: iv:ciphertext:tag, all base64. Decrypts only with CAMU_ENC_KEY.
  pwd_enc     text not null,
  -- The Moodle web-service token (app door), encrypted like the password and
  -- reused until the LMS says it expired, so we don't sign in on every call.
  token_enc   text,
  token_at    timestamptz,
  name        text,
  linked_at   timestamptz not null default now(),
  last_ok     timestamptz
);

alter table public.lms_creds enable row level security;
-- No policies on purpose: service role only.

revoke all on public.lms_creds from anon, authenticated;

-- How many students have linked the LMS server-side (for the admin overview).
create or replace function public.admin_lms_links()
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'linked', (select count(*) from public.lms_creds),
    'active_7d', (select count(*) from public.lms_creds where last_ok > now() - interval '7 days')
  );
end $$;
grant execute on function public.admin_lms_links() to authenticated;
