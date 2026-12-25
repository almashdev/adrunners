-- 0110: a browser is one more device: who may turn it on, what reaches it, quiet hours, and what ends it.
select test.suite('99 web push');
create function pg_temp.sub(p text) returns text language sql as $$ select 'https://fcm.googleapis.com/fcm/send/' || p $$;
create function pg_temp.on_as(p_kind text, p_ref text, p text) returns jsonb language sql as $$
  select app.web_push(p_kind, p_ref, jsonb_build_object('do', 'on', 'endpoint', pg_temp.sub(p), 'p256dh', repeat('B', 87), 'auth', repeat('a', 22), 'device', 'Mac, Safari')) $$;
create function pg_temp.queued(p text) returns bigint language sql as $$ select count(*) from app.push_outbox where token = pg_temp.sub(p) $$;
insert into app.staff (id, email, name, role) values ('00000000-0000-0000-0000-0000000109a1', 'wp-admin@example.test', 'Wendy Push', 'admin'), ('00000000-0000-0000-0000-0000000109a2', 'wp-fin@example.test', 'Finn Push', 'finance');
insert into app.advertiser (id, business_name, contact_name, email, auth_user_id) values (test.id('adv:wp'), 'Push Plumbing', 'Ada Vert', 'wp-adv@example.test', '00000000-0000-0000-0000-0000000109b1');
insert into app.distributor (id, name, email, rate_per_1000_cents, link_hash) values (test.id('dist:wp'), 'Dee Doors', 'wp-dist@example.test', 7000, encode(sha256(convert_to(repeat('e', 64), 'UTF8')), 'hex'));

-- turning it on
select test.ok('an advertiser turns alerts on', (pg_temp.on_as('advertiser', '00000000-0000-0000-0000-0000000109b1', 'adv') ->> 'on')::boolean);
select test.ok('Finance turns its own alerts on through the door', (app.door('00000000-0000-0000-0000-0000000109a2', 'aal2', 'staff_do', 'web_push', jsonb_build_object('do', 'on', 'endpoint', pg_temp.sub('fin'), 'p256dh', repeat('B', 87), 'auth', repeat('a', 22))) ->> 'on')::boolean);
select test.ok('a distributor turns alerts on with the private link', (pg_temp.on_as('distributor', repeat('e', 64), 'dist') ->> 'on')::boolean);
select test.throws('a wrong private link gets nothing', $$select pg_temp.on_as('distributor', repeat('f', 64), 'x')$$, 'Sign in again');
select test.throws('an address that is not a push service is refused', $$select app.web_push('advertiser', '00000000-0000-0000-0000-0000000109b1', jsonb_build_object('do', 'on', 'endpoint', 'https://10.0.0.1/fcm.googleapis.com/x', 'p256dh', repeat('B', 87), 'auth', repeat('a', 22)))$$, 'could not be set up');
select test.throws('a browser without its keys is refused', $$select app.web_push('advertiser', '00000000-0000-0000-0000-0000000109b1', jsonb_build_object('do', 'on', 'endpoint', pg_temp.sub('x')))$$, 'could not be set up');
select test.eq('a read through the door changes nothing', (app.door('00000000-0000-0000-0000-0000000109a2', 'aal2', 'staff_read', 'web_push', jsonb_build_object('do', 'off', 'endpoint', pg_temp.sub('fin'))) ->> 'on')::boolean, true);
select test.ok('one person does not see another''s browser as their own', not (app.web_push('advertiser', '00000000-0000-0000-0000-0000000109b1', jsonb_build_object('endpoint', pg_temp.sub('fin'))) ->> 'on')::boolean);

-- a staff alert: the rule picks the people, the words are the rule's label
select pg_temp.on_as('staff', '00000000-0000-0000-0000-0000000109a1', 'adm');
select app.alert_raise('refund_approval', 'Refund for Push Plumbing', 'Ada Vert, $90', '/staff/approvals');
select test.eq('an Admin alert reaches the Admin''s browser', pg_temp.queued('adm'), 1::bigint);
select test.eq('and not Finance''s', pg_temp.queued('fin'), 0::bigint);
select test.ok('the words carry no name or amount', (select payload ->> 'title' = 'A refund waits for an Admin' and payload::text !~ 'Push Plumbing|Ada|90' and payload ->> 'url' = '/staff/approvals' from app.push_outbox where token = pg_temp.sub('adm')));

-- quiet hours: all day long for this test, so the answer does not depend on the clock
create function pg_temp.quiet_now(p_who text) returns void language sql as $$
  insert into app.notify_profile (who, quiet_on, quiet_from, quiet_until) select p_who, true, (m + 1439) % 1440, (m + 60) % 1440
    from (select extract(hour from now() at time zone 'America/Toronto')::integer * 60 + extract(minute from now() at time zone 'America/Toronto')::integer as m) x
  on conflict (who) do update set quiet_on = true, quiet_from = excluded.quiet_from, quiet_until = excluded.quiet_until $$;
select pg_temp.quiet_now(app.nwho('staff', 'wp-admin@example.test')), pg_temp.quiet_now(app.nwho('advertiser', 'wp-adv@example.test'));
delete from app.push_outbox where token in (pg_temp.sub('adm'), pg_temp.sub('adv'));
select app.alert_raise('bug_report', 'x', 'x', '/staff/bug-reports');
select test.ok('a normal staff alert waits for the end of quiet hours', (select send_after > now() + interval '30 minutes' from app.push_outbox where token = pg_temp.sub('adm')));
select app.alert_raise('refund_approval', 'x', 'x', '/staff/approvals');
select test.eq('an urgent one goes at once', (select count(*) from app.push_outbox where token = pg_temp.sub('adm') and send_after <= now()), 1::bigint);
insert into app.notice (audience, advertiser_id, code, urgent) values ('advertiser', test.id('adv:wp'), 'advertiser_run_started', false);
select test.ok('an advertiser notice reaches the browser after quiet hours', (select send_after > now() + interval '30 minutes' from app.push_outbox where token = pg_temp.sub('adv')));
insert into app.notify_pref (who, topic, channel, enabled) values (app.nwho('advertiser', 'wp-adv@example.test'), 'runs', 'push', false);
insert into app.notice (audience, advertiser_id, code) values ('advertiser', test.id('adv:wp'), 'advertiser_run_done');
select test.eq('a topic turned off for alerts reaches no browser', pg_temp.queued('adv'), 1::bigint);
update app.staff set active = false where id = '00000000-0000-0000-0000-0000000109a1';
insert into app.alert (staff_id, code, tier, title, url) values ('00000000-0000-0000-0000-0000000109a1', 'refund_approval', 'urgent', 'x', '/staff/approvals');
select test.eq('a suspended person''s browser hears nothing more', pg_temp.queued('adm'), 2::bigint);

-- the sender
update app.push_outbox set send_after = now() where token like 'https://%';
select test.eq('without the browser keys nothing is taken for a browser', (select count(*) from jsonb_array_elements(app.push_due('{"limit": 200}') -> 'rows') x where x ->> 'platform' = 'web'), 0::bigint);
create temp table wp_due as select x from jsonb_array_elements(app.push_due('{"limit": 200, "web": true, "phone": false}') -> 'rows') x;
select test.ok('with them the rows carry the browser''s keys, and only browsers', (select bool_and(x ->> 'platform' = 'web' and length(x ->> 'p256dh') = 87 and length(x ->> 'auth') = 22) and count(*) >= 3 from wp_due));
select app.push_result(jsonb_build_object('results', (select jsonb_agg(jsonb_build_object('id', (x ->> 'id')::bigint, 'outcome', case when x ->> 'token' = pg_temp.sub('adv') then 'gone' else 'sent' end)) from wp_due)));
select test.ok('a browser that answered gone is deleted', not (app.web_push('advertiser', '00000000-0000-0000-0000-0000000109b1', jsonb_build_object('endpoint', pg_temp.sub('adv'))) ->> 'on')::boolean);

-- a shared browser, the app's calls and the end of a private link
select pg_temp.on_as('advertiser', '00000000-0000-0000-0000-0000000109b1', 'dist');
select test.eq('a test alert goes to the browser that asked', app.web_push('distributor', repeat('e', 64), jsonb_build_object('do', 'test', 'endpoint', pg_temp.sub('dist'))) ->> 'n', '1');
select test.eq('the app''s test goes to phones only', app.push_test('00000000-0000-0000-0000-0000000109b1'), 0);
select app.push_device_remove('00000000-0000-0000-0000-0000000109b1', null);
select test.ok('signing out of the app leaves the browser on', (app.web_push('advertiser', '00000000-0000-0000-0000-0000000109b1', jsonb_build_object('endpoint', pg_temp.sub('dist'))) ->> 'on')::boolean);
select app.web_push('advertiser', '00000000-0000-0000-0000-0000000109b1', jsonb_build_object('do', 'off', 'endpoint', pg_temp.sub('dist')));
select test.ok('turning off ends one person''s alerts and leaves the other''s', (app.web_push('distributor', repeat('e', 64), jsonb_build_object('endpoint', pg_temp.sub('dist'))) ->> 'on')::boolean);
update app.distributor set link_hash = repeat('0', 64) where id = test.id('dist:wp');
select app.distributor_phones_check(test.id('dist:wp'));
select test.eq('a dead private link ends the distributor''s browser', (select count(*) from app.push_device where token = pg_temp.sub('dist')), 0::bigint);
select test.ok('the trigger is closed to the web role', not has_function_privilege('service_role', 'app.push_on_alert()', 'execute'));

-- another person on the same phone or browser: what still waits for the one before goes, the others' alerts stay
insert into app.advertiser (business_name, contact_name, email, auth_user_id) values ('Next Bakery', 'Nora Next', 'wp-next@example.test', '00000000-0000-0000-0000-0000000109b2');
select app.push_device_save('00000000-0000-0000-0000-0000000109b1', 'wp-phone-token-of-the-shared-iphone', 'ios', 'iPhone');
update app.push_device set distributor_id = test.id('dist:wp') where token = 'wp-phone-token-of-the-shared-iphone';
insert into app.push_outbox (token, payload) values ('wp-phone-token-of-the-shared-iphone', '{"title": "x", "code": "advertiser_quote_ready"}'), ('wp-phone-token-of-the-shared-iphone', '{"title": "x", "code": "distributor_route_offered"}');
select app.push_device_save('00000000-0000-0000-0000-0000000109b1', 'wp-phone-token-of-the-shared-iphone', 'ios', 'iPhone');
select test.eq('the same person again keeps what waits', (select count(*) from app.push_outbox where token = 'wp-phone-token-of-the-shared-iphone'), 2::bigint);
select app.push_device_save('00000000-0000-0000-0000-0000000109b2', 'wp-phone-token-of-the-shared-iphone', 'ios', 'iPhone');
select test.eq('the next person gets nothing of the one before', (select string_agg(payload ->> 'code', ',') from app.push_outbox where token = 'wp-phone-token-of-the-shared-iphone'), 'distributor_route_offered');
update app.push_device set distributor_id = null where token = 'wp-phone-token-of-the-shared-iphone';
select test.eq('nor of another distributor', (select count(*) from app.push_outbox where token = 'wp-phone-token-of-the-shared-iphone'), 0::bigint);
-- old alerts are cleared by the moment they were due
insert into app.push_outbox (token, payload, send_after, created_at) values ('wp-phone-token-of-the-shared-iphone', '{"title": "x", "code": "late"}', now() - interval '25 hours', now() - interval '25 hours'), ('wp-phone-token-of-the-shared-iphone', '{"title": "x", "code": "held"}', now() - interval '1 minute', now() - interval '20 days');
select test.eq('an alert a day late is not sent, one that was held is', (select string_agg(x #>> '{payload,code}', ',') from jsonb_array_elements(app.push_due('{"limit": 200}') -> 'rows') x where x ->> 'token' = 'wp-phone-token-of-the-shared-iphone'), 'held');
select app.push_result('{"results": []}');
select test.eq('and the late one is cleared', (select string_agg(payload ->> 'code', ',') from app.push_outbox where token = 'wp-phone-token-of-the-shared-iphone'), 'held');
