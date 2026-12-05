-- 0057: payment reconciliation. Bank lines pasted once, matched to a payment taken by hand or a payout (at once when
-- there is exactly one match), settled by hand with a note otherwise, and the money exceptions listed.
select test.suite('43 reconciliation');
select test.mk_staff('rc_adm', 'admin'), test.mk_staff('rc_fin', 'finance'), test.mk_staff('rc_sal', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;

insert into app.advertiser (id, email, business_name) values (test.id('adv:rc'), 'rc-adv@example.test', 'Recon Roofing');
insert into app.slot_booking (id, number, advertiser_id, slot_type_id, status, quote_cents, tax_cents) values
  (test.id('book:rc1'), 'AR-RC001', test.id('adv:rc'), 'door_hanger', 'printed', 10000, 1300),
  (test.id('book:rc2'), 'AR-RC002', test.id('adv:rc'), 'door_hanger', 'printed', 20000, 2600),
  (test.id('book:rc3'), 'AR-RC003', test.id('adv:rc'), 'door_hanger', 'cancelled', 5000, 650);
insert into app.payment (reference, kind, status, amount_cents, captured_cents, method, created_at, recorded_by) values
  ('AR-RC001', 'manual', 'succeeded', 11300, 11300, 'etransfer', '2026-11-02 15:00+00', test.id('staff:rc_fin')),
  ('AR-RC002', 'manual', 'succeeded', 10000, 10000, 'cheque', '2026-11-03 15:00+00', test.id('staff:rc_fin')),
  ('AR-RC003', 'manual', 'succeeded', 5650, 5650, 'etransfer', '2026-11-04 15:00+00', test.id('staff:rc_fin')),
  ('AR-RC001', 'manual', 'succeeded', 500, 500, 'cash', '2026-11-05 15:00+00', test.id('staff:rc_fin')),
  ('NOT-A-SLOT', 'manual', 'succeeded', 777, 777, 'etransfer', '2026-11-05 15:00+00', test.id('staff:rc_fin'));

select test.throws('Sales cannot use the desk', $$select pg_temp.d('rc_sal', 'staff_read', 'reconciliation')$$, 'Finance and administrators');
create temp table a1 as select pg_temp.d('rc_fin', 'staff_do', 'bank_lines_add', '{"lines": [
  {"on": "2026-11-04", "cents": 11300, "text": "INTERAC E-TRF RECON"},
  {"on": "2026-11-06", "cents": 12345, "text": "DEPOSIT"},
  {"on": "2026-11-06", "cents": 12345, "text": "DEPOSIT"},
  {"on": "2026-11-12", "cents": -4200, "text": "BANK FEE"}]}') r;
select test.eq('four lines are added', (select (r ->> 'added')::integer from a1), 4);
select test.eq('the line with one match is matched at once', (select (r ->> 'matched')::integer from a1), 1);
select test.eq('it is matched to the e-Transfer', (select match_kind || ':' || (select reference from app.payment where id = l.match_id) from app.bank_line l where amount_cents = 11300), 'payment:AR-RC001');
select test.eq('the same statement pasted again adds nothing', (pg_temp.d('rc_fin', 'staff_do', 'bank_lines_add', '{"lines": [{"on": "2026-11-04", "cents": 11300, "text": "INTERAC E-TRF RECON"}, {"on": "2026-11-06", "cents": 12345, "text": "DEPOSIT"}, {"on": "2026-11-06", "cents": 12345, "text": "DEPOSIT"}]}') ->> 'skipped')::integer, 3);
select test.throws('a pick that is not a match is refused', format($$select pg_temp.d('rc_fin', 'staff_do', 'bank_line_act', '{"id": "%s", "what": "match", "pick": "payment:%s"}')$$,
  (select id from app.bank_line where amount_cents = -4200), (select id from app.payment where reference = 'AR-RC002')), 'Pick one of the matches');
select test.throws('other money needs a note', format($$select pg_temp.d('rc_fin', 'staff_do', 'bank_line_act', '{"id": "%s", "what": "other"}')$$, (select id from app.bank_line where amount_cents = -4200)), 'Write a note');
select pg_temp.d('rc_fin', 'staff_do', 'bank_line_act', jsonb_build_object('id', (select id from app.bank_line where amount_cents = -4200), 'what', 'other', 'note', 'Monthly bank fee'));
select test.eq('the bank fee is settled as other money', (select status from app.bank_line where amount_cents = -4200), 'ignored');
select test.throws('a settled line cannot be matched again', format($$select pg_temp.d('rc_fin', 'staff_do', 'bank_line_act', '{"id": "%s", "what": "card_deposit", "note": "x x x"}')$$, (select id from app.bank_line where amount_cents = -4200)), 'Reopen it first');
select pg_temp.d('rc_adm', 'staff_do', 'bank_line_act', jsonb_build_object('id', (select id from app.bank_line where amount_cents = -4200), 'what', 'reopen'));
select test.eq('reopened', (select status from app.bank_line where amount_cents = -4200), 'open');

-- a hand match from the candidates
insert into app.payment (reference, kind, status, amount_cents, captured_cents, method, created_at, recorded_by) values ('AR-RC002', 'manual', 'succeeded', 12345, 12345, 'etransfer', '2026-11-05 15:00+00', test.id('staff:rc_fin'));
select test.eq('the open line now has the payment as a candidate', (select jsonb_array_length(app.recon_candidates(id)) from app.bank_line where amount_cents = 12345 order by fingerprint limit 1), 1);
select pg_temp.d('rc_fin', 'staff_do', 'bank_line_act', jsonb_build_object('id', (select id from app.bank_line where amount_cents = 12345 order by fingerprint limit 1), 'what', 'match',
  'pick', 'payment:' || (select id from app.payment where amount_cents = 12345)));
select test.eq('one payment matches one line only', (select jsonb_array_length(app.recon_candidates(id)) from app.bank_line where amount_cents = 12345 and status = 'open'), 0);

-- the exceptions
create temp table v as select pg_temp.d('rc_fin', 'staff_read', 'reconciliation') r;
select test.ok('a slot that still owes is listed', (select exists (select 1 from jsonb_array_elements(r -> 'owing') x where x ->> 'number' = 'AR-RC002' and (x ->> 'owed_cents')::integer = 22600 - 22345) from v));
select test.ok('a slot paid more than its price is listed', (select exists (select 1 from jsonb_array_elements(r -> 'overpaid') x where x ->> 'number' = 'AR-RC001' and (x ->> 'extra_cents')::integer = 500) from v));
select test.ok('a cancelled slot that kept money is listed', (select exists (select 1 from jsonb_array_elements(r -> 'cancelled_kept') x where x ->> 'number' = 'AR-RC003') from v));
select test.ok('a payment no slot claims is listed', (select exists (select 1 from jsonb_array_elements(r -> 'unclaimed') x where x ->> 'reference' = 'NOT-A-SLOT') from v));
select test.ok('money taken by hand and not seen on the bank is listed', (select exists (select 1 from jsonb_array_elements(r -> 'not_on_bank') x where (x ->> 'cents')::integer = 10000) from v));
select test.ok('the matched payment is not listed as missing from the bank', (select not exists (select 1 from jsonb_array_elements(r -> 'not_on_bank') x where (x ->> 'cents')::integer = 11300) from v));
create temp table a9 as select pg_temp.d('rc_fin', 'staff_do', 'bank_lines_add', '{"lines": [{"on": "2026-11-11", "cents": 5650, "text": "LATE E-TRF"}]}') r;
select test.eq('one match 7 days away is not matched at once', (select (r ->> 'matched')::integer from a9), 0);
select test.eq('it is offered to pick', (select jsonb_array_length(app.recon_candidates(id)) from app.bank_line where description = 'LATE E-TRF'), 1);
select test.eq('the browser roles cannot run the functions', has_function_privilege('anon', 'app.recon_view()', 'execute') or has_function_privilege('authenticated', 'app.bank_lines_add(jsonb, uuid)', 'execute'), false);
