-- 0083 (REQ-112, REQ-103): what kit 0.50 brought. Email to a lead, the caller's company and open items, payouts that were tried,
-- a card payment that cannot open, a chat that waits, a new academy section.
select test.suite('lead email and alert person');
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-0000001e0001', 'le-rep@example.test', 'Lea Rep', 'sales');
insert into app.lead (id, kind, name, email, visitor, owner_id) values ('00000000-0000-4000-8000-0000001e0011', 'contact', 'Ann', 'le-ann@example.test', 'br-le-0001', null), ('00000000-0000-4000-8000-0000001e0012', 'contact', 'Ann', 'le-ann@example.test', null, null);
create function pg_temp.send(p_body text) returns text language plpgsql as $$
begin return app.door('00000000-0000-4000-8000-0000001e0001', 'aal2', 'staff_do', 'lead_email', jsonb_build_object('id', '00000000-0000-4000-8000-0000001e0011', 'subject', 'Your question', 'body', p_body, 'html', '<p>Hello</p>', 'text', p_body)) ->> 'ok'; exception when others then return sqlerrm; end $$;
select test.eq('the email goes out', pg_temp.send(E'Hello,\n\nYes.'), 'true');
select test.eq('Send tapped twice is one email', pg_temp.send(E'Hello,\n\nYes.') || (select count(*) from app.notification_outbox where to_address = 'le-ann@example.test'), 'true1');
select test.eq('it waits in the outbox as a transactional reply', (select status || '|' || category || '|' || subject from app.notification_outbox where to_address = 'le-ann@example.test'), 'queued|transactional|Your question');
select test.eq('the lead keeps it and is contacted', (select l.status || '|' || (select string_agg(n.body, '') from app.note n where n.subject_id = l.id and n.body like 'Emailed%') from app.lead l where l.id = '00000000-0000-4000-8000-0000001e0011'), E'contacted|Emailed: Your question\n\nHello,\n\nYes.');
-- somebody who called leaves a phone number only: staff add the address they said, once
insert into app.lead (id, kind, name, phone) values ('00000000-0000-4000-8000-0000001e0013', 'contact', 'Bo', '+14165550113');
create function pg_temp.addr(p_email text, p_id text default '00000000-0000-4000-8000-0000001e0013') returns text language plpgsql as $$
begin return coalesce(app.door('00000000-0000-4000-8000-0000001e0001', 'aal2', 'staff_do', 'lead_email_add', jsonb_build_object('id', p_id, 'email', p_email)) ->> 'again', 'saved'); exception when others then return sqlerrm; end $$;
select test.eq('an address with a mistake is refused', pg_temp.addr('bo@example'), 'That email address does not look right. Check it and type it again.');
select test.eq('the address they said is saved', pg_temp.addr(' Bo@Example.test '), 'saved');
select test.eq('Save tapped twice is one change', pg_temp.addr('bo@example.test'), 'true');
select test.eq('the lead has it, with one note of who added it', (select l.email || '|' || (select count(*) from app.note n where n.subject_id = l.id and n.body like 'Added the email address%') from app.lead l where l.id = '00000000-0000-4000-8000-0000001e0013'), 'bo@example.test|1');
select test.eq('an address that is there never changes', pg_temp.addr('other@example.test'), 'This lead has an email address already. Load the page again.');
-- a slot request made from a caller's lead: its advertiser gets the address, so the quote can go
insert into app.advertiser (id, business_name, contact_name, phone) values ('00000000-0000-4000-8000-0000001e0014', 'Cy Shop', 'Cy', '+14165550114');
insert into app.lead (id, kind, name, phone, advertiser_id) values ('00000000-0000-4000-8000-0000001e0015', 'contact', 'Cy', '+14165550114', '00000000-0000-4000-8000-0000001e0014');
select test.eq('and an advertiser made from the lead has it too', pg_temp.addr('cy@example.test', '00000000-0000-4000-8000-0000001e0015'), 'saved');
select test.eq('the advertiser can be sent the quote', (select email from app.advertiser where id = '00000000-0000-4000-8000-0000001e0014'), 'cy@example.test');
delete from app.note where subject_id in ('00000000-0000-4000-8000-0000001e0013', '00000000-0000-4000-8000-0000001e0015');
delete from app.lead where id = '00000000-0000-4000-8000-0000001e0015';
delete from app.advertiser where id = '00000000-0000-4000-8000-0000001e0014';
select test.eq('an empty message is refused', pg_temp.send(' '), 'Write a message of 2 to 20,000 characters.');
select test.eq('two records of one person share a mark', app.alert_who('/staff/leads?lead=00000000-0000-4000-8000-0000001e0011') && app.alert_who('/staff/leads?lead=00000000-0000-4000-8000-0000001e0012'), true);
select test.eq('a list page is about nobody', app.alert_who('/staff/leads') is null, true);
insert into app.alert (staff_id, code, tier, title, body, url, grp) values ('00000000-0000-4000-8000-0000001e0001', 'lead_new', 'normal', 'Test', null, '/staff/leads?lead=00000000-0000-4000-8000-0000001e0011', 'leads');
select test.eq('the alerts read carries the marks', (select jsonb_array_length(x -> 'who') from (select app.door('00000000-0000-4000-8000-0000001e0001', 'aal2', 'staff_read', 'alerts', '{}') as v) q, jsonb_array_elements(v) x), 2);
delete from app.alert where staff_id = '00000000-0000-4000-8000-0000001e0001';
delete from app.notification_outbox where to_address = 'le-ann@example.test';
delete from app.note where subject_id = '00000000-0000-4000-8000-0000001e0011';
delete from app.lead where id in ('00000000-0000-4000-8000-0000001e0011', '00000000-0000-4000-8000-0000001e0012', '00000000-0000-4000-8000-0000001e0013');
update app.staff set active = false where id = '00000000-0000-4000-8000-0000001e0001';

select test.suite('the caller''s company and open items');
insert into app.advertiser (id, email, business_name, contact_name) values ('00000000-0000-4000-8000-0000001e0021', 'co-adv@example.test', ' Example Bakery ', 'Robin Sample');
insert into app.slot_booking (id, number, advertiser_id, slot_type_id, status) values
  ('00000000-0000-4000-8000-0000001e0031', 'AR-90031', '00000000-0000-4000-8000-0000001e0021', (select id from app.slot_type limit 1), 'requested'),
  ('00000000-0000-4000-8000-0000001e0032', 'AR-90032', '00000000-0000-4000-8000-0000001e0021', (select id from app.slot_type limit 1), 'cancelled');
insert into app.lead (id, kind, name, email, message, status) values ('00000000-0000-4000-8000-0000001e0041', 'contact', 'Robin', 'co-adv@example.test', 'Do you print too?', 'new'),
  ('00000000-0000-4000-8000-0000001e0042', 'contact', 'Robin', 'co-adv@example.test', 'Old one', 'lost');
create temp table cust as select app.internal_customer('{"email": "co-adv@example.test"}') r;
select test.eq('the person and the business', (select (r ->> 'name') || '|' || (r ->> 'company') from cust), 'Robin Sample|Example Bakery');
select test.eq('open requests and leads only, each with what the hub reads', (select string_agg((i ->> 'kind') || ':' || (i ->> 'label') || ':' || (i ->> 'status') || ':' || (i ->> 'url'), ' ' order by i ->> 'kind') from cust, jsonb_array_elements(r -> 'open_items') i),
  'booking:AR-90031:requested:/staff/bookings/00000000-0000-4000-8000-0000001e0031 lead:Do you print too?:new:/staff/leads?lead=00000000-0000-4000-8000-0000001e0041');
select test.ok('each has its id and time', (select bool_and(length(i ->> 'id') = 36 and (i ->> 'at')::timestamptz <= now()) from cust, jsonb_array_elements(r -> 'open_items') i));

select test.suite('a card payment that cannot open');
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-0000001e0002', 'cr-fin@example.test', 'Fay Fin', 'finance');
create temp table cr (r jsonb); grant all on cr to service_role;
set role service_role;
insert into cr select app.card_payment_refused('{"key": "AR-90031", "reference": "AR-90031", "what": "AdRunners slot AR-90031", "reason": "401 unauthorized", "url": "/staff"}');
insert into cr select app.card_payment_refused('{"key": "AR-90031", "reference": "AR-90031", "what": "AdRunners slot AR-90031", "reason": "401 unauthorized", "url": "/staff"}');
reset role;
select test.eq('told once in half an hour', (select string_agg(r ->> 'alerted', ',' order by r ->> 'alerted' desc) from cr), 'true,false');
select test.eq('Finance has the alert and one To do is open', (select count(*) from app.alert where code = 'card_payment_refused' and staff_id = '00000000-0000-4000-8000-0000001e0002') || ':' || (select count(*) from app.todo where source = 'card_refused:AR-90031' and done_at is null and role = 'finance'), '1:1');
insert into app.payment (reference, party_id, kind, method, status, amount_cents, captured_cents, recorded_by) values ('AR-90031', '00000000-0000-4000-8000-0000001e0021', 'manual', 'etransfer', 'succeeded', 1000, 1000, '00000000-0000-4000-8000-0000001e0002');
select test.ok('paid another way: the To do closes', not exists (select 1 from app.todo where source = 'card_refused:AR-90031' and done_at is null));
select app.card_payment_refused('{"key": "AR-90031", "reference": "AR-90031", "reason": "x", "url": "/staff"}');
update app.slot_booking set status = 'cancelled' where id = '00000000-0000-4000-8000-0000001e0031';
select test.ok('a cancelled slot closes it too', not exists (select 1 from app.todo where source = 'card_refused:AR-90031' and done_at is null));

select test.suite('unknown card payments');
select app.payment_intent_event('{"id": "int_unk_1", "status": "requires_capture", "amount": 500}');
select app.payment_intent_event('{"id": "int_unk_1", "status": "canceled", "amount": 500}');
select test.eq('an authorization that was let go leaves the list', (select resolution from app.payment_unlinked where intent_id = 'int_unk_1'), 'ignored');

select test.suite('a chat that waits');
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000001e00e1", "page": "/"}') ->> 'token' as tok \gset
select app.chat_visitor_message(:'tok', 'Can I talk to a person?');
select app.chat_handoff(:'tok', 'asked for a person');
select test.eq('what the site knows is still answered', app.chat_visitor_message(:'tok', 'How does it work?') ->> 'facts_only', 'true');
select test.eq('that answer is kept and the chat still waits', (app.chat_ai_reply(:'tok', '{"body": "Pick an area.", "facts_only": true}') ->> 'ok') || ':' || (select status from app.chat_conversation where token = :'tok'), 'true:waiting');
select test.ok('any other automatic reply is dropped', (app.chat_ai_reply(:'tok', '{"body": "late"}') ->> 'dropped')::boolean);
set role service_role;
select test.ok('a closing word needs no reply, a question does', app.message_is_closing('Ok, thank you so much!') and not app.message_is_closing('Ok, and the price?'));
reset role;

select test.suite('distributor payouts that were tried');
select test.mk_staff('k5_adm', 'admin'), test.mk_staff('k5_ops', 'ops'), test.mk_staff('k5_ops2', 'ops'), test.mk_staff('k5_fin', 'finance');
create function pg_temp.k(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create temp table kd as select (pg_temp.k('k5_ops', 'ops_do', 'distributor_save', '{"name": "Tia Tried", "email": "tia.tried@example.test"}') ->> 'id')::uuid id;
create function pg_temp.prep(p_ago int) returns uuid language plpgsql as $$
begin
  perform pg_temp.k('k5_ops', 'ops_do', 'distributor_drop_add', jsonb_build_object('distributor_id', (select id from kd), 'doors', '1000', 'drop_on', (current_date - p_ago)::text, 'proof', 'Photos'));
  perform pg_temp.k('k5_ops2', 'ops_do', 'distributor_drop_act', jsonb_build_object('id', id, 'what', 'confirm')) from app.distributor_drop where distributor_id = (select id from kd) and status = 'recorded';
  return (pg_temp.k('k5_fin', 'staff_do', 'distributor_payout_prepare', jsonb_build_object('id', (select id from kd))) ->> 'id')::uuid;
end $$;
select app.payout_bank_verify(test.id('staff:k5_adm'), app.payout_bank_submit((select id from kd), '{"account_holder":"Tia Tried","institution_no":"004","transit_no":"12345","account_no":"v1.a.b","account_last4":"4567"}'));
select pg_temp.k('k5_adm', 'admin_do', 'payout_switch', '{"on": true}');
create temp table kp as select pg_temp.prep(1) id;
select pg_temp.k('k5_adm', 'admin_do', 'distributor_payout_approve', jsonb_build_object('id', (select id from kp)));
create temp table ky as select payout_id id from app.distributor_payout where id = (select id from kp);
set role service_role;
select test.eq('the tick may ask what fits: nothing waits', app.payout_awx_fit('{"ids": [], "available_cents": 0}') ->> 'waiting', '0');
reset role;
select test.eq('it does not fit: it waits, still approved', app.payout_awx_fit(jsonb_build_object('ids', jsonb_build_array((select id from ky)), 'available_cents', 1)) ->> 'waiting', '1');
select test.eq('the first claim looks nothing up', app.payout_awx_claim((select id from ky)) ->> 'recover', 'false');
create temp table kr as select request_id from app.payout where id = (select id from ky);
update app.payout set attempts = 5 where id = (select id from ky);
select app.payout_awx_result((select id from ky), '{"error": "timeout"}');
select test.eq('five lost answers: failed', (select status from app.payout where id = (select id from ky)), 'failed');
select test.eq('the page knows it was tried', pg_temp.k('k5_fin', 'staff_read', 'distributor_bank', jsonb_build_object('id', (select id from kd))) -> 'airwallex' -> (select id::text from kp) ->> 'tried', 'true');
select test.throws('never paid by hand while Airwallex may hold it', format($$select pg_temp.k('k5_adm', 'admin_do', 'distributor_payout_paid', '{"id": "%s", "method": "etransfer"}')$$, (select id from kp)), 'may already hold');
select test.throws('its drops are not voided under it', format($$select pg_temp.k('k5_ops', 'ops_do', 'distributor_drop_act', '{"id": "%s", "what": "void", "reason": "Skipped"}')$$, (select id from app.distributor_drop where payout_id = (select id from kp))), 'may already hold');
update app.todo set done_at = now() - interval '2 days' where source like 'payout_failed:' || (select id::text from ky) || ':%';
update app.payout set eligible_at = now() - interval '1 minute' where id = (select id from ky);
set role service_role;
select app.distributor_payouts_awx_settle();
reset role;
select test.eq('the tick tells an Admin once', (select count(*) from app.todo where source = 'payout_failed:' || (select id::text from ky) || ':unsure' and done_at is null), 1::bigint);
select pg_temp.k('k5_adm', 'admin_do', 'distributor_payout_approve', jsonb_build_object('id', (select id from kp)));
select test.ok('sent again: the same payout and the same request id', (select o.payout_id = (select id from ky) and y.status = 'pending' and y.approved_at is not null and y.request_id = (select request_id from kr) from app.distributor_payout o join app.payout y on y.id = o.payout_id where o.id = (select id from kp)));
select test.eq('and the first try is looked up', app.payout_awx_claim((select id from ky)) ->> 'recover', 'true');
select app.payout_awx_result((select id from ky), '{"transfer_id": "tr_k5_1", "status": "PAID"}');
select test.ok('sent and paid: its To do closes', not exists (select 1 from app.todo where source like 'payout_failed:' || (select id::text from ky) || ':%' and done_at is null));
select app.distributor_payouts_awx_settle();
select test.eq('recorded once, by bank', (select status || ':' || reference from app.distributor_payout where id = (select id from kp)), 'paid:Airwallex tr_k5_1');
create temp table klw as select value from app.setting where key = 'ledger_on';
update app.setting set value = 'true' where key = 'ledger_on';
select app.api_ledger_sweep('{}');
create function pg_temp.owes() returns numeric language sql as $$ select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code = '2000' and party_id = (select id from kd) $$;
select test.eq('an Airwallex payout is in the books once', (select sum(credit_cents - debit_cents) from app.journal_line where account_code = '2000' and party_id = (select id from kd)), 0::numeric);
update app.setting set value = (select value from klw) where key = 'ledger_on';
-- a transfer that fails after it was sent leaves the books as they were, and the next try is posted once
update app.setting set value = 'true' where key = 'ledger_on';
create temp table kpf as select pg_temp.prep(3) id;
select app.api_ledger_sweep('{}');
create temp table kwf as select pg_temp.owes() had;
select pg_temp.k('k5_adm', 'admin_do', 'distributor_payout_approve', jsonb_build_object('id', (select id from kpf)));
create temp table kzf as select payout_id id from app.distributor_payout where id = (select id from kpf);
select app.payout_awx_claim((select id from kzf));
select app.payout_awx_result((select id from kzf), '{"transfer_id": "tr_k5_3", "status": "SENT"}');
select app.api_ledger_sweep('{}');
select test.eq('sent: no longer owed', pg_temp.owes(), (select had - 7000 from kwf));
select app.payout_awx_result((select id from kzf), '{"status": "FAILED"}');
select app.api_ledger_sweep('{}'); select app.api_ledger_sweep('{}');
select test.eq('the transfer failed: owed again, once', pg_temp.owes(), (select had from kwf));
select pg_temp.k('k5_adm', 'admin_do', 'distributor_payout_approve', jsonb_build_object('id', (select id from kpf)));
update kzf set id = (select payout_id from app.distributor_payout where id = (select id from kpf));
select app.payout_awx_claim((select id from kzf));
select app.payout_awx_result((select id from kzf), '{"transfer_id": "tr_k5_3b", "status": "PAID"}');
select app.distributor_payouts_awx_settle();
select app.api_ledger_sweep('{}');
select test.eq('sent again and paid: in the books once', pg_temp.owes(), (select had - 7000 from kwf));
update app.setting set value = (select value from klw) where key = 'ledger_on';
-- no key on the server: the watch still runs
create temp table kp2 as select pg_temp.prep(2) id;
select pg_temp.k('k5_adm', 'admin_do', 'distributor_payout_approve', jsonb_build_object('id', (select id from kp2)));
select app.payout_awx_claim((select payout_id from app.distributor_payout where id = (select id from kp2)));
update app.payout set claimed_at = now() - interval '2 hours' where id = (select payout_id from app.distributor_payout where id = (select id from kp2));
set role service_role;
select app.payout_awx_no_key();
reset role;
select test.eq('a run that died is told when the switch goes off', (select y.status || ':' || (select count(*) from app.todo t where t.source = 'payout_failed:' || y.id || ':unsure' and t.done_at is null) from app.payout y join app.distributor_payout o on o.payout_id = y.id where o.id = (select id from kp2)), 'failed:1');
-- cancelling frees the drops for a new payout: only an Admin who looked in Airwallex may
create function pg_temp.kcancel(p_who text, p jsonb) returns text language plpgsql as $$ begin return pg_temp.k(p_who, 'staff_do', 'distributor_payout_cancel', p) ->> 'ok'; exception when others then return sqlerrm; end $$;
create temp table kref as select y.id, y.request_id from app.payout y join app.distributor_payout o on o.payout_id = y.id where o.id = (select id from kp2);
select test.eq('Finance cannot cancel a tried payout, also with the box ticked', pg_temp.kcancel('k5_fin', jsonb_build_object('id', (select id from kp2), 'checked', 'true')), 'Airwallex may already hold this payout. An Admin looks in Airwallex first, then cancels it.');
select test.eq('an Admin is asked to look first, with the request id', pg_temp.kcancel('k5_adm', jsonb_build_object('id', (select id from kp2))), 'Check in Airwallex that no transfer has the request id ' || (select request_id from kref) || ' first, then tick the box.');
select test.eq('refused: the drops are still in the payout', (select o.status || ':' || (select count(*) from app.distributor_drop where payout_id = o.id) from app.distributor_payout o where o.id = (select id from kp2)), 'prepared:1');
select test.eq('the page gets the request id to look for', pg_temp.k('k5_fin', 'staff_read', 'distributor_bank', jsonb_build_object('id', (select id from kd))) -> 'airwallex' -> (select id::text from kp2) ->> 'ref', (select request_id from kref));
select test.ok('the To do names buttons the page has', (select title like '%press Send it through Airwallex%an Admin looks in Airwallex, then cancels%' from app.todo where source = 'payout_failed:' || (select id from kref) || ':unsure' and done_at is null));
select test.eq('an Admin who looked cancels it', pg_temp.kcancel('k5_adm', jsonb_build_object('id', (select id from kp2), 'note', 'Not at Airwallex', 'checked', 'true')), 'true');
select test.eq('and it is in the audit log', (select count(*) from app.audit_log where action = 'payout.airwallex_checked' and actor = test.id('staff:k5_adm')::text and subject = (select id::text from kref) and detail ->> 'request_id' = (select request_id from kref)), 1::bigint);
select test.eq('cancelled after a look: the drops are free and the To do closes', (select count(*) from app.distributor_drop where distributor_id = (select id from kd) and status = 'confirmed' and payout_id is null) || ':' || (select count(*) from app.todo where source like 'payout_failed:%:unsure' and done_at is null), '1:0');
-- a transfer that was not approved in Airwallex: cancelled there first, then here
select pg_temp.k('k5_adm', 'admin_do', 'payout_switch', '{"on": true}');
create temp table kp3 as select pg_temp.prep(4) id;
select pg_temp.k('k5_adm', 'admin_do', 'distributor_payout_approve', jsonb_build_object('id', (select id from kp3)));
create temp table ky3 as select payout_id id from app.distributor_payout where id = (select id from kp3);
select app.payout_awx_claim((select id from ky3));
select app.payout_awx_result((select id from ky3), '{"error": "timeout"}');
select test.eq('waiting for the next try: the page still says it was tried', pg_temp.k('k5_fin', 'staff_read', 'distributor_bank', jsonb_build_object('id', (select id from kd))) -> 'airwallex' -> (select id::text from kp3) @> '{"status": "pending", "approved": true, "tried": true}', true);
update app.payout set eligible_at = now() - interval '1 minute' where id = (select id from ky3);
select app.payout_awx_claim((select id from ky3));
select app.payout_awx_result((select id from ky3), '{"transfer_id": "tr_k5_3", "status": "PROCESSING"}');
select test.eq('a transfer on its way is not cancelled', pg_temp.kcancel('k5_adm', jsonb_build_object('id', (select id from kp3), 'checked', 'true')), 'This payout is already on its way through Airwallex and cannot be cancelled.');
select app.payout_awx_result((select id from ky3), '{"status": "APPROVAL_REJECTED"}');
select app.payout_awx_watch();
select test.ok('not approved in Airwallex: the To do says what the page offers', (select title like '%was not approved in Airwallex%an Admin cancels the payout on the distributor''s page.' from app.todo where source = 'payout_failed:' || (select id from ky3) || ':unpaid' and done_at is null));
select test.eq('Finance cannot cancel it', pg_temp.kcancel('k5_fin', jsonb_build_object('id', (select id from kp3), 'checked', 'true')), 'Airwallex may already hold this payout. An Admin looks in Airwallex first, then cancels it.');
select test.eq('the transfer is cancelled in Airwallex first', pg_temp.kcancel('k5_adm', jsonb_build_object('id', (select id from kp3))), 'Cancel the transfer tr_k5_3 in Airwallex first, then tick the box.');
select test.eq('then here', pg_temp.kcancel('k5_adm', jsonb_build_object('id', (select id from kp3), 'checked', 'true')), 'true');
select test.eq('the drops are free, the payout is over and its To do closes', (select status from app.payout where id = (select id from ky3)) || ':' || (select count(*) from app.distributor_drop where payout_id = (select id from kp3)) || ':' || (select count(*) from app.todo where source like 'payout_failed:%' and done_at is null), 'canceled:0:0');

-- leave nothing for the files after this one
delete from app.alert where code = 'card_payment_refused';
select pg_temp.k('k5_adm', 'admin_do', 'payout_switch', '{"on": true}');
update app.staff set active = false where id::text like '00000000-0000-4000-8000-0000001e%' or id in (test.id('staff:k5_adm'), test.id('staff:k5_ops'), test.id('staff:k5_ops2'), test.id('staff:k5_fin'));

-- run in a transaction that is rolled back: the seed here would take the real guides and academy away
select test.suite('a new academy section');
begin;
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-0000001e0003', 'ls-done@example.test', 'Dee Done', 'sales'), ('00000000-0000-4000-8000-0000001e0004', 'ls-half@example.test', 'Hal Half', 'sales');
create function pg_temp.seed(p_sections jsonb) returns jsonb language sql as $$
  select app.learn_seed(jsonb_build_object('academy', jsonb_build_object('paths', jsonb_build_array(jsonb_build_object('code', 'ns_sales', 'title', 'Sales', 'roles', '["sales"]'::jsonb, 'sections', p_sections)),
    'sections', (select jsonb_agg(jsonb_build_object('slug', s, 'title', s, 'lessons', '[]'::jsonb, 'questions',
      (select jsonb_agg(jsonb_build_object('prompt', 'Question ' || i, 'options', '["Right", "Wrong"]'::jsonb, 'answer', 0)) from generate_series(1, 5) i))) from unnest(array['ns-one', 'ns-two', 'ns-new']) s)))) $$;
create function pg_temp.pass(p int, p_slug text) returns text language sql as $$ select app.learn_attempt(('00000000-0000-4000-8000-0000001e000' || p)::uuid, p_slug, '{"answers": [0, 0, 0, 0, 0]}') ->> 'passed' $$;
create function pg_temp.blocked() returns text language sql as $$ select concat_ws(' ', app.learn_gate('00000000-0000-4000-8000-0000001e0003') ->> 'blocked', app.learn_gate('00000000-0000-4000-8000-0000001e0004') ->> 'blocked') $$;
select pg_temp.seed('["ns-one", "ns-two"]');
update app.learn_setting set gate = true;
select pg_temp.pass(3, 'ns-one'), pg_temp.pass(3, 'ns-two'), pg_temp.pass(4, 'ns-one');
select pg_temp.blocked() as before \gset
select pg_temp.seed('["ns-one", "ns-new", "ns-two"]');
select pg_temp.blocked() as after, (select count(*) from app.academy_excused) as excused \gset
rollback;
select test.eq('before: the person who finished is in, the other is held', :'before', 'false true');
select test.eq('a new section keeps the finished person in and still holds the other', :'after', 'false true');
select test.eq('only the new section is excused', :'excused', '1');
