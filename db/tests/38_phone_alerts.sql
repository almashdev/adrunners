-- 0054: a notice for an advertiser becomes a phone alert on each active phone, unless they turned that topic off for
-- phones; the sender takes what is due and records sent, gone and refused.
select test.suite('38 phone alerts');
insert into app.advertiser (id, business_name, contact_name, email, auth_user_id) values (test.id('adv:pa'), 'Alert Plumbing', 'Al Ert', 'pa-adv@example.test', '00000000-0000-0000-0000-0000000038a1');
insert into app.notify_profile (who, quiet_on) values (app.nwho('advertiser', 'pa-adv@example.test'), false); -- so the answer does not depend on the clock (quiet hours: 99_web_push)
select app.push_device_save('00000000-0000-0000-0000-0000000038a1', repeat('p', 40), 'ios', 'Al phone');
select app.push_device_save('00000000-0000-0000-0000-0000000038a1', repeat('q', 40), 'android', 'Al old phone');
select app.push_device_remove('00000000-0000-0000-0000-0000000038a1', repeat('q', 40));
insert into app.notice (audience, advertiser_id, code, urgent) values ('advertiser', test.id('adv:pa'), 'advertiser_run_started', false);
select test.eq('the active phone gets the alert, the removed phone does not', (select string_agg(token, ',' order by token) from app.push_outbox where payload ->> 'code' = 'advertiser_run_started'), repeat('p', 40));
select test.eq('it says what happened, and opens the account when it is about no one slot (0186)', (select (payload ->> 'title') || ' ' || (payload ->> 'url') from app.push_outbox where payload ->> 'code' = 'advertiser_run_started'), 'Your ads are going out now /account');
select test.eq('every notice an advertiser can get has its own words', (select string_agg(distinct m[1], ',') from pg_proc p, regexp_matches(p.prosrc, 'app\.notify\(''(advertiser_[a-z_]+)''', 'g') m where app.push_words(m[1]) = 'An update on your slot'), null);
select test.ok('the words carry no name, number or amount', (select payload ->> 'title' || ' ' || (payload ->> 'body') from app.push_outbox where payload ->> 'code' = 'advertiser_run_started') !~ '[0-9$@]|Al|Ert|Plumbing');
insert into app.notify_pref (who, topic, channel, enabled) values (app.nwho('advertiser', 'pa-adv@example.test'), 'runs', 'push', false) on conflict (who, topic, channel) do update set enabled = false;
insert into app.notice (audience, advertiser_id, code) values ('advertiser', test.id('adv:pa'), 'advertiser_run_done');
select test.eq('a topic turned off for phones sends nothing', (select count(*) from app.push_outbox where payload ->> 'code' = 'advertiser_run_done'), 0::bigint);
select count(*) as before_staff from app.push_outbox \gset
insert into app.notice (audience, code) values ('staff', 'staff_lead_new');
select test.eq('a staff notice sends no phone alert', (select count(*) from app.push_outbox), :before_staff::bigint);
select test.eq('a test alert reaches the active phone', app.push_test('00000000-0000-0000-0000-0000000038a1'), 1);
select app.push_device_save('00000000-0000-0000-0000-0000000038a1', 'gone-' || repeat('g', 40), 'android', 'Gone phone');
select app.push_device_save('00000000-0000-0000-0000-0000000038a1', 'refuse-' || repeat('r', 40), 'android', 'Refused phone');
insert into app.push_outbox (token, payload) values ('gone-' || repeat('g', 40), '{"title": "x"}'), ('refuse-' || repeat('r', 40), '{"title": "x"}');
create temp table due as select app.push_due('{"limit": 200}') r;
select test.ok('the sender gets every queued alert with its token and platform', (select jsonb_array_length(r -> 'rows') from due) >= 4);
select app.push_result(jsonb_build_object('results', (select jsonb_agg(jsonb_build_object('id', (x ->> 'id')::bigint, 'outcome', case when x ->> 'token' like 'gone-%' then 'gone' when x ->> 'token' like 'refuse-%' then 'refused' else 'sent' end, 'error', 'bad')) from due, jsonb_array_elements(r -> 'rows') x)));
select test.eq('a sent alert is marked sent', (select count(*) from app.push_outbox where token = repeat('p', 40) and status = 'sent'), 2::bigint);
select test.eq('a removed app forgets its phone', (select count(*) from app.push_device where token like 'gone-%'), 0::bigint);
select test.eq('a refused alert is marked failed and counts against the phone', (select fails from app.push_device where token like 'refuse-%'), 1);
select test.eq('the web role may not read the outbox', (select count(*) from information_schema.role_table_grants where grantee in ('anon', 'authenticated', 'PUBLIC') and table_name = 'push_outbox'), 0::bigint);
select test.eq('the trigger function is not callable from outside', has_function_privilege('anon', 'app.push_on_notice()', 'execute') or has_function_privilege('service_role', 'app.push_on_notice()', 'execute'), false);
