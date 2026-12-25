-- 0097: money on a closed card link is recorded and handed to Finance, never booked by itself; money taken by hand can be
-- refunded on the record.
select test.suite('95_closed_link_hand_refunds');
update app.manual_payment_limit set max_cents = case role when 'finance' then 500000 else 2000000 end where role in ('finance', 'admin'); -- an earlier file lowers it
select test.mk_staff('cl_adm', 'admin'), test.mk_staff('cl_fin', 'finance'), test.mk_staff('cl_sal', 'sales');
update app.setting set value = 'false' where key = 'terms_esign';
update app.setting set value = 'true' where key = 'ledger_on';
select app.api_ledger_sweep('{}');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.run (area_id, run_date, capacity, status) select id, current_date + 95, 10, 'planned' from app.area where slug = 'oakville' on conflict do nothing;
update app.run set status = 'planned', capacity = 10 where run_date = current_date + 95 and area_id = (select id from app.area where slug = 'oakville');
create function pg_temp.mk(p_mail text) returns uuid language sql as $$
  with a as (insert into app.advertiser (email, contact_name) values (p_mail, 'Cleo Closed') returning id)
  insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status) select a.id, r.area_id, r.id, 'door_hanger', 'requested'
    from a, app.run r where r.run_date = current_date + 95 and r.area_id = (select id from app.area where slug = 'oakville') returning id $$;
create function pg_temp.pay(p_booking uuid, p_hash text) returns uuid language sql as $$
  select (app.pay_begin(jsonb_build_object('token', (select public_token from app.slot_booking where id = p_booking), 'terms', true, 'token_sha256', rpad('95' || p_hash, 64, '0'))) ->> 'payreq_id')::uuid $$;
create function pg_temp.intent(p_id text, p_status text, p_cents bigint) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'status', p_status, 'amount', p_cents, 'amount_received', case when p_status = 'succeeded' then p_cents else 0 end, 'currency', 'cad') $$;

-- $400 + HST 13% = $452.00; a 10% code makes it $360 + $46.80 = $406.80
create temp table b as select pg_temp.mk('closed95@example.test') id;
select pg_temp.d('cl_sal', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from b), 'amount', '400'));
create temp table l1 as select pg_temp.pay((select id from b), 'a') id;
insert into app.promo_code (code, label, percent_bp, starts_at) values ('CLOSED95', '10 percent', 1000, now() - interval '1 day');
select app.promo_apply((select public_token from app.slot_booking where id = (select id from b)), '{"code":"CLOSED95"}');
select test.eq('a card only authorized on the closed link is let go', app.payreq_settle((select id from l1), pg_temp.intent('int_95a', 'requires_capture', 45200)) ->> 'reason', 'canceled');
select test.eq('and nothing is on record', (select count(*) from app.payment where intent_id = 'int_95a'), 0::bigint);
select app.payment_intent_event(pg_temp.intent('int_95a', 'succeeded', 45200));
select test.eq('the webhook lists money it does not know', (select count(*) from app.payment_unlinked where intent_id = 'int_95a' and resolution is null), 1::bigint);
select test.eq('money taken on the closed link is held', app.payreq_settle((select id from l1), pg_temp.intent('int_95a', 'succeeded', 45200)) ->> 'reason', 'held');
select test.eq('it is recorded to the cent', (select captured_cents from app.payment where intent_id = 'int_95a'), 45200::bigint);
select test.eq('it leaves the list of unknown payments', (select resolution from app.payment_unlinked where intent_id = 'int_95a'), 'linked');
select test.ok('the slot is not booked', (select paid_at is null and status = 'quoted' from app.slot_booking where id = (select id from b)));
select app.payreq_settle((select id from l1), pg_temp.intent('int_95a', 'succeeded', 45200));
select test.eq('Finance has one To do, however often it is reported', (select count(*) from app.todo where kind = 'closed_link_paid' and role = 'finance' and done_at is null), 1::bigint);
select test.eq('and one payment', (select count(*) from app.payment where intent_id = 'int_95a'), 1::bigint);
select test.eq('the advertiser is told once', (select count(*) from app.notice where code = 'advertiser_payment_review'), 1::bigint);
select test.throws('the advertiser cannot pay a second time', $$select pg_temp.pay((select id from b), 'b')$$, 'already paid');
select test.ok('the pay page knows the money is held', (app.pay_view(rpad('95a', 64, '0')) ->> 'held')::boolean);
select test.eq('staff see it on the booking', (pg_temp.d('cl_fin', 'staff_read', 'booking', jsonb_build_object('id', (select id from b))) #>> '{money,held,0,cents}')::int, 45200);
update app.slot_booking set quote_expires_at = now() - interval '1 day' where id = (select id from b);
select app.job_promo_balance();
select test.eq('nobody is chased for a balance of zero', (select count(*) from app.notice where code = 'advertiser_balance_overdue' and booking_id = (select id from b)), 0::bigint);
select test.throws('Sales does not decide on the money', $$select pg_temp.d('cl_sal', 'staff_do', 'held_payment_book', jsonb_build_object('id', (select id from b)))$$, 'Finance or an Admin');
select pg_temp.d('cl_fin', 'staff_do', 'held_payment_book', jsonb_build_object('id', (select id from b)));
select test.ok('Finance books the slot with it', (select paid_at is not null and status = 'booked' from app.slot_booking where id = (select id from b)));
select test.eq('the $45.20 above the new price stays in front of Finance', (select (h ->> 'cents') || ' ' || (h ->> 'booked') from (select app.held_payments(number) -> 0 as h from app.slot_booking where id = (select id from b)) q) || ' ' || (select count(*) from app.todo where kind = 'closed_link_paid' and done_at is null), '4520 true 1');
select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from b), 'amount', '45.20', 'reason', 'The price went down'));
select app.refund_event('{"refund_id":"re_95a","status":"succeeded","amount":4520,"intent_id":"int_95a"}');
select test.eq('given back, the To do closes', (select count(*) from app.todo where kind = 'closed_link_paid' and done_at is null), 0::bigint);
select test.throws('and it is not booked twice', $$select pg_temp.d('cl_fin', 'staff_do', 'held_payment_book', jsonb_build_object('id', (select id from b)))$$, 'no payment waiting');

-- a link past its two hours: an authorization is let go; the old price no longer covers a new one
create temp table c as select pg_temp.mk('late95@example.test') id;
select pg_temp.d('cl_sal', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from c), 'amount', '100'));
create temp table l2 as select pg_temp.pay((select id from c), 'c') id;
update app.payment_request set expires_at = now() - interval '1 minute' where id = (select id from l2);
select test.eq('a card authorized after the link ran out is let go', app.payreq_settle((select id from l2), pg_temp.intent('int_95b', 'requires_capture', 11300)) ->> 'reason', 'expired');
select app.payreq_settle((select id from l2), pg_temp.intent('int_95b', 'succeeded', 11300));
select pg_temp.d('cl_sal', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from c), 'amount', '150'));
select test.throws('a higher price is not covered', $$select pg_temp.d('cl_fin', 'staff_do', 'held_payment_book', jsonb_build_object('id', (select id from c)))$$, '$56.50 is still to pay');
create temp table rq as select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from c), 'amount', '113', 'reason', 'Price changed')) r;
select test.throws('money being refunded cannot book', $$select pg_temp.d('cl_fin', 'staff_do', 'held_payment_book', jsonb_build_object('id', (select id from c)))$$, 'refund was started');
select app.refund_event('{"refund_id":"re_95b","status":"succeeded","amount":11300,"intent_id":"int_95b"}');
select test.eq('refunded in full: the To do closes', (select count(*) from app.todo where kind = 'closed_link_paid' and done_at is null), 0::bigint);
select test.eq('and the whole new price can be paid', app.booking_balance((select id from c)), 16950::bigint);

-- money taken by hand, given back by hand
create temp table m as select pg_temp.mk('hand95@example.test') id;
select pg_temp.d('cl_sal', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from m), 'amount', '600'));
select pg_temp.d('cl_fin', 'staff_do', 'payment_manual', jsonb_build_object('id', (select id from m), 'amount', '678', 'method', 'etransfer'));
create temp table h1 as select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from m), 'amount', '78.01', 'reason', 'One street missed')) r;
select test.ok('a refund of an e-Transfer never goes to the card processor', (select (r ->> 'by_hand')::boolean and not (r ->> 'ready')::boolean from h1));
select test.eq('it is an Admin To do', (select title from app.todo where kind = 'refund_by_hand' and role = 'admin' and done_at is null), 'Send $78.01 back for ' || (select number from app.slot_booking where id = (select id from m)) || ' (paid by e-Transfer), then record it');
select test.throws('Finance does not record it as sent', $$select pg_temp.d('cl_fin', 'admin_do', 'refund_sent', jsonb_build_object('id', (select r ->> 'ask_id' from h1), 'method', 'etransfer'))$$, 'administrators');
select pg_temp.d('cl_adm', 'admin_do', 'refund_sent', jsonb_build_object('id', (select r ->> 'ask_id' from h1), 'method', 'etransfer', 'reference', 'ET 95'));
select test.throws('nor twice', $$select pg_temp.d('cl_adm', 'admin_do', 'refund_sent', jsonb_build_object('id', (select r ->> 'ask_id' from h1), 'method', 'etransfer'))$$, 'no approved refund');
select test.eq('the refund is on the payment', (select refunded_cents from app.payment where reference = (select number from app.slot_booking where id = (select id from m)) and kind = 'manual'), 7801::bigint);
select test.eq('the advertiser is emailed', (select count(*) from app.notice where code = 'advertiser_refund_issued' and booking_id = (select id from m)), 1::bigint);
select test.eq('and sees it on the page', (app.booking_money_public((select id from m)) ->> 'refunded_cents')::int, 7801);
select test.eq('a refund never reopens the balance of a booked slot', app.booking_balance((select id from m)), 0::bigint);
select test.ok('above the Finance limit an Admin approves first', (select not (r ->> 'ready')::boolean and r ->> 'by_hand' is null from (select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from m), 'amount', '599.99', 'reason', 'Cancelled')) r) q));
select app.api_ledger_sweep('{}');
select test.eq('the refund left the bank in the books', (select sum(l.credit_cents) from app.journal j join app.journal_line l on l.journal_id = j.id where j.kind = 'refund' and l.account_code = '1010' and j.ref = (select number from app.slot_booking where id = (select id from m))), 7801::numeric);
select test.eq('the HST goes back in proportion (78.01 x 13/113 = 8.97)', (select sum(l.debit_cents) from app.journal j join app.journal_line l on l.journal_id = j.id where j.kind = 'refund' and l.account_code = '2100' and j.ref = (select number from app.slot_booking where id = (select id from m))), 897::numeric);
select test.eq('the books balance', (select sum(debit_cents - credit_cents) from app.journal_line), 0::numeric);

-- two links open at once: the second closes, and money already taken on it is shown as money to give back
create temp table w as select pg_temp.mk('twice95@example.test') id;
select pg_temp.d('cl_sal', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from w), 'amount', '100'));
create temp table l3 as select pg_temp.pay((select id from w), 'e') id;
update app.payment_request set status = 'canceled' where id = (select id from l3);
create temp table l4 as select pg_temp.pay((select id from w), 'f') id;
select app.payreq_settle((select id from l3), pg_temp.intent('int_95e', 'succeeded', 11300));
select test.eq('money held on one link closes the other', (select status from app.payment_request where id = (select id from l4)), 'canceled');
update app.payment_request set status = 'open', intent_id = 'int_95f' where id = (select id from l4);   -- a card that was already going through
select app.payreq_settle((select id from l4), pg_temp.intent('int_95f', 'succeeded', 11300));
select test.ok('the slot is booked once', (select paid_at is not null from app.slot_booking where id = (select id from w)));
select test.eq('the extra payment stays in front of Finance', (select (h ->> 'cents') || ' ' || (h ->> 'booked') from (select app.held_payments(number) -> 0 as h from app.slot_booking where id = (select id from w)) q), '11300 true');
select test.eq('with its To do open', (select count(*) from app.todo where kind = 'closed_link_paid' and subject_id = (select id from l3) and done_at is null), 1::bigint);
select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from w), 'amount', '113', 'reason', 'Paid twice', 'payment_id', (select id from app.payment where intent_id = 'int_95e')));
select app.refund_event('{"refund_id":"re_95e","status":"succeeded","amount":11300,"intent_id":"int_95e"}');
select test.eq('given back: closed', (select count(*) from app.todo where kind = 'closed_link_paid' and subject_id = (select id from l3) and done_at is null) + (select jsonb_array_length(app.held_payments(number)) from app.slot_booking where id = (select id from w)), 0::bigint);

-- two refunds by hand on one payment: recording one leaves the other
create temp table m2 as select pg_temp.mk('two95@example.test') id;
select pg_temp.d('cl_sal', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from m2), 'amount', '100'));
select pg_temp.d('cl_fin', 'staff_do', 'payment_manual', jsonb_build_object('id', (select id from m2), 'amount', '113', 'method', 'cash'));
create temp table h2 as select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from m2), 'amount', '20', 'reason', 'First part')) ->> 'ask_id' a, pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from m2), 'amount', '30', 'reason', 'Second part')) ->> 'ask_id' b;
select pg_temp.d('cl_adm', 'admin_do', 'refund_sent', jsonb_build_object('id', (select a from h2), 'method', 'cash'));
select test.eq('the second refund still waits', (select status from app.refund_ask where id = (select b::uuid from h2)), 'approved');
select pg_temp.d('cl_adm', 'admin_do', 'refund_sent', jsonb_build_object('id', (select b from h2), 'method', 'cash'));
select test.eq('and is recorded', (select refunded_cents from app.payment where reference = (select number from app.slot_booking where id = (select id from m2)) and kind = 'manual'), 5000::bigint);

-- the provider did not answer a refund: the same ask is sent again with the same key
create temp table rr as select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from w), 'amount', '10', 'reason', 'Short run')) r;
select test.eq('a refund with no answer goes again with its own key', pg_temp.d('cl_fin', 'staff_do', 'refund_retry', jsonb_build_object('id', (select r ->> 'ask_id' from rr))) ->> 'key', (select r ->> 'key' from rr));
select test.throws('Sales does not send it', $$select pg_temp.d('cl_sal', 'staff_do', 'refund_retry', jsonb_build_object('id', (select r ->> 'ask_id' from rr)))$$, 'Finance or an Admin');
select app.refund_event(jsonb_build_object('refund_id', 're_95g', 'status', 'pending', 'amount', 1000, 'intent_id', 'int_95f', 'metadata', jsonb_build_object('refund_ask_id', (select r ->> 'ask_id' from rr))));
select test.eq('at the bank it is not done yet', (select status || ' ' || refund_id from app.refund_ask where id = (select (r ->> 'ask_id')::uuid from rr)), 'approved re_95g');
select test.throws('and the same money is not asked for again', $$select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from w), 'amount', '104', 'reason', 'Again'))$$, 'Refund up to $103.00');
select app.refund_event('{"refund_id":"re_95g","status":"failed","amount":1000,"intent_id":"int_95f","failure_reason":"Bank said no"}');
select test.eq('the bank refused it: failed, with the reason', (select status || ' ' || error from app.refund_ask where id = (select (r ->> 'ask_id')::uuid from rr)), 'failed Bank said no');
select test.throws('once it is done it is not sent again', $$select pg_temp.d('cl_fin', 'staff_do', 'refund_retry', jsonb_build_object('id', (select r ->> 'ask_id' from rr)))$$, 'not waiting');

-- one open ask without an answer, another that goes through: only the second is done
create temp table o2 as select pg_temp.mk('oneof95@example.test') id;
select pg_temp.d('cl_sal', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from o2), 'amount', '100'));
create temp table l5 as select pg_temp.pay((select id from o2), '7') id;
update app.payment_request set intent_id = 'int_95h' where id = (select id from l5);
select app.payreq_settle((select id from l5), pg_temp.intent('int_95h', 'succeeded', 11300));
create temp table qa as select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from o2), 'amount', '50', 'reason', 'No answer')) ->> 'ask_id' a, pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from o2), 'amount', '30', 'reason', 'Goes through')) ->> 'ask_id' b;
select app.refund_event(jsonb_build_object('refund_id', 're_95h', 'status', 'succeeded', 'amount', 3000, 'intent_id', 'int_95h', 'ask_id', (select b from qa)));
select test.eq('only its own refund closes an ask', (select string_agg(status, ',' order by amount_cents) from app.refund_ask where booking_id = (select id from o2)), 'done,approved');
-- the late money of a second payment is shown whole, also after a goodwill refund
create temp table l6 as select id from app.payment_request where id = (select id from l5);
insert into app.payment (id, reference, kind, status, amount_cents, captured_cents, currency, intent_id) select gen_random_uuid(), number, 'charge', 'succeeded', 11300, 11300, 'cad', 'int_95i' from app.slot_booking where id = (select id from o2);
insert into app.payment_request (reference, kind, amount_cents, status, token_sha256, expires_at, intent_id, payment_id, settled_at) select reference, 'charge', 11300, 'canceled', repeat('9', 64), now(), 'int_95i', id, now() from app.payment where intent_id = 'int_95i';
select test.eq('all of the second payment is shown', (select app.held_payments(number) #>> '{0,cents}' from app.slot_booking where id = (select id from o2)), '11300');
-- cancelling after a double payment, half back by the terms
update app.slot_booking set proof_status = 'approved' where id = (select id from o2);
select test.eq('the terms count on the price, and the second payment goes back whole', app.cancel_refund_cents((select id from o2)), (22600 - 3000 - 5650)::bigint);
select app.refund_event('{"refund_id":"re_95i","status":"succeeded","amount":11300,"intent_id":"int_95i"}');
select test.eq('and the same once it is back', app.cancel_refund_cents((select id from o2)), (11300 - 3000 - 5650)::bigint);
-- we cancel: the refund is refused, so its To do is back
update app.slot_booking set status = 'cancelled' where id = (select id from o2);
create temp table qc as select pg_temp.d('cl_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from o2), 'amount', '33', 'reason', 'The rest')) ->> 'ask_id' id;
select test.eq('asked for: the To do closes', (select count(*) from app.todo where kind = 'cancel_refund' and subject_id = (select id from o2) and done_at is null), 0::bigint);
select app.refund_result(jsonb_build_object('id', (select id from qc), 'ok', false, 'error', 'No'));
select test.eq('refused: it is open again with what is left', (select title from app.todo where kind = 'cancel_refund' and subject_id = (select id from o2) and done_at is null), 'Refund $33.00 for cancelled ' || (select number from app.slot_booking where id = (select id from o2)) || ': the last refund did not go through');
update app.setting set value = 'true' where key = 'terms_esign';
update app.setting set value = 'false' where key = 'ledger_on';
