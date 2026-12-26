-- 0154 A new print order starts with the delivery address of the last one (REQ-135).
-- Fault: with no usual address in Settings, Operations typed the same address on every order.
-- The usual address in Settings still comes first. Test: db/tests/91_runs_print_desk.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.print_order_new(jsonb, uuid)', $$nullif((select value #>> '{}' from app.setting where key = 'print_deliver_to'), '')$$,
  $$coalesce(nullif((select value #>> '{}' from app.setting where key = 'print_deliver_to'), ''), (select o.deliver_to from app.print_order o where o.deliver_to is not null order by o.created_at desc, o.number desc limit 1))$$);

update app.schema_marker set version = 154, applied_at = now();
