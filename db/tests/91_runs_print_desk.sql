-- 0093 to 0096: leads hottest first, run planning, print orders and their bills, and the staff desk.
select test.suite('91 runs, print and desk');
select test.mk_staff('rp_adm', 'admin'), test.mk_staff('rp_ops', 'ops'), test.mk_staff('rp_fin', 'finance'), test.mk_staff('rp_sal', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
update app.setting set value = 'true' where key = 'ledger_on';
select app.api_ledger_sweep('{}');
create temp table base as select account_code as code, sum(debit_cents - credit_cents) as b from app.journal_line group by 1;
create function pg_temp.d2(p_code text) returns bigint language sql as $$ select coalesce((select sum(debit_cents - credit_cents) from app.journal_line where account_code = p_code), 0)::bigint - coalesce((select b from base where code = p_code), 0)::bigint $$;
create temp table ar as select id, name from app.area where slug = 'burlington';
create function pg_temp.day(n integer) returns date language sql as $$ select (now() at time zone 'America/Toronto')::date + n $$;
-- the 10th to 28th of a month far ahead, clear of the planner's own runs
create function pg_temp.far(p_months integer, p_day integer) returns date language sql as $$ select (date_trunc('month', pg_temp.day(0)) + make_interval(months => p_months, days => p_day - 1))::date $$;
delete from app.run r where r.area_id = (select id from ar) and r.run_date > pg_temp.far(6, 1) and not exists (select 1 from app.slot_booking b where b.run_id = r.id);

-- runs: add
select test.throws('Sales cannot add a run', format($$select pg_temp.d('rp_sal', 'ops_do', 'run_add', '{"area_id": "%s", "run_date": "%s"}')$$, (select id from ar), pg_temp.far(8, 12)), 'operations staff');
create temp table r1 as select (pg_temp.d('rp_ops', 'ops_do', 'run_add', jsonb_build_object('area_id', (select id from ar), 'run_date', pg_temp.far(8, 12), 'capacity', '3')) ->> 'id')::uuid id;
create temp table r2 as select (pg_temp.d('rp_ops', 'ops_do', 'run_add', jsonb_build_object('area_id', (select id from ar), 'run_date', pg_temp.far(9, 12), 'capacity', '1')) ->> 'id')::uuid id;
select test.throws('the same day twice is refused', format($$select pg_temp.d('rp_ops', 'ops_do', 'run_add', '{"area_id": "%s", "run_date": "%s", "anyway": "true"}')$$, (select id from ar), pg_temp.far(8, 12)), 'already has a run on that date');
select test.throws('a second run in a month needs the tick', format($$select pg_temp.d('rp_ops', 'ops_do', 'run_add', '{"area_id": "%s", "run_date": "%s"}')$$, (select id from ar), pg_temp.far(8, 20)), 'already has a run that month');
select test.throws('a past date is refused', format($$select pg_temp.d('rp_ops', 'ops_do', 'run_add', '{"area_id": "%s", "run_date": "%s"}')$$, (select id from ar), pg_temp.day(-1)), 'after today');

create function pg_temp.req(p_email text, p_industry text, p_run uuid, p_config jsonb default '{}') returns uuid language sql as $$
  select (app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Test Person', 'business_name', 'Shop ' || p_industry, 'email', p_email, 'phone', '+14165550199', 'area', 'burlington', 'industry', p_industry, 'run_id', p_run, 'quantity', '5000', 'config', p_config)) ->> 'booking_id')::uuid $$;
create temp table bk as select pg_temp.req('rp1@example.test', 'roofing', (select id from r1), '{"tab": "Bundle Both", "size": "4x9", "printQuantity": 6000}') a, pg_temp.req('rp2@example.test', 'hvac', (select id from r1), '{"tab": "Bundle Both", "size": "4x9"}') b, pg_temp.req('rp3@example.test', 'dental', (select id from r1), '{"tab": "Distribution"}') c, pg_temp.req('rp4@example.test', 'dental', (select id from r2)) other;

-- to print only with something booked, and never with an open proof by accident
select test.throws('an empty run cannot go to print', format($$select pg_temp.d('rp_ops', 'ops_do', 'run_move', '{"id": "%s", "to": "printing"}')$$, (select id from r1)), 'Nothing is booked');
select test.ok('and the page does not offer it', not (pg_temp.d('rp_ops', 'staff_read', 'run', jsonb_build_object('id', (select id from r1))) -> 'next') ? 'printing');
update app.slot_booking set status = 'booked' where id in ((select a from bk), (select b from bk), (select c from bk));
-- a customer who brings printed pieces is never asked for artwork (0104)
select test.eq('artwork To dos only where we print', (select count(*) from app.todo where kind = 'artwork_missing' and done_at is null and subject_id in ((select a from bk), (select b from bk), (select c from bk))), 2::bigint);
create temp table own_days as select value from app.setting where key = 'artwork_deadline_days';
update app.setting set value = '400' where key = 'artwork_deadline_days';
select app.job_booking_followups();
update app.setting set value = (select value from own_days) where key = 'artwork_deadline_days';
select test.ok('the artwork reminder goes to who we print for', (select artwork_reminded_at is not null from app.slot_booking where id = (select a from bk)));
select test.ok('and not to who brings the pieces', (select artwork_reminded_at is null from app.slot_booking where id = (select c from bk)));
select test.ok('Book the next run keeps delivery only', (app.request_again((select public_token from app.slot_booking where id = (select c from bk))) ->> 'own_prints')::boolean);
select test.ok('and printing', not (app.request_again((select public_token from app.slot_booking where id = (select a from bk))) ->> 'own_prints')::boolean);
select test.ok('their page knows it', (app.my_request((select public_token from app.slot_booking where id = (select c from bk))) ->> 'own_prints')::boolean);
do $$ declare v text; begin
  begin update app.slot_booking set status = 'artwork_ok' where id = (select c from bk) returning status into v; raise exception 'undo'; exception when raise_exception then null; end;
  perform test.eq('their pieces can be marked as here without a file', v, 'artwork_ok');
end $$;
select test.throws('a slot we print still needs its artwork', format($$update app.slot_booking set status = 'artwork_ok' where id = '%s'$$, (select a from bk)), 'Add the artwork before');
select test.ok('a booked run offers it', (pg_temp.d('rp_ops', 'staff_read', 'run', jsonb_build_object('id', (select id from r1))) -> 'next') ? 'printing');
select test.throws('open proofs are named', format($$select pg_temp.d('rp_ops', 'ops_do', 'run_move', '{"id": "%s", "to": "printing"}')$$, (select id from r1)), 'No approved proof yet for AR-');
select test.eq('a slot that brings its own prints needs no proof', cardinality(app.run_unready((select id from r1))), 2);
select test.ok('the booked industries are not open any more', not exists (select 1 from jsonb_array_elements(pg_temp.d('rp_ops', 'staff_read', 'run', jsonb_build_object('id', (select id from r1))) -> 'open_industries') x where x ->> 'id' in ('roofing', 'hvac', 'dental')));
select test.eq('the calendar shows the fill', (select (x ->> 'booked') || '/' || (x ->> 'capacity') || ', ' || (x ->> 'ready') || ' ready' from jsonb_array_elements(pg_temp.d('rp_sal', 'staff_read', 'runs_plan', jsonb_build_object('from', to_char(pg_temp.far(8, 1), 'YYYY-MM'))) -> 'runs') x where x ->> 'id' = (select id::text from r1)), '3/3, 1 ready');

-- a new date: every advertiser on the run is told once, and the planner leaves the month alone
select pg_temp.d('rp_ops', 'ops_do', 'run_date_set', jsonb_build_object('id', (select id from r1), 'run_date', pg_temp.far(8, 18), 'reason', 'The printer is closed that week'));
select test.eq('each advertiser gets one notice', (select count(*) from app.notice where code = 'advertiser_change_run_moved' and booking_id in (select unnest(array[a, b, c]) from bk)), 3::bigint);
select test.eq('with the new date', (select vars ->> 'new_run_date' from app.notice where code = 'advertiser_change_run_moved' and booking_id = (select a from bk)), pg_temp.far(8, 18)::text);
select test.throws('the same date again is refused', format($$select pg_temp.d('rp_ops', 'ops_do', 'run_date_set', '{"id": "%s", "run_date": "%s"}')$$, (select id from r1), pg_temp.far(8, 18)), 'on that date already');
select app.job_runs_plan(pg_temp.day(0));
create temp table planned as select r.id, r.run_date, r.plan_date from app.run r where r.area_id = (select id from ar) and r.status = 'planned' and r.plan_date is not null and r.run_date > pg_temp.day(5) and not exists (select 1 from app.slot_booking b where b.run_id = r.id) order by r.run_date limit 1;
select pg_temp.d('rp_ops', 'ops_do', 'run_date_set', jsonb_build_object('id', (select id from planned), 'run_date', (select run_date + 1 from planned), 'anyway', 'true'));
select app.job_runs_plan(pg_temp.day(0));
select test.eq('a moved run is not planned a second time', (select count(*) from app.run where area_id = (select id from ar) and plan_date = (select plan_date from planned)), 1::bigint);

-- skip: the advertisers move to another run they fit on, or nothing changes
select test.throws('a run with advertisers asks where they go', format($$select pg_temp.d('rp_ops', 'ops_do', 'run_skip', '{"id": "%s"}')$$, (select id from r1)), 'Pick the run they move to');
select test.throws('a full run cannot take them', format($$select pg_temp.d('rp_ops', 'ops_do', 'run_skip', '{"id": "%s", "to_run": "%s"}')$$, (select id from r1), (select id from r2)), 'has no room');
select test.eq('and nobody moved', (select count(*) from app.slot_booking where run_id = (select id from r1)), 3::bigint);
create temp table r3 as select (pg_temp.d('rp_ops', 'ops_do', 'run_add', jsonb_build_object('area_id', (select id from ar), 'run_date', pg_temp.far(10, 12))) ->> 'id')::uuid id;
select pg_temp.d('rp_ops', 'ops_do', 'run_skip', jsonb_build_object('id', (select id from r1), 'to_run', (select id from r3), 'reason', 'Storm season'));
select test.eq('all three moved', (select count(*) from app.slot_booking where run_id = (select id from r3)), 3::bigint);
select test.eq('the run is skipped', (select status from app.run where id = (select id from r1)), 'skipped');
select test.ok('the public site no longer offers it', not exists (select 1 from jsonb_array_elements(app.site_data() -> 'runs') x where x ->> 'id' = (select id::text from r1)));
select test.throws('a skipped run takes no request', $$select pg_temp.req('rp9@example.test', 'fitness', (select id from r1))$$, 'closed');
select test.throws('skipping goes through its own checks', format($$select pg_temp.d('rp_ops', 'ops_do', 'run_move', '{"id": "%s", "to": "skipped"}')$$, (select id from r3)), 'Skip a run from its page');

-- the printer
select test.throws('Sales cannot see printers', $$select pg_temp.d('rp_sal', 'staff_read', 'suppliers')$$, 'Operations, Finance');
select test.throws('a printer needs an email', $$select pg_temp.d('rp_ops', 'ops_do', 'supplier_save', '{"name": "Press One"}')$$, 'Enter an email');
create temp table su as select (pg_temp.d('rp_ops', 'ops_do', 'supplier_save', '{"name": "Press One", "contact_name": "Pat Press", "email": "press@example.test", "price_notes": "16pt from 9 cents", "terms_days": "15"}') ->> 'id')::uuid id;
select test.throws('an empty run has nothing to order', format($$select pg_temp.d('rp_ops', 'ops_do', 'print_order_new', '{"run_id": "%s", "supplier_id": "%s"}')$$, (select id from r2), (select id from su)), 'Nothing is booked');
create temp table po as select (pg_temp.d('rp_ops', 'ops_do', 'print_order_new', jsonb_build_object('run_id', (select id from r3), 'supplier_id', (select id from su))) ->> 'id')::uuid id;
select test.throws('one order per run', format($$select pg_temp.d('rp_ops', 'ops_do', 'print_order_new', '{"run_id": "%s", "supplier_id": "%s"}')$$, (select id from r3), (select id from su)), 'has a print order already');
select test.eq('no proof is approved, so no line yet', (select count(*) from app.print_order_line where order_id = (select id from po)), 0::bigint);
create function pg_temp.act(p_who text, p_what text, p jsonb default '{}') returns jsonb language sql as $$ select pg_temp.d(p_who, 'ops_do', 'print_order_act', jsonb_build_object('id', (select id from po), 'what', p_what) || p) $$;
select test.throws('the delivery address is needed', $$select pg_temp.act('rp_ops', 'send')$$, 'delivery address');
select test.throws('prints are due by the run date', format($$select pg_temp.d('rp_ops', 'ops_do', 'print_order_save', '{"id": "%s", "due_on": "%s"}')$$, (select id from po), pg_temp.far(10, 13)), 'on or before the run');
select pg_temp.d('rp_ops', 'ops_do', 'print_order_save', jsonb_build_object('id', (select id from po), 'due_on', pg_temp.far(10, 9), 'paper', '16pt matte', 'deliver_to', '1 Depot Road, Burlington', 'note', 'Ring the bell'));
select test.throws('nothing approved, nothing to print', $$select pg_temp.act('rp_ops', 'send')$$, 'No proof is approved yet');
insert into app.artwork_file (booking_id, storage_key, content_type, bytes, sha256, created_at) select x.b, 'artwork/2026/12/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000, repeat('a', 64), now() - interval '2 hours' from (select a b from bk union all select a from bk) x;
update app.slot_booking set artwork_status = 'received', proof_status = 'approved', proof_sent_at = now() - interval '1 hour' where id = (select a from bk);
create temp table seen as select id from app.artwork_file where booking_id = (select a from bk) order by created_at desc limit 1;
insert into app.artwork_file (booking_id, storage_key, content_type, bytes, sha256) values ((select a from bk), 'artwork/2026/12/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000, repeat('b', 64));
update app.slot_booking set status = 'artwork_ok' where id = (select a from bk);
select test.throws('one proof still open is named', $$select pg_temp.act('rp_ops', 'send')$$, 'No approved proof yet for AR-');
select test.throws('Finance cannot send an order', $$select pg_temp.act('rp_fin', 'send', '{"anyway": "true"}')$$, 'operations staff');
create temp table m1 as select pg_temp.act('rp_ops', 'send', '{"anyway": "true"}') -> 'mail' -> 0 m;
select test.eq('the printer is emailed', (select (m ->> 'code') || ' ' || (m ->> 'to') from m1), 'printer_job_sent press@example.test');
select test.eq('the run went to print', (select status from app.run where id = (select id from r3)), 'printing');
select test.eq('the printed quantity comes from the booking', (select quantity from app.print_order_line where booking_id = (select a from bk)), 6000);
select test.ok('the file is the one the advertiser approved, not a later one', (select f.sha256 = repeat('a', 64) from app.print_order_line l join app.artwork_file f on f.id = l.file_id where l.booking_id = (select a from bk)));
create function pg_temp.tok() returns text language sql as $$ select m -> 'vars' ->> 'token' from m1 $$;
select test.ok('only a hash of the link is kept', not exists (select 1 from app.print_order o where o::text like '%' || pg_temp.tok() || '%'));

-- the printer's page: no price, no contact of an advertiser
select test.eq('a wrong link shows nothing', app.print_job_view(repeat('0', 64)), null::jsonb);
select test.eq('it lists the job', app.print_job_view(pg_temp.tok()) -> 'lines' -> 0 ->> 'label', 'Shop roofing');
select test.ok('without prices or contacts', app.print_job_view(pg_temp.tok())::text !~* '(example\.test|5550199|Test Person|estimate|quote|AR-[0-9])');
select test.ok('its file opens with this link', app.print_job_file(pg_temp.tok(), (select file_id from app.print_order_line where order_id = (select id from po))) is not null);
select test.eq('another file does not', app.print_job_file(pg_temp.tok(), (select id from app.artwork_file where sha256 = repeat('b', 64) limit 1)), null::jsonb);
create function pg_temp.pr(p jsonb) returns jsonb language sql as $$ select app.print_job_act(pg_temp.tok(), p) $$;
select test.throws('a price is needed', format($$select pg_temp.pr('{"what": "accept", "ready_on": "%s"}')$$, pg_temp.far(10, 8)), 'Enter your price');
select test.throws('printing waits for the agreed cost', $$select pg_temp.pr('{"what": "printed"}')$$, 'agree the cost first');
select pg_temp.pr(jsonb_build_object('what', 'accept', 'cost_cents', '90000', 'ready_on', pg_temp.far(10, 8)));
select test.ok('staff get an alert and a To-do', exists (select 1 from app.alert where code = 'print_job' and staff_id = test.id('staff:rp_ops')) and exists (select 1 from app.todo where kind = 'print_cost' and done_at is null));
select test.ok('it is on the desk of Operations', exists (select 1 from jsonb_array_elements(pg_temp.d('rp_ops', 'staff_read', 'desk') -> 'next') x where x ->> 'kind' = 'print_cost'));
select test.eq('asking for another price needs the printer to answer again', pg_temp.act('rp_ops', 'ask', '{"note": "Can you do 800?"}') -> 'mail' -> 0 -> 'vars' ->> 'what', 'changes');
select pg_temp.pr(jsonb_build_object('what', 'accept', 'cost_cents', '80000', 'ready_on', pg_temp.far(10, 8)));
select test.throws('a cost that changed under your eyes is refused', $$select pg_temp.act('rp_ops', 'agree', '{"cost_cents": "90000"}')$$, 'changed the cost');
select pg_temp.act('rp_ops', 'agree', '{"cost_cents": "80000"}');
select test.eq('the bill is the cost plus 13 percent', (select amount_cents || '+' || tax_cents from app.supplier_bill where order_id = (select id from po)), '80000+10400');
select test.ok('an Admin To-do asks to pay it', exists (select 1 from app.todo where kind = 'supplier_bill' and role = 'admin' and done_at is null and title like 'Pay $904.00 to Press One for PO-%'));
select test.throws('the price is fixed once agreed', format($$select pg_temp.pr('{"what": "accept", "cost_cents": "95000", "ready_on": "%s"}')$$, pg_temp.far(10, 8)), 'accepted already');
select app.api_ledger_sweep('{}');
select test.eq('the books: printing cost', pg_temp.d2('5100'), 80000::bigint);
select test.eq('the books: tax to claim back', pg_temp.d2('1300'), 10400::bigint);
select test.eq('the books: owed to the printer', pg_temp.d2('2010'), -90400::bigint);

-- late: one alert, and a new date starts again
update app.print_order set due_on = pg_temp.day(-2), ready_on = pg_temp.day(-1) where id = (select id from po);
select test.eq('a late order is found', app.job_print_late(), 1);
select test.eq('once', app.job_print_late(), 0);
select pg_temp.pr(jsonb_build_object('what', 'date', 'ready_on', pg_temp.day(3)));
select test.eq('a new date is not late', app.job_print_late(), 0);
select pg_temp.pr('{"what": "printed"}');
select test.throws('shipping needs a tracking number or a photo', $$select pg_temp.pr('{"what": "shipped"}')$$, 'tracking number or a photo');
select pg_temp.pr('{"what": "shipped", "tracking": "1Z 999"}');
select pg_temp.act('rp_ops', 'receive');
select test.eq('received prints mark the slot printed', (select status from app.slot_booking where id = (select a from bk)), 'printed');
select test.eq('the files close with the job', app.print_job_file(pg_temp.tok(), (select file_id from app.print_order_line where order_id = (select id from po))), null::jsonb);

-- the bill: only an Admin records it as paid
select test.throws('Operations cannot record a payment', format($$select pg_temp.d('rp_ops', 'admin_do', 'supplier_bill_paid', '{"id": "%s", "method": "bank"}')$$, (select id from app.supplier_bill where order_id = (select id from po))), 'administrators');
select test.throws('nor can Finance', format($$select pg_temp.d('rp_fin', 'admin_do', 'supplier_bill_paid', '{"id": "%s", "method": "bank"}')$$, (select id from app.supplier_bill where order_id = (select id from po))), 'administrators');
select test.eq('Finance sees it', (pg_temp.d('rp_fin', 'staff_read', 'supplier_bills') ->> 'to_pay_cents')::bigint, 90400::bigint);
select pg_temp.d('rp_adm', 'admin_do', 'supplier_bill_paid', jsonb_build_object('id', (select id from app.supplier_bill where order_id = (select id from po)), 'method', 'bank', 'reference', 'TR-1'));
select test.ok('the To-do closes', not exists (select 1 from app.todo where kind = 'supplier_bill' and done_at is null));
select app.api_ledger_sweep('{}');
select test.eq('nothing is owed any more', pg_temp.d2('2010'), 0::bigint);

-- cancel: the unpaid bill is void and comes off the books
create temp table r4 as select (pg_temp.d('rp_ops', 'ops_do', 'run_add', jsonb_build_object('area_id', (select id from ar), 'run_date', pg_temp.far(11, 12))) ->> 'id')::uuid id;
create temp table b4 as select pg_temp.req('rp5@example.test', 'fitness', (select id from r4), '{"tab": "Printing"}') id;
update app.slot_booking set status = 'booked', artwork_status = 'received', proof_status = 'approved' where id = (select id from b4);
insert into app.artwork_file (booking_id, storage_key, content_type, bytes, sha256) values ((select id from b4), 'artwork/2026/12/' || gen_random_uuid() || '.png', 'image/png', 1000, repeat('c', 64));
truncate po; insert into po select (pg_temp.d('rp_ops', 'ops_do', 'print_order_new', jsonb_build_object('run_id', (select id from r4), 'supplier_id', (select id from su))) ->> 'id')::uuid;
update app.print_order set deliver_to = '1 Depot Road' where id = (select id from po);
truncate m1; insert into m1 select pg_temp.act('rp_ops', 'send') -> 'mail' -> 0;
select pg_temp.pr(jsonb_build_object('what', 'accept', 'cost_cents', '10000', 'ready_on', pg_temp.day(4)));
select pg_temp.act('rp_ops', 'agree');
select app.api_ledger_sweep('{}');
select test.throws('the printer hears why', $$select pg_temp.act('rp_ops', 'cancel')$$, 'Say why');
select pg_temp.act('rp_ops', 'cancel', '{"note": "The run moved"}');
select app.api_ledger_sweep('{}');
select test.eq('a cancelled order owes nothing', pg_temp.d2('2010'), 0::bigint);
select test.eq('the bill is void', (select status from app.supplier_bill where order_id = (select id from po)), 'void');
select test.ok('a new order can be made for the run', (pg_temp.d('rp_ops', 'ops_do', 'print_order_new', jsonb_build_object('run_id', (select id from r4), 'supplier_id', (select id from su))) ->> 'ok')::boolean);

select test.eq('and it starts with the address of the last order', (select deliver_to from app.print_order where run_id = (select id from r4) and status = 'draft'), '1 Depot Road');

-- leads hottest first
select app.capture('{"kind": "contact", "name": "Cool Lead", "email": "cool@example.test", "message": "Hello"}');
update app.lead set created_at = now() - interval '20 days' where email = 'cool@example.test';
select app.capture('{"kind": "estimate", "name": "Warm Lead", "email": "warm@example.test", "phone": "+14165550188", "quantity": "8000"}');
update app.lead set created_at = now() - interval '21 days' where email = 'warm@example.test';
create temp table hot as select x, row_number() over () n from jsonb_array_elements(pg_temp.d('rp_adm', 'staff_read', 'leads')) x;
select test.ok('the hotter lead is first even when older', (select n from hot where x ->> 'email' = 'warm@example.test') < (select n from hot where x ->> 'email' = 'cool@example.test'));
select test.ok('with the reason', (select x -> 'why' ? 'Worked out a price' from hot where x ->> 'email' = 'warm@example.test'));
select test.ok('the whole list is in order of heat', not exists (select 1 from (select (x ->> 'heat')::int h, lag((x ->> 'heat')::int) over (order by n) p from hot) q where h > p));

-- search, desk, counts
select test.eq('search finds a booking number', (select x ->> 'url' from jsonb_array_elements(pg_temp.d('rp_sal', 'staff_read', 'jump', jsonb_build_object('q', (select number from app.slot_booking where id = (select a from bk))))) x limit 1), '/staff/bookings/' || (select a from bk));
select test.ok('and a business', jsonb_array_length(pg_temp.d('rp_sal', 'staff_read', 'jump', '{"q": "shop roof"}')) >= 1);
select test.eq('a percent sign is not a wildcard', jsonb_array_length(pg_temp.d('rp_sal', 'staff_read', 'jump', '{"q": "%%"}')), 0);
select test.ok(r || ' has a desk with runs and numbers', (d -> 'next') is not null and jsonb_array_length(d -> 'numbers') >= 2 and jsonb_array_length(d -> 'runs') >= 1)
  from (select r, pg_temp.d('rp_' || r, 'staff_read', 'desk') d from unnest(array['adm', 'ops', 'fin', 'sal']) r) q;
select test.ok('a request to answer is on the Sales desk', exists (select 1 from jsonb_array_elements(pg_temp.d('rp_sal', 'staff_read', 'desk') -> 'next') x where x ->> 'kind' = 'request'));
select test.ok('and not on the Finance desk', not exists (select 1 from jsonb_array_elements(pg_temp.d('rp_fin', 'staff_read', 'desk') -> 'next') x where x ->> 'kind' in ('request', 'lead', 'print_cost')));
select test.ok('money is not on the Sales desk', not exists (select 1 from jsonb_array_elements(pg_temp.d('rp_sal', 'staff_read', 'desk') -> 'numbers') x where x ->> 'unit' = 'cents'));
select test.ok('the menu counts requests', (pg_temp.d('rp_sal', 'staff_read', 'nav_counts') ->> '/staff/bookings')::int >= 1);
select test.ok('Sales gets no count of bills or print', not pg_temp.d('rp_sal', 'staff_read', 'nav_counts') ?| array['/staff/bills', '/staff/print', '/staff/disputes']);
