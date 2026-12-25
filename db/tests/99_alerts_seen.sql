-- 0109: opening an alert or its page reads it, handling the To do or the thread reads it for everyone, one file sent twice is kept once.
select test.suite('alerts read by looking');
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-000001080001', 'al-one@example.test', 'Al One', 'sales'), ('00000000-0000-4000-8000-000001080002', 'al-two@example.test', 'Al Two', 'finance');
create function pg_temp.al(p_n int, p_url text, p_staff int default 1) returns void language sql as $$
  insert into app.alert (id, staff_id, code, tier, title, url) values (('00000000-0000-4000-8000-00000108a' || lpad(p_n::text, 3, '0'))::uuid, ('00000000-0000-4000-8000-00000108000' || p_staff)::uuid, 'lead_new', 'normal', 'T' || p_n, p_url) $$;
create function pg_temp.unread() returns text language sql as $$ select coalesce(string_agg(title, ',' order by title), '') from app.alert where staff_id::text like '00000000-0000-4000-8000-00000108000%' and read_at is null $$;
select pg_temp.al(1, '/staff/leads?lead=00000000-0000-4000-8000-000001080011'), pg_temp.al(2, '/staff/leads'), pg_temp.al(3, '/staff/bookings/00000000-0000-4000-8000-000001080012'),
  pg_temp.al(4, '/staff/bookings/00000000-0000-4000-8000-000001080012', 2), pg_temp.al(5, '/staff/runs'), pg_temp.al(6, '/staff/chat?c=00000000-0000-4000-8000-000001080013');
select test.eq('a list page does not read the alert about one record', app.alert_seen('00000000-0000-4000-8000-000001080001', null, '/staff/leads'), 1);
select test.eq('the record page reads it, tab or not', app.alert_seen('00000000-0000-4000-8000-000001080001', null, '/staff/leads?tab=x&lead=00000000-0000-4000-8000-000001080011'), 1);
select test.eq('the Alerts page reads nothing', app.alert_seen('00000000-0000-4000-8000-000001080001', null, '/staff/alerts'), 0);
select test.eq('another person''s alert is not mine to read', app.alert_seen('00000000-0000-4000-8000-000001080001', array['00000000-0000-4000-8000-00000108a004']::uuid[]), 0);
select test.eq('opening by id reads it', app.alert_seen('00000000-0000-4000-8000-000001080001', array['00000000-0000-4000-8000-00000108a006']::uuid[]), 1);
select test.eq('what is left', pg_temp.unread(), 'T3,T4,T5');
insert into app.todo (id, title, url, source, kind) values ('00000000-0000-4000-8000-000001080021', 'x', '/staff/bookings/00000000-0000-4000-8000-000001080012', 'staff', 'manual'), ('00000000-0000-4000-8000-000001080022', 'y', '/staff/runs', 'staff', 'manual');
update app.todo set done_at = now() where id in ('00000000-0000-4000-8000-000001080021', '00000000-0000-4000-8000-000001080022');
select test.eq('a finished To do reads its record''s alerts for everyone, a list page none', pg_temp.unread(), 'T5');
select pg_temp.al(7, '/staff/todos'), pg_temp.al(8, '/staff/todos');
select app.door('00000000-0000-4000-8000-000001080001', 'aal2', 'staff_do', 'alert_read', '{"ids": "00000000-0000-4000-8000-00000108a007"}');
select test.eq('Mark read by ids reads only those', pg_temp.unread(), 'T5,T8');
select app.door('00000000-0000-4000-8000-000001080001', 'aal2', 'staff_do', 'alert_read', '{}');
select test.eq('Mark all as read', pg_temp.unread(), '');
select pg_temp.al(9, '/staff/todos');
update app.alert set created_at = now() - interval '30 days' where title = 'T9';
insert into app.alert (staff_id, code, tier, title, url, read_at, created_at) select '00000000-0000-4000-8000-000001080001', 'lead_new', 'normal', 'old', '/staff/todos', now(), now() from generate_series(1, 120);
select test.eq('the list still carries an old unread alert', (select count(*)::int from jsonb_array_elements(app.staff_alerts('00000000-0000-4000-8000-000001080001')) x where x ->> 'title' = 'T9'), 1);
update app.staff set active = false where id::text like '00000000-0000-4000-8000-00000108000%';
select test.throws('a suspended person reads nothing', $$ select app.alert_seen('00000000-0000-4000-8000-000001080001', null, '/staff/todos') $$, 'access');
delete from app.todo where id in ('00000000-0000-4000-8000-000001080021', '00000000-0000-4000-8000-000001080022');
delete from app.alert where staff_id::text like '00000000-0000-4000-8000-00000108000%';
