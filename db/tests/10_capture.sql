-- Every public form lands in app.capture: one lead, the advertiser, the consent for AdRunners, and a slot request.
select test.suite('10_capture');
insert into app.staff (id, email, name, role) values ('00000000-0000-0000-0000-0000000000a1', 'sales@example.test', 'Sam Sales', 'sales'),
  ('00000000-0000-0000-0000-0000000000a2', 'fin@example.test', 'Fay Finance', 'finance');
select app.job_runs_plan('2026-11-13');
create temp table t as select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Pat Example', 'business_name', 'Example Dental', 'email', 'Pat@Example.test',
  'area', 'oakville', 'industry', 'dental', 'quantity', '2500', 'estimate_cents', '21000', 'consent_marketing', true,
  'run_id', (select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' order by run_date limit 1))) as r;
select test.ok('a slot request returns a number', (select r ->> 'number' from t) like 'AR-1%');
select test.eq('the token is 64 characters', (select length(r ->> 'token') from t), 64);
select test.eq('one lead, tagged to this business', (select count(*) from app.lead where brand_id = 'adrunners' and kind = 'slot_request'), 1::bigint);
select test.eq('the email is stored lower case', (select email from app.advertiser), 'pat@example.test');
select test.eq('the booking starts as requested', (select status from app.slot_booking), 'requested');
select test.eq('consent is recorded as express for adrunners', (select basis || '/' || brand_id || '/' || status from app.contact_consent), 'express/adrunners/granted');
select test.eq('a reply To-do opens for Sales', (select count(*) from app.todo where kind = 'slot_request_reply' and role = 'sales' and done_at is null), 1::bigint);
select test.eq('Sales is alerted, Finance is not', (select string_agg(s.role, ',') from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'lead_new'), 'sales');
select test.ok('the activity line carries no email address', (select bool_and(summary !~ '@') from app.activity));
select test.ok('the same form sent again is the same lead', (select (app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Pat Example', 'email', 'pat@example.test', 'area', 'oakville')) ->> 'repeat')::boolean));
select test.eq('still one booking', (select count(*) from app.slot_booking), 1::bigint);
select test.throws('a name is needed', $$select app.capture('{"kind":"contact","email":"a@example.test"}')$$, 'Add your name');
select test.throws('a way to reach the person is needed', $$select app.capture('{"kind":"contact","name":"A"}')$$, 'email address or a phone number');
select test.throws('a bad email is refused', $$select app.capture('{"kind":"contact","name":"A","email":"nope"}')$$, 'does not look right');
select test.throws('a slot request needs an area', $$select app.capture('{"kind":"slot_request","name":"A","email":"b@example.test"}')$$, 'Pick an area');
select test.throws('an unknown form is refused', $$select app.capture('{"kind":"other","name":"A","email":"b@example.test"}')$$, 'not known');
select app.capture('{"kind":"contact","name":"Lee Example","email":"lee@example.test","message":"Hello"}');
select test.eq('a contact form makes a lead and no booking', (select count(*) from app.slot_booking), 1::bigint);
select test.eq('an enquiry alone is implied consent', (select basis from app.contact_consent where email = 'lee@example.test'), 'implied');
select test.ok('implied consent may be mailed', app.may_market('lee@example.test'));
select app.unsubscribe('lee@example.test');
select test.ok('after unsubscribe it may not', not app.may_market('lee@example.test'));
select test.ok('unsubscribe leaves the other address alone', app.may_market('pat@example.test'));
update app.lead set status = 'contacted' where email = 'lee@example.test';
select test.eq('the reply To-do closes when the lead is contacted', (select count(*) from app.todo where kind = 'lead_reply' and done_at is null), 0::bigint);
select test.throws('a lead cannot jump back to new', $$update app.lead set status = 'new' where email = 'lee@example.test'$$, 'cannot go from');
select test.ok('my_request finds the request by its token', (select app.my_request((select r ->> 'token' from t)) ->> 'number') like 'AR-%');
select test.ok('my_request refuses a short token', app.my_request('abc') is null);
select test.ok('the email queue dedupes one moment', app.email_queue('a@example.test', 'c', 's', '<p>h</p>', 't', 'transactional', null, 'k1') is not null
  and app.email_queue('a@example.test', 'c', 's', '<p>h</p>', 't', 'transactional', null, 'k1') is null);
select test.eq('the queued email is due', jsonb_array_length(app.outbox_due(10) -> 'rows'), 1);
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', (select id from app.notification_outbox), 'status', 'sent', 'provider', 'ses', 'message_id', 'm1')));
select test.eq('a sent email leaves the queue', jsonb_array_length(app.outbox_due(10) -> 'rows'), 0);
