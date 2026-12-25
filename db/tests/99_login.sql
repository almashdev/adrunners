-- 0101: a distributor's phone alerts end with the private link the phone was set up with; unused staff emails are gone.
select test.suite('99_login');
select test.mk_staff('lg_adm', 'admin'), test.mk_staff('lg_ops', 'ops');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.phones(p text) returns bigint language sql as $$ select count(*) from app.push_device where token = rpad(p, 40, '9') $$;
create function pg_temp.save(p_link text, p text) returns boolean language sql as $$ select app.distributor_device_save(p_link, rpad(p, 40, '9'), 'ios', 'Phone') $$;
insert into app.distributor (id, name, email, payout_email, status, rate_per_1000_cents) values (test.id('ld:a'), 'Lena Link', 'lena99@example.test', 'lena99@example.test', 'active', 7000), (test.id('ld:b'), 'Milo Other', 'milo99@example.test', null, 'active', 7000);
create temp table k as select app.distributor_link_new(test.id('ld:a')) main, app.distributor_key_new(test.id('ld:a')) route, app.distributor_link_new(test.id('ld:b')) other;

select test.ok('phones register with the main link and with a route email''s link', pg_temp.save((select main from k), 'mainphone') and pg_temp.save((select route from k), 'routephone') and pg_temp.save((select other from k), 'otherphone'));
select test.eq('the link itself is never stored, only its hash', (select count(*) from app.push_device d, k where d.link_hash in (k.main, k.route, k.other)), 0::bigint);
insert into app.push_outbox (token, payload) values (rpad('mainphone', 40, '9'), '{"code": "distributor_route_offered"}');

-- a second route email closes nothing
select test.ok('another route email leaves the phones on', app.distributor_key_new(test.id('ld:a')) is not null and pg_temp.phones('mainphone') = 1 and pg_temp.phones('routephone') = 1);
-- a payout email closes nothing either
insert into app.distributor_payout (id, distributor_id, amount_cents, status, first_drop_on, last_drop_on) values (test.id('lpay'), test.id('ld:a'), 1001, 'prepared', current_date, current_date);
insert into app.distributor_drop (distributor_id, drop_on, doors, rate_per_1000_cents, proof, status, confirmed_at, recorded_by, payout_id)
  values (test.id('ld:a'), current_date, 143, 7000, 'proof', 'confirmed', now(), test.id('staff:lg_ops'), test.id('lpay'));
select pg_temp.d('lg_adm', 'admin_do', 'distributor_payout_paid', jsonb_build_object('id', test.id('lpay'), 'method', 'etransfer'));
select test.ok('a payout email keeps the saved link and the phones', app.distributor_portal((select main from k)) is not null and pg_temp.phones('mainphone') = 1);

-- a route link that ran out
update app.distributor_key set expires_at = now() - interval '1 minute' where key_hash = encode(sha256(convert_to((select route from k), 'UTF8')), 'hex');
select app.distributor_key_new(test.id('ld:b'));
select test.ok('a route link that ran out takes its phone with it, and only that one', pg_temp.phones('routephone') = 0 and pg_temp.phones('mainphone') = 1);

-- a phone that is an advertiser's too
insert into app.push_device (token, auth_id, platform, device) values (rpad('bothphone', 40, '9'), test.id('auth:both'), 'android', 'Phone');
select pg_temp.save((select main from k), 'bothphone');

-- the office emails a new private link
select pg_temp.d('lg_adm', 'admin_do', 'distributor_link', jsonb_build_object('id', test.id('ld:a')));
select test.eq('a new private link stops the phones of the old one', pg_temp.phones('mainphone'), 0::bigint);
select test.eq('and drops what waited for them', (select count(*) from app.push_outbox where token = rpad('mainphone', 40, '9')), 0::bigint);
select test.ok('a phone that is an advertiser''s keeps their alerts', (select auth_id is not null and active and distributor_id is null and link_hash is null from app.push_device where token = rpad('bothphone', 40, '9')));
select test.eq('another distributor''s phone is not touched', pg_temp.phones('otherphone'), 1::bigint);
select test.ok('the old link registers no phone', not pg_temp.save((select main from k), 'mainphone'));

-- the page is taken away
select pg_temp.d('lg_ops', 'ops_do', 'distributor_save', jsonb_build_object('id', test.id('ld:b'), 'status', 'paused'));
select test.eq('a paused distributor keeps the page and the alerts', pg_temp.phones('otherphone'), 1::bigint);
select pg_temp.d('lg_ops', 'ops_do', 'distributor_save', jsonb_build_object('id', test.id('ld:b'), 'status', 'ended'));
select test.eq('an ended distributor gets no more alerts', pg_temp.phones('otherphone'), 0::bigint);
select test.ok('the helpers are closed to the browser and the server role', not has_function_privilege('service_role', 'app.distributor_phones_check(uuid)', 'execute') and not has_function_privilege('anon', 'app.distributor_link_closed()', 'execute'));

select test.eq('no choice is offered for an email nothing sends', (select count(*) from app.admin_email_rule where template in ('staff_site_alert', 'staff_site_recovered', 'staff_job_failed')) + (select count(*) from app.notify_topic where audience = 'staff' and topic = 'system'), 0::bigint);
