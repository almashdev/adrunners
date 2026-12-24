-- AdRunners 0098: who may close a To do and who may take the contact list out (security check, December 2026).
--
-- Written for AdRunners. The role check of every staff action found three gaps:
--   1. any role could mark any To do done, also the ones that ask Finance or an Admin to send money;
--   2. the export of every advertiser's name, email and phone was open to every role (leads were already Sales and Admin);
--   3. Finance could not close the "what is new" panel, because the action was not on its list.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$not in ('todo_close', 'alert_read',$o$, $n$not in ('todo_close', 'release_seen_mark', 'alert_read',$n$);
-- a To do that names a role is closed by that role or an administrator; one with no role by anyone
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$      update app.todo set done_at = now() where id = (p ->> 'id')::uuid and done_at is null;$o$,
$n$      if exists (select 1 from app.todo t where t.id = (p ->> 'id')::uuid and t.done_at is null and t.role is not null and t.role <> v_role and t.assignee_staff_id is distinct from p_staff) and v_role <> 'admin' and not v_owner then
        raise exception 'This To do is for another role. They or an administrator close it.' using errcode = '42501';
      end if;
      update app.todo set done_at = now() where id = (p ->> 'id')::uuid and done_at is null;$n$);
select pg_temp.patch_fn('app.export_rows(text)'::regprocedure, $o$  elsif p_kind = 'advertisers' then$o$, $n$  elsif p_kind = 'advertisers' then
    if v_role not in ('admin', 'sales') then raise exception 'Advertisers are exported by Sales and Admin.' using errcode = '42501'; end if;$n$);
update app.schema_marker set version = 98, applied_at = now();
