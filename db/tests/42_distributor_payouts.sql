-- 0056: distributor payouts. A statement equals the confirmed drops times their rate to the cent; a drop is confirmed by
-- someone other than the person who recorded it; a payout is only an Admin To-do until an Admin records it; the books.
select test.suite('42 distributor payouts');
select test.mk_staff('dp_adm', 'admin'), test.mk_staff('dp_ops', 'ops'), test.mk_staff('dp_ops2', 'ops'), test.mk_staff('dp_fin', 'finance'), test.mk_staff('dp_sal', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
update app.setting set value = 'true' where key = 'ledger_on';
select app.api_ledger_sweep('{}');
create temp table base as select account_code as code, sum(debit_cents - credit_cents) as b from app.journal_line group by 1;
create function pg_temp.d2(p_code text) returns bigint language sql as $$ select coalesce((select sum(debit_cents - credit_cents) from app.journal_line where account_code = p_code), 0)::bigint - coalesce((select b from base where code = p_code), 0)::bigint $$;

-- the distributor: Operations adds, only an Admin sets the rate
create temp table dd as select (pg_temp.d('dp_ops', 'ops_do', 'distributor_save', '{"name": "Dana Drops", "email": "dana.drops@example.test"}') ->> 'id')::uuid id;
select test.eq('a new distributor starts at the default rate ($70 per 1,000 doors)', (select rate_per_1000_cents from app.distributor where id = (select id from dd)), 7000);
select test.throws('Operations cannot set the rate', format($$select pg_temp.d('dp_ops', 'ops_do', 'distributor_save', '{"id": "%s", "rate": "90"}')$$, (select id from dd)), 'Only an administrator');
select pg_temp.d('dp_adm', 'ops_do', 'distributor_save', jsonb_build_object('id', (select id from dd), 'rate', '72.50'));
select test.eq('an Admin sets $72.50 per 1,000 doors', (select rate_per_1000_cents from app.distributor where id = (select id from dd)), 7250);
select test.throws('Sales cannot read distributors', $$select pg_temp.d('dp_sal', 'staff_read', 'distributors')$$, 'Operations, Finance');
select test.throws('Finance cannot add a distributor', $$select pg_temp.d('dp_fin', 'ops_do', 'distributor_save', '{"name": "Fin Adds"}')$$, 'operations staff');

-- drops: recorded with proof, confirmed by someone else
select test.throws('the proof is needed', format($$select pg_temp.d('dp_ops', 'ops_do', 'distributor_drop_add', '{"distributor_id": "%s", "doors": "100", "drop_on": "%s", "proof": ""}')$$, (select id from dd), current_date), 'where the proof is');
select test.throws('a drop cannot be in the future', format($$select pg_temp.d('dp_ops', 'ops_do', 'distributor_drop_add', '{"distributor_id": "%s", "doors": "100", "drop_on": "%s", "proof": "Photos in the run folder"}')$$, (select id from dd), current_date + 2), 'future');
select pg_temp.d('dp_ops', 'ops_do', 'distributor_drop_add', jsonb_build_object('distributor_id', (select id from dd), 'doors', '1234', 'drop_on', (current_date - 3)::text, 'proof', 'Photos 1 to 40 in the run folder'));
select pg_temp.d('dp_ops', 'ops_do', 'distributor_drop_add', jsonb_build_object('distributor_id', (select id from dd), 'doors', '2001', 'drop_on', (current_date - 2)::text, 'proof', 'Tracker map'));
select pg_temp.d('dp_ops', 'ops_do', 'distributor_drop_add', jsonb_build_object('distributor_id', (select id from dd), 'doors', '999', 'drop_on', (current_date - 1)::text, 'proof', 'Photos'));
select test.eq('1,234 doors at $72.50 per 1,000 is $89.47', (select amount_cents from app.distributor_drop where doors = 1234), 8947::bigint);
select test.ok('a To-do asks Operations to confirm each drop', (select count(*) = 3 from app.todo where kind = 'distributor_drop' and done_at is null and role = 'ops'));
select test.throws('the person who recorded it cannot confirm it', format($$select pg_temp.d('dp_ops', 'ops_do', 'distributor_drop_act', '{"id": "%s", "what": "confirm"}')$$, (select id from app.distributor_drop where doors = 1234)), 'Someone other');
select pg_temp.d('dp_ops2', 'ops_do', 'distributor_drop_act', jsonb_build_object('id', id, 'what', 'confirm')) from app.distributor_drop where doors in (1234, 2001, 999);
select test.eq('all three are confirmed', (select count(*) from app.distributor_drop where distributor_id = (select id from dd) and status = 'confirmed'), 3::bigint);
select test.throws('a confirmed drop cannot be changed', $$update app.distributor_drop set doors = 5000 where doors = 1234$$, 'cannot be changed');
select test.eq('the amount owed is the drops times the rate to the cent', (select sum(amount_cents) from app.distributor_drop where distributor_id = (select id from dd) and status = 'confirmed'),
  (select sum(round(doors * 72.50 / 10)::bigint) from app.distributor_drop where distributor_id = (select id from dd) and status = 'confirmed'));
select app.api_ledger_sweep('{}');
select test.eq('confirmed drops are owed in the books', pg_temp.d2('2000'), -(8947 + 14507 + 7243)::bigint);
select test.eq('and are distribution costs', pg_temp.d2('5110'), (8947 + 14507 + 7243)::bigint);

-- payout: Finance prepares it as an Admin To-do; only an Admin records it as paid
select test.throws('Operations cannot prepare a payout', format($$select pg_temp.d('dp_ops', 'staff_do', 'distributor_payout_prepare', '{"id": "%s"}')$$, (select id from dd)), 'Finance and administrators');
select pg_temp.d('dp_fin', 'staff_do', 'distributor_payout_prepare', jsonb_build_object('id', (select id from dd)));
select test.eq('the payout is the sum of the confirmed drops', (select amount_cents from app.distributor_payout where distributor_id = (select id from dd) and status = 'prepared'), (8947 + 14507 + 7243)::bigint);
select test.ok('an Admin To-do says what to send', exists (select 1 from app.todo where kind = 'distributor_payout' and role = 'admin' and done_at is null and title = 'Send $306.97 to distributor Dana Drops by e-Transfer to dana.drops@example.test'));
-- voiding a drop in a prepared payout cancels the payout and takes the cost back
select pg_temp.d('dp_ops', 'ops_do', 'distributor_drop_act', jsonb_build_object('id', (select id from app.distributor_drop where doors = 999), 'what', 'void', 'reason', 'Streets were skipped'));
select test.eq('the payout is cancelled', (select status from app.distributor_payout where distributor_id = (select id from dd) order by created_at limit 1), 'cancelled');
select test.ok('its To-do closed', not exists (select 1 from app.todo where kind = 'distributor_payout' and done_at is null));
select app.api_ledger_sweep('{}');
select test.eq('the void drop comes off the books', pg_temp.d2('2000'), -(8947 + 14507)::bigint);
select pg_temp.d('dp_fin', 'staff_do', 'distributor_payout_prepare', jsonb_build_object('id', (select id from dd)));
select test.throws('Finance cannot record the payout as paid', format($$select pg_temp.d('dp_fin', 'admin_do', 'distributor_payout_paid', '{"id": "%s", "method": "etransfer"}')$$, (select id from app.distributor_payout where status = 'prepared')), 'administrators');
select test.throws('a method is needed', format($$select pg_temp.d('dp_adm', 'admin_do', 'distributor_payout_paid', '{"id": "%s", "method": "gold"}')$$, (select id from app.distributor_payout where status = 'prepared')), 'how the money');
create temp table pd as select pg_temp.d('dp_adm', 'admin_do', 'distributor_payout_paid', jsonb_build_object('id', (select id from app.distributor_payout where status = 'prepared'), 'method', 'etransfer', 'reference', 'ET 2002')) r;
select test.eq('the drops are paid', (select count(*) from app.distributor_drop where distributor_id = (select id from dd) and status = 'paid'), 2::bigint);
select test.eq('the distributor gets the payout email', (select r -> 'mail' -> 0 ->> 'code' from pd), 'distributor_payout_sent');
select test.eq('the statement page opens with the emailed link and shows what was paid', (select (app.distributor_portal(r -> 'mail' -> 0 -> 'vars' ->> 'token') ->> 'paid_cents')::bigint from pd), (8947 + 14507)::bigint);
select test.ok('the statement shows no proof notes', (select not (app.distributor_portal(r -> 'mail' -> 0 -> 'vars' ->> 'token') -> 'drops' -> 0 ? 'proof') from pd));
select test.throws('a paid drop cannot be voided', format($$select pg_temp.d('dp_ops', 'ops_do', 'distributor_drop_act', '{"id": "%s", "what": "void", "reason": "late"}')$$, (select id from app.distributor_drop where doors = 1234)), 'paid drop');
select app.api_ledger_sweep('{}');
select test.eq('nothing is owed after the payout', pg_temp.d2('2000'), 0::bigint);
select test.eq('the bank paid it', pg_temp.d2('1010'), -(8947 + 14507)::bigint);
select test.ok('every entry balances', (select sum(debit_cents) = sum(credit_cents) from app.journal_line));
-- the Accounting reports themselves (0119): one amount owed, read, then taken back
select test.ok('the general ledger names the distributor beside the line', exists (select 1 from jsonb_array_elements(app.ledger_report(jsonb_build_object('view', 'gl', 'from', current_date - 60, 'to', current_date + 1)) -> 'rows') r
  where r ->> 'code' = '2000' and r ->> 'party' = (select name from app.distributor where id = (select id from dd))));
select app.ledger_post('test:owed', 'manual', current_date, 'T', 'Owed', jsonb_build_array(jsonb_build_object('a', '5110', 'cents', 4200), jsonb_build_object('a', '2000', 'cents', -4200, 'party', (select id from dd))));
select test.ok('the Payouts owed view names the distributor and the amount', exists (select 1 from jsonb_array_elements(app.ledger_report('{"view":"payouts"}') -> 'rows') r
  where (r ->> 'cents')::bigint = 4200 and r ->> 'name' = (select name from app.distributor where id = (select id from dd)) and r ->> 'email' is not distinct from (select email from app.distributor where id = (select id from dd))));
select app.ledger_post('test:owed back', 'manual', current_date, 'T', 'Owed back', jsonb_build_array(jsonb_build_object('a', '5110', 'cents', -4200), jsonb_build_object('a', '2000', 'cents', 4200, 'party', (select id from dd))));
select test.throws('the same drop twice is refused', format($$select pg_temp.d('dp_ops', 'ops_do', 'distributor_drop_add', '{"distributor_id": "%s", "doors": "50", "drop_on": "%s", "proof": "Again"}')$$, (select id from dd), current_date - 3), 'already recorded');
select test.throws('Operations cannot change where a distributor is paid', format($$select pg_temp.d('dp_ops', 'ops_do', 'distributor_save', '{"id": "%s", "payout_email": "elsewhere@example.test"}')$$, (select id from dd)), 'Only an administrator changes');
select test.eq('the browser roles cannot run the functions', has_function_privilege('anon', 'app.distributor_portal(text)', 'execute') or has_function_privilege('authenticated', 'app.distributor_drop_add(jsonb, uuid)', 'execute'), false);
