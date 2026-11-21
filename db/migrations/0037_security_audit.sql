-- Security audit, November 2026 (docs/security/audit-2026-11.md). Findings 2, 3, 4, 7 and 9:
--   2  one email reader in the database (NFKC, lower case, trimmed, plain ASCII, 254 characters at most), used by every
--      sign-in link, form, game and lookup, and a guard on the address columns so look-alikes cannot make a second row;
--   3  a payment event is claimed, applied, then marked done; a failure releases it so the provider sends it again;
--   4  every security definer function searches pg_temp last, and browser and web roles may not make temporary tables;
--   7  the hub views run as the caller (security_invoker);
--   9  a password change ends every phone session of that person.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 2. one email reader
-- Strict (the default): an address with letters outside plain ASCII, or longer than 254 characters, is refused in plain
-- words. Not strict (bounce notices, suppression checks): the folded value is returned as it is, never refused.
create function app.email_norm(p text, p_strict boolean default true) returns text
language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare v text := nullif(btrim(lower(normalize(coalesce(p, ''), NFKC))), '');
begin
  if v is null or not p_strict then return v; end if;
  if length(v) > 254 then raise exception 'That email address is too long.' using errcode = 'P0001'; end if;
  if v !~ '^[\x21-\x7e]+$' then raise exception 'Use an email address with plain letters, numbers and symbols only.' using errcode = 'P0001'; end if;
  return v;
end $$;

create function app.email_guard() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  if tg_op = 'INSERT' or new.email is distinct from old.email then new.email := app.email_norm(new.email); end if;
  return new;
end $$;
create trigger email_guard before insert or update of email on app.advertiser for each row execute function app.email_guard();
create trigger email_guard before insert or update of email on app.lead for each row execute function app.email_guard();
create trigger email_guard before insert or update of email on app.game_play for each row execute function app.email_guard();
create trigger email_guard before insert or update of email on app.contact_consent for each row execute function app.email_guard();

revoke all on function app.email_norm(text, boolean), app.email_guard() from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.advertiser_link(uuid, text, text)', $o$v_email text := nullif(lower(btrim(p_email)), '');$o$, $n$v_email text := app.email_norm(p_email);$n$);
select pg_temp.patch_fn('app.capture(jsonb)', $o$v_email text := nullif(lower(btrim(left(p ->> 'email', 254))), '');$o$, $n$v_email text := app.email_norm(p ->> 'email');$n$);
select pg_temp.patch_fn('app.game_claim(jsonb)', $o$v_email text := nullif(lower(btrim(left(p ->> 'email', 254))), '');$o$, $n$v_email text := app.email_norm(p ->> 'email');$n$);
select pg_temp.patch_fn('app.internal_customer(jsonb)', $o$c.email = lower(p ->> 'email')$o$, $n$c.email = app.email_norm(p ->> 'email', false)$n$);
select pg_temp.patch_fn('app.email_suppress(text, text)', $o$v_address text := lower(btrim(coalesce(p_address, '')));$o$, $n$v_address text := coalesce(app.email_norm(p_address, false), '');$n$);
select pg_temp.patch_fn('app.email_may_send(text, text)', $o$s.address = lower(btrim(p_address))$o$, $n$s.address = app.email_norm(p_address, false)$n$);
select pg_temp.patch_fn('app.suppress(text, text)', $o$values (lower(p_address), p_reason)$o$, $n$values (app.email_norm(p_address, false), p_reason)$n$);
select pg_temp.patch_fn('app.may_market(text)', $o$c.email = lower(p_email)$o$, $n$c.email = app.email_norm(p_email, false)$n$);
select pg_temp.patch_fn('app.may_market(text)', $o$s.address = lower(p_email)$o$, $n$s.address = app.email_norm(p_email, false)$n$);

-- ---------------------------------------------------------------- 3. payment events: claim, apply, done (or release)
alter table app.payment_event
  add column claimed_at timestamptz,
  add column done_at    timestamptz,
  add column attempts   integer not null default 1 check (attempts > 0);
-- every event seen before this change was treated as applied
update app.payment_event set done_at = received_at where done_at is null;
create index payment_event_open on app.payment_event (received_at) where done_at is null;

-- 'apply' (this delivery applies the event), 'done' (already applied: answer 2xx) or 'busy' (another delivery holds it)
create function app.payment_event_claim(p_id text, p_type text) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.payment_event;
begin
  if coalesce(p_id, '') = '' or length(p_id) > 255 then raise exception 'An event needs an id.' using errcode = '22023'; end if;
  insert into app.payment_event (id, type, claimed_at) values (p_id, left(coalesce(p_type, ''), 100), now()) on conflict (id) do nothing;
  if found then return 'apply'; end if;
  select * into r from app.payment_event where id = p_id for update;
  if r.done_at is not null then return 'done'; end if;
  if r.claimed_at is not null and r.claimed_at > now() - interval '2 minutes' then return 'busy'; end if;
  update app.payment_event set claimed_at = now(), attempts = attempts + 1 where id = p_id;
  return 'apply';
end $$;

create function app.payment_event_done(p_id text) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.payment_event set done_at = now(), claimed_at = null where id = p_id and done_at is null $$;

create function app.payment_event_release(p_id text) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.payment_event set claimed_at = null where id = p_id and done_at is null $$;

-- the old one-step call stays for anything still on it, and now records the event as applied
select pg_temp.patch_fn('app.payment_event_once(text, text)', $o$insert into app.payment_event (id, type) values (p_id, coalesce(p_type, ''));$o$,
  $n$insert into app.payment_event (id, type, done_at) values (p_id, coalesce(p_type, ''), now());$n$);

revoke all on function app.payment_event_claim(text, text), app.payment_event_done(text), app.payment_event_release(text) from public, anon, authenticated;
grant execute on function app.payment_event_claim(text, text), app.payment_event_done(text), app.payment_event_release(text) to service_role;

-- ---------------------------------------------------------------- 9. a password change ends every phone session
create function app.mobile_sessions_end_all(p_auth uuid) returns integer
language sql security definer set search_path = pg_catalog, pg_temp as $$
  with u as (update app.mobile_session set revoked_at = now() where auth_id = p_auth and revoked_at is null returning 1) select count(*)::integer from u $$;
revoke all on function app.mobile_sessions_end_all(uuid) from public, anon, authenticated;
grant execute on function app.mobile_sessions_end_all(uuid) to service_role;

-- ---------------------------------------------------------------- 7. hub views run as the caller
do $$
declare v record;
begin
  for v in select c.oid::regclass as rel from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'internal_api' and c.relkind = 'v' loop
    execute format('alter view %s set (security_invoker = true)', v.rel);
  end loop;
end $$;

-- ---------------------------------------------------------------- 4. pg_temp last on every security definer function
-- A function whose path does not name pg_temp searches it first for tables, so a role that may make temporary tables
-- could put its own table in front of a real one. Each path keeps its schemas and gains pg_temp at the end; an empty
-- path becomes pg_catalog, pg_temp. Last in this file, so the functions made above are covered too.
do $$
declare f record; v text;
begin
  for f in select p.oid::regprocedure as sig, substr(c, length('search_path=') + 1) as path
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(p.proconfig) c
            where p.prosecdef and n.nspname in ('app', 'internal_api', 'public') and c like 'search_path=%' and c !~ 'pg_temp"?$' loop
    v := case when f.path in ('""', '') then 'pg_catalog, pg_temp' else f.path || ', pg_temp' end;
    execute format('alter function %s set search_path = %s', f.sig, v);
  end loop;
end $$;

-- browser roles and the web role may not make temporary tables at all (nothing here uses them at run time)
do $$ begin execute format('revoke temporary on database %I from public', current_database()); end $$;

update app.schema_marker set version = 37, applied_at = now();
