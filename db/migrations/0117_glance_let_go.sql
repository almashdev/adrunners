-- 0117 (REQ-120): a phone whose sign-in is over is let go, and its running card is taken off the Lock Screen. 0114 only deleted
-- the row, so a card already on the phone stayed until Apple ended it, and a sign-in that ran out by its age was not noticed.
alter table app.glance_phone add column session_hash text;
comment on column app.glance_phone.session_hash is 'The app session of the advertiser who set this phone up. link_hash is the same for a distributor''s private link.';

-- a phone with a card we can reach belongs to nobody until the next tick has ended the card; one without goes at once
create function app.glance_let_go(p_token text) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from app.glance_phone where token = p_token and activity_token is null;
  update app.glance_phone set who = 'nobody:00000000-0000-0000-0000-000000000000', start_token = null, link_hash = null, session_hash = null, checked_at = null where token = p_token $$;

create or replace function app.glance_links_check(p_id uuid default null) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.glance_let_go(g.token) from app.glance_phone g where g.who like 'distributor:%' and (p_id is null or g.who = 'distributor:' || p_id)
    and not exists (select 1 from app.distributor d where g.who = 'distributor:' || d.id and d.status in ('active', 'paused')
      and (g.link_hash = d.link_hash or exists (select 1 from app.distributor_key k where k.key_hash = g.link_hash and k.distributor_id = d.id and k.expires_at > now()))) $$;
-- the same three conditions as app.mobile_session_auth
create function app.glance_sessions_check(p_auth uuid default null) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.glance_let_go(g.token) from app.glance_phone g where g.who like 'advertiser:%' and (p_auth is null or g.who = 'advertiser:' || p_auth)
    and not exists (select 1 from app.mobile_session s join app.advertiser a on a.auth_user_id = s.auth_id and not a.blocked
      where s.token_sha256 = g.session_hash and g.who = 'advertiser:' || s.auth_id and s.revoked_at is null and s.created_at > now() - interval '90 days') $$;
create or replace function app.glance_session_closed() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin perform app.glance_sessions_check(new.auth_id); return null; end $$;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.glance_due(integer)'::regprocedure, '  perform app.glance_links_check();', $n$  perform app.glance_links_check();
  perform app.glance_sessions_check();
  delete from app.glance_phone where who like 'nobody:%' and activity_token is null;$n$);
select pg_temp.patch_fn('app.glance_open(jsonb)'::regprocedure, $o$    if p ->> 'kind' = 'distributor' then$o$, $n$    if p ->> 'kind' = 'advertiser' then update app.glance_phone set session_hash = p ->> 'session' where token = btrim(p ->> 'token'); end if;
    if p ->> 'kind' = 'distributor' then$n$);

revoke all on function app.glance_let_go(text), app.glance_sessions_check(uuid) from public, anon, authenticated, service_role;
update app.schema_marker set version = 117, applied_at = now();
