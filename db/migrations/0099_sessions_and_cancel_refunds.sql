-- AdRunners only. Two things.
-- 1. Sign-in on the website ends when it should (docs/security/audit-2026-11.md finding 10): the account carries a session
--    number, the signed cookie carries the number it was made with, and a cookie with an older number no longer opens the
--    account. A new password and "Sign out everywhere" raise the number and end every phone session.
-- 2. Money after a cancellation: when we cancel a slot that has money on it, Finance gets the To do to send it back (only a
--    cancellation the advertiser asked for had one), the email says what was paid also for a part payment, and a refund by
--    the cancellation terms is never more than what is still held, nor below zero.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.advertiser add column session_no integer not null default 0;
comment on column app.advertiser.session_no is 'Raised by a new password or "Sign out everywhere": a website cookie with an older number is signed out.';

create function app.account_session(p_auth uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select session_no from app.advertiser where auth_user_id = p_auth and not blocked $$;
create or replace function app.mobile_sessions_end_all(p_auth uuid) returns integer language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.advertiser set session_no = session_no + 1 where auth_user_id = p_auth;
  with u as (update app.mobile_session set revoked_at = now() where auth_id = p_auth and revoked_at is null returning 1) select count(*)::integer from u $$;
revoke all on function app.account_session(uuid) from public, anon, authenticated;
grant execute on function app.account_session(uuid) to service_role;

-- ------------------------------------------------------------------ staff, as the hub knows them
-- The hub says at once when a person's role changes or they are suspended or have left (POST /staff/sync), and when their sessions end
-- (POST /staff/revoke with staff_id). hub_ended: the hub switched them off, so the hub can switch them on again. A person an Admin
-- suspended here stays suspended.
alter table app.staff add column hub_ended boolean not null default false, add column sessions_from bigint not null default 0;
comment on column app.staff.sessions_from is 'Seconds. A session the hub last confirmed before this no longer counts.';
create function app.staff_sync(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.staff; v_role text := p ->> 'role'; v_on boolean := p ->> 'status' = 'active';
begin
  if coalesce(p ->> 'status', '') not in ('active', 'ended') then raise exception 'The status is active or ended.' using errcode = 'P0001'; end if;
  if v_on and coalesce(v_role, '') not in ('admin', 'sales', 'ops', 'finance') then v_on := false; end if;   -- a role this business does not have opens nothing
  select * into s from app.staff where id = (p ->> 'staff_id')::uuid for update;
  if s.id is null then return jsonb_build_object('ok', true, 'known', false); end if;   -- their row is made at their first sign-in
  update app.staff set role = case when v_on then v_role else role end, name = coalesce(nullif(left(btrim(p ->> 'name'), 120), ''), name), email = coalesce(lower(nullif(btrim(p ->> 'email'), '')), email),
      active = case when v_on then active or hub_ended else false end, hub_ended = case when v_on then false else hub_ended or active end where id = s.id;
  if s.role is distinct from v_role or s.active is distinct from v_on then
    insert into app.audit_log (actor, action, subject, detail) values ('hub', 'staff.sync', s.id::text, jsonb_build_object('status', p ->> 'status', 'role', v_role, 'before', s.role));
    perform app.live_bump(array['pages', 'staff']);
  end if;
  return jsonb_build_object('ok', true, 'known', true);
end $$;
create function app.staff_revoke(p_staff uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.staff set sessions_from = extract(epoch from now())::bigint where id = p_staff;
  update app.staff_mobile_session set revoked_at = now() where staff_id = p_staff and revoked_at is null;
end $$;
drop function app.session_revoked(text, uuid);
create function app.session_revoked(p_sid text, p_staff uuid, p_checked bigint default null) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.revoked_sessions where sid = p_sid) or not exists (select 1 from app.staff where id = p_staff and active and (p_checked is null or p_checked >= sessions_from)) $$;
-- signing in again through the hub is the hub's own word that the person is back
select pg_temp.patch_fn('app.staff_upsert(uuid, text, text, text, boolean)'::regprocedure, 'last_sign_in_at = now()
  returning', 'last_sign_in_at = now(), active = app.staff.active or app.staff.hub_ended, hub_ended = false
  returning');
revoke all on function app.staff_sync(jsonb), app.staff_revoke(uuid), app.session_revoked(text, uuid, bigint) from public, anon, authenticated;
grant execute on function app.staff_sync(jsonb), app.staff_revoke(uuid), app.session_revoked(text, uuid, bigint) to service_role;

-- ------------------------------------------------------------------ money after a cancellation
create function app.booking_held_cents(p_number text) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(captured_cents - refunded_cents), 0)::bigint from app.payment where reference = p_number and kind in ('charge', 'manual') and status = 'succeeded' $$;
revoke all on function app.booking_held_cents(text) from public, anon, authenticated, service_role;

-- The terms keep a share of the slot's price. Money above the price (a second payment) always goes back in full, and what
-- already went back counts.
create or replace function app.cancel_refund_cents(p_booking uuid) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  with x as (select b.*, r.status run_status, least(app.booking_paid_cents(b.number), coalesce(b.quote_cents, 0) + coalesce(b.tax_cents, 0)) used from app.slot_booking b left join app.run r on r.id = b.run_id where b.id = p_booking)
  select greatest(0, app.booking_held_cents(number) - case when status in ('printed', 'delivered') or run_status in ('out', 'done') then used
    when proof_status = 'approved' then used - round(used * app.setting_int('cancel_after_proof_refund_bp', 5000) / 10000.0)::bigint else 0 end) from x $$;
select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, 'app.cancel_refund_cents(b.id))), app.booking_paid_cents(b.number));', 'app.cancel_refund_cents(b.id))), app.booking_held_cents(b.number));');
select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, $o$jsonb_build_object('refund_cents', v_refund, 'answer', v_answer)$o$, $n$jsonb_build_object('refund_cents', v_refund, 'paid_cents', app.booking_held_cents(b.number), 'answer', v_answer)$n$);

create or replace function app.slot_booking_notices() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v_held bigint;
begin
  if new.status is distinct from old.status then
    if new.status = 'cancelled' then
      -- the advertiser asked: that path has written its own email and To do first, under the same key
      if not exists (select 1 from app.notice where dedupe = 'cancel:' || new.id) then
        v_held := app.booking_held_cents(new.number);
        perform app.notify('advertiser_booking_cancelled_by_us', new.id, jsonb_build_object('paid', v_held > 0, 'paid_cents', nullif(v_held, 0)), false, 'advertiser', 'cancel:' || new.id);
        if v_held > 0 then
          perform app.todo_open('cancel_refund', new.id, 'Refund ' || app.money_text(v_held) || ': we cancelled ' || new.number, 'finance', '/staff/bookings/' || new.id, null, 1);
        end if;
      end if;
    elsif new.status = 'delivered' then
      perform app.notify('advertiser_run_done', new.id, '{}'::jsonb, false, 'advertiser', 'done:' || new.id);
    end if;
  end if;
  return null;
end $$;
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$  perform app.todo_close('cancel_refund', c.id)$o$, $n$  if nullif(p ->> 'tip_id', '') is null then perform app.todo_close('cancel_refund', b.id); end if;
  perform app.todo_close('cancel_refund', c.id)$n$);
update app.schema_marker set version = 99, applied_at = now();
