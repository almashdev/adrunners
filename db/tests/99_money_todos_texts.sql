-- 0108: To dos close when their reason ends; "I sent an e-Transfer" is a claim Finance settles; one confirmation text a day
-- for a new enquiry; no automatic text is sent late.
select test.suite('99_money_todos_texts');
update app.manual_payment_limit set max_cents = case role when 'finance' then 500000 else 2000000 end where role in ('finance', 'admin');
select test.mk_staff('mt_adm', 'admin'), test.mk_staff('mt_fin', 'finance'), test.mk_staff('mt_sal', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.open(p_kind text, p_subject uuid) returns boolean language sql as $$ select exists (select 1 from app.todo where kind = p_kind and subject_id = p_subject and done_at is null) $$;
create function pg_temp.bal(p_book text) returns bigint language sql as $$ select app.booking_balance(test.id(p_book)) $$;
insert into app.run (id, area_id, run_date, capacity, status) select test.id(x.k), a.id, current_date + x.d, 10, x.s from app.area a, (values ('run:mt1', 341, 'planned'), ('run:mt2', 348, 'planned'), ('run:mtx', 355, 'skipped')) x(k, d, s) where a.slug = 'oakville';
insert into app.advertiser (id, email, contact_name, phone) values (test.id('adv:mt'), 'money99@example.test', 'Mo Example', '555 010 0177');
create function pg_temp.book(p_key text, p_status text, p_run text default 'run:mt1') returns uuid language sql as $$
  insert into app.slot_booking (id, number, advertiser_id, area_id, run_id, slot_type_id, status, quote_cents, tax_cents, quote_sent_at, quote_expires_at)
  select test.id(p_key), upper(replace(p_key, ':', '-')), test.id('adv:mt'), r.area_id, r.id, 'door_hanger', p_status, 10000, 1300, now() - interval '9 days', now() - interval '1 day' from app.run r where r.id = test.id(p_run)
  returning id $$;
create function pg_temp.paid(p_key text, p_cents bigint) returns uuid language sql as $$
  insert into app.payment (reference, party_id, kind, status, amount_cents, captured_cents, method, recorded_by)
  select number, advertiser_id, 'manual', 'succeeded', p_cents, p_cents, 'cash', test.id('staff:mt_fin') from app.slot_booking where id = test.id(p_key) returning id $$;

-- 1. balance_overdue ------------------------------------------------------------------------------------------------------
select pg_temp.book('mtb:' || n, 'quoted') from generate_series(1, 4) n;
select pg_temp.paid('mtb:' || n, 4000) from generate_series(1, 4) n;
select app.job_promo_balance();
select test.ok('a part paid quote past its date opens a To do', (select bool_and(pg_temp.open('balance_overdue', test.id('mtb:' || n))) from generate_series(1, 4) n));
select pg_temp.d('mt_fin', 'staff_do', 'payment_manual', jsonb_build_object('id', test.id('mtb:1'), 'amount', '10', 'method', 'cash'));
select test.ok('another part payment leaves it open', pg_temp.open('balance_overdue', test.id('mtb:1')));
select pg_temp.d('mt_fin', 'staff_do', 'payment_manual', jsonb_build_object('id', test.id('mtb:1'), 'amount', '63', 'method', 'cash'));
select test.ok('paid in full closes it', not pg_temp.open('balance_overdue', test.id('mtb:1')));
update app.slot_booking set status = 'cancelled' where id = test.id('mtb:2');
select test.ok('cancelled closes it', not pg_temp.open('balance_overdue', test.id('mtb:2')));
select test.ok('and the money it holds asks for a refund', pg_temp.open('cancel_refund', test.id('mtb:2')));
update app.payment set refunded_cents = captured_cents where reference = 'MTB-2';
select test.ok('which closes once all of it went back', not pg_temp.open('cancel_refund', test.id('mtb:2')));
update app.payment set refunded_cents = captured_cents where reference = 'MTB-3';
select test.ok('a refund of what was paid closes the balance To do', not pg_temp.open('balance_overdue', test.id('mtb:3')));
update app.slot_booking set quote_expires_at = now() + interval '5 days' where id = test.id('mtb:4');
select test.ok('a new pay-by date closes it', not pg_temp.open('balance_overdue', test.id('mtb:4')));

-- paid_not_booked
select pg_temp.book('mtp:' || n, 'quoted', 'run:mtx') from generate_series(1, 3) n;
select pg_temp.d('mt_fin', 'staff_do', 'payment_manual', jsonb_build_object('id', test.id('mtp:' || n), 'amount', '113', 'method', 'cash')) from generate_series(1, 3) n;
select test.ok('paid on a closed run opens a To do', (select bool_and(pg_temp.open('paid_not_booked', test.id('mtp:' || n))) from generate_series(1, 3) n));
select pg_temp.d('mt_sal', 'staff_do', 'booking_set', jsonb_build_object('id', test.id('mtp:1'), 'run_id', test.id('run:mt2')));
select test.eq('moved to an open run it is booked there', (select status from app.slot_booking where id = test.id('mtp:1')), 'booked');
select test.ok('and the To do closes', not pg_temp.open('paid_not_booked', test.id('mtp:1')));
update app.payment set refunded_cents = 5000 where reference = 'MTP-2';
select test.ok('a part refund leaves it open', pg_temp.open('paid_not_booked', test.id('mtp:2')));
update app.payment set refunded_cents = captured_cents where reference = 'MTP-2';
select test.ok('a full refund closes it', not pg_temp.open('paid_not_booked', test.id('mtp:2')));
update app.slot_booking set status = 'cancelled' where id = test.id('mtp:3');
select test.ok('a cancelled slot closes it', not pg_temp.open('paid_not_booked', test.id('mtp:3')));

-- game_lead and lead_reply
insert into app.lead (id, name, email, phone, kind, brand_id, created_at) select test.id('lead:mt' || n), 'Game player', 'g' || n || '@example.test', '555-010-018' || n, 'game', 'adrunners', now() from generate_series(1, 4) n;
select app.todo_open(k, test.id('lead:mt' || n), 'Call', 'sales', '/staff/leads') from generate_series(1, 4) n, unnest(array['game_lead', 'lead_reply']) k;
update app.lead set status = 'contacted' where id = test.id('lead:mt1');
select test.ok('a lead that moved on closes its call', not pg_temp.open('game_lead', test.id('lead:mt1')) and not pg_temp.open('lead_reply', test.id('lead:mt1')));
select app.phone_event('{"type":"call","id":"mtc1","phone":"+15550100182","direction":"out"}');
select test.ok('a call to the number closes it', not pg_temp.open('game_lead', test.id('lead:mt2')) and (select last_contact_at is not null from app.lead where id = test.id('lead:mt2')));
select app.phone_event('{"type":"call","id":"mtc2","phone":"+15550100183","direction":"in","missed":true}');
select test.ok('a missed call does not', pg_temp.open('game_lead', test.id('lead:mt3')));
select test.ok('and other leads keep theirs', pg_temp.open('game_lead', test.id('lead:mt4')));

-- the other kinds
insert into app.run (id, area_id, run_date, capacity, status) select test.id('run:mtlate'), id, current_date - 303, 10, 'planned' from app.area where slug = 'oakville';
select app.todo_open('run_late', test.id('run:mtlate'), 'Finish', 'ops', '/staff/routes');
update app.run set status = 'skipped' where id = test.id('run:mtlate');
select test.ok('a skipped run is not late', not pg_temp.open('run_late', test.id('run:mtlate')));
insert into app.payment_dispute (dispute_id, status, evidence_due_at) values ('dp_mt1', 'needs_response', now() + interval '2 days'), ('dp_mt2', 'needs_response', now() + interval '2 days');
select app.disputes_tick();
update app.payment_dispute set status = 'under_review' where dispute_id = 'dp_mt1';
select test.ok('an answered dispute closes its own To do only', not pg_temp.open('dispute', md5('dispute:dp_mt1:3')::uuid) and pg_temp.open('dispute', md5('dispute:dp_mt2:3')::uuid));
update app.payment_dispute set status = 'won' where dispute_id = 'dp_mt2';
insert into app.todo (title, kind, source, subject, role) values ('x', 'ledger_failed', 'system', 'ledger:mt:1', 'finance');
select app.ledger_post('mt:1', 'manual', current_date, 'MT', 'Test entry', '[{"a":"1000","cents":100},{"a":"4000","cents":-100}]');
select test.ok('a money event that posts after all closes its To do', not exists (select 1 from app.todo where subject = 'ledger:mt:1' and done_at is null));
insert into app.todo (title, source) select 'x', 'heal_breaker:' || id from app.heal_playbook order by id limit 1;
update app.heal_playbook set enabled = false where id = (select id from app.heal_playbook order by id limit 1);
update app.heal_playbook set enabled = true where id = (select id from app.heal_playbook order by id limit 1);
select test.ok('a fix switched on again closes its To do', not exists (select 1 from app.todo where source = 'heal_breaker:' || (select id from app.heal_playbook order by id limit 1) and done_at is null));
insert into app.reply_event (channel, ref) select channel, 'mt-ref' from app.reply_channel order by channel limit 1;
insert into app.todo (title, source) select 'x', 'reply_unanswered:' || channel || ':mt-ref' from app.reply_event where ref = 'mt-ref';
select app.reply_out(jsonb_build_object('channel', channel, 'ref', ref, 'by', 'person')) from app.reply_event where ref = 'mt-ref';
select test.ok('an answered message closes its To do', not exists (select 1 from app.todo where source like 'reply_unanswered:%:mt-ref' and done_at is null));
insert into app.todo (title, source) values ('x', 'ai_spend_alert:2020-01');
select app.ai_spend();
select test.ok('the AI spend of a past month closes', not exists (select 1 from app.todo where source = 'ai_spend_alert:2020-01' and done_at is null));

-- 2. I sent an e-Transfer -------------------------------------------------------------------------------------------------
create function pg_temp.link(p_key text) returns text language sql as $$
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, expires_at)
  select encode(sha256(convert_to(p_key, 'UTF8')), 'hex'), number, advertiser_id, 'charge', app.booking_balance(id), now() + interval '2 hours' from app.slot_booking where id = test.id(p_key) returning token_sha256 $$;
create function pg_temp.sent(p_key text, p_amount text, p_ref text default null) returns jsonb language sql as $$
  select app.etransfer_sent(jsonb_build_object('token_sha256', encode(sha256(convert_to(p_key, 'UTF8')), 'hex'), 'amount', p_amount, 'bank_reference', p_ref)) $$;
create function pg_temp.rep(p_key text) returns uuid language sql as $$ select id from app.etransfer_report where booking_id = test.id(p_key) order by created_at desc, status = 'waiting' desc limit 1 $$;
select pg_temp.book('mte:' || n, 'quoted') from generate_series(1, 7) n;
select pg_temp.link('mte:' || n) from generate_series(1, 7) n;
select test.throws('a wrong link is refused', $$select pg_temp.sent('nothing', '113')$$, 'was not found');
select test.throws('an amount is needed', $$select pg_temp.sent('mte:1', 'lots')$$, 'Enter the amount');
select test.throws('not zero', $$select pg_temp.sent('mte:1', '0.00')$$, 'Enter the amount');
select pg_temp.sent('mte:1', '$113.00', ' ca-ab12 <3> ');
select test.eq('it is kept with a clean reference', (select amount_cents || '/' || bank_reference || '/' || status from app.etransfer_report where id = pg_temp.rep('mte:1')), '11300/CA-AB123/waiting');
select test.ok('said twice it is one', (pg_temp.sent('mte:1', '113,00') ->> 'repeat')::boolean and (select count(*) = 1 from app.etransfer_report where booking_id = test.id('mte:1')));
select test.eq('it is not a payment', pg_temp.bal('mte:1') || '/' || (select status || coalesce(paid_at::text, '') from app.slot_booking where id = test.id('mte:1')), '11300/quoted');
select test.ok('Finance has a To do', pg_temp.open('etransfer_check', pg_temp.rep('mte:1')) and (select role = 'finance' from app.todo where subject_id = pg_temp.rep('mte:1')));
select test.ok('and it is on Reconciliation', exists (select 1 from jsonb_array_elements(app.recon_view() -> 'etransfers') e where e ->> 'number' = 'MTE-1' and (e ->> 'owed_cents')::integer = 11300));
select test.eq('the pay page and the request page show it', (app.pay_view(encode(sha256(convert_to('mte:1', 'UTF8')), 'hex')) #>> '{etransfer,status}') || (app.my_request((select public_token from app.slot_booking where id = test.id('mte:1'))) #>> '{etransfer,status}'), 'waitingwaiting');
select app.job_booking_followups();
select test.eq('the quote does not expire while Finance looks', (select status from app.slot_booking where id = test.id('mte:1')), 'quoted');
select test.eq('one without an e-Transfer does', (select status from app.slot_booking where id = test.id('mte:7')), 'requested');
select test.throws('Sales does not settle it', $$select pg_temp.d('mt_sal', 'staff_do', 'etransfer_act', jsonb_build_object('id', pg_temp.rep('mte:1'), 'what', 'confirm'))$$, 'Finance and administrators');
select test.throws('its To do is not ticked off while it waits', $$select pg_temp.d('mt_fin', 'staff_do', 'todo_close', jsonb_build_object('id', (select id from app.todo where kind = 'etransfer_check' and subject_id = pg_temp.rep('mte:1') and done_at is null)))$$, 'on Reconciliation');
select pg_temp.d('mt_fin', 'staff_do', 'etransfer_act', jsonb_build_object('id', pg_temp.rep('mte:1'), 'what', 'confirm', 'amount', '113.00'));
select test.eq('confirmed it is paid and booked by the by-hand path', (select b.status || '/' || y.method || '/' || (y.recorded_by = test.id('staff:mt_fin')) || '/' || (e.payment_id = y.id) from app.slot_booking b join app.payment y on y.reference = b.number join app.etransfer_report e on e.booking_id = b.id where b.id = test.id('mte:1')), 'booked/etransfer/true/true');
select pg_temp.d('mt_fin', 'staff_do', 'bank_lines_add', jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('on', current_date, 'cents', 11300, 'text', 'E-TRANSFER CA-AB123'))));
select test.eq('the same transfer on the bank page is not a second payment', (select count(*) from app.payment y join app.slot_booking b on b.number = y.reference where b.id = test.id('mte:1')), 1::bigint);
select test.ok('and the To do closes', not pg_temp.open('etransfer_check', pg_temp.rep('mte:1')));
select test.throws('it is settled once', $$select pg_temp.d('mt_fin', 'staff_do', 'etransfer_act', jsonb_build_object('id', pg_temp.rep('mte:1'), 'what', 'confirm'))$$, 'already settled');
select test.throws('a paid slot takes no other', $$select pg_temp.sent('mte:1', '113')$$, 'already paid');

-- a different amount came in; not found; closed with a note
update app.slot_booking set status = 'quoted' where id = test.id('mte:7');
select pg_temp.sent('mte:2', '113'), pg_temp.sent('mte:3', '113'), pg_temp.sent('mte:4', '113');
select pg_temp.d('mt_fin', 'staff_do', 'etransfer_act', jsonb_build_object('id', pg_temp.rep('mte:2'), 'what', 'confirm', 'amount', '50'));
select test.eq('another amount is recorded as it came', (select e.status || '/' || y.captured_cents || '/' || pg_temp.bal('mte:2') from app.etransfer_report e join app.payment y on y.id = e.payment_id where e.booking_id = test.id('mte:2')), 'confirmed/5000/6300');
select test.throws('more than the balance is refused', $$select pg_temp.d('mt_fin', 'staff_do', 'etransfer_act', jsonb_build_object('id', pg_temp.rep('mte:3'), 'what', 'confirm', 'amount', '500'))$$, 'The balance is');
select pg_temp.d('mt_fin', 'staff_do', 'etransfer_act', jsonb_build_object('id', pg_temp.rep('mte:3'), 'what', 'not_found'));
select test.ok('not found: the advertiser is told by email and text', exists (select 1 from app.notice where booking_id = test.id('mte:3') and code = 'advertiser_etransfer_not_found' and urgent) and not pg_temp.open('etransfer_check', pg_temp.rep('mte:3')) and pg_temp.bal('mte:3') = 11300);
select test.eq('it is a money notice', (app.notify_class('advertiser_etransfer_not_found')).topic, 'money');
select test.ok('and they may say it again', not (pg_temp.sent('mte:3', '113', 'x') ->> 'repeat')::boolean);
select test.throws('closing without a payment needs a note', $$select pg_temp.d('mt_fin', 'staff_do', 'etransfer_act', jsonb_build_object('id', pg_temp.rep('mte:4'), 'what', 'other'))$$, 'Write a note');
select pg_temp.d('mt_fin', 'staff_do', 'etransfer_act', jsonb_build_object('id', pg_temp.rep('mte:4'), 'what', 'other', 'note', 'They paid by cheque.'));
select test.ok('closed with a note, nobody is told', not exists (select 1 from app.notice where booking_id = test.id('mte:4') and code = 'advertiser_etransfer_not_found') and not pg_temp.open('etransfer_check', pg_temp.rep('mte:4')));

-- the bank lines find it
select pg_temp.sent('mte:5', '113', 'C1BANKREF9');
select test.eq('a line with only the amount waits for a person', pg_temp.d('mt_fin', 'staff_do', 'bank_lines_add', jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('on', current_date, 'cents', 11300, 'text', 'INTERAC E-TRANSFER')))) ->> 'matched', '0');
select test.eq('and nothing is paid', pg_temp.bal('mte:5'), 11300::bigint);
create temp table ln as select id from app.bank_line where description = 'INTERAC E-TRANSFER' and amount_cents = 11300;
select pg_temp.d('mt_fin', 'staff_do', 'bank_line_act', jsonb_build_object('id', (select id from ln), 'what', 'match', 'pick', 'etransfer:' || pg_temp.rep('mte:5')));
select test.eq('the person''s match records the payment and closes it', (select l.status || '/' || l.match_kind || '/' || (l.match_id = e.payment_id) || '/' || e.status || '/' || pg_temp.bal('mte:5') from app.bank_line l, app.etransfer_report e where l.id = (select id from ln) and e.id = pg_temp.rep('mte:5')), 'matched/payment/true/confirmed/0');
select pg_temp.d('mt_fin', 'staff_do', 'etransfer_act', jsonb_build_object('id', pg_temp.rep('mte:3'), 'what', 'not_found'));
select pg_temp.sent('mte:6', '113', 'C1BANKREF7');
select test.eq('a line that may be a payment already recorded waits for a person', pg_temp.d('mt_fin', 'staff_do', 'bank_lines_add', jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('on', current_date, 'cents', 11300, 'text', 'E-TRANSFER C1BANKREF7 first')))) ->> 'matched', '0');
update app.payment set created_at = created_at - interval '30 days' where kind = 'manual' and captured_cents = 11300;
select test.eq('a line that names the bank''s reference is matched on paste', pg_temp.d('mt_fin', 'staff_do', 'bank_lines_add', jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('on', current_date, 'cents', 11300, 'text', 'E-TRANSFER c1bankref7 MO')))) ->> 'matched', '1');
select test.eq('paid and booked', (select b.status || '/' || e.status from app.slot_booking b join app.etransfer_report e on e.booking_id = b.id where b.id = test.id('mte:6')), 'booked/confirmed');
-- the same money recorded on the booking itself
select pg_temp.sent('mte:3', '113');
select pg_temp.d('mt_fin', 'staff_do', 'payment_manual', jsonb_build_object('id', test.id('mte:3'), 'amount', '113', 'method', 'etransfer'));
select test.ok('recording it on the booking settles it too', not pg_temp.open('etransfer_check', pg_temp.rep('mte:3')) and (select status = 'confirmed' from app.etransfer_report where id = pg_temp.rep('mte:3')));
select test.ok('an agent does not confirm money', (select bool_and(not has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.proname in ('etransfer_found', 'etransfer_act', 'etransfer_paste')));

-- 3. the confirmation text ------------------------------------------------------------------------------------------------
update app.text_outbox set status = 'sent', sent_at = now() where status = 'queued';
update app.setting set value = '"+1 555 0100"' where key = 'phone';
create function pg_temp.lead(p_name text, p_phone text, p_email text default null, p_kind text default 'contact') returns void language sql as $$ insert into app.lead (name, phone, email, kind, brand_id) values (p_name, p_phone, p_email, p_kind, 'adrunners') $$;
select pg_temp.lead('Pat Example', '(555) 010-0191');
select test.eq('one text is queued', (select count(*) from app.text_outbox where to_phone = '+15550100191'), 1::bigint);
select test.ok('it is transactional, short, and carries no business name', (select kind = 'transactional' and sent_by is null and length(body) < 200 and body like 'Hi Pat, we got your message.%' and body like '%Reply STOP to opt out.' and body !~* 'adrunners' from app.text_outbox where to_phone = '+15550100191'));
select pg_temp.lead('Pat Example', '555.010.0191', 'pat191@example.test', 'estimate');
select test.eq('once a day per number', (select count(*) from app.text_outbox where to_phone = '+15550100191'), 1::bigint);
insert into app.phone_thread (phone, marketing_opt_out) values ('+15550100192', true);
select pg_temp.lead('Pat Example', '5550100192');
select test.eq('STOP is kept', (select count(*) from app.text_outbox where to_phone = '+15550100192'), 0::bigint);
select pg_temp.lead('Pat Example', '12');
select pg_temp.lead('Pat Example', null, 'nophone@example.test');
update app.setting set value = 'false' where key = 'lead_text_on';
select pg_temp.lead('Pat Example', '5550100193');
update app.setting set value = 'true' where key = 'lead_text_on';
select test.eq('switched off in Settings, or no number: no text', (select count(*) from app.text_outbox where to_phone in ('+15550100193')), 0::bigint);
select test.eq('at night it waits for 8 in the morning', app.text_hours('2026-12-02 03:30:00+00'), '2026-12-02 13:00:00+00'::timestamptz);
select test.eq('before 8 too', app.text_hours('2026-12-02 11:00:00+00'), '2026-12-02 13:00:00+00'::timestamptz);
select test.eq('by day it goes at once', app.text_hours('2026-12-02 15:00:00+00'), '2026-12-02 15:00:00+00'::timestamptz);
select app.todo_open('call_back', (select id from app.phone_thread where phone = '+15550100191'), 'Call back', 'sales', '/staff/phone');
select app.texts_result(jsonb_build_array(jsonb_build_object('id', (select id from app.text_outbox where to_phone = '+15550100191'), 'ok', true, 'provider_id', 'mt-auto')));
select test.ok('an automatic text answers nobody: the call back and the lead stay open', pg_temp.open('call_back', (select id from app.phone_thread where phone = '+15550100191')) and (select bool_and(last_contact_at is null) from app.lead where app.phone_e164(phone) = '+15550100191'));

-- 4. never late -----------------------------------------------------------------------------------------------------------
create function pg_temp.txt(p_key text, p_phone text, p_by uuid, p_age interval, p_tries integer) returns void language sql as $$
  insert into app.text_outbox (id, thread_id, to_phone, body, kind, sent_by, due_at, created_at, attempts, last_error) values (test.id(p_key), app.phone_thread_for(p_phone), p_phone, 'Text ' || p_key, 'reply', p_by, now() - p_age, now() - p_age, p_tries, 'The hub did not take the text') $$;
delete from app.todo where kind = 'texts_failing';
update app.text_outbox set sent_at = now() - interval '1 day' where status = 'sent';
select pg_temp.txt('txt:auto', '+15550100195', null, '3 hours', 5), pg_temp.txt('txt:typed', '+15550100196', test.id('staff:mt_sal'), '3 hours', 5), pg_temp.txt('txt:wait', '+15550100197', null, '20 minutes', 2);
select test.ok('a tick sends only what is still of use', (select bool_or(x ->> 'id' = test.id('txt:wait')::text) and not bool_or(x ->> 'id' in (test.id('txt:auto')::text, test.id('txt:typed')::text)) from jsonb_array_elements(app.texts_due(100)) x));
select test.eq('an automatic text that late is dropped with the reason', (select status || '/' || (last_error like 'It waited more than 120 minutes%did not take%') from app.text_outbox where id = test.id('txt:auto')), 'dropped/true');
select test.eq('a typed text fails', (select status from app.text_outbox where id = test.id('txt:typed')), 'failed');
select test.eq('and the person who typed it is told, nobody else', (select count(*) || '/' || bool_and(staff_id = test.id('staff:mt_sal')) from app.alert where url = '/staff/phone?thread=' || (select id from app.phone_thread where phone = '+15550100196')), '1/true');
select test.ok('the thread shows why', app.staff_thread(jsonb_build_object('id', (select id from app.phone_thread where phone = '+15550100196')))::text like '%It waited more than 120 minutes%');
select test.ok('Admins hear before the others run out', exists (select 1 from app.alert where code = 'texts_failing' and staff_id = test.id('staff:mt_adm')) and exists (select 1 from app.todo where kind = 'texts_failing' and done_at is null));
select app.texts_due(1);
select test.eq('once, not on every tick', (select count(*) from app.alert where code = 'texts_failing' and staff_id = test.id('staff:mt_adm')), 1::bigint);
select app.texts_result(jsonb_build_array(jsonb_build_object('id', test.id('txt:wait'), 'ok', false, 'error', 'The hub refused the text: quiet_hours')));
select test.ok('a text held for the night is due in the morning, not late', (select status = 'queued' and due_at = send_after and due_at > now() from app.text_outbox where id = test.id('txt:wait')));
select app.texts_result(jsonb_build_array(jsonb_build_object('id', test.id('txt:wait'), 'ok', true, 'provider_id', 'mt-w')));
select test.ok('a text that goes out closes the To do', not exists (select 1 from app.todo where kind = 'texts_failing' and done_at is null));
