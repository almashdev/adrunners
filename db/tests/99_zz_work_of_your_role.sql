-- 0164: a person sees and counts only the work their role can do, and Finance can use the two forms it is shown.
select test.suite('99_zz_work_of_your_role');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000164a1', 'own.ada@example.test', 'Ada Own', 'admin', false, true), ('00000000-0000-4000-8000-0000000164a2', 'own.sal@example.test', 'Sal Own', 'sales', false, true),
  ('00000000-0000-4000-8000-0000000164a3', 'own.olu@example.test', 'Olu Own', 'ops', false, true), ('00000000-0000-4000-8000-0000000164a4', 'own.fin@example.test', 'Fin Own', 'finance', false, true);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(('00000000-0000-4000-8000-0000000164' || p_who)::uuid, 'aal2', p_call, p_name, p) $$;
create function pg_temp.sees(p_who text) returns text language sql as $$ select string_agg(left(x ->> 'title', 1), '' order by x ->> 'title') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'todos')) x where x ->> 'title' like '% 163' $$;
create function pg_temp.n(p_who text, p_url text) returns integer language sql as $$ select coalesce((pg_temp.d(p_who, 'staff_read', 'nav_counts') ->> p_url)::integer, 0) $$;
insert into app.todo (title, kind, source, role, assignee_staff_id, snoozed_until) values
  ('Admin 163', 'staff', 'staff', 'admin', null, null), ('Finance 163', 'manual', 'staff', 'finance', null, null), ('Given 163', 'manual', 'staff', 'finance', '00000000-0000-4000-8000-0000000164a3', null),
  ('Later 163', 'manual', 'staff', null, null, now() + interval '2 days'), ('Ops 163', 'manual', 'staff', 'ops', null, null), ('Plain 163', 'manual', 'staff', null, null, null), ('Sales 163', 'manual', 'staff', 'sales', null, null);
select test.eq('an Admin sees every To do that is due', pg_temp.sees('a1'), 'AFGOPS');
select test.eq('Sales sees its own and the plain one', pg_temp.sees('a2'), 'PS');
select test.eq('Operations also sees the one given to them', pg_temp.sees('a3'), 'GOP');
select test.eq('Finance sees its own', pg_temp.sees('a4'), 'FGP');
select test.eq('the list, the menu and the Overview give one number for ' || w, array[pg_temp.n(w, '/staff/todos'), (pg_temp.d(w, 'staff_read', 'overview') ->> 'todos_open')::integer],
  array_fill((select count(*)::integer from jsonb_array_elements(pg_temp.d(w, 'staff_read', 'todos')) x where x ->> 'done_at' is null), array[2])) from unnest(array['a1', 'a2', 'a3', 'a4']) w;
select test.lives('everybody closes what they see', $$select pg_temp.d('a3', 'staff_do', 'todo_close', jsonb_build_object('id', (select id from app.todo where title = 'Given 163')))$$);

insert into app.lead (name, email, status, kind) values ('Lee Role', 'lee.role@example.test', 'new', 'contact');
insert into app.incident (kind, body, status) values ('other', 'A gate was left open.', 'open');
select test.ok('new leads count for Sales, open incidents for Operations', pg_temp.n('a2', '/staff/leads') > 0 and pg_temp.n('a3', '/staff/incidents') > 0);
select test.eq('and not for a role that cannot act on them', array[pg_temp.n('a4', '/staff/leads'), pg_temp.n('a2', '/staff/incidents'), pg_temp.n('a4', '/staff/incidents'), pg_temp.n('a4', '/staff/chat'), pg_temp.n('a4', '/staff/phone'), pg_temp.n('a4', '/staff/bookings'), pg_temp.n('a4', '/staff/approvals')], array[0, 0, 0, 0, 0, 0, 0]);

select test.lives('Finance adds a To do', $$select pg_temp.d('a4', 'staff_do', 'todo_add', '{"title": "Call the bank 163"}')$$);
select test.lives('Finance writes a note on a booking', $$select pg_temp.d('a4', 'staff_do', 'booking_note', jsonb_build_object('id', (select id from app.slot_booking limit 1), 'note', 'The cheque is in the mail.'))$$);
select test.throws('Finance still does not change a status', $$select pg_temp.d('a4', 'staff_do', 'booking_move', '{"id": "00000000-0000-4000-8000-000000000000", "to": "booked"}')$$, '%Finance staff can read here%');
select test.throws('a role nobody has is found by the tests', $$insert into app.todo (title, role) values ('Nobody 163', 'operations')$$, '%No role is called operations%');

-- late email: one that was tried moves its time each try, and still counts; marketing rests at night
delete from app.notification_outbox;
create function pg_temp.late(p_at timestamptz, p_key text default 'outbox_backlog') returns integer language sql as $$ select coalesce((select (evidence ->> 'count')::integer from app.heal_signals(p_at) where key = p_key), 0) $$;
insert into app.notification_outbox (to_address, subject, html, body_text, category, attempts, created_at, send_after)
  select 'late' || i || '@example.test', 'Late', 'x', 'x', 'transactional', 3, now() - interval '90 minutes', now() + interval '10 minutes' from generate_series(1, 5) i;
select test.eq('five emails tried for over an hour are late', pg_temp.late(now(), 'outbox_retrying'), 5);
select test.eq('and a restart of the website is not tried for them', pg_temp.late(now()), 0);
update app.notification_outbox set attempts = 0;
select test.eq('five that are planned for later are not', pg_temp.late(now()) + pg_temp.late(now(), 'outbox_retrying'), 0);
update app.notification_outbox set category = 'marketing', unsubscribe_url = 'https://example.test/u', created_at = '2026-12-01 20:00-05', send_after = '2026-12-01 21:00-05';
select test.eq('marketing that rests at night is not late', pg_temp.late('2026-12-02 03:00-05'), 0);
select test.eq('and is in the morning', pg_temp.late('2026-12-02 10:00-05'), 5);
delete from app.notification_outbox; delete from app.todo where title like '% 163'; delete from app.lead where email = 'lee.role@example.test'; delete from app.incident where body = 'A gate was left open.';
