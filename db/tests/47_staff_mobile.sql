-- Staff sign-in in the native app (migration 0065): a one-time code is used once, within 60 seconds, with the right PKCE
-- challenge; a token stops at sign-out, after 12 hours, when the staff row is switched off or the hub session is revoked;
-- sign-ins and refusals are in the audit log; the web roles reach nothing.
select test.suite('47_staff_mobile');
insert into app.staff (id, email, name, role) values ('00000000-0000-0000-0000-0000000047a1', 'sam.staff@example.test', 'Sam Staff', 'sales'),
  ('00000000-0000-0000-0000-0000000047a2', 'off.staff@example.test', 'Off Staff', 'ops');
update app.staff set active = false where id = '00000000-0000-0000-0000-0000000047a2';

select test.ok('a code is made for an active person with two steps', app.staff_sso_code_create(repeat('1', 64), repeat('C', 43), '00000000-0000-0000-0000-0000000047a1', 'sid-47-a', 'sales', '{sales}', 'aal2', 1700000000, 1));
select test.ok('no code without the second step', not app.staff_sso_code_create(repeat('2', 64), repeat('C', 43), '00000000-0000-0000-0000-0000000047a1', 'sid-47-a', 'sales', '{}', 'aal1', 1, 1));
select test.ok('no code for a person whose access is off', not app.staff_sso_code_create(repeat('3', 64), repeat('C', 43), '00000000-0000-0000-0000-0000000047a2', 'sid-47-b', 'ops', '{}', 'aal2', 1, 1));
select test.throws('a code is stored only as its SHA-256', $$select app.staff_sso_code_create('plain', repeat('C', 43), '00000000-0000-0000-0000-0000000047a1', 's', 'sales', '{}', 'aal2', 1, 1)$$, null);

select test.ok('a wrong verifier gets no token', app.staff_mobile_exchange(repeat('1', 64), repeat('D', 43), repeat('a', 64), 'ios', 'Sam phone') is null);
select test.ok('the code is spent by the wrong try', app.staff_mobile_exchange(repeat('1', 64), repeat('C', 43), repeat('a', 64), 'ios', 'Sam phone') is null);
select test.ok('the refusal is in the audit log', exists (select 1 from app.audit_log where action = 'staff_app_sign_in_refused' and actor = '00000000-0000-0000-0000-0000000047a1'));

select app.staff_sso_code_create(repeat('4', 64), repeat('C', 43), '00000000-0000-0000-0000-0000000047a1', 'sid-47-a', 'sales', '{sales}', 'aal2', 1700000000, 1);
update app.staff_sso_code set expires_at = now() - interval '1 second' where code_sha256 = repeat('4', 64);
select test.ok('a code older than 60 seconds gets no token', app.staff_mobile_exchange(repeat('4', 64), repeat('C', 43), repeat('a', 64), 'ios', 'Sam phone') is null);

select app.staff_sso_code_create(repeat('5', 64), repeat('C', 43), '00000000-0000-0000-0000-0000000047a1', 'sid-47-a', 'sales', '{sales}', 'aal2', 1700000000, 1);
select test.eq('the right code and verifier give a token', app.staff_mobile_exchange(repeat('5', 64), repeat('C', 43), repeat('a', 64), 'ios', 'Sam phone') ->> 'role', 'sales');
select test.ok('a code works once', app.staff_mobile_exchange(repeat('5', 64), repeat('C', 43), repeat('b', 64), 'ios', 'Sam phone') is null);
select test.ok('the sign-in is in the audit log', exists (select 1 from app.audit_log where action = 'staff_app_sign_in' and actor = '00000000-0000-0000-0000-0000000047a1'));
select test.eq('the token opens the staff row', app.staff_mobile_auth(repeat('a', 64)) ->> 'staff_id', '00000000-0000-0000-0000-0000000047a1');
select test.eq('the token keeps the assurance level', app.staff_mobile_auth(repeat('a', 64)) ->> 'aal', 'aal2');
select test.ok('an unknown token opens nothing', app.staff_mobile_auth(repeat('e', 64)) is null);

select app.staff_mobile_checked(repeat('a', 64), 'sales', '{sales}', 1700000500, 2);
select test.eq('a hub check moves the token on', (app.staff_mobile_auth(repeat('a', 64)) ->> 'mv')::bigint, 2::bigint);

update app.staff set active = false where id = '00000000-0000-0000-0000-0000000047a1';
select test.ok('switching the person off ends the token at once', app.staff_mobile_auth(repeat('a', 64)) is null);
update app.staff set active = true where id = '00000000-0000-0000-0000-0000000047a1';
select test.ok('switching back on opens it again', app.staff_mobile_auth(repeat('a', 64)) is not null);

select app.session_revoke('sid-47-a', 'hub check');
select test.ok('a revoked hub session ends the token', app.staff_mobile_auth(repeat('a', 64)) is null);
select test.ok('a revoked hub session gets no new code', not app.staff_sso_code_create(repeat('6', 64), repeat('C', 43), '00000000-0000-0000-0000-0000000047a1', 'sid-47-a', 'sales', '{}', 'aal2', 1, 1));

select app.staff_sso_code_create(repeat('7', 64), repeat('C', 43), '00000000-0000-0000-0000-0000000047a1', 'sid-47-c', 'sales', '{sales}', 'aal2', 1700000000, 1);
select app.staff_mobile_exchange(repeat('7', 64), repeat('C', 43), repeat('c', 64), 'android', 'Sam tablet');
select test.ok('a second phone signs in', app.staff_mobile_auth(repeat('c', 64)) is not null);
update app.staff_mobile_session set expires_at = now() - interval '1 second' where token_sha256 = repeat('c', 64);
select test.ok('a token past 12 hours opens nothing', app.staff_mobile_auth(repeat('c', 64)) is null);

select app.staff_sso_code_create(repeat('8', 64), repeat('C', 43), '00000000-0000-0000-0000-0000000047a1', 'sid-47-d', 'sales', '{sales}', 'aal2', 1700000000, 1);
select app.staff_mobile_exchange(repeat('8', 64), repeat('C', 43), repeat('d', 64), 'ios', 'Sam phone');
select app.staff_mobile_end(repeat('d', 64), 'signed out');
select test.ok('sign-out ends the token', app.staff_mobile_auth(repeat('d', 64)) is null);
select test.ok('the sign-out is in the audit log', exists (select 1 from app.audit_log where action = 'staff_app_sign_out' and actor = '00000000-0000-0000-0000-0000000047a1'));
select test.eq('a new token lives 12 hours', (select extract(epoch from expires_at - created_at)::integer from app.staff_mobile_session where token_sha256 = repeat('d', 64)), 43200);

select test.eq('no browser role has a grant on the staff token tables', (select count(*) from information_schema.role_table_grants where grantee in ('anon', 'authenticated', 'PUBLIC') and table_name in ('staff_sso_code', 'staff_mobile_session')), 0::bigint);
select test.eq('no policy opens the staff token tables', (select count(*) from pg_policies where schemaname = 'app' and tablename in ('staff_sso_code', 'staff_mobile_session')), 0::bigint);
select test.ok('the web role has no table grant on the staff token tables', not has_table_privilege('service_role', 'app.staff_mobile_session', 'select') and not has_table_privilege('service_role', 'app.staff_sso_code', 'select'));
