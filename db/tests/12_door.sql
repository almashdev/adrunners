-- The door: who may do what is decided in the database.
select test.suite('12_door');
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-0000000000b1', 'admin@example.test', 'Ada Admin', 'admin', false),
  ('00000000-0000-0000-0000-0000000000b2', 'ops@example.test', 'Omar Ops', 'ops', false);
create function pg_temp.d(p_staff text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$
  select app.door(('00000000-0000-0000-0000-0000000000' || p_staff)::uuid, 'aal2', p_call, p_name, p) $$;
select test.eq('whoami answers the role', pg_temp.d('a1', 'staff_read', 'whoami') ->> 'role', 'sales');
select test.throws('no second step, no access', $$select app.door('00000000-0000-0000-0000-0000000000a1', 'aal1', 'staff_read', 'whoami', '{}')$$, 'second step');
select test.throws('an unknown person has no access', $$select pg_temp.d('ff', 'staff_read', 'whoami')$$, 'do not have access');
select test.throws('an unknown name is refused', $$select pg_temp.d('a1', 'staff_read', 'drop_everything')$$, 'not available');
select test.throws('Sales cannot read settings', $$select pg_temp.d('a1', 'admin_read', 'settings')$$, 'administrators');
select test.throws('Sales cannot move a run', $$select pg_temp.d('a1', 'ops_do', 'run_move', '{}')$$, 'operations staff');
select test.throws('Finance reads only', $$select pg_temp.d('a2', 'staff_do', 'todo_add', '{"title":"x"}')$$, 'Finance staff can read');
select test.ok('Finance can read bookings', jsonb_typeof(pg_temp.d('a2', 'staff_read', 'bookings')) = 'array');
select test.ok('Admin reads settings', pg_temp.d('b1', 'admin_read', 'settings') ? 'settings');
select pg_temp.d('b1', 'admin_do', 'setting_set', '{"key":"run_capacity","value":10}');
select test.eq('Admin changes a setting', app.setting_int('run_capacity', 0), 10);
select test.throws('a setting keeps its type', $$select pg_temp.d('b1', 'admin_do', 'setting_set', '{"key":"run_capacity","value":"ten"}')$$, 'not the right kind');
select test.throws('an unknown setting is refused', $$select pg_temp.d('b1', 'admin_do', 'setting_set', '{"key":"nope","value":1}')$$, 'does not exist');
select test.ok('writes are in the audit log', (select count(*) from app.audit_log where action = 'admin_do' and subject = 'setting_set') >= 1);
select test.ok('the audit log holds keys, not values', (select bool_and(not (detail ? 'value')) from app.audit_log));
select pg_temp.d('a1', 'staff_do', 'todo_add', '{"title":"Call the printer"}');
select test.eq('Sales adds a To-do', (select count(*) from app.todo where title = 'Call the printer'), 1::bigint);
select test.throws('a To-do needs words', $$select pg_temp.d('a1', 'staff_do', 'todo_add', '{"title":" "}')$$, 'what needs doing');
select test.throws('a booking move obeys the flow', format($$select pg_temp.d('a1', 'staff_do', 'booking_move', '{"id":"%s","to":"delivered"}')$$, (select id from app.slot_booking limit 1)), 'cannot go from');
select pg_temp.d('b1', 'admin_do', 'staff_active', '{"id":"00000000-0000-0000-0000-0000000000a1","active":"false"}');
select test.throws('a suspended person loses access at once', $$select pg_temp.d('a1', 'staff_read', 'whoami')$$, 'do not have access');
select test.ok('and the session counts as revoked', app.session_revoked('any', '00000000-0000-0000-0000-0000000000a1'));
select test.throws('nobody switches their own access off', $$select pg_temp.d('b1', 'admin_do', 'staff_active', '{"id":"00000000-0000-0000-0000-0000000000b1","active":"false"}')$$, 'your own access');
select test.throws('staff_upsert refuses an unknown role', $$select app.staff_upsert(gen_random_uuid(), 'x@example.test', 'X', 'wizard', false)$$, 'not known');
select test.ok('a suspended person stays suspended after a new sign-in', not app.staff_upsert('00000000-0000-0000-0000-0000000000a1', 'sales@example.test', 'Sam Sales', 'sales', false));
select test.ok('an sso token id is accepted once', app.sso_jti_remember('j1', now() + interval '5 minutes') and not app.sso_jti_remember('j1', now() + interval '5 minutes'));
select test.ok('the rate limit lets 2 of 2 through, then stops', app.rate_check('k', 2, '1 hour') and app.rate_check('k', 2, '1 hour') and not app.rate_check('k', 2, '1 hour'));
