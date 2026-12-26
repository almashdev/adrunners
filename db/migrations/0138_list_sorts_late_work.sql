-- 0138: each person's sort of each list, and late and unpaid work on Overview (almash REQ-112). The first part is @almash/kit sql/list-sorts.sql.tmpl as it is.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The sort each person chose for each list (kit list, REQ-112; reference platform REQ-1336). Apply after platform.sql.tmpl.
-- No placeholders. p_person is the id of the signed-in person, which the server reads from the session, never from the browser.
create table app.list_sort (
  person text not null check (char_length(person) between 1 and 80),
  list   text not null check (list ~ '^[a-z0-9-]{2,60}$'),
  sort   text not null check (sort in ('newest', 'oldest', 'az', 'usual')),
  at     timestamptz not null default now(),
  primary key (person, list)
);
alter table app.list_sort enable row level security;
revoke all on app.list_sort from public, anon, authenticated, service_role;
grant select on app.list_sort to service_role;

create function app.list_sorts(p_person text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_object_agg(list, sort), '{}'::jsonb) from app.list_sort where person = p_person $$;

-- At most 300 lists a person: a new one past that takes the place of the oldest.
create function app.list_sort_save(p_person text, p_list text, p_sort text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.list_sort (person, list, sort) values (p_person, p_list, p_sort)
    on conflict (person, list) do update set sort = excluded.sort, at = now();
  delete from app.list_sort where person = p_person and list in
    (select list from app.list_sort where person = p_person order by at desc, list offset 300);
end $$;

revoke all on function app.list_sorts(text), app.list_sort_save(text, text, text) from public, anon, authenticated;
grant execute on function app.list_sorts(text), app.list_sort_save(text, text, text) to service_role;

-- ================================================================ late and unpaid work
-- A run is late when its day is over and somebody booked a slot, but it has not gone out.
create function app.run_is_late(r app.run) returns boolean language sql stable set search_path = app, pg_temp as $$
  select r.status in ('planned', 'printing') and r.run_date < app.today()
    and exists (select 1 from app.slot_booking b where b.run_id = r.id and b.status in ('booked', 'artwork_ok', 'printed')) $$;
-- What a booked slot still owes, with refunds taken off: the rule of "Slots still owing" on Reconciliation, now in one place. 0 when nothing.
create function app.slot_owed_cents(b app.slot_booking) returns bigint language sql stable set search_path = app, pg_temp as $$
  select case when b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and b.quote_cents > 0 then greatest(0, b.quote_cents + coalesce(b.tax_cents, 0)
    - coalesce((select sum(y.captured_cents - y.refunded_cents) from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual') and y.status = 'succeeded'), 0))::bigint else 0 end $$;
revoke all on function app.run_is_late(app.run), app.slot_owed_cents(app.slot_booking) from public, anon, authenticated, service_role;

-- the run list gets a Late view over every month, and each run says when it is late
select pg_temp.patch_fn('app.runs_plan(jsonb)'::regprocedure, $o$'print', app.run_print(r.id)) x$o$, $n$'print', app.run_print(r.id), 'late', app.run_is_late(r)) x$n$);
select pg_temp.patch_fn('app.runs_plan(jsonb)'::regprocedure, $o$      where r.run_date >= f.d and r.run_date < f.d + interval '6 months') q$o$,
  $n$      where case when p ->> 'show' = 'late' then app.run_is_late(r) else r.run_date >= f.d and r.run_date < f.d + interval '6 months' end) q$n$);

select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$      where b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and b.quote_cents > 0 and b.quote_cents + coalesce(b.tax_cents, 0) > coalesce(n.cents, 0))$o$, $n$      where app.slot_owed_cents(b) > 0)$n$);

-- Overview: how much is late or not paid, for the roles that open the page; each number is the length of the list it opens (LATE in src/features/staff/desk-view.ts)
select pg_temp.patch_fn('app.staff_desk(uuid,text)'::regprocedure, $o$  return jsonb_build_object('next', v_next,$o$, $n$  return jsonb_build_object('late', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'n', n, 'cents', cents) order by o), '[]') from (
      select 1 o, 'runs' key, count(*) n, null::bigint cents from app.run r where v_ops and app.run_is_late(r)
      union all select 2, 'routes', count(*), null from app.route r where v_ops and r.status in ('unassigned', 'offered', 'accepted', 'started', 'sent_back') and r.due_to < app.today()
      union all select 3, 'print', count(*), null from app.print_order o where v_ops and app.print_is_late(o)
      union all select 4, 'owing', count(*), sum(app.slot_owed_cents(b))::bigint from app.slot_booking b where v_fin and app.slot_owed_cents(b) > 0
      union all select 5, 'bills', count(*), sum(b.amount_cents + b.tax_cents)::bigint from app.supplier_bill b where v_fin and b.status = 'to_pay' and b.due_on < app.today()) q where n > 0),
    'next', v_next,$n$);

update app.schema_marker set version = 138, applied_at = now();
