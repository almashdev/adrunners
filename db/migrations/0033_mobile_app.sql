-- The native app (Expo, apps/adrunners-native): its sessions and phone alert registrations. Ported in shape from the Ajar
-- build (its mobile API, version 1): an opaque bearer token minted at sign-in, only the SHA-256 of it stored here (there is
-- no JWT, so no algorithm to confuse: security checklist 8), at most 5 phones signed in at once per account, 90 days,
-- ended at once when the account is closed or the person signs out. A phone alert registration is one row per device token.
-- New build for AdRunners: no reference platform row covers it; see docs/changes/r48-port.md.

create table app.mobile_session (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  auth_id      uuid not null,
  platform     text not null check (platform in ('ios', 'android')),
  device       text not null check (length(device) between 1 and 80),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  revoked_at   timestamptz
);
create index mobile_session_auth on app.mobile_session (auth_id) where revoked_at is null;
alter table app.mobile_session enable row level security;
revoke all on app.mobile_session from public, anon, authenticated;

create table app.push_device (
  token       text primary key check (length(token) between 20 and 4096),
  auth_id     uuid not null,
  platform    text not null check (platform in ('ios', 'android')),
  device      text not null check (length(device) between 1 and 80),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index push_device_auth on app.push_device (auth_id) where active;
alter table app.push_device enable row level security;
revoke all on app.push_device from public, anon, authenticated;

-- a new phone signs in: the oldest of more than five is ended
create function app.mobile_session_create(p_auth uuid, p_hash text, p_platform text, p_device text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.mobile_session (token_sha256, auth_id, platform, device) values (p_hash, p_auth, p_platform, left(coalesce(nullif(btrim(p_device), ''), 'Phone'), 80));
  update app.mobile_session set revoked_at = now() where auth_id = p_auth and revoked_at is null
    and token_sha256 not in (select token_sha256 from app.mobile_session where auth_id = p_auth and revoked_at is null order by created_at desc limit 5);
end $$;

-- the account a token belongs to, or null (unknown, ended, older than 90 days, or the account is gone)
create function app.mobile_session_auth(p_hash text) returns uuid language plpgsql security definer set search_path = app, pg_temp as $$
declare v_auth uuid;
begin
  select s.auth_id into v_auth from app.mobile_session s join app.advertiser a on a.auth_user_id = s.auth_id and not a.blocked
   where s.token_sha256 = p_hash and s.revoked_at is null and s.created_at > now() - interval '90 days';
  if v_auth is null then return null; end if;
  update app.mobile_session set last_used_at = now() where token_sha256 = p_hash and last_used_at < now() - interval '1 minute';
  return v_auth;
end $$;

create function app.mobile_session_end(p_hash text) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.mobile_session set revoked_at = now() where token_sha256 = p_hash and revoked_at is null $$;

create function app.push_device_save(p_auth uuid, p_token text, p_platform text, p_device text) returns void
language sql security definer set search_path = app, pg_temp as $$
  insert into app.push_device (token, auth_id, platform, device) values (p_token, p_auth, p_platform, left(coalesce(nullif(btrim(p_device), ''), 'Phone'), 80))
  on conflict (token) do update set auth_id = excluded.auth_id, platform = excluded.platform, device = excluded.device, active = true, updated_at = now() $$;

create function app.push_device_remove(p_auth uuid, p_token text) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.push_device set active = false, updated_at = now() where auth_id = p_auth and (p_token is null or token = p_token) $$;

-- the daily clean-up: ended and old sessions, phones that stopped
create function app.mobile_purge() returns integer language sql security definer set search_path = app, pg_temp as $$
  with s as (delete from app.mobile_session where revoked_at < now() - interval '30 days' or created_at < now() - interval '120 days' returning 1),
       d as (delete from app.push_device where not active and updated_at < now() - interval '30 days' returning 1)
  select (select count(*) from s)::integer + (select count(*) from d)::integer $$;

revoke all on function app.mobile_session_create(uuid, text, text, text), app.mobile_session_auth(text), app.mobile_session_end(text), app.push_device_save(uuid, text, text, text),
  app.push_device_remove(uuid, text), app.mobile_purge() from public, anon, authenticated;
grant execute on function app.mobile_session_create(uuid, text, text, text), app.mobile_session_auth(text), app.mobile_session_end(text), app.push_device_save(uuid, text, text, text),
  app.push_device_remove(uuid, text), app.mobile_purge() to service_role;

update app.schema_marker set version = 33, applied_at = now();
