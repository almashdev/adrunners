-- 0121 (almash REQ-116), from the kit's todo-admin.sql.tmpl (0.70.4): To dos about bug reports, crashes, self-healing and AI spend
-- were listed to every staff member, with links that answer "not found". They now belong to Admins, and an Admin's To do shows
-- only to Admins and to the person one of them gave it to.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.todo_admin_role() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  new.role := 'admin';
  return new;
end $$;
revoke all on function app.todo_admin_role() from public, anon, authenticated, service_role;
create trigger todo_admin_role before insert on app.todo for each row
  when (new.role is null and split_part(new.source, ':', 1) in ('bug', 'crash', 'heal', 'heal_breaker', 'ai_spend_alert', 'ai_spend_stop', 'social'))
  execute function app.todo_admin_role();
update app.todo set role = 'admin'
  where role is null and split_part(source, ':', 1) in ('bug', 'crash', 'heal', 'heal_breaker', 'ai_spend_alert', 'ai_spend_stop', 'social');

-- An Admin To do shows to Admins and to the person one of them gave it to. With no signed-in person it stays hidden.
create function app.todo_seen(p_role text, p_person uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select p_role is distinct from 'admin' or exists (select 1 from app.staff s
    where s.id = nullif(current_setting('app.staff_id', true), '')::uuid and s.active and (s.role = 'admin' or s.owner or s.id = p_person)) $$;
revoke all on function app.todo_seen(text, uuid) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.staff_todos()'::regprocedure, $o$from app.todo t where t.done_at is null or t.done_at > now() - interval '2 days'$o$,
  $n$from app.todo t where app.todo_seen(t.role, t.assignee_staff_id) and (t.done_at is null or t.done_at > now() - interval '2 days')$n$);
select pg_temp.patch_fn('app.staff_overview()'::regprocedure, $o$from app.todo where done_at is null)$o$, $n$from app.todo where app.todo_seen(role, assignee_staff_id) and done_at is null)$n$);
update app.schema_marker set version = 121, applied_at = now();
