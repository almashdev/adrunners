-- 0212 Money in, cost and margin: what the books say, each amount once, per run and per month.
select test.suite('finance overview');
update app.setting set value = 'true' where key = 'ledger_on'; -- a test before this one turns the books off
select test.mk_staff('fo_fin', 'finance'), test.mk_staff('fo_ops', 'ops');
create function pg_temp.v() returns jsonb language sql as $$ select app.door(test.id('staff:fo_fin'), 'aal2', 'staff_read', 'finance_overview', '{}') $$;
select test.throws('Operations cannot read it', $$select app.door(test.id('staff:fo_ops'), 'aal2', 'staff_read', 'finance_overview', '{}')$$, 'Finance and administrators');
insert into app.run (id, area_id, run_date, capacity) select test.id('fo:run'), id, app.today() - 3, 20 from app.area order by sort limit 1;
insert into app.advertiser (id, email, contact_name) values (test.id('fo:adv'), 'fo@example.test', 'Fay Over');
insert into app.slot_booking (id, number, public_token, advertiser_id, slot_type_id, status, quantity, run_id) values (test.id('fo:b'), 'AR-79921', md5('fo') || md5('b'), test.id('fo:adv'), 'door_hanger', 'delivered', 2500, test.id('fo:run'));
insert into app.distributor (id, name, email, rate_per_1000_cents) values (test.id('fo:d'), 'Dana Over', 'dana@example.test', 7000);
insert into app.distributor_drop (id, distributor_id, run_id, drop_on, doors, rate_per_1000_cents, proof, status, confirmed_at) values (test.id('fo:drop'), test.id('fo:d'), test.id('fo:run'), app.today() - 3, 1000, 7000, 'Photos', 'confirmed', now());
insert into app.supplier (id, name, email) values (test.id('fo:s'), 'Sample Printer', 'print@example.test');
insert into app.print_order (id, run_id, supplier_id, due_on, status, cost_cents, agreed_at) values (test.id('fo:o'), test.id('fo:run'), test.id('fo:s'), app.today() - 5, 'received', 12000, now());
insert into app.supplier_bill (id, order_id, supplier_id, billed_on, amount_cents, tax_cents, due_on) values (test.id('fo:bill'), test.id('fo:o'), test.id('fo:s'), app.today() - 5, 12000, 1560, app.today());
insert into app.referral_partner (id, kind, business_name, email, code, status) values (test.id('fo:p'), 'print_shop', 'Over Print', 'over@example.test', 'FOPRINT', 'active');
insert into app.referral_payout (id, partner_id, amount_cents, status, paid_on, method) values (test.id('fo:rp'), test.id('fo:p'), 2500, 'paid', app.today(), 'etransfer');
insert into app.referral_earning (booking_id, partner_id, rate_kind, flat_cents, rate_bp, base_cents, amount_cents, status, payout_id, paid_at) values (test.id('fo:b'), test.id('fo:p'), 'flat', 2500, 0, 50000, 2500, 'paid', test.id('fo:rp'), now());
select app.ledger_post('test:fo:in', 'payment', app.today() - 4, 'AR-79921', 'Payment for AR-79921', '[{"a":"1010","cents":56500},{"a":"4000","cents":-40000},{"a":"4010","cents":-10000},{"a":"2100","cents":-6500}]');
select app.ledger_post('test:fo:back', 'refund', app.today() - 2, 'AR-79921', 'Refund on AR-79921', '[{"a":"1010","cents":-5650},{"a":"4900","cents":5000},{"a":"2100","cents":650}]');
select app.api_ledger_sweep('{"limit": 5000}');
select test.eq('the run: in without HST and after the refund, print, drop, fee, margin',
  (select concat_ws(' ', x ->> 'in_cents', x ->> 'print_cents', x ->> 'drops_cents', x ->> 'referral_cents', x ->> 'margin_cents') from jsonb_array_elements(pg_temp.v() -> 'runs') x where x ->> 'id' = test.id('fo:run')::text), '45000 12000 7000 2500 23500');
select test.eq('every month adds up to the profit and loss of the books', (select sum((x ->> 'left_cents')::bigint)::text from jsonb_array_elements(pg_temp.v() -> 'months') x),
  (select sum(l.credit_cents - l.debit_cents)::text from app.journal j join app.journal_line l on l.journal_id = j.id join app.ledger_account a on a.code = l.account_code where a.type in ('revenue', 'expense') and j.posted_on >= date_trunc('month', app.today()) - interval '11 months'));
select test.eq('the lines of the runs and the rest are the same money, once', (select sum(case when part = 'in' then cents else -cents end)::text from app._finance_lines('2000-01-01')),
  (select sum(l.credit_cents - l.debit_cents)::text from app.journal_line l join app.ledger_account a on a.code = l.account_code where a.type in ('revenue', 'expense')));
update app.distributor_drop set status = 'void', voided_at = now(), void_reason = 'Wrong run' where id = test.id('fo:drop');
select app.api_ledger_sweep('{"limit": 5000}');
select test.eq('a drop taken back leaves the run', (select x ->> 'drops_cents' from jsonb_array_elements(pg_temp.v() -> 'runs') x where x ->> 'id' = test.id('fo:run')::text), '0');
