-- What the advertiser still owes (0130, REQ-112): one list, a price that changes after booking, quiet changes, a fresh quote.
select test.suite('99_zz_still_to_pay');
update app.manual_payment_limit set max_cents = 2000000 where role in ('finance', 'admin');
select test.mk_staff('ow_adm', 'admin'), test.mk_staff('ow_ad2', 'admin'), test.mk_staff('ow_fin', 'finance'), test.mk_staff('ow_sal', 'sales');
update app.setting set value = 'false' where key = 'terms_esign';
insert into app.run (area_id, run_date, capacity, status) select id, current_date + g, 20, 'planned' from app.area, unnest(array[85, 12, 115]) g where slug = 'oakville' on conflict do nothing;
update app.run set status = 'planned', capacity = 20 where run_date in (current_date + 85, current_date + 12, current_date + 115) and area_id = (select id from app.area where slug = 'oakville');
create function pg_temp.d(p_who text, p_name text, p jsonb, p_call text default 'staff_do') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.mk(p_name text, p_days integer default 85) returns uuid language plpgsql as $$
declare v_ad uuid; v uuid;
begin
  insert into app.advertiser (email, contact_name, auth_user_id) values (p_name || '@owed.example.test', 'Olive Owed', gen_random_uuid()) returning id into v_ad;
  insert into app.slot_booking (id, advertiser_id, area_id, run_id, slot_type_id, status) select test.id('book:' || p_name), v_ad, r.area_id, r.id, 'door_hanger', 'requested' from app.run r where r.run_date = current_date + p_days and r.area_id = (select id from app.area where slug = 'oakville') returning id into v;
  return v;
end $$;
create function pg_temp.quote(p_name text, p_amount text, p_more jsonb default '{}') returns jsonb language sql as $$ select pg_temp.d('ow_sal', 'booking_quote', jsonb_build_object('id', test.id('book:' || p_name), 'amount', p_amount) || p_more) $$;
create function pg_temp.price(p_name text, p_amount text, p_more jsonb default '{}', p_who text default 'ow_sal') returns jsonb language sql as $$ select pg_temp.d(p_who, 'booking_price', jsonb_build_object('id', test.id('book:' || p_name), 'amount', p_amount, 'reason', 'More doors') || p_more) $$;
create function pg_temp.tok(p_name text) returns text language sql as $$ select public_token from app.slot_booking where id = test.id('book:' || p_name) $$;
create function pg_temp.owed(p_name text) returns text language sql as $$ select coalesce(string_agg((x ->> 'kind') || ' ' || (x ->> 'cents'), ',' order by x ->> 'key'), 'nothing') from jsonb_array_elements(app.owed_rows((select advertiser_id from app.slot_booking where id = test.id('book:' || p_name)))) x $$;
create function pg_temp.said(p_name text, p_code text) returns bigint language sql as $$ select count(*) from app.notice where booking_id = test.id('book:' || p_name) and code = p_code $$;
create function pg_temp.mail(p_name text) returns bigint language sql as $$ select count(*) from app.notice where booking_id = test.id('book:' || p_name) and audience = 'advertiser' $$;
create function pg_temp.credits(p_name text) returns text language sql as $$ select coalesce(string_agg(status || ' ' || amount_cents, ',' order by created_at, id), 'none') from app.refund_ask where booking_id = test.id('book:' || p_name) and price_credit and status <> 'declined' $$;
create function pg_temp.settle(p_req jsonb, p_intent text) returns jsonb language sql as $$
  select app.payreq_attach((p_req ->> 'payreq_id')::uuid, p_intent);
  select app.payreq_settle((p_req ->> 'payreq_id')::uuid, jsonb_build_object('id', p_intent, 'status', 'succeeded', 'amount', (p_req ->> 'amount_cents')::bigint, 'amount_received', (p_req ->> 'amount_cents')::bigint, 'currency', 'cad')) $$;
create function pg_temp.pay(p_name text, p_hash text) returns jsonb language sql as $$ select app.pay_begin(jsonb_build_object('token', pg_temp.tok(p_name), 'terms', true, 'token_sha256', encode(sha256(p_hash::bytea), 'hex'))) $$;
create function pg_temp.rest(p_name text, p_hash text) returns jsonb language sql as $$ select app.balance_begin(jsonb_build_object('token', pg_temp.tok(p_name), 'token_sha256', encode(sha256(p_hash::bytea), 'hex'))) $$;
create function pg_temp.link(p_hash text) returns text language sql as $$ select status || ' ' || amount_cents from app.payment_request where token_sha256 = encode(sha256(p_hash::bytea), 'hex') $$;

-- ---------------------------------------------------------------- an open quote
select pg_temp.mk('a');
select test.eq('a request without a price owes nothing', pg_temp.owed('a'), 'nothing');
select pg_temp.quote('a', '400');
select test.eq('an open quote is in the list with its total', pg_temp.owed('a'), 'quote 45200');
select pg_temp.pay('a', 'ow-a1');
select pg_temp.quote('a', '500', '{"note":"More doors, as you asked"}');
select test.eq('a changed quote closes the link at the old amount', pg_temp.link('ow-a1'), 'canceled 45200');
select test.eq('the list shows the new amount', pg_temp.owed('a'), 'quote 56500');
select test.eq('each version is emailed once', pg_temp.said('a', 'advertiser_quote_ready'), 2::bigint);
select test.eq('the email knows the amount before', (select vars ->> 'old_total_cents' from app.notice where booking_id = test.id('book:a') and code = 'advertiser_quote_ready' order by created_at desc limit 1), '45200');
select test.eq('the note staff typed is on the quote the email shows', (select quote_note from app.slot_booking where id = test.id('book:a')), 'More doors, as you asked');
create temp table n1 as select pg_temp.mail('a') n;
select test.eq('a quiet change says so', pg_temp.quote('a', '450', '{"tell":"false"}') ->> 'quiet', 'true');
select test.eq('and emails nothing at all', pg_temp.mail('a') - (select n from n1), 0::bigint);
select test.eq('the page and the list have the new price all the same', pg_temp.owed('a'), 'quote 50850');
select test.eq('staff see that it was not emailed', (pg_temp.d('ow_sal', 'booking', jsonb_build_object('id', test.id('book:a')), 'staff_read') #>> '{money,untold}') || ' ' || (pg_temp.d('ow_sal', 'booking', jsonb_build_object('id', test.id('book:a')), 'staff_read') #>> '{money,price_changes,0,told}'), 'true false');
update app.slot_booking set quote_expires_at = now() + interval '1 day' where id = test.id('book:a');
select app.job_booking_followups();
select test.eq('no reminder names a price they were not told', pg_temp.said('a', 'advertiser_quote_reminder'), 0::bigint);
select pg_temp.d('ow_sal', 'booking_tell', jsonb_build_object('id', test.id('book:a')));
select test.eq('it is emailed later, once', pg_temp.mail('a') - (select n from n1), 1::bigint);
select test.throws('and not twice', $$select pg_temp.d('ow_sal', 'booking_tell', jsonb_build_object('id', test.id('book:a')))$$, 'no change waiting');
select app.job_booking_followups();
select test.eq('then the reminder goes', pg_temp.said('a', 'advertiser_quote_reminder'), 1::bigint);

-- ---------------------------------------------------------------- pay-by before the run, and other lines stay
select pg_temp.mk('late', 12), pg_temp.quote('late', '500');
select test.eq('the pay-by day is before the run', (select (quote_expires_at at time zone 'America/Toronto')::date - current_date from app.slot_booking where id = test.id('book:late')), 11);
select test.eq('a run 12 days away takes 10 percent more', (select late_cents from app.slot_booking where id = test.id('book:late')), 5000);
create temp table tiers as select value from app.setting where key = 'late_booking_tiers';
update app.setting set value = '[[14, 3000]]' where key = 'late_booking_tiers';
insert into app.promo_code (code, label, percent_bp, starts_at) values ('OWED10', '10 percent', 1000, now() - interval '1 day');
select app.promo_apply(pg_temp.tok('late'), '{"code":"OWED10"}');
select test.eq('a code does not move the late booking extra they were quoted', (select late_cents || ' ' || promo_cents from app.slot_booking where id = test.id('book:late')), '5000 5000');
update app.setting set value = (select value from tiers) where key = 'late_booking_tiers';
select pg_temp.d('ow_sal', 'booking_set', jsonb_build_object('id', test.id('book:late'), 'run_id', (select id from app.run where run_date = current_date + 85 and area_id = (select id from app.area where slug = 'oakville'))));
select test.eq('another run is a new version: no extra, and emailed', (select late_cents from app.slot_booking where id = test.id('book:late')) || ' ' || pg_temp.said('late', 'advertiser_quote_ready'), '0 2');

-- ---------------------------------------------------------------- part paid, then a lower quote: nothing is left to pay
select pg_temp.mk('part'), pg_temp.quote('part', '400');
select pg_temp.d('ow_fin', 'payment_manual', jsonb_build_object('id', test.id('book:part'), 'amount', '200', 'method', 'etransfer'));
select test.eq('the rest is in the list', pg_temp.owed('part'), 'rest 25200');
select pg_temp.quote('part', '100');
select test.eq('what was paid is enough now, so the slot is booked', (select status || ' ' || (paid_at is not null) from app.slot_booking where id = test.id('book:part')), 'booked true');
select test.eq('they get the confirmation and not a quote to pay', pg_temp.said('part', 'advertiser_booking_confirmed') || ' ' || pg_temp.said('part', 'advertiser_quote_ready'), '1 1');
select test.eq('the difference waits as one refund', pg_temp.credits('part'), 'waiting 8700');
select test.eq('and nothing is owed', pg_temp.owed('part'), 'nothing');

-- ---------------------------------------------------------------- a dearer change after the payment
select pg_temp.mk('b'), pg_temp.quote('b', '400');
select test.throws('a quoted slot takes a new quote', $$select pg_temp.price('b', '500')$$, 'new quote');
select pg_temp.settle(pg_temp.pay('b', 'ow-b1'), 'int_owb1');
select test.eq('paid: nothing in the list', pg_temp.owed('b'), 'nothing');
select test.throws('Finance does not set prices', $$select pg_temp.price('b', '500', '{}', 'ow_fin')$$, 'Finance staff can read');
select test.throws('the reason is needed', $$select pg_temp.price('b', '500', '{"reason":" "}')$$, 'Write what changed');
select test.throws('the same price is no change', $$select pg_temp.price('b', '400')$$, 'the price already');
update app.slot_booking set artwork_status = 'received', status = 'artwork_ok' where id = test.id('book:b');
select pg_temp.price('b', '450');
select test.eq('only the difference is owed', pg_temp.owed('b'), 'balance 5650');
select test.eq('one email with what is left', (select count(*) || ' ' || max(vars ->> 'balance_cents') || ' ' || max(vars ->> 'old_total_cents') || ' ' || max(vars ->> 'what') from app.notice where booking_id = test.id('book:b') and code = 'advertiser_price_changed'), '1 5650 45200 More doors');
select test.eq('due in a week', (select balance_due_on - (now() at time zone 'America/Toronto')::date from app.slot_booking where id = test.id('book:b')), 7);
select pg_temp.rest('b', 'ow-b2');
select pg_temp.rest('b', 'ow-b3');
select test.eq('Pay again replaces the link', pg_temp.link('ow-b2') || ', ' || pg_temp.link('ow-b3'), 'canceled 5650, open 5650');
select pg_temp.price('b', '460');
select test.eq('another change closes the link', pg_temp.link('ow-b3'), 'canceled 5650');
select test.eq('a card authorized on it is let go', app.payreq_settle((select id from app.payment_request where token_sha256 = encode(sha256('ow-b3'::bytea), 'hex')), '{"id":"int_owx","status":"requires_capture","amount":5650}') ->> 'ok', 'false');
create temp table b4 as select pg_temp.rest('b', 'ow-b4') r;
select test.eq('the link asks for all that is left', (select r ->> 'amount_cents' from b4), '6780');
select pg_temp.settle((select r from b4), 'int_owb4');
select test.eq('paid: nothing left', pg_temp.owed('b'), 'nothing');
select app.payreq_settle((select (r ->> 'payreq_id')::uuid from b4), '{"id":"int_owb4","status":"succeeded","amount":6780}');
select test.eq('the bank telling us twice counts once', (select settled_cents from app.slot_booking where id = test.id('book:b')), 51980::bigint);
select test.eq('one receipt for the rest, and no second booking email', pg_temp.said('b', 'advertiser_payment_received') || ' ' || pg_temp.said('b', 'advertiser_booking_confirmed'), '1 1');
select test.eq('the pay page of the closed link says it is paid', app.pay_view(encode(sha256('ow-b3'::bytea), 'hex')) ->> 'paid_up', 'true');
select test.eq('Pay with nothing due says so, and makes no link', pg_temp.rest('b', 'ow-b5') || jsonb_build_object('l', pg_temp.link('ow-b5')), '{"nothing_due": true, "l": null}'::jsonb);
select test.eq('the slot stayed where it was', (select status from app.slot_booking where id = test.id('book:b')), 'artwork_ok');

-- ---------------------------------------------------------------- a cheaper change: one refund that follows, never sent by itself
select pg_temp.mk('c'), pg_temp.quote('c', '400'), pg_temp.settle(pg_temp.pay('c', 'ow-c1'), 'int_owc1');
select pg_temp.price('c', '350', '{}', 'ow_adm');
select test.eq('a credit waits for approval, also when an Admin made it', pg_temp.credits('c'), 'waiting 5650');
select test.eq('no money moved', (select refunded_cents from app.payment where intent_id = 'int_owc1'), 0::bigint);
select test.eq('the email names the credit', (select vars ->> 'credit_cents' from app.notice where booking_id = test.id('book:c') and code = 'advertiser_price_changed'), '5650');
select pg_temp.price('c', '380', '{}', 'ow_adm');
select test.eq('up a little: the same refund gets smaller', pg_temp.credits('c'), 'waiting 2260');
select pg_temp.price('c', '300', '{}', 'ow_sal');
select test.eq('down again: the same refund grows', pg_temp.credits('c'), 'waiting 11300');
select test.throws('who changed the price does not approve it', format($$select pg_temp.d('ow_adm', 'refund_decide', '{"id":"%s","approve":true}', 'admin_do')$$, (select id from app.refund_ask where booking_id = test.id('book:c') and status = 'waiting')), 'another Admin');
select test.ok('the approvals page tells them so', (select (x ->> 'changed_price')::boolean from jsonb_array_elements(pg_temp.d('ow_adm', 'approvals', '{}', 'staff_read')) x where x ->> 'booking_id' = test.id('book:c')::text));
select test.throws('an amount they did not see is not approved', format($$select pg_temp.d('ow_ad2', 'refund_decide', '{"id":"%s","approve":true,"amount_cents":2260}', 'admin_do')$$, (select id from app.refund_ask where booking_id = test.id('book:c') and status = 'waiting')), 'now $113.00');
select test.eq('another Admin approves', pg_temp.d('ow_ad2', 'refund_decide', jsonb_build_object('id', (select id from app.refund_ask where booking_id = test.id('book:c') and status = 'waiting'), 'approve', true, 'amount_cents', 11300), 'admin_do') ->> 'amount_cents', '11300');
select pg_temp.price('c', '320', '{}', 'ow_sal');
select test.eq('approved is settled: a rise after it is a balance', pg_temp.credits('c') || ' | ' || pg_temp.owed('c'), 'approved 11300 | balance 2260');
select test.eq('a cancellation does not give the approved credit back again', app.cancel_refund_cents(test.id('book:c')), 33900::bigint);
select app.refund_event(jsonb_build_object('refund_id', 're_owc', 'status', 'succeeded', 'amount', 11300, 'intent_id', 'int_owc1'));
select test.eq('and still is once the refund is sent', pg_temp.credits('c') || ' | ' || pg_temp.owed('c'), 'done 11300 | balance 2260');
select pg_temp.price('c', '300', '{}', 'ow_sal');
select test.eq('back to the refunded price: square', pg_temp.owed('c') || ' ' || app.booking_balance(test.id('book:c')), 'nothing 0');

-- ---------------------------------------------------------------- a refund for another reason
select pg_temp.mk('g'), pg_temp.quote('g', '400'), pg_temp.settle(pg_temp.pay('g', 'ow-g1'), 'int_owg1');
select pg_temp.d('ow_fin', 'refund_ask', jsonb_build_object('id', test.id('book:g'), 'amount', '52', 'reason', 'Sorry for the delay'));
select app.refund_event('{"refund_id":"re_owg","status":"succeeded","amount":5200,"intent_id":"int_owg1"}');
select test.eq('goodwill leaves nothing to pay', pg_temp.owed('g'), 'nothing');
select pg_temp.price('g', '410');
select test.eq('after it only the new charge is owed', pg_temp.owed('g'), 'balance 1130');
select pg_temp.price('g', '10');
select test.eq('the credit is never more than is left on the payment', pg_temp.credits('g'), 'waiting 40000');

-- ---------------------------------------------------------------- the processor refuses the refund, and a cancellation
select pg_temp.mk('f'), pg_temp.quote('f', '400'), pg_temp.settle(pg_temp.pay('f', 'ow-f1'), 'int_owf1'), pg_temp.price('f', '300');
create temp table f1 as select pg_temp.d('ow_ad2', 'refund_decide', jsonb_build_object('id', (select id from app.refund_ask where booking_id = test.id('book:f')), 'approve', true, 'amount_cents', 11300), 'admin_do') r;
select app.refund_result(jsonb_build_object('id', (select r ->> 'ask_id' from f1), 'ok', false, 'error', 'no'));
select test.eq('a refused refund waits for approval again', pg_temp.credits('f'), 'failed 11300,waiting 11300');
select pg_temp.d('ow_ad2', 'refund_decide', jsonb_build_object('id', (select id from app.refund_ask where booking_id = test.id('book:f') and status = 'waiting'), 'approve', false), 'admin_do');
select test.eq('declined is declined', pg_temp.credits('f'), 'failed 11300');
select pg_temp.price('f', '290');
select pg_temp.d('ow_sal', 'booking_move', jsonb_build_object('id', test.id('book:f'), 'to', 'cancelled'));
select test.eq('a cancelled slot has its own refund, so the credit goes', pg_temp.credits('f'), 'failed 11300');
select test.eq('and owes nothing', pg_temp.owed('f'), 'nothing');

-- ---------------------------------------------------------------- quiet price change, chase
select pg_temp.mk('q'), pg_temp.quote('q', '400'), pg_temp.settle(pg_temp.pay('q', 'ow-q1'), 'int_owq1');
create temp table n2 as select pg_temp.mail('q') n;
select pg_temp.price('q', '500', '{"tell":"false"}');
select test.eq('a quiet price change emails nothing', pg_temp.mail('q') - (select n from n2), 0::bigint);
update app.slot_booking set balance_due_on = current_date - 3 where id = test.id('book:q');
select app.job_promo_balance();
select test.eq('and is not chased', pg_temp.said('q', 'advertiser_balance_overdue'), 0::bigint);
select pg_temp.price('q', '520', '{"tell":"false","reason":"A second page"}');
select pg_temp.d('ow_sal', 'booking_tell', jsonb_build_object('id', test.id('book:q')));
select test.eq('sent later: one email from the price they knew, both reasons', (select count(*) || ' ' || max(vars ->> 'old_total_cents') || ' ' || max(vars ->> 'what') from app.notice where booking_id = test.id('book:q') and code = 'advertiser_price_changed'), '1 45200 More doors; A second page');
select test.ok('its due day is not in the past', (select (vars ->> 'due_on')::date > current_date from app.notice where booking_id = test.id('book:q') and code = 'advertiser_price_changed'));
update app.slot_booking set balance_due_on = current_date - 3 where id = test.id('book:q');
select test.ok('the list says overdue', (select (app.owed_rows(advertiser_id) #>> '{0,overdue}')::boolean from app.slot_booking where id = test.id('book:q')));
select app.job_promo_balance();
select app.job_promo_balance();
select test.eq('chased once a week, with a To do for Finance', pg_temp.said('q', 'advertiser_balance_overdue') || ' ' || (select count(*) from app.todo where kind = 'balance_overdue' and subject_id = test.id('book:q') and done_at is null), '1 1');
select pg_temp.d('ow_fin', 'payment_manual', jsonb_build_object('id', test.id('book:q'), 'amount', '100', 'method', 'cheque'));
select test.eq('part of it by cheque', pg_temp.owed('q'), 'balance 3560');
select pg_temp.d('ow_fin', 'payment_manual', jsonb_build_object('id', test.id('book:q'), 'amount', '35.60', 'method', 'cash'));
select test.eq('the last of it closes the To do', pg_temp.owed('q') || ' ' || (select count(*) from app.todo where kind = 'balance_overdue' and subject_id = test.id('book:q') and done_at is null), 'nothing 0');
select test.eq('the paid day stays the first one', pg_temp.said('q', 'advertiser_booking_confirmed'), 1::bigint);

-- ---------------------------------------------------------------- an e-Transfer for the rest
select pg_temp.mk('et'), pg_temp.quote('et', '400'), pg_temp.settle(pg_temp.pay('et', 'ow-t1'), 'int_owt1'), pg_temp.price('et', '450'), pg_temp.rest('et', 'ow-t2');
select app.etransfer_sent(jsonb_build_object('token_sha256', encode(sha256('ow-t2'::bytea), 'hex'), 'amount', '56.50'));
create function pg_temp.et() returns text language sql as $$ select x #>> '{transfer,status}' from jsonb_array_elements(app.owed_rows((select advertiser_id from app.slot_booking where id = test.id('book:et')))) x $$;
select test.eq('an e-Transfer on its way is said in the list', pg_temp.et(), 'waiting');
update app.slot_booking set balance_due_on = current_date - 3 where id = test.id('book:et');
select app.job_promo_balance();
select test.eq('and nobody is chased for it', pg_temp.said('et', 'advertiser_balance_overdue'), 0::bigint);
select pg_temp.d('ow_fin', 'etransfer_act', jsonb_build_object('id', (select id from app.etransfer_report where booking_id = test.id('book:et')), 'what', 'confirm', 'amount', '56.50'));
select test.eq('in the bank: nothing is left', pg_temp.owed('et') || ' ' || (select settled_cents from app.slot_booking where id = test.id('book:et')), 'nothing 50850');

-- ---------------------------------------------------------------- rows of before this release
select pg_temp.mk('old1'), pg_temp.quote('old1', '400');
update app.slot_booking set status = 'booked' where id = test.id('book:old1');
select test.eq('booked by hand with no payment on record is never shown as owed', pg_temp.owed('old1'), 'nothing');
select test.throws('its price waits for the payment to be recorded', $$select pg_temp.price('old1', '500')$$, 'not recorded yet');
select pg_temp.mk('old2'), pg_temp.quote('old2', '400');
update app.slot_booking set quote_expires_at = now() - interval '1 minute' where id = test.id('book:old2');
select test.eq('an expired quote is not owed', pg_temp.owed('old2'), 'nothing');
select pg_temp.mk('early'), pg_temp.quote('early', '400'), pg_temp.d('ow_fin', 'payment_manual', jsonb_build_object('id', test.id('book:early'), 'amount', '100', 'method', 'cash'));
select pg_temp.d('ow_sal', 'booking_move', jsonb_build_object('id', test.id('book:early'), 'to', 'booked'));
select test.eq('booked before the rest is paid: the rest can still be paid', pg_temp.owed('early'), 'balance 35200');
select pg_temp.settle(pg_temp.rest('early', 'ow-e1'), 'int_owe1');
select test.eq('and then it is paid and confirmed', pg_temp.owed('early') || ' ' || pg_temp.said('early', 'advertiser_booking_confirmed'), 'nothing 1');

-- ---------------------------------------------------------------- a fresh quote in one tap
select test.throws('an open quote needs no fresh one', $$select app.change_ask_create(pg_temp.tok('a'), '{"kind":"new_quote"}')$$, 'still open');
select app.job_booking_followups();
select test.eq('the old quote expired', (select status from app.slot_booking where id = test.id('book:old2')), 'requested');
select app.change_ask_create(pg_temp.tok('old2'), '{"kind":"new_quote"}');
select test.eq('one To do for Sales', (select count(*) from app.todo t join app.change_ask c on c.id = t.subject_id where c.booking_id = test.id('book:old2') and t.done_at is null and t.role = 'sales'), 1::bigint);
select test.throws('it is answered with a quote', format($$select pg_temp.d('ow_sal', 'change_decide', '{"id":"%s","approve":"true"}')$$, (select id from app.change_ask where booking_id = test.id('book:old2'))), 'Send the new quote');
select pg_temp.quote('old2', '410');
select test.eq('the new quote closes both', (select status from app.change_ask where booking_id = test.id('book:old2')) || ' ' || (select count(*) from app.todo t join app.change_ask c on c.id = t.subject_id where c.booking_id = test.id('book:old2') and t.done_at is null), 'approved 0');
select pg_temp.pay('old2', 'ow-o1');
select pg_temp.d('ow_sal', 'booking_move', jsonb_build_object('id', test.id('book:old2'), 'to', 'requested'));
select test.eq('a quote taken back cannot be paid on its open link', pg_temp.link('ow-o1'), 'canceled 46330');
select pg_temp.mk('gone', 115), pg_temp.quote('gone', '400');
update app.run set status = 'printing' where id = (select run_id from app.slot_booking where id = test.id('book:gone'));
select test.ok('a run that closed is said on the page', app.my_request(pg_temp.tok('gone')) ->> 'quote_problem' like 'That run is closed%');
select test.eq('and is not in the list: nobody can pay it', pg_temp.owed('gone'), 'nothing');
select app.change_ask_create(pg_temp.tok('gone'), '{"kind":"new_quote"}');
select test.ok('and a fresh quote can be asked for', exists (select 1 from app.change_ask where booking_id = test.id('book:gone') and note like 'That run is closed%'));

-- ---------------------------------------------------------------- who sees what
select test.eq('the account shows its own rows only', (select string_agg(x ->> 'key', ',') from jsonb_array_elements(app.account_data((select auth_user_id from app.advertiser where email = 'a@owed.example.test')) -> 'owed') x), (select number from app.slot_booking where id = test.id('book:a')));
select test.throws('a wrong link pays nothing', $$select app.balance_begin(jsonb_build_object('token', repeat('0', 64), 'token_sha256', repeat('1', 64)))$$, 'not found');

-- ---------------------------------------------------------------- a campaign and a referral fee
select pg_temp.mk('k'), pg_temp.quote('k', '400'), pg_temp.d('ow_sal', 'booking_copy', jsonb_build_object('id', test.id('book:k')));
select test.eq('a second slot lowers the open quote, and the new version is emailed', pg_temp.owed('k') || ' ' || pg_temp.said('k', 'advertiser_quote_ready'), 'quote 42940 2');
insert into app.referral_partner (kind, business_name, email, code, status, rate_kind, rate_bp) values ('agency', 'Owed Referrals', 'ref@owed.example.test', 'OWEDREF', 'active', 'percent', 1000) on conflict do nothing;
select pg_temp.mk('r'), pg_temp.quote('r', '400'), pg_temp.settle(pg_temp.pay('r', 'ow-r1'), 'int_owr1');
update app.slot_booking set referral_partner_id = (select id from app.referral_partner where code = 'OWEDREF') where id = test.id('book:r');
create function pg_temp.fee() returns text language sql as $$ select status || ' ' || base_cents from app.referral_earning where booking_id = test.id('book:r') and kind = 'earning' $$;
update app.slot_booking set artwork_status = 'received', status = 'artwork_ok' where id = test.id('book:r'); update app.slot_booking set status = 'printed' where id = test.id('book:r'); update app.slot_booking set status = 'delivered' where id = test.id('book:r');
select test.eq('earned on delivery', pg_temp.fee(), 'pending_approval 40000');
select pg_temp.price('r', '500');
select test.eq('not while a charge is open', pg_temp.fee(), 'accruing 50000');
select pg_temp.settle(pg_temp.rest('r', 'ow-r2'), 'int_owr2');
select test.eq('earned again once it is paid', pg_temp.fee(), 'pending_approval 50000');
select pg_temp.price('r', '400');
select pg_temp.d('ow_ad2', 'refund_decide', jsonb_build_object('id', (select id from app.refund_ask where booking_id = test.id('book:r') and status = 'waiting'), 'approve', true, 'amount_cents', 11300), 'admin_do');
select app.refund_event('{"refund_id":"re_owr","status":"succeeded","amount":11300,"intent_id":"int_owr1"}');
select test.eq('a lower price is taken off the fee once', pg_temp.fee(), 'pending_approval 40000');
select test.eq('two payments, and one refund from the larger one', (select count(*) || ' ' || min(y.intent_id) from app.refund_ask a join app.payment y on y.id = a.payment_id where a.booking_id = test.id('book:r')), '1 int_owr1');
select test.eq('the receipt agrees', (select (x ->> 'status') || ' ' || (x ->> 'balance_cents') from app.receipt_for(null, pg_temp.tok('r')) x), 'paid 0');
update app.setting set value = 'true' where key = 'terms_esign';
