-- 0119 (REQ-120): two faults on Accounting. "Payouts owed" failed for everyone: it read a.name from app.advertiser, which has no
-- such column. The general ledger showed the account's name in the Party column, because "name" there fell through to the account.
-- Both now ask one function who a party is.
create function app.ledger_party(p_id uuid) returns table (name text, email text) language sql stable security definer set search_path = app, pg_temp as $$
  select d.name, d.email from app.distributor d where d.id = p_id
  union all select s.name, s.email from app.supplier s where s.id = p_id
  union all select t.name, t.email from app.staff t where t.id = p_id
  union all select a.business_name, a.email from app.advertiser a where a.id = p_id
  limit 1 $$;
revoke all on function app.ledger_party(uuid) from public, anon, authenticated, service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.ledger_report(jsonb)'::regprocedure, '(select name from app.advertiser where id = l.party_id)', '(select w.name from app.ledger_party(l.party_id) w)');
select pg_temp.patch_fn('app.ledger_report(jsonb)'::regprocedure,
  'coalesce((select d.name from app.distributor d where d.id = o.party_id), a.name, ''Closed account''), ''email'', a.email', 'coalesce(w.name, ''Closed account''), ''email'', w.email');
select pg_temp.patch_fn('app.ledger_report(jsonb)'::regprocedure, 'left join app.advertiser a on a.id = o.party_id)', 'left join lateral app.ledger_party(o.party_id) w on true)');
update app.schema_marker set version = 119, applied_at = now();
