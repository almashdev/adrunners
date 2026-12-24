-- 0097: a session number ends old website sign-ins; money after we cancel a slot goes to Finance and the email is true.
select test.suite('97_sessions_and_cancel_refunds');
update app.manual_payment_limit set max_cents = case role when 'finance' then 500000 else 2000000 end where role in ('finance', 'admin'); -- an earlier file lowers it
select test.mk_staff('sc_adm', 'admin'), test.mk_staff('sc_fin', 'finance'), test.mk_staff('sc_sal', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.advertiser (id, email, contact_name, auth_user_id) values (test.id('adv:sc'), 'sc97@example.test', 'Sam Cancel', test.id('auth:sc'));
select test.eq('a new account starts at 0, so cookies made before this release go on', app.account_session(test.id('auth:sc')), 0);
select app.mobile_session_create(test.id('auth:sc'), rpad('97a', 64, '0'), 'ios', 'Phone');
select test.eq('ending all ends the phones', app.mobile_sessions_end_all(test.id('auth:sc')), 1);
select test.eq('and moves the number on, so older cookies stop', app.account_session(test.id('auth:sc')), 1);
select test.eq('someone else is not touched', (select count(*) from app.advertiser where session_no > 0 and email like '%97@example.test'), 1::bigint);
select test.eq('no account, no number', app.account_session(test.id('auth:nobody')), null::integer);
update app.advertiser set blocked = true where id = test.id('adv:sc');
select test.eq('a closed account has none', app.account_session(test.id('auth:sc')), null::integer);
update app.advertiser set blocked = false where id = test.id('adv:sc');

insert into app.run (id, area_id, run_date, capacity) select test.id('run:sc'), id, (select max(run_date) + 1 from app.run), 10 from app.area where slug = 'oakville';
create function pg_temp.mk(p_key text, p_no text) returns uuid language sql as $$
  insert into app.slot_booking (id, number, advertiser_id, area_id, run_id, slot_type_id, status, base_cents, quote_cents, tax_cents, quote_sent_at, quote_expires_at) values
    (test.id(p_key), p_no, test.id('adv:sc'), (select id from app.area where slug = 'oakville'), test.id('run:sc'), 'door_hanger', 'quoted', 40000, 40000, 5200, now(), now() + interval '10 days') returning id $$;
select pg_temp.mk('book:sc1', 'AR-SC001'), pg_temp.mk('book:sc2', 'AR-SC002'), pg_temp.mk('book:sc3', 'AR-SC003');
-- we cancel a slot with a part payment on it
select pg_temp.d('sc_fin', 'staff_do', 'payment_manual', jsonb_build_object('id', test.id('book:sc1'), 'amount', '200', 'method', 'etransfer'));
select pg_temp.d('sc_sal', 'staff_do', 'booking_move', jsonb_build_object('id', test.id('book:sc1'), 'to', 'cancelled'));
select test.eq('Finance is asked to send it back', (select title from app.todo where kind = 'cancel_refund' and subject_id = test.id('book:sc1') and done_at is null), 'Refund $200.00: we cancelled AR-SC001');
select test.eq('the email says what was paid', (select vars ->> 'paid' from app.notice where code = 'advertiser_booking_cancelled_by_us' and booking_id = test.id('book:sc1')), 'true');
select pg_temp.d('sc_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', test.id('book:sc1'), 'amount', '200', 'reason', 'We cancelled the run'));
select test.eq('asking for the refund closes it', (select count(*) from app.todo where kind = 'cancel_refund' and subject_id = test.id('book:sc1') and done_at is null), 0::bigint);
-- we cancel one with no money
select pg_temp.d('sc_sal', 'staff_do', 'booking_move', jsonb_build_object('id', test.id('book:sc2'), 'to', 'cancelled'));
select test.eq('no money, no To do', (select count(*) from app.todo where kind = 'cancel_refund' and subject_id = test.id('book:sc2')), 0::bigint);
select test.eq('and the email says nothing was charged', (select vars ->> 'paid' from app.notice where code = 'advertiser_booking_cancelled_by_us' and booking_id = test.id('book:sc2')), 'false');
-- the advertiser cancels after the proof was approved: half of 452.00, less a refund made before
select pg_temp.d('sc_fin', 'staff_do', 'payment_manual', jsonb_build_object('id', test.id('book:sc3'), 'amount', '452', 'method', 'etransfer'));
update app.slot_booking set artwork_status = 'received', proof_status = 'approved' where id = test.id('book:sc3');
select test.eq('half comes back after the proof', app.cancel_refund_cents(test.id('book:sc3')), 22600::bigint);
create temp table ask as select pg_temp.d('sc_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', test.id('book:sc3'), 'amount', '300', 'reason', 'Goodwill')) r;
select pg_temp.d('sc_adm', 'admin_do', 'refund_sent', jsonb_build_object('id', (select r ->> 'ask_id' from ask), 'method', 'etransfer'));
select test.eq('never below zero when more went back already', app.cancel_refund_cents(test.id('book:sc3')), 0::bigint);
select app.change_ask_create((select public_token from app.slot_booking where number = 'AR-SC003'), '{"kind":"cancel"}');
select pg_temp.d('sc_sal', 'staff_do', 'change_decide', jsonb_build_object('id', (select id from app.change_ask where booking_id = test.id('book:sc3')), 'approve', 'true', 'refund', '452'));
select test.eq('a refund by hand on the form stops at what is still held', (select refund_cents from app.change_ask where booking_id = test.id('book:sc3')), 15200::bigint);
select test.eq('one To do, not two', (select string_agg(title, '; ') from app.todo where kind = 'cancel_refund' and title like '%AR-SC003%' and done_at is null), 'Refund $152.00 for cancelled AR-SC003');
select test.eq('one email, not two', (select string_agg(code, ',') from app.notice where dedupe = 'cancel:' || test.id('book:sc3')), 'advertiser_cancellation_confirmed');
