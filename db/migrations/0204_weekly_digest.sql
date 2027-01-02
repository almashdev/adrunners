-- 0204 the week of each role in one email, Monday morning (REQ-150): what came in, what was done and what is still open.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_people_round.sql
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


create function app.digest_week(p_role text, p_now timestamptz default now()) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with w as (select (date_trunc('week', p_now at time zone 'America/Toronto') - interval '7 days') at time zone 'America/Toronto' as a, date_trunc('week', p_now at time zone 'America/Toronto') at time zone 'America/Toronto' as b,
      date_trunc('week', p_now at time zone 'America/Toronto')::date as monday),
  c (o, label, n, v, roles) as (
    select 1, 'New leads', count(*), null::text, array['admin', 'sales'] from app.lead x, w where x.created_at >= w.a and x.created_at < w.b and x.status not in ('spam', 'merged')
    union all select 2, 'Slot requests', count(*), null, array['admin', 'sales', 'ops'] from app.slot_booking x, w where x.created_at >= w.a and x.created_at < w.b
    union all select 3, 'Quotes sent', count(*), null, array['admin', 'sales'] from app.slot_booking x, w where x.quote_sent_at >= w.a and x.quote_sent_at < w.b
    union all select 4, 'Slots booked', count(distinct h.entity_id), null, array['admin', 'sales', 'ops', 'finance'] from app.status_history h, w where h.entity = 'slot_booking' and h.to_status = 'booked' and h.at >= w.a and h.at < w.b
    union all select 5, 'Money received', count(*), to_char(coalesce(sum(y.captured_cents), 0) / 100.0, 'FM$999,999,990.00'), array['admin', 'finance'] from app.payment y, w where y.kind in ('charge', 'manual') and y.method <> 'gift_card' and y.status = 'succeeded' and y.created_at >= w.a and y.created_at < w.b
    union all select 6, 'Refunded', count(*), to_char(coalesce(sum(y.amount_cents), 0) / 100.0, 'FM$999,999,990.00'), array['admin', 'finance'] from app.payment y, w where y.kind = 'refund' and y.method <> 'gift_card' and y.status = 'succeeded' and y.created_at >= w.a and y.created_at < w.b
    union all select 7, 'Runs done', count(distinct h.entity_id), null, array['admin', 'ops'] from app.status_history h, w where h.entity = 'run' and h.to_status = 'done' and h.at >= w.a and h.at < w.b
    union all select 8, 'Doors delivered', coalesce(sum(x.doors), 0), to_char(coalesce(sum(x.doors), 0), 'FM999,999,990'), array['admin', 'ops'] from app.distributor_drop x, w where x.status in ('confirmed', 'paid') and x.drop_on >= w.monday - 7 and x.drop_on < w.monday
    union all select 9, 'Still open: requests with no quote', count(*), null, array['admin', 'sales'] from app.slot_booking x where x.status = 'requested'
    union all select 10, 'Still open: quotes waiting for payment', count(*), null, array['admin', 'sales', 'finance'] from app.slot_booking x where x.status = 'quoted' and x.paid_at is null
    union all select 11, 'Runs this week', count(*), null, array['admin', 'ops'] from app.run x, w where x.status not in ('done', 'skipped') and x.run_date >= w.monday and x.run_date < w.monday + 7
    union all select 12, 'Still open: To dos of your role', count(*), null, array['admin', 'sales', 'ops', 'finance'] from app.todo x where x.done_at is null and (x.role = p_role or p_role = 'admin'))
  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'count', coalesce(v, n::text), 'url', '/staff') order by o), '[]') from c where p_role = any (roles) and n > 0 $$;
revoke all on function app.digest_week(text, timestamptz) from public, anon, authenticated;
-- the same people and the same switch (digests_on) as the morning email
select pg_temp.patch_fn('app.digest_due(text)'::regprocedure, $o$case when p_kind = 'eod' then app.day_summary() else$o$, $n$case when p_kind = 'eod' then app.day_summary() when p_kind = 'weekly' then app.digest_week(case when s.owner then 'admin' else s.role end) else$n$);
select pg_temp.patch_fn('app.digest_due(text)'::regprocedure, $o$(p_kind = 'morning' or s.owner$o$, $n$(p_kind in ('morning', 'weekly') or s.owner$n$);
update app.setting set label = 'Each staff member gets a morning email of what waits for their role and a summary of the week on Monday, and Admins an end-of-day summary' where key = 'digests_on';
insert into app.email_life (code, hours) values ('staff_digest_weekly', 24);
insert into app.admin_email_rule (template, mode, label) values ('staff_digest_weekly', 'now', 'The summary of the week');

update app.schema_marker set version = 204, applied_at = now();
