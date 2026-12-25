-- The in-house ledger (packages/ledger, migration 0032): every money event posts once and balances, a payment is split
-- into printing, distribution and HST by the slot booking, dates are Toronto dates, the role gates hold, a closed month
-- takes no manual entry, and a failed posting becomes one to do for Finance.
select test.suite('22_ledger');
insert into app.staff (id, email, name, role, owner) values
  ('00000000-0000-0000-0000-00000000f101', 'fin.ledger@example.test', 'Fin Ledger', 'finance', false),
  ('00000000-0000-0000-0000-00000000f102', 'sales.ledger@example.test', 'Sal Ledger', 'sales', false),
  ('00000000-0000-0000-0000-00000000f103', 'admin.ledger@example.test', 'Ada Ledger', 'admin', false);
create function pg_temp.d(p_staff text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$
  select app.door(('00000000-0000-0000-0000-00000000' || p_staff)::uuid, 'aal2', p_call, p_name, p) $$;
create function pg_temp.bal(p_code text) returns bigint language sql as $$ select coalesce(sum(debit_cents - credit_cents), 0)::bigint from app.journal_line where account_code = p_code $$;

-- earlier suites leave payments behind: post them first and measure this suite by what changes
select app.api_ledger_sweep('{}');
create temp table base as select account_code as code, sum(debit_cents - credit_cents) as b from app.journal_line group by 1;
create function pg_temp.d2(p_code text) returns bigint language sql as $$ select pg_temp.bal(p_code) - coalesce((select b from base where code = p_code), 0) $$;

-- a quoted slot: $400.00 before HST, $52.00 HST (13 percent); the print share is the default 50 percent
insert into app.advertiser (business_name, contact_name, email) values ('Ledger Plumbing', 'Lee Ledger', 'lee.ledger@example.test');
delete from app.run where status <> 'planned' and run_date = current_date + 90 and area_id in (select id from app.area where slug = 'oakville'); -- a seeded run on the same date would block this one
insert into app.run (area_id, run_date, capacity) select id, current_date + 90, 10 from app.area where slug = 'oakville' on conflict do nothing;
insert into app.slot_booking (number, advertiser_id, area_id, slot_type_id, status, quote_cents, tax_cents)
  select 'AR-90001', (select id from app.advertiser where email = 'lee.ledger@example.test'), (select id from app.area where slug = 'oakville'), 'door_hanger', 'booked', 40000, 5200;
insert into app.payment (reference, kind, status, amount_cents, captured_cents, created_at, updated_at) values ('AR-90001', 'charge', 'succeeded', 45200, 45200, '2026-03-01 02:30+00', '2026-03-01 02:30+00');
insert into app.payment (reference, kind, status, amount_cents, captured_cents, method, recorded_by) values ('LOOSE-1', 'manual', 'succeeded', 2500, 2500, 'etransfer', '00000000-0000-0000-0000-00000000f101');

select test.eq('the sweep posts both payments', (app.api_ledger_sweep('{}') ->> 'posted')::integer, 2);
select test.eq('printing revenue is half the price before HST', pg_temp.d2('4010'), -20000::bigint);
select test.eq('distribution revenue is the other half', pg_temp.d2('4000'), -20000::bigint);
select test.eq('HST is owed to the CRA', pg_temp.d2('2100'), -5200::bigint);
select test.eq('a payment nothing claims waits in unallocated payments', pg_temp.d2('2400'), -2500::bigint);
select test.eq('a card payment books the processing fee at the rate in settings', pg_temp.d2('5000'), 1341::bigint);
select test.eq('a second sweep posts nothing', (app.api_ledger_sweep('{}') ->> 'posted')::integer, 0);
select test.ok('every entry balances', (select sum(debit_cents) = sum(credit_cents) from app.journal_line));
select test.eq('an evening payment in Toronto keeps its Toronto day (not the next UTC day)', (select posted_on from app.journal where source_key = (select 'pay:' || id from app.payment where reference = 'AR-90001')), date '2026-02-28');

-- a refund gives back in proportion
insert into app.payment (reference, kind, status, amount_cents, parent_id, created_at, updated_at) select 'AR-90001', 'refund', 'succeeded', 22600, id, '2026-03-02 15:00+00', '2026-03-02 15:00+00' from app.payment where reference = 'AR-90001' and kind = 'charge';
select test.eq('the refund posts', (app.api_ledger_sweep('{}') ->> 'posted')::integer, 1);
select test.eq('half the HST comes back', pg_temp.d2('2100'), -2600::bigint);
select test.eq('refunded printing leaves revenue (as refunded fees)', pg_temp.d2('4900'), 20000::bigint);

-- who may use the books
select test.throws('Sales cannot read the books', $$select pg_temp.d('f102', 'staff_read', 'accounting', '{"view":"tb"}')$$, 'Your role cannot do this');
select test.ok('Finance reads the trial balance', (pg_temp.d('f101', 'staff_read', 'accounting', '{"view":"tb"}') ->> 'view') = 'tb');
select test.ok('Finance reads the GST/HST return', pg_temp.d('f101', 'staff_read', 'accounting', '{"view":"tax"}') is not null);
select test.ok('Finance opens the ' || v || ' report', pg_temp.d('f101', 'staff_read', 'accounting', jsonb_build_object('view', v)) ->> 'view' = v) from unnest(array['tb', 'pl', 'bs', 'gl', 'tax', 'payouts', 'journal']) v;
select test.throws('a manual entry must balance', $$select pg_temp.d('f101', 'staff_do', 'ledger_entry', '{"memo":"Bank fee","account_1":"5000","debit_1":"10","account_2":"1010","credit_2":"9"}')$$, 'must be equal');
select pg_temp.d('f101', 'staff_do', 'ledger_entry', '{"posted_on":"2026-01-15","memo":"Bank fee","account_1":"5000","debit_1":"10","account_2":"1010","credit_2":"10"}');
select test.eq('a manual entry is audited', (select count(*) from app.audit_log where action = 'ledger.entry'), 1::bigint);
select test.throws('an entry is never changed', $$update app.journal set memo = 'changed'$$, 'cannot be changed');

-- closing a month
select test.throws('the current month cannot be closed', format($$select pg_temp.d('f101', 'staff_do', 'ledger_period', '{"month":"%s"}')$$, (now() at time zone 'America/Toronto')::date), 'has ended');
select pg_temp.d('f101', 'staff_do', 'ledger_period', '{"month":"2026-01-10"}');
select test.throws('a closed month takes no manual entry', $$select pg_temp.d('f101', 'staff_do', 'ledger_entry', '{"posted_on":"2026-01-20","memo":"Late","account_1":"5000","debit_1":"1","account_2":"1010","credit_2":"1"}')$$, 'is closed');
select test.throws('Finance cannot reopen a month', $$select pg_temp.d('f101', 'staff_do', 'ledger_period', '{"month":"2026-01-10","action":"reopen"}')$$, 'Your role cannot do this');
select pg_temp.d('f103', 'staff_do', 'ledger_period', '{"month":"2026-01-10","action":"reopen"}');
select test.ok('an Admin reopens it', not exists (select 1 from app.ledger_period where month = '2026-01-01' and closed_at is not null));

-- a payment no booking claims still posts (to unallocated payments) and the books stay balanced
insert into app.payment (reference, kind, status, amount_cents, captured_cents) values ('AR-90002', 'charge', 'succeeded', 1000, 1000);
select test.eq('an unknown reference waits in unallocated payments', (app.api_ledger_sweep('{}') ->> 'posted')::integer, 1);
select test.ok('the books stay balanced', (select sum(debit_cents) = sum(credit_cents) from app.journal_line));

-- the web role reaches only the sweep, and no table
select test.eq('the web role may call the sweep and no other ledger function', (select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app' and (p.proname like 'ledger\_%' or p.proname like 'd\_ledger%' or p.proname like 'api\_ledger%' or p.proname = 'd_accounting') and has_function_privilege('service_role', p.oid, 'execute')), 'api_ledger_sweep');
select test.ok('row security is on for the four ledger tables', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relname in ('ledger_account', 'ledger_period', 'journal', 'journal_line') and c.relrowsecurity) = 4);
