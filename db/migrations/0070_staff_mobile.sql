-- Staff sign-in in the native app (REQ-094). The hub offers browser sign-in only, so the app opens the phone's own browser at
-- /sso/start?app=1 with a PKCE challenge (S256). After the usual hub checks (signature, nonce, used once, second step, known
-- role, active staff row) the callback stores a one-time code here (only its SHA-256, 60 seconds, used once) and sends the
-- browser to the app's own address. The app trades the code and its verifier for a staff token: an opaque 32-byte value of
-- which only the SHA-256 is stored. A token lives at most 12 hours (the site's session lifetime), keeps the hub's assurance
-- level and second-step time for money step-up, and stops at once when the person signs out, an Admin switches the staff row
-- off, or the hub session is in app.revoked_sessions. Every sign-in and sign-out is in the audit log.

create table app.staff_sso_code (
  code_sha256 text primary key check (code_sha256 ~ '^[0-9a-f]{64}$'),
  challenge   text not null check (challenge ~ '^[A-Za-z0-9_-]{43}$'),
  staff_id    uuid not null references app.staff (id) on delete cascade,
  sid         text not null check (length(sid) between 1 and 200),
  role        text not null,
  functions   text[] not null default '{}',
  aal         text not null check (aal = 'aal2'),
  sfa         bigint not null,
  mv          bigint not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '60 seconds'
);
create index staff_sso_code_expires on app.staff_sso_code (expires_at);
create index staff_sso_code_staff on app.staff_sso_code (staff_id);
alter table app.staff_sso_code enable row level security;
revoke all on app.staff_sso_code from public, anon, authenticated;

create table app.staff_mobile_session (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  staff_id     uuid not null references app.staff (id) on delete cascade,
  sid          text not null check (length(sid) between 1 and 200),
  role         text not null,
  functions    text[] not null default '{}',
  aal          text not null,
  sfa          bigint not null,
  mv           bigint not null,
  platform     text not null check (platform in ('ios', 'android')),
  device       text not null check (length(device) between 1 and 80),
  checked_at   timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '12 hours',
  last_used_at timestamptz not null default now(),
  revoked_at   timestamptz
);
create index staff_mobile_session_staff on app.staff_mobile_session (staff_id) where revoked_at is null;
alter table app.staff_mobile_session enable row level security;
revoke all on app.staff_mobile_session from public, anon, authenticated;

-- as app.mobile_session: row level security with no policy and no grant, so only the functions below reach the rows

-- the callback, after every hub check passed: a one-time code for this staff row (only while the row is active)
create function app.staff_sso_code_create(p_hash text, p_challenge text, p_staff uuid, p_sid text, p_role text, p_functions text[], p_aal text, p_sfa bigint, p_mv bigint) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.staff_sso_code where expires_at < now();
  if p_aal is distinct from 'aal2' then return false; end if;
  if not exists (select 1 from app.staff where id = p_staff and active) then return false; end if;
  if exists (select 1 from app.revoked_sessions where sid = p_sid) then return false; end if;
  insert into app.staff_sso_code (code_sha256, challenge, staff_id, sid, role, functions, aal, sfa, mv)
    values (p_hash, p_challenge, p_staff, p_sid, p_role, coalesce(p_functions, '{}'), p_aal, p_sfa, p_mv);
  return true;
end $$;

-- the app trades the code (used once, even when the verifier is wrong) and the verifier's S256 for a token
create function app.staff_mobile_exchange(p_code text, p_challenge text, p_token text, p_platform text, p_device text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.staff_sso_code;
begin
  delete from app.staff_sso_code where code_sha256 = p_code returning * into c;
  if c.code_sha256 is null or c.expires_at < now() or c.challenge is distinct from p_challenge then
    insert into app.audit_log (actor, action, subject, detail) values (coalesce(c.staff_id::text, 'unknown'), 'staff_app_sign_in_refused', 'staff_mobile_session',
      jsonb_build_object('why', case when c.code_sha256 is null then 'unknown code' when c.expires_at < now() then 'code expired' else 'verifier' end));
    return null;
  end if;
  if not exists (select 1 from app.staff where id = c.staff_id and active) or exists (select 1 from app.revoked_sessions where sid = c.sid) then
    insert into app.audit_log (actor, action, subject, detail) values (c.staff_id::text, 'staff_app_sign_in_refused', 'staff_mobile_session', jsonb_build_object('why', 'access off'));
    return null;
  end if;
  insert into app.staff_mobile_session (token_sha256, staff_id, sid, role, functions, aal, sfa, mv, platform, device)
    values (p_token, c.staff_id, c.sid, c.role, c.functions, c.aal, c.sfa, c.mv, case when p_platform = 'android' then 'android' else 'ios' end, left(coalesce(nullif(btrim(p_device), ''), 'Phone'), 80));
  -- at most five phones per person: the oldest beyond that is ended; old rows are cleared
  update app.staff_mobile_session set revoked_at = now() where staff_id = c.staff_id and revoked_at is null
    and token_sha256 not in (select token_sha256 from app.staff_mobile_session where staff_id = c.staff_id and revoked_at is null order by created_at desc limit 5);
  delete from app.staff_mobile_session where expires_at < now() - interval '30 days';
  update app.staff set last_sign_in_at = now() where id = c.staff_id;
  insert into app.audit_log (actor, action, subject, detail) values (c.staff_id::text, 'staff_app_sign_in', 'staff_mobile_session', jsonb_build_object('role', c.role, 'platform', p_platform));
  return jsonb_build_object('staff_id', c.staff_id, 'role', c.role);
end $$;

-- the staff behind a token, or null: unknown, ended, past 12 hours, the row switched off or the hub session revoked
create function app.staff_mobile_auth(p_hash text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb;
begin
  select jsonb_build_object('staff_id', s.staff_id, 'sid', s.sid, 'role', st.role, 'session_role', s.role, 'functions', to_jsonb(s.functions), 'aal', s.aal, 'sfa', s.sfa, 'mv', s.mv,
      'checked_at', extract(epoch from s.checked_at)::bigint, 'exp', extract(epoch from s.expires_at)::bigint, 'name', st.name, 'owner', st.owner)
    into r
    from app.staff_mobile_session s join app.staff st on st.id = s.staff_id and st.active
   where s.token_sha256 = p_hash and s.revoked_at is null and s.expires_at > now()
     and not exists (select 1 from app.revoked_sessions v where v.sid = s.sid);
  if r is null then return null; end if;
  update app.staff_mobile_session set last_used_at = now() where token_sha256 = p_hash and last_used_at < now() - interval '1 minute';
  return r;
end $$;

-- a good hub check moves the token on (role, functions and second-step time as the hub says)
create function app.staff_mobile_checked(p_hash text, p_role text, p_functions text[], p_sfa bigint, p_mv bigint) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.staff_mobile_session set checked_at = now(), role = p_role, functions = coalesce(p_functions, '{}'), sfa = p_sfa, mv = p_mv
   where token_sha256 = p_hash and revoked_at is null $$;

-- sign-out on the phone, or the hub said the person is no longer active
create function app.staff_mobile_end(p_hash text, p_reason text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_staff uuid;
begin
  update app.staff_mobile_session set revoked_at = now() where token_sha256 = p_hash and revoked_at is null returning staff_id into v_staff;
  if v_staff is not null then
    insert into app.audit_log (actor, action, subject, detail) values (v_staff::text, 'staff_app_sign_out', 'staff_mobile_session', jsonb_build_object('reason', left(coalesce(p_reason, ''), 60)));
  end if;
end $$;

revoke all on function app.staff_sso_code_create(text, text, uuid, text, text, text[], text, bigint, bigint), app.staff_mobile_exchange(text, text, text, text, text),
  app.staff_mobile_auth(text), app.staff_mobile_checked(text, text, text[], bigint, bigint), app.staff_mobile_end(text, text) from public, anon, authenticated;
grant execute on function app.staff_sso_code_create(text, text, uuid, text, text, text[], text, bigint, bigint), app.staff_mobile_exchange(text, text, text, text, text),
  app.staff_mobile_auth(text), app.staff_mobile_checked(text, text, text[], bigint, bigint), app.staff_mobile_end(text, text) to service_role;

update app.schema_marker set version = 70, applied_at = now();
