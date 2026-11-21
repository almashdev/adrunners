-- The native app's sessions: a token works until it is ended, a sixth phone ends the oldest, a closed account ends every
-- token at once, and phone alert registrations are one row per device token.
select test.suite('23_mobile');
insert into app.advertiser (business_name, contact_name, email, auth_user_id) values ('Mobile Plumbing', 'Mo Bile', 'mo.bile@example.test', '00000000-0000-0000-0000-0000000023a1');
select app.mobile_session_create('00000000-0000-0000-0000-0000000023a1', repeat('a', 64), 'ios', 'Mo phone');
select test.eq('a new token opens the account', app.mobile_session_auth(repeat('a', 64)), '00000000-0000-0000-0000-0000000023a1'::uuid);
select test.ok('an unknown token opens nothing', app.mobile_session_auth(repeat('b', 64)) is null);
select test.throws('a token is stored only as its SHA-256', $$select app.mobile_session_create('00000000-0000-0000-0000-0000000023a1', 'plain-token', 'ios', 'x')$$, null);
select app.mobile_session_end(repeat('a', 64));
select test.ok('an ended token opens nothing', app.mobile_session_auth(repeat('a', 64)) is null);
do $$ begin for i in 1..6 loop
  perform app.mobile_session_create('00000000-0000-0000-0000-0000000023a1', lpad(i::text, 64, 'c'), 'android', 'Phone ' || i);
  update app.mobile_session set created_at = now() - make_interval(mins => 10 - i) where token_sha256 = lpad(i::text, 64, 'c');
end loop; end $$;
select app.mobile_session_create('00000000-0000-0000-0000-0000000023a1', repeat('d', 64), 'android', 'Newest');
select test.eq('only five phones stay signed in', (select count(*) from app.mobile_session where auth_id = '00000000-0000-0000-0000-0000000023a1' and revoked_at is null), 5::bigint);
select test.ok('the oldest was the one ended', app.mobile_session_auth(lpad('1', 64, 'c')) is null and app.mobile_session_auth(repeat('d', 64)) is not null);
update app.mobile_session set created_at = now() - interval '91 days' where token_sha256 = repeat('d', 64);
select test.ok('a token older than 90 days opens nothing', app.mobile_session_auth(repeat('d', 64)) is null);
select test.ok('a live token still opens the account', app.mobile_session_auth(lpad('6', 64, 'c')) is not null);
update app.advertiser set blocked = true where email = 'mo.bile@example.test';
select test.ok('a closed account ends every token at once', app.mobile_session_auth(lpad('6', 64, 'c')) is null);
select app.push_device_save('00000000-0000-0000-0000-0000000023a1', repeat('t', 40), 'ios', 'Mo phone');
select app.push_device_save('00000000-0000-0000-0000-0000000023a1', repeat('t', 40), 'ios', 'Mo phone again');
select test.eq('a device token is one row', (select count(*) from app.push_device where token = repeat('t', 40)), 1::bigint);
select app.push_device_remove('00000000-0000-0000-0000-0000000023a1', repeat('t', 40));
select test.ok('a removed phone stops', not (select active from app.push_device where token = repeat('t', 40)));
select test.eq('the web role may call the session functions and reads no session table', (select count(*) from information_schema.role_table_grants where grantee in ('anon', 'authenticated', 'PUBLIC') and table_name in ('mobile_session', 'push_device')), 0::bigint);
