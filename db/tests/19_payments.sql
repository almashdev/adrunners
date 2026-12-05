-- R2: a quote needs a run that can take the slot, paying books it once, a failed card tells the advertiser (urgent:
-- text too), a proof approved moves a paid slot to artwork approved, refunds stay within what was taken and above the
-- Finance limit wait for an Admin who did not ask, and the daily job reminds and expires quotes.
select test.suite('19_payments');
-- This suite covers paying; the e-signed terms are covered in 20_campaigns_terms_changes.sql.
update app.setting set value = 'false' where key = 'terms_esign';
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-0000000019b9', 'admin2@example.test', 'Ari Admin', 'admin', false);
create function pg_temp.d(p_staff text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$
  select app.door(('00000000-0000-0000-0000-' || lpad(p_staff, 12, '0'))::uuid, 'aal2', p_call, p_name, p) $$;
delete from app.run where status <> 'planned' and run_date = current_date + 41 and area_id in (select id from app.area where slug = 'oakville'); -- a seeded run on the same date would block this one
insert into app.run (area_id, run_date, capacity) select id, current_date + 41, 10 from app.area where slug = 'oakville' on conflict do nothing;
delete from app.run where status <> 'planned' and run_date = current_date + 71 and area_id in (select id from app.area where slug = 'oakville'); -- a seeded run on the same date would block this one
insert into app.run (area_id, run_date, capacity) select id, current_date + 71, 10 from app.area where slug = 'oakville' on conflict do nothing;
create temp table run2 as select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.run_date = current_date + 41;
create temp table bk as select (app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Quinn Quote', 'email', 'quinn@example.test', 'phone', '(555) 010-0142',
  'area', 'oakville', 'industry', 'plumbing', 'run_id', (select id from run2))) ->> 'booking_id')::uuid as id;
update app.advertiser set phone = '+1 289 555 0142' where email = 'quinn@example.test';
select test.ok('there is a slot request to quote', exists (select 1 from bk where id is not null));

-- quotes
select test.throws('Finance cannot send a quote', format($$select pg_temp.d('a2', 'staff_do', 'booking_quote', '{"id":"%s","amount":"400"}')$$, (select id from bk)), 'Finance staff can read');
select test.throws('a quote needs a price', format($$select pg_temp.d('b2', 'staff_do', 'booking_quote', '{"id":"%s","amount":"free"}')$$, (select id from bk)), 'Enter the price');
select pg_temp.d('b2', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from bk), 'amount', '400', 'note', 'Includes printing.'));
select test.eq('the quote is in cents', (select quote_cents from app.slot_booking where id = (select id from bk)), 40000);
select test.eq('HST is added from the setting', (select tax_cents from app.slot_booking where id = (select id from bk)), 5200);
select test.eq('the request is quoted', (select status from app.slot_booking where id = (select id from bk)), 'quoted');
select test.eq('the advertiser gets the quote notice', (select count(*) from app.notice where booking_id = (select id from bk) and code = 'advertiser_quote_ready'), 1::bigint);
select test.ok('the quote notice is not urgent (email only)', not (select urgent from app.notice where booking_id = (select id from bk) and code = 'advertiser_quote_ready'));
create temp table tok as select public_token as t, number as n from app.slot_booking where id = (select id from bk);
select test.ok('the request page shows the quote and that it can be paid', (select (r ->> 'quote_open')::boolean and (r ->> 'total_cents')::int = 45200 from (select app.my_request((select t from tok)) r) x));

-- paying
select test.throws('the terms must be accepted', format($$select app.pay_begin('{"token":"%s","token_sha256":"%s","terms":false}')$$, (select t from tok), repeat('a', 64)), 'advertising terms');
create temp table pb as select app.pay_begin(jsonb_build_object('token', (select t from tok), 'token_sha256', repeat('b', 64), 'terms', true)) as r;
select test.eq('the pay link is for the quote with HST', (select (r ->> 'amount_cents')::int from pb), 45200);
select test.ok('the terms version is recorded', (select terms_version is not null and terms_accepted_at is not null from app.slot_booking where id = (select id from bk)));
select app.payreq_attach((select (r ->> 'payreq_id')::uuid from pb), 'pi_test_fail');
select app.payreq_settle((select (r ->> 'payreq_id')::uuid from pb), '{"id":"pi_test_fail","status":"requires_payment_method","amount":45200,"error":"Your card was declined."}');
select test.eq('a failed card is on the ledger', (select status from app.payment where intent_id = 'pi_test_fail'), 'failed');
select test.ok('the advertiser hears at once, as an urgent notice', (select urgent from app.notice where booking_id = (select id from bk) and code = 'advertiser_payment_failed'));
select test.eq('staff hear too', (select count(*) from app.notice where booking_id = (select id from bk) and code = 'staff_payment_failed'), 1::bigint);
select test.eq('still quoted, not booked', (select status from app.slot_booking where id = (select id from bk)), 'quoted');
create temp table pb2 as select app.pay_begin(jsonb_build_object('token', (select t from tok), 'token_sha256', repeat('c', 64), 'terms', true)) as r;
select test.eq('a new pay link closes the old one', (select status from app.payment_request where id = (select (r ->> 'payreq_id')::uuid from pb)), 'canceled');
select app.payreq_attach((select (r ->> 'payreq_id')::uuid from pb2), 'pi_test_ok');
select app.payreq_settle((select (r ->> 'payreq_id')::uuid from pb2), '{"id":"pi_test_ok","status":"succeeded","amount":45200,"amount_received":45200,"charge_id":"ch_test_ok","card":{"brand":"visa","last4":"4242"}}');
select test.eq('paying books the slot', (select status from app.slot_booking where id = (select id from bk)), 'booked');
select test.ok('the payment is linked to the booking', (select paid_at is not null and payment_id is not null from app.slot_booking where id = (select id from bk)));
select test.eq('one receipt for the advertiser', (select count(*) from app.notice where booking_id = (select id from bk) and code = 'advertiser_booking_confirmed'), 1::bigint);
select app.payreq_settle((select (r ->> 'payreq_id')::uuid from pb2), '{"id":"pi_test_ok","status":"succeeded","amount":45200,"amount_received":45200}');
select test.eq('settling again sends no second receipt', (select count(*) from app.notice where booking_id = (select id from bk) and code = 'advertiser_booking_confirmed'), 1::bigint);
select test.throws('a paid slot cannot be paid again', format($$select app.pay_begin('{"token":"%s","token_sha256":"%s","terms":true}')$$, (select t from tok), repeat('d', 64)), 'already paid');

-- the tick's view of the notices: the urgent one carries the phone for the text once the shared line is set
update app.setting set value = '"+15550100"' where key = 'phone';
select test.eq('the urgent notice carries the advertiser''s number as E.164', (select x ->> 'phone' from jsonb_array_elements(app.notices_due(200)) x where x ->> 'code' = 'advertiser_payment_failed'), '+12895550142');
select test.ok('a non-urgent notice carries no phone', (select x ->> 'phone' is null from jsonb_array_elements(app.notices_due(200)) x where x ->> 'code' = 'advertiser_quote_ready' limit 1));
select app.notices_sent((select jsonb_agg(jsonb_build_object('id', x ->> 'id', 'text', case when (x ->> 'urgent')::boolean then 'Your card payment did not go through.' end)) from jsonb_array_elements(app.notices_due(200)) x));
select test.eq('the urgent text is queued on the shared line', (select count(*) from app.text_outbox where to_phone = '+12895550142' and kind = 'transactional'), 1::bigint);
select test.eq('every notice is done', (select count(*) from app.notice where state = 'queued'), 0::bigint);
select test.ok('the advertiser sees the notices on their page', jsonb_array_length(app.my_request((select t from tok)) -> 'notices') >= 3);
update app.setting set value = '""' where key = 'phone';

-- proofs
select test.throws('no proof answer before a proof is sent', format($$select app.proof_answer('%s', '{"approve":true}')$$, (select t from tok)), 'no proof waiting');
select test.throws('a proof needs the artwork first', format($$select pg_temp.d('b2', 'staff_do', 'proof_send', '{"id":"%s"}')$$, (select id from bk)), 'Add the artwork file');
update app.slot_booking set artwork_status = 'received' where id = (select id from bk);
select pg_temp.d('b2', 'staff_do', 'proof_send', jsonb_build_object('id', (select id from bk), 'note', 'Logo on the front.'));
select test.eq('the advertiser is told the proof is ready', (select count(*) from app.notice where booking_id = (select id from bk) and code = 'advertiser_proof_ready'), 1::bigint);
select test.throws('asking for changes needs words', format($$select app.proof_answer('%s', '{"approve":false,"note":""}')$$, (select t from tok)), 'what you would like changed');
select app.proof_answer((select t from tok), '{"approve":false,"note":"Bigger phone number please."}');
select test.eq('changes asked open a To-do', (select count(*) from app.todo where kind = 'proof_changes' and subject_id = (select id from bk) and done_at is null), 1::bigint);
select pg_temp.d('b2', 'staff_do', 'proof_send', jsonb_build_object('id', (select id from bk)));
select test.eq('a new proof closes that To-do', (select count(*) from app.todo where kind = 'proof_changes' and subject_id = (select id from bk) and done_at is null), 0::bigint);
select app.proof_answer((select t from tok), '{"approve":true}');
select test.eq('approving the proof of a paid slot moves it to artwork approved', (select status from app.slot_booking where id = (select id from bk)), 'artwork_ok');
select test.eq('and the artwork is approved', (select artwork_status from app.slot_booking where id = (select id from bk)), 'approved');

-- refunds
select test.throws('Sales cannot refund', format($$select pg_temp.d('44a1', 'staff_do', 'refund_ask', '{"id":"%s","amount":"10","reason":"test"}')$$, (select id from bk)), 'Finance or an Admin');
select test.throws('a refund is never above what was taken', format($$select pg_temp.d('a2', 'staff_do', 'refund_ask', '{"id":"%s","amount":"500","reason":"too much"}')$$, (select id from bk)), 'Refund up to $452.00');
select test.throws('a refund needs a reason', format($$select pg_temp.d('a2', 'staff_do', 'refund_ask', '{"id":"%s","amount":"10","reason":""}')$$, (select id from bk)), 'Write why');
update app.setting set value = '10000' where key = 'refund_finance_limit_cents';
create temp table small as select pg_temp.d('a2', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from bk), 'amount', '50', 'reason', 'Late delivery credit')) as r;
select test.ok('within the Finance limit the refund is ready at once', (select (r ->> 'ready')::boolean and (r ->> 'amount_cents')::int = 5000 and r ->> 'intent_id' = 'pi_test_ok' from small));
create temp table big as select pg_temp.d('a2', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from bk), 'amount', '200', 'reason', 'Run moved, advertiser asked to cancel')) as r;
select test.ok('above the Finance limit it waits', not (select (r ->> 'ready')::boolean from big));
select test.eq('an Admin is told', (select count(*) from app.notice where code = 'staff_approval_needed' and booking_id = (select id from bk)), 1::bigint);
select test.throws('what is waiting counts against what is left', format($$select pg_temp.d('a2', 'staff_do', 'refund_ask', '{"id":"%s","amount":"300","reason":"again"}')$$, (select id from bk)), 'Refund up to $202.00');
select test.throws('Finance cannot approve', format($$select pg_temp.d('a2', 'admin_do', 'refund_decide', '{"id":"%s","approve":true}')$$, (select r ->> 'ask_id' from big)), 'administrators');
create temp table own as select pg_temp.d('19b9', 'staff_do', 'refund_ask', jsonb_build_object('id', (select id from bk), 'amount', '150', 'reason', 'Admin asks too')) as r;
select test.throws('nobody approves their own refund', format($$select pg_temp.d('19b9', 'admin_do', 'refund_decide', '{"id":"%s","approve":true}')$$, (select r ->> 'ask_id' from own)), 'another Admin');
select test.ok('another Admin approves it', (pg_temp.d('b1', 'admin_do', 'refund_decide', jsonb_build_object('id', (select r ->> 'ask_id' from big), 'approve', true)) ->> 'ready')::boolean);
select pg_temp.d('b1', 'admin_do', 'refund_decide', jsonb_build_object('id', (select r ->> 'ask_id' from own), 'approve', false));
select test.eq('a declined ask is declined', (select status from app.refund_ask where id = (select (r ->> 'ask_id')::uuid from own)), 'declined');
select app.refund_event('{"refund_id":"re_test_1","status":"succeeded","amount":5000,"intent_id":"pi_test_ok"}');
select test.eq('the refund is on the payment', (select refunded_cents from app.payment where intent_id = 'pi_test_ok'), 5000::bigint);
select test.eq('the advertiser is told of the refund', (select count(*) from app.notice where code = 'advertiser_refund_issued' and booking_id = (select id from bk)), 1::bigint);
select app.refund_event('{"refund_id":"re_test_1","status":"succeeded","amount":5000,"intent_id":"pi_test_ok"}');
select test.eq('the same refund again changes nothing', (select refunded_cents from app.payment where intent_id = 'pi_test_ok'), 5000::bigint);
select test.ok('the approvals list shows the asks', jsonb_array_length(pg_temp.d('a2', 'staff_read', 'approvals')) >= 3);
update app.setting set value = '50000' where key = 'refund_finance_limit_cents';

-- run out, delivered, cancelled
update app.run set status = 'printing' where id = (select id from run2);
update app.run set status = 'out' where id = (select id from run2);
select test.eq('the run going out tells the advertiser', (select count(*) from app.notice where code = 'advertiser_run_started' and booking_id = (select id from bk)), 1::bigint);
update app.slot_booking set status = 'printed' where id = (select id from bk);
update app.slot_booking set status = 'delivered' where id = (select id from bk);
select test.eq('delivered sends the done notice', (select count(*) from app.notice where code = 'advertiser_run_done' and booking_id = (select id from bk)), 1::bigint);

-- the daily job: reminders, expiry and the artwork due
update app.run set status = 'done' where id = (select id from run2);
create temp table run3 as select r.id, r.run_date from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.run_date = current_date + 71;
create temp table bk2 as select (app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Rae Remind', 'email', 'rae@example.test', 'area', 'oakville', 'industry', 'dental', 'run_id', (select id from run3))) ->> 'booking_id')::uuid as id;
select pg_temp.d('b2', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from bk2), 'amount', '300'));
update app.slot_booking set quote_expires_at = now() + interval '1 day' where id = (select id from bk2);
select test.eq('one quote reminder', (app.job_booking_followups() ->> 'quote_reminders')::int, 1);
select test.eq('never two', (app.job_booking_followups() ->> 'quote_reminders')::int, 0);
update app.slot_booking set quote_expires_at = now() - interval '1 minute' where id = (select id from bk2);
select test.eq('a quote past its time expires', (app.job_booking_followups() ->> 'quotes_expired')::int, 1);
select test.eq('it is a request again', (select status from app.slot_booking where id = (select id from bk2)), 'requested');
select test.throws('an expired quote cannot be paid', format($$select app.pay_begin('{"token":"%s","token_sha256":"%s","terms":true}')$$, (select public_token from app.slot_booking where id = (select id from bk2)), repeat('e', 64)), 'no quote to pay');
update app.slot_booking set status = 'booked' where id = (select id from bk2);
update app.setting set value = to_jsonb(((select run_date from run3) - current_date)::int) where key = 'artwork_deadline_days';
select test.eq('artwork missing near its due date: one reminder', (app.job_booking_followups() ->> 'artwork_reminders')::int, 1);
select test.ok('the artwork reminder is urgent', (select urgent from app.notice where code = 'advertiser_artwork_reminder' and booking_id = (select id from bk2)));
update app.setting set value = '10' where key = 'artwork_deadline_days';
update app.slot_booking set status = 'cancelled' where id = (select id from bk2);
select test.eq('a cancellation tells the advertiser', (select count(*) from app.notice where code = 'advertiser_booking_cancelled_by_us' and booking_id = (select id from bk2)), 1::bigint);

-- a paid slot the run can no longer take is never lost
create temp table bk3 as select (app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Lee Late', 'email', 'lee@example.test', 'area', 'oakville', 'industry', 'roofing', 'run_id', (select id from run3))) ->> 'booking_id')::uuid as id;
select pg_temp.d('b2', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from bk3), 'amount', '250'));
create temp table pb3 as select app.pay_begin(jsonb_build_object('token', (select public_token from app.slot_booking where id = (select id from bk3)), 'token_sha256', repeat('f', 64), 'terms', true)) as r;
update app.run set capacity = 1 where id = (select id from run3);
insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, industry_id, status) select advertiser_id, area_id, run_id, slot_type_id, 'hvac', 'requested' from app.slot_booking where id = (select id from bk3);
update app.slot_booking set status = 'booked' where run_id = (select id from run3) and industry_id = 'hvac' and status = 'requested';
select app.payreq_attach((select (r ->> 'payreq_id')::uuid from pb3), 'pi_test_late');
select app.payreq_settle((select (r ->> 'payreq_id')::uuid from pb3), '{"id":"pi_test_late","status":"succeeded","amount":28250,"amount_received":28250}');
select test.ok('the payment is kept', (select paid_at is not null from app.slot_booking where id = (select id from bk3)));
select test.eq('the slot stays quoted when the run is full', (select status from app.slot_booking where id = (select id from bk3)), 'quoted');
select test.eq('staff get a To-do to move it or refund', (select count(*) from app.todo where kind = 'paid_not_booked' and subject_id = (select id from bk3) and done_at is null), 1::bigint);
