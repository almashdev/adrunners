-- 0212 Money in, cost and margin, per run and per month (almash REQ-150). See docs/changes/0212_finance_overview.md. Everything is read from the books
-- (0032), where each amount stands once; a line is tied to its run through the slot, the print bill, the drop or the referral fee it is about.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_finance_overview.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- every income and cost line of the books once: its month, its run when it has one, and its part (in, print, drops, referral, other). Income and costs are plus.
create function app._finance_lines(p_from date) returns table (month date, run_id uuid, part text, cents bigint)
language sql stable set search_path = app, pg_temp as $$
  with l as (
    select j.id, j.source_key, j.ref, date_trunc('month', j.posted_on)::date as month, a.type, x.account_code, x.debit_cents - x.credit_cents as cents
      from app.journal j join app.journal_line x on x.journal_id = j.id join app.ledger_account a on a.code = x.account_code
     where a.type in ('revenue', 'expense') and j.posted_on >= p_from
  ), fee as (
    -- a referral payout is one entry: it is shared out over the slots its fees are about
    select l.id, b.run_id, e.amount_cents from l join app.referral_earning e on l.source_key = 'refpay:' || e.payout_id join app.slot_booking b on b.id = e.booking_id where l.account_code = '5120'
  )
  select l.month, case when l.type = 'revenue' then (select b.run_id from app.slot_booking b where b.number = l.ref)
      when l.account_code = '5100' then (select o.run_id from app.supplier_bill s join app.print_order o on o.id = s.order_id where s.id = case when l.source_key ~ '^pbill(_void)?:' then split_part(l.source_key, ':', 2)::uuid end)
      when l.account_code = '5110' then (select d.run_id from app.distributor_drop d where d.id = case when l.source_key ~ '^drop(_void)?:' then split_part(l.source_key, ':', 2)::uuid end) end,
    case when l.type = 'revenue' then 'in' when l.account_code = '5100' then 'print' when l.account_code = '5110' then 'drops' when l.account_code = '5120' then 'referral' else 'other' end,
    case when l.type = 'revenue' then -l.cents else l.cents end
    from l where not exists (select 1 from fee where fee.id = l.id)
  union all select l.month, f.run_id, 'referral', f.amount_cents from fee f join l on l.id = f.id and l.account_code = '5120'
  union all select l.month, null, 'referral', l.cents - (select sum(f.amount_cents)::bigint from fee f where f.id = l.id) from l where l.account_code = '5120' and l.cents <> (select sum(f.amount_cents) from fee f where f.id = l.id) $$;

create function app.finance_overview() returns jsonb language sql stable set search_path = app, pg_temp as $$
  with x as materialized (select * from app._finance_lines((date_trunc('month', app.today()) - interval '11 months')::date)),
  m as (select month, coalesce(sum(cents) filter (where part = 'in'), 0) as i, coalesce(sum(cents) filter (where part = 'print'), 0) as p, coalesce(sum(cents) filter (where part = 'drops'), 0) as d,
      coalesce(sum(cents) filter (where part = 'referral'), 0) as r, coalesce(sum(cents) filter (where part = 'other'), 0) as o from x group by month),
  -- a run is whole: its amounts of every month, also older ones
  y as materialized (select * from app._finance_lines('2000-01-01')),
  n as (select run_id, coalesce(sum(cents) filter (where part = 'in'), 0) as i, sum(cents) filter (where part = 'print') as p, sum(cents) filter (where part = 'drops') as d, coalesce(sum(cents) filter (where part = 'referral'), 0) as r from y where run_id is not null group by run_id)
  select jsonb_build_object('on', app.setting_bool('ledger_on'),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'in_cents', i, 'print_cents', p, 'drops_cents', d, 'referral_cents', r, 'margin_cents', i - p - d - r, 'other_cents', o, 'left_cents', i - p - d - r - o) order by month desc), '[]') from m),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'run_date', q.run_date, 'area', q.area, 'in_cents', q.i, 'print_cents', q.p, 'drops_cents', q.d, 'referral_cents', q.r, 'margin_cents', q.i - coalesce(q.p, 0) - coalesce(q.d, 0) - q.r) order by q.run_date desc, q.area), '[]')
      from (select r.id, r.run_date, a.name as area, n.i, n.p, n.d, n.r from n join app.run r on r.id = n.run_id join app.area a on a.id = r.area_id order by r.run_date desc limit 60) q),
    'no_run_cents', (select coalesce(sum(case when part = 'in' then cents else -cents end), 0) from x where run_id is null and part <> 'other')) $$;
revoke all on function app._finance_lines(date), app.finance_overview() from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'admin_do:distributor_payout_paid'$o$, $n$    when 'staff_read:finance_overview' then
      if v_role not in ('admin', 'finance') and not v_owner or app._agent_is(p_staff) then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      return app.finance_overview();
    when 'admin_do:distributor_payout_paid'$n$);

update app.schema_marker set version = 212, applied_at = now();
