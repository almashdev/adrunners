-- 0121: a To do only an Admin can act on shows to Admins and to the person it is given to
select test.suite('99_todo_admin');
insert into app.staff (id, email, name, role, owner) values
  ('00000000-0000-0000-0000-00000000fa01', 'admin.todo@example.test', 'Ada Todo', 'admin', false),
  ('00000000-0000-0000-0000-00000000fa02', 'sales.todo@example.test', 'Sal Todo', 'sales', false),
  ('00000000-0000-0000-0000-00000000fa03', 'ops.todo@example.test', 'Olu Todo', 'ops', false);
insert into app.todo (title, kind, source, assignee_staff_id) values
  ('Bug 121', 'manual', 'bug:121', '00000000-0000-0000-0000-00000000fa03'), ('Everyone 121', 'manual', 'staff', null);
select test.eq('a bug report gets the role admin, a plain To do keeps none', (select string_agg(title || ' ' || coalesce(role, 'none'), ', ' order by title) from app.todo where title like '% 121'), 'Bug 121 admin, Everyone 121 none');
create function pg_temp.sees(p_staff text) returns text language sql as $$
  select string_agg(x ->> 'title', ', ' order by x ->> 'title') from jsonb_array_elements(app.door(('00000000-0000-0000-0000-00000000' || p_staff)::uuid, 'aal2', 'staff_read', 'todos', '{}')) x where x ->> 'title' like '% 121' $$;
select test.eq('an Admin sees both', pg_temp.sees('fa01'), 'Bug 121, Everyone 121');
select test.eq('Sales sees only the plain one', pg_temp.sees('fa02'), 'Everyone 121');
select test.eq('the person it is given to sees it', pg_temp.sees('fa03'), 'Bug 121, Everyone 121');
delete from app.todo where title like '% 121';
