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

-- ------------------------------------------------------------------ money after a cancellation
create function app.booking_held_cents(p_number text) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(captured_cents - refunded_cents), 0)::bigint from app.payment where reference = p_number and kind in ('charge', 'manual') and status = 'succeeded' $$;
revoke all on function app.booking_held_cents(text) from public, anon, authenticated, service_role;

create or replace function app.cancel_refund_cents(p_booking uuid) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(0, case when b.status in ('printed', 'delivered') or r.status in ('out', 'done') then 0
              when b.proof_status = 'approved' then round(app.booking_paid_cents(b.number) * app.setting_int('cancel_after_proof_refund_bp', 5000) / 10000.0)::bigint
              else app.booking_paid_cents(b.number) end
       - coalesce((select sum(y.refunded_cents) from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual')), 0))
  from app.slot_booking b left join app.run r on r.id = b.run_id where b.id = p_booking $$;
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
update app.schema_marker set version = 97, applied_at = now();
