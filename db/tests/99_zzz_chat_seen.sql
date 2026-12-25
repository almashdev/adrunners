-- 0118: two people of the team; one opens a waiting chat, both menus drop, and it still waits for an answer.
select test.suite('chat opened by one');
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-000001180001', 'cs-one@example.test', 'Cs One', 'sales'), ('00000000-0000-4000-8000-000001180002', 'cs-two@example.test', 'Cs Two', 'sales');
create function pg_temp.menu(p_n int) returns text language sql as $$
  select concat_ws(' ', coalesce(c ->> '/staff/chat', '0'), coalesce(c ->> '/staff/alerts', '0')) from app.door(('00000000-0000-4000-8000-00000118000' || p_n)::uuid, 'aal2', 'staff_read', 'nav_counts', '{}') c $$;
select split_part(pg_temp.menu(1), ' ', 1)::int as c0 \gset
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000011800e1", "page": "/"}') ->> 'token' as tok \gset
select app.chat_visitor_message(:'tok', 'May I speak with a person?');
select app.chat_handoff(:'tok', 'asked for a person');
select id as cid from app.chat_conversation where token = :'tok' \gset
select test.eq('it waits: in both menus, with an alert each', pg_temp.menu(1) || ', ' || pg_temp.menu(2), format('%s 1, %1$s 1', :c0 + 1));
select app.chat_thread('00000000-0000-4000-8000-000001180001', jsonb_build_object('id', :'cid'));
select test.eq('one opens it: both menus drop', pg_temp.menu(1) || ', ' || pg_temp.menu(2), format('%s 0, %1$s 0', :c0));
select test.ok('it still waits for an answer', exists (select 1 from jsonb_array_elements(app.unanswered_list() -> 'rows') r where r ->> 'id' = :'cid'));
select app.chat_visitor_message(:'tok', 'Hello?');
select test.eq('the visitor writes again: it counts again', split_part(pg_temp.menu(2), ' ', 1)::int, :c0 + 1);
delete from app.alert where staff_id::text like '00000000-0000-4000-8000-00000118000%';
update app.staff set active = false where id::text like '00000000-0000-4000-8000-00000118000%';
