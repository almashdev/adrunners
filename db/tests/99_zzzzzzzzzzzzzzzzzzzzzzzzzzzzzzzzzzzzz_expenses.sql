-- 0211 Expenses and subscriptions: recorded once, posted once, a receipt, paid back by an Admin, one reminder a month.
select test.suite('expenses');
update app.setting set value = 'true' where key = 'ledger_on'; -- a test before this one turns the books off
select test.mk_staff('ex_adm', 'admin'), test.mk_staff('ex_fin', 'finance'), test.mk_staff('ex_ops', 'ops');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.add(p jsonb) returns uuid language sql as $$ select (pg_temp.d('ex_fin', 'staff_do', 'expense_add', jsonb_build_object('supplier', 'Sample Software', 'account', '5200', 'amount', '113.00', 'tax', '13.00', 'spent_on', app.today()) || p) ->> 'id')::uuid $$;
create function pg_temp.books(p_id uuid) returns text language sql as $$ select string_agg(l.account_code || ' ' || (l.debit_cents - l.credit_cents), ', ' order by j.id, l.account_code) from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key like 'exp%:' || p_id $$;
select test.throws('Operations cannot read expenses', $$select pg_temp.d('ex_ops', 'staff_read', 'expenses')$$, 'Finance and administrators');
select pg_temp.add('{}') as a \gset
select test.throws('the same one twice is asked about', $$select pg_temp.add('{}')$$, 'on record already');
select pg_temp.add('{"anyway": "on"}') as a2 \gset
select test.throws('more HST than it can hold is refused', $$select pg_temp.add('{"amount": "20", "tax": "13"}')$$, 'The HST is more');
select test.throws('the company is not paid back', $$select pg_temp.add('{"amount": "21", "pay_back": "on", "tax": "0"}')$$, 'The company paid it');
select test.throws('an account outside the list is refused', $$select pg_temp.add('{"amount": "22", "account": "1010"}')$$, 'Choose what it was for');
select test.throws('a day in the future is refused', format($$select pg_temp.add('{"amount": "23", "tax": "0", "spent_on": "%s"}')$$, app.today() + 1), 'last 12 months');
select pg_temp.add(jsonb_build_object('supplier', 'Sample Parking', 'account', '5230', 'amount', '20', 'tax', '2.30', 'paid_by', test.id('staff:ex_ops'), 'pay_back', 'on')) as b \gset
select pg_temp.add(jsonb_build_object('supplier', 'Sample Desk', 'account', '5220', 'amount', '50', 'tax', '0', 'paid_by', test.id('staff:ex_adm'))) as c \gset
select app.api_ledger_sweep('{}'), app.api_ledger_sweep('{}');
select test.eq('the company paid: cost, HST and bank, once', pg_temp.books(:'a'), '1010 -11300, 1300 1300, 5200 10000');
select test.eq('a person paid and gets it back: owed to them', pg_temp.books(:'b'), '1300 230, 2020 -2000, 5230 1770');
select test.eq('a person paid and does not: their own money in', pg_temp.books(:'c'), '3000 -5000, 5220 5000');
select test.ok('the Admin has one To do with its row', (select count(*) = 1 from app.todo where kind = 'expense_back' and role = 'admin' and url = '/staff/expenses?on=' || :'b' and done_at is null));
select test.throws('Finance does not pay it back', format($$select pg_temp.d('ex_fin', 'admin_do', 'expense_paid_back', '{"id": "%s", "method": "etransfer"}')$$, :'b'), 'administrators');
select pg_temp.d('ex_adm', 'admin_do', 'expense_paid_back', jsonb_build_object('id', :'b', 'method', 'etransfer'));
select test.throws('and not twice', format($$select pg_temp.d('ex_adm', 'admin_do', 'expense_paid_back', '{"id": "%s", "method": "etransfer"}')$$, :'b'), 'already');
select test.throws('what was paid back stays', format($$select pg_temp.d('ex_fin', 'staff_do', 'expense_void', '{"id": "%s", "reason": "wrong one"}')$$, :'b'), 'paid back already');
select pg_temp.d('ex_fin', 'staff_do', 'expense_void', jsonb_build_object('id', :'a2', 'reason', 'Typed twice'));
select app.api_ledger_sweep('{}'), app.api_ledger_sweep('{}');
select test.eq('paying back clears what was owed', pg_temp.books(:'b'), '1300 230, 2020 -2000, 5230 1770, 1010 -2000, 2020 2000');
select test.eq('one taken back is zero in the books', (select sum(l.debit_cents - l.credit_cents)::text from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key in ('exp:' || :'a2', 'exp_void:' || :'a2') and l.account_code = '5200'), '0');
-- the receipt
select test.throws('a file from elsewhere is refused', format($$select pg_temp.d('ex_fin', 'staff_do', 'expense_receipt_set', '{"id": "%s", "storage_key": "artwork/x.pdf", "content_type": "application/pdf"}')$$, :'a'), 'could not be read');
select pg_temp.d('ex_fin', 'staff_do', 'expense_receipt_set', jsonb_build_object('id', :'a', 'storage_key', 'expense-receipts/2026/one.pdf', 'content_type', 'application/pdf'));
select test.eq('the receipt opens for Finance', pg_temp.d('ex_fin', 'staff_read', 'expense_receipt_file', jsonb_build_object('id', :'a')) ->> 'storage_key', 'expense-receipts/2026/one.pdf');
-- a subscription
select (date_trunc('month', app.today()) - interval '1 month' + interval '4 days')::date as first_on, (date_trunc('month', app.today()) + interval '1 month')::date as next_month \gset
select pg_temp.add(jsonb_build_object('supplier', 'Sample Maps', 'amount', '30', 'tax', '0', 'monthly', 'on', 'spent_on', :'first_on'));
select id as plan from app.expense_plan where supplier = 'Sample Maps' \gset
select test.throws('the same subscription twice is refused', format($$select pg_temp.add('{"supplier": "sample maps", "amount": "30", "tax": "0", "monthly": "on", "spent_on": "%s", "anyway": "on"}')$$, :'first_on'), 'on the list already');
select app.job_expenses(), app.job_expenses();
select test.ok('each charge up to today is recorded once', (select count(*) = count(distinct spent_on) and min(spent_on) = :'first_on' and max(spent_on) <= app.today() from app.expense where plan_id = :'plan'));
select test.eq('one reminder for the month, however often the job runs', (select count(*) || ' ' || min(title) from app.todo where kind = 'expense_receipts' and subject_id = md5('expense_receipts:' || to_char(:'first_on'::date, 'YYYY-MM'))::uuid), '1 Add the receipt of 1 subscription of ' || to_char(:'first_on'::date, 'FMMonth'));
select pg_temp.d('ex_fin', 'staff_do', 'expense_receipt_set', jsonb_build_object('id', (select id from app.expense where plan_id = :'plan' and spent_on = :'first_on'), 'storage_key', 'expense-receipts/2026/two.jpg', 'content_type', 'image/jpeg'));
select test.ok('the receipt closes it', not exists (select 1 from app.todo where kind = 'expense_receipts' and done_at is null));
select pg_temp.d('ex_fin', 'staff_do', 'expense_plan_end', jsonb_build_object('id', :'plan'));
select count(*) as had from app.expense where plan_id = :'plan' \gset
select app.job_expenses(:'next_month'::date + 20);
select test.eq('an ended subscription records nothing more', (select count(*)::text from app.expense where plan_id = :'plan'), :'had');
select test.ok('the page has it all', (select (v ->> 'no_receipt')::int >= 1 and jsonb_array_length(v -> 'accounts') = 8 and jsonb_array_length(v -> 'rows') >= 5 from (select pg_temp.d('ex_fin', 'staff_read', 'expenses') as v) q));
select test.ok('the books balance', (select sum(debit_cents) = sum(credit_cents) from app.journal_line));
