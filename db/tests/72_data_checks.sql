-- REQ-029 (0072): every data check shows for a test advertiser or distributor, a warning can be put off or marked correct
-- with a reason, a blocking one cannot, staff remind once a day, and the record pages carry the pop-up.
select test.suite('72_data_checks');
insert into app.staff (id, email, name, role, owner) values
  ('00000000-0000-0000-0000-0000000072a1', 'sales72@example.test', 'Sid Sales', 'sales', false),
  ('00000000-0000-0000-0000-0000000072f1', 'fin72@example.test', 'Fay Finance', 'finance', false);
create function pg_temp.d(p_staff text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$
  select app.door(('00000000-0000-0000-0000-0000000072' || p_staff)::uuid, 'aal2', p_call, p_name, p) $$;
create function pg_temp.keys(p jsonb) returns text language sql as $$ select coalesce(string_agg(x ->> 'key', ',' order by x ->> 'key'), '') from jsonb_array_elements(p) x $$;
insert into app.advertiser (id, business_name, contact_name, email, phone, auth_user_id, postal_code) values
  ('00000000-0000-0000-0000-0000000072d1', 'Nora Nails', null, 'nora72@example.test', '12', '00000000-0000-0000-0000-0000000072e1', 'V6B 1A1'),
  ('00000000-0000-0000-0000-0000000072d2', 'Ned Nails', 'Ned Nailer', 'ned72@example.test', '+14165550172', null, null);
insert into app.slot_booking (advertiser_id, slot_type_id, status, quantity, quote_cents, tax_cents, late_cents, base_cents, terms_accepted_at, terms_version)
  values ('00000000-0000-0000-0000-0000000072d1', 'door_hanger', 'booked', 1000, 20000, 2600, 0, 20000, now(), '1');
insert into app.slot_booking (advertiser_id, slot_type_id, status, quantity, quote_cents, tax_cents, late_cents, base_cents)
  values ('00000000-0000-0000-0000-0000000072d2', 'door_hanger', 'quoted', 1000, 20000, 2600, 0, 20000);
do $$ declare v_tok text := md5(random()::text) || md5(random()::text); begin
  perform app.sign_request_create(null, jsonb_build_object('kind', 'advertising_terms', 'subject', (select number from app.slot_booking where advertiser_id = '00000000-0000-0000-0000-0000000072d2'),
    'party_id', '00000000-0000-0000-0000-0000000072d2', 'signer_name', 'Zed Zane', 'token_sha256', v_tok, 'content_sha256', repeat('e', 64)));
  perform app.sign_complete(v_tok, jsonb_build_object('method', 'typed', 'signed_name', 'Zed Zane', 'consent', true, 'consent_text', 'I agree to sign this document electronically.', 'content_sha256', repeat('e', 64)));
end $$;
insert into app.distributor (id, name, email, phone, rate_per_1000_cents, payout_method, payout_email) values
  ('00000000-0000-0000-0000-0000000072b1', 'Dina Drops', null, null, 3000, 'etransfer', null),
  ('00000000-0000-0000-0000-0000000072b2', 'Dan Doors', 'dan72@example.test', '+14165550173', 3000, 'bank', null);
insert into app.payout_bank (party_id, account_holder, institution_no, transit_no, account_no, account_last4) values ('00000000-0000-0000-0000-0000000072b2', 'Someone Else', '001', '12345', 'enc', '1234');

select test.eq('every registry row has its function', (select count(*)::int from app.data_check_unwired()), 0);
select test.eq('the advertiser: name (blocking with a slot booked), phone and postal code', pg_temp.keys(app.data_issues_of('advertiser', '00000000-0000-0000-0000-0000000072d1')), 'advertiser_name_block,advertiser_phone,advertiser_postal');
update app.slot_booking set status = 'cancelled' where advertiser_id = '00000000-0000-0000-0000-0000000072d1';
select test.eq('slot cancelled: the name is a warning', pg_temp.keys(app.data_issues_of('advertiser', '00000000-0000-0000-0000-0000000072d1')), 'advertiser_name,advertiser_phone,advertiser_postal');
select test.eq('the advertiser: signed as someone else', pg_temp.keys(app.data_issues_of('advertiser', '00000000-0000-0000-0000-0000000072d2')), 'advertiser_name_mismatch');
select test.eq('the distributor: no way to pay and no phone', pg_temp.keys(app.data_issues_of('distributor', '00000000-0000-0000-0000-0000000072b1')), 'distributor_payout,distributor_phone');
select test.eq('the distributor: a bank account in another name', pg_temp.keys(app.data_issues_of('distributor', '00000000-0000-0000-0000-0000000072b2')), 'distributor_payout_name');
select test.ok('the message names the fix', (select x ->> 'fix' <> '' and x ->> 'message' like '%Someone Else%' from jsonb_array_elements(app.data_issues_of('distributor', '00000000-0000-0000-0000-0000000072b2')) x));

-- the record pages and the list
select test.eq('the advertiser page carries the pop-up', jsonb_array_length(pg_temp.d('a1', 'staff_read', 'advertiser', '{"id":"00000000-0000-0000-0000-0000000072d1"}') -> 'data_checks'), 3);
select test.eq('the distributor page carries the pop-up', jsonb_array_length(pg_temp.d('f1', 'staff_read', 'distributor', '{"id":"00000000-0000-0000-0000-0000000072b1"}') -> 'data_checks'), 2);
select test.ok('the list has both people', (select (j -> 'advertisers') @> '[{"id":"00000000-0000-0000-0000-0000000072d1"}]' and (j -> 'distributors') @> '[{"id":"00000000-0000-0000-0000-0000000072b2"}]' from (select pg_temp.d('a1', 'staff_read', 'data_checks') j) x));

-- answers
select test.throws('a blocking issue cannot be put off', $$select pg_temp.d('f1', 'staff_do', 'data_check_answer', '{"key":"distributor_payout","subject_id":"00000000-0000-0000-0000-0000000072b1","answer":"later"}')$$, 'cannot be put off');
select test.throws('It is correct needs the reason', $$select pg_temp.d('f1', 'staff_do', 'data_check_answer', '{"key":"distributor_payout_name","subject_id":"00000000-0000-0000-0000-0000000072b2","answer":"correct"}')$$, 'Say why');
select pg_temp.d('f1', 'staff_do', 'data_check_answer', '{"key":"distributor_payout_name","subject_id":"00000000-0000-0000-0000-0000000072b2","answer":"correct","reason":"Their own company account"}');
select test.eq('Finance marked it correct: closed', jsonb_array_length(app.data_issues_of('distributor', '00000000-0000-0000-0000-0000000072b2')), 0);
update app.payout_bank set account_holder = 'Another Person' where party_id = '00000000-0000-0000-0000-0000000072b2';
select test.eq('a new value opens it again', pg_temp.keys(app.data_issues_of('distributor', '00000000-0000-0000-0000-0000000072b2')), 'distributor_payout_name');
select pg_temp.d('a1', 'staff_do', 'data_check_answer', '{"key":"advertiser_postal","subject_id":"00000000-0000-0000-0000-0000000072d1","answer":"correct","reason":"Head office is in BC, runs are here"}');
select test.ok('marked correct by staff: the advertiser''s own pop-up drops it', not exists (select 1 from jsonb_array_elements(app.advertiser_data_checks('00000000-0000-0000-0000-0000000072e1')) e where e ->> 'code' = 'advertiser_postal'));
select pg_temp.d('a1', 'staff_do', 'data_check_answer', '{"key":"advertiser_phone","subject_id":"00000000-0000-0000-0000-0000000072d1","answer":"later"}');
select test.eq('Remind me later closes a warning', pg_temp.keys(app.data_issues_of('advertiser', '00000000-0000-0000-0000-0000000072d1')), 'advertiser_name');

-- the reminder
select test.ok('the advertiser reminder names what to fix', jsonb_array_length(pg_temp.d('a1', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-0000-0000-0000000072d1"}') -> 'items') = 2);
select test.throws('one reminder a day', $$select pg_temp.d('a1', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-0000-0000-0000000072d1"}')$$, 'last day');
select test.throws('a distributor with no email is called instead', $$select pg_temp.d('f1', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-0000-0000-0000000072b1","subject":"distributor"}')$$, 'no email');
select test.eq('the distributor reminder is an email to queue', pg_temp.d('f1', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-0000-0000-0000000072b2","subject":"distributor"}') -> 'mail' -> 0 ->> 'code', 'distributor_data_check');
select test.eq('only the door reaches the checks', (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and (p.proname like 'dc\_%' or p.proname like 'data\_check%' or p.proname = 'data_issues_of') and has_function_privilege('service_role', p.oid, 'execute')), 0);
-- 0073: a reminder whose email did not queue is cleared, so staff can send it again at once (only their own, just now)
select test.ok('another staff member cannot clear the reminder', not (pg_temp.d('f1', 'staff_do', 'data_check_remind_undo', '{"id":"00000000-0000-0000-0000-0000000072d1"}') ->> 'cleared')::boolean);
select test.ok('the send failed: the reminder is cleared', (pg_temp.d('a1', 'staff_do', 'data_check_remind_undo', '{"id":"00000000-0000-0000-0000-0000000072d1"}') ->> 'cleared')::boolean);
select test.ok('the advertiser reminder can go again at once', jsonb_array_length(pg_temp.d('a1', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-0000-0000-0000000072d1"}') -> 'items') >= 1);
select test.ok('the distributor reminder is cleared too', (pg_temp.d('f1', 'staff_do', 'data_check_remind_undo', '{"id":"00000000-0000-0000-0000-0000000072b2","subject":"distributor"}') ->> 'cleared')::boolean);
select test.eq('the distributor reminder can go again at once', pg_temp.d('f1', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-0000-0000-0000000072b2","subject":"distributor"}') -> 'mail' -> 0 ->> 'code', 'distributor_data_check');
update app.data_check_reminder set sent_at = now() - interval '1 hour' where subject = 'distributor' and subject_id = '00000000-0000-0000-0000-0000000072b2';
select test.ok('an older reminder is never cleared', not (pg_temp.d('f1', 'staff_do', 'data_check_remind_undo', '{"id":"00000000-0000-0000-0000-0000000072b2","subject":"distributor"}') ->> 'cleared')::boolean);
select test.throws('a bad id is refused in plain words', $$select pg_temp.d('a1', 'staff_do', 'data_check_remind_undo', '{"id":"nope"}')$$, 'not found');
delete from app.payout_bank where party_id = '00000000-0000-0000-0000-0000000072b2';
