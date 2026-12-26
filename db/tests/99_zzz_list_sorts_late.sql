-- 0138 (almash REQ-112): each person's sort of a list, and late and unpaid work on Overview: every number is the length of the list it opens.
select test.suite('99 list sorts and late work');
select test.mk_staff('ls_adm', 'admin'), test.mk_staff('ls_ops', 'ops'), test.mk_staff('ls_sal', 'sales'), test.mk_staff('ls_fin', 'finance');
create function pg_temp.d(p_who text, p_name text, p jsonb default '{}', p_call text default 'staff_read') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
select app.list_sort_save(test.id('staff:ls_sal')::text, 'visitors', 'az'), app.list_sort_save(test.id('staff:ls_sal')::text, 'visitors', 'oldest');
select test.eq('one sort for each list, the last one', app.list_sorts(test.id('staff:ls_sal')::text), '{"visitors": "oldest"}'::jsonb);
select test.eq('and it is only this person''s', app.list_sorts(test.id('staff:ls_ops')::text), '{}'::jsonb);
select test.throws('a sort that does not exist is refused', $$select app.list_sort_save('x', 'visitors', 'best')$$, 'list_sort_sort_check');
select test.throws('so is a list with another kind of name', $$select app.list_sort_save('x', 'Leads; drop', 'az')$$, 'list_sort_list_check');
do $$ begin for i in 1..305 loop perform app.list_sort_save('many', 'list-' || i, 'az'); end loop; end $$;
select test.eq('at most 300 lists a person', (select count(*) from jsonb_object_keys(app.list_sorts('many'))), 300::bigint);
delete from app.list_sort where person = 'many';

-- the number on Overview, 0 when it is not sent; and the length of the list behind it
create function pg_temp.n(p_who text, p_key text) returns integer language sql as $$ select coalesce((select (x ->> 'n')::integer from jsonb_array_elements(pg_temp.d(p_who, 'desk') -> 'late') x where x ->> 'key' = p_key), 0) $$;
create function pg_temp.len(p_who text, p_key text) returns integer language sql as $$ select case p_key
  when 'runs' then jsonb_array_length(pg_temp.d(p_who, 'runs_plan', '{"show": "late"}') -> 'runs')
  when 'routes' then (select count(*)::integer from jsonb_array_elements(pg_temp.d(p_who, 'routes', '{}', 'ops_read') -> 'routes') x where (x ->> 'late')::boolean)
  when 'print' then (select count(*)::integer from jsonb_array_elements(pg_temp.d(p_who, 'print_orders')) x where (x ->> 'late')::boolean)
  when 'owing' then jsonb_array_length(pg_temp.d(p_who, 'reconciliation') -> 'owing')
  when 'bills' then (select count(*)::integer from jsonb_array_elements(pg_temp.d(p_who, 'supplier_bills') -> 'rows') x where (x ->> 'overdue')::boolean) end $$;
create temp table before as select k, pg_temp.n('ls_adm', k) as n from unnest(array['runs', 'routes', 'print', 'owing', 'bills']) k;

insert into app.area (id, slug, name, headline, intro, meta_title, meta_description) values (test.id('area:ls'), 'ls-town', 'Ls Town', 'h', 'i', 't', 'd');
insert into app.run (id, area_id, run_date, capacity, status) select test.id('run:ls' || k), test.id('area:ls'), app.today() + n, 4, s from (values ('late', -40, 'planned'), ('printing', -2, 'printing'), ('empty', -3, 'planned'), ('out', -4, 'out'), ('today', 0, 'planned')) v(k, n, s);
insert into app.advertiser (business_name, contact_name, email) values ('Ls Shop', 'Robin Shop', 'ls.shop@example.test');
create temp table b as with x as (insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, industry_id, status, quantity, quote_cents, tax_cents)
  select (select id from app.advertiser where email = 'ls.shop@example.test'), test.id('area:ls'), test.id('run:ls' || k), (select id from app.slot_type order by id limit 1), 'other', s, 1000, 10000, 1300
  from (values ('late', 'booked'), ('printing', 'printed'), ('empty', 'cancelled'), ('out', 'printed'), ('today', 'quoted')) v(k, s) returning id, number, run_id) select * from x;
insert into app.payment (reference, kind, status, amount_cents, captured_cents) select number, 'charge', 'succeeded', 11300, 11300 from b where run_id = test.id('run:lsout');
insert into app.payment (reference, kind, status, amount_cents, captured_cents) select number, 'charge', 'succeeded', 5000, 5000 from b where run_id = test.id('run:lslate');
insert into app.route (run_id, name, hood, doors_planned, due_from, due_to, status) select test.id('run:lslate'), 'Ls ' || s || n, 'Hood', 100, app.today() - 9, app.today() + n, s from (values (-1, 'unassigned'), (0, 'unassigned'), (-2, 'cancelled')) v(n, s);
insert into app.supplier (id, name, email) values (test.id('supplier:ls'), 'Ls Press', 'ls.press@example.test');
insert into app.print_order (id, run_id, supplier_id, status, due_on) select test.id('po:ls' || k), test.id('run:ls' || r), test.id('supplier:ls'), s, app.today() + n from (values ('a', 'late', 'sent', -1), ('b', 'printing', 'sent', 0), ('c', 'out', 'received', -9)) v(k, r, s, n);
insert into app.supplier_bill (order_id, supplier_id, billed_on, amount_cents, tax_cents, due_on, status, paid_on, method) select test.id('po:ls' || k), test.id('supplier:ls'), app.today() - 40, 1000, 130, app.today() + n, s, case s when 'paid' then app.today() end, case s when 'paid' then 'etransfer' end from (values ('a', -1, 'to_pay'), ('b', 0, 'to_pay'), ('c', -9, 'paid')) v(k, n, s);

select test.eq('a run that did not go out on its day is late, when somebody booked a slot', (select string_agg(x ->> 'run_date', ',' order by x ->> 'run_date') from jsonb_array_elements(pg_temp.d('ls_ops', 'runs_plan', '{"show": "late"}') -> 'runs') x where x ->> 'area' = 'Ls Town'), (app.today() - 40) || ',' || (app.today() - 2));
select test.ok('the calendar still shows its six months', not exists (select 1 from jsonb_array_elements(pg_temp.d('ls_ops', 'runs_plan') -> 'runs') x where (x ->> 'run_date')::date < date_trunc('month', app.today())::date));
select test.eq('Overview has the late and unpaid work added: ' || k, pg_temp.n('ls_adm', k) - n, case k when 'runs' then 2 when 'owing' then 2 else 1 end) from before;
select test.eq('each number is the length of its list: ' || w || ', ' || k, pg_temp.n(w, k), pg_temp.len(w, k)) from (values ('ls_adm', 'runs'), ('ls_adm', 'routes'), ('ls_adm', 'print'), ('ls_adm', 'owing'), ('ls_adm', 'bills'), ('ls_ops', 'runs'), ('ls_ops', 'routes'), ('ls_ops', 'print'), ('ls_fin', 'owing'), ('ls_fin', 'bills')) v(w, k);
select test.eq('the money beside it is what the list adds up to', (select (x ->> 'cents')::bigint from jsonb_array_elements(pg_temp.d('ls_fin', 'desk') -> 'late') x where x ->> 'key' = 'owing'), (select sum((x ->> 'owed_cents')::bigint)::bigint from jsonb_array_elements(pg_temp.d('ls_fin', 'reconciliation') -> 'owing') x));
select test.eq('a part payment comes off', (select x ->> 'owed_cents' from jsonb_array_elements(pg_temp.d('ls_fin', 'reconciliation') -> 'owing') x where x ->> 'id' = (select id::text from b where run_id = test.id('run:lslate'))), '6300');
select test.eq('Operations see no money', (select count(*) from jsonb_array_elements(pg_temp.d('ls_ops', 'desk') -> 'late') x where x ->> 'key' in ('owing', 'bills')), 0::bigint);
select test.eq('Finance see no runs', (select count(*) from jsonb_array_elements(pg_temp.d('ls_fin', 'desk') -> 'late') x where x ->> 'key' in ('runs', 'routes', 'print')), 0::bigint);
select test.eq('Sales open none of these pages', pg_temp.d('ls_sal', 'desk') -> 'late', '[]'::jsonb);
