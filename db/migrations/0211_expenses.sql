-- 0211 Expenses and subscriptions with a receipt (almash REQ-150): Finance and Admin record a cost once, with who paid and whether that person is
-- paid back; it posts to the books once. See docs/changes/0211_expenses.md. Nothing here pays anybody: an Admin pays and records it.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_expenses.sql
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

-- the kinds of cost a person can choose are the accounts 5200 to 5299
insert into app.ledger_account (code, name, type, cra_line, note) values
  ('2020', 'Owed to our team for expenses', 'liability', null, 'Costs a person of the team paid, until an Admin records that they were paid back'),
  ('5200', 'Software and subscriptions', 'expense', null, 'Posted from Expenses'), ('5210', 'Advertising of our own', 'expense', null, 'Posted from Expenses'),
  ('5220', 'Office and supplies', 'expense', null, 'Posted from Expenses'), ('5230', 'Travel, fuel and parking', 'expense', null, 'Posted from Expenses'),
  ('5240', 'Phone and internet', 'expense', null, 'Posted from Expenses'), ('5250', 'Accountant, lawyer and other advice', 'expense', null, 'Posted from Expenses'),
  ('5260', 'Bank fees and insurance', 'expense', null, 'Posted from Expenses'), ('5290', 'Other costs', 'expense', null, 'Posted from Expenses')
on conflict (code) do nothing;

create sequence app.expense_no start 1001;
create table app.expense_plan (
  id           uuid primary key default gen_random_uuid(),
  supplier     text not null check (length(supplier) between 2 and 120),
  account_code text not null references app.ledger_account (code),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 10000000),
  tax_cents    bigint not null default 0 check (tax_cents >= 0 and tax_cents <= amount_cents * 15 / 115 + 1),
  paid_by      uuid references app.staff (id) on delete restrict,
  pay_back     boolean not null default false,
  first_on     date not null,
  charged      integer not null default 0,
  ended_on     date,
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (not pay_back or paid_by is not null)
);
create index expense_plan_account on app.expense_plan (account_code);
create index expense_plan_paid_by on app.expense_plan (paid_by);
create index expense_plan_created_by on app.expense_plan (created_by);
create table app.expense (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique default 'EX-' || nextval('app.expense_no'),
  plan_id        uuid references app.expense_plan (id),
  supplier       text not null check (length(supplier) between 2 and 120),
  account_code   text not null references app.ledger_account (code),
  note           text check (length(note) <= 300),
  amount_cents   bigint not null check (amount_cents > 0 and amount_cents <= 10000000),
  tax_cents      bigint not null default 0 check (tax_cents >= 0 and tax_cents <= amount_cents * 15 / 115 + 1),
  spent_on       date not null,
  paid_by        uuid references app.staff (id) on delete restrict,
  pay_back       boolean not null default false,
  back_on        date,
  back_method    text check (back_method in ('etransfer', 'cheque', 'bank', 'cash', 'payroll', 'other')),
  back_reference text check (length(back_reference) <= 120),
  back_by        uuid references app.staff (id) on delete set null,
  receipt_key    text,
  receipt_type   text,
  receipt_at     timestamptz,
  voided_at      timestamptz,
  void_reason    text check (length(void_reason) between 3 and 300),
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  check (not pay_back or paid_by is not null),
  check (back_on is null or (pay_back and voided_at is null)),
  check ((voided_at is null) = (void_reason is null))
);
create unique index expense_plan_day on app.expense (plan_id, spent_on) where plan_id is not null;
create index expense_plan_id on app.expense (plan_id);
create index expense_spent_on on app.expense (spent_on desc);
create index expense_account on app.expense (account_code);
create index expense_paid_by on app.expense (paid_by);
create index expense_back_by on app.expense (back_by);
create index expense_created_by on app.expense (created_by);
comment on table app.expense is 'A cost of the business that no print order, drop or fee covers (0211). Never changed after it is recorded: a mistake is taken back and recorded again';
comment on table app.expense_plan is 'A cost that comes back each month (0211). The night job records one expense on each of its days';
do $$ declare t text; begin
  foreach t in array array['expense', 'expense_plan'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

create function app._expense_opened(e app.expense) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  if e.pay_back then
    perform app.todo_open('expense_back', e.id, 'Pay ' || app.money_text(e.amount_cents) || ' back to ' || (select name from app.staff where id = e.paid_by) || ' for ' || e.supplier, 'admin', '/staff/expenses?on=' || e.id, app.today() + 7, 2);
  end if;
end $$;

-- the charges of a subscription up to a day, each once
create function app._expense_charges(p_plan uuid, p_to date) returns integer language plpgsql set search_path = app, pg_temp as $$
declare w app.expense_plan; e app.expense; v_on date; n integer := 0;
begin
  select * into w from app.expense_plan where id = p_plan for update;
  loop
    v_on := (w.first_on + make_interval(months => w.charged))::date;
    exit when v_on > least(p_to, coalesce(w.ended_on, p_to));
    insert into app.expense (plan_id, supplier, account_code, amount_cents, tax_cents, spent_on, paid_by, pay_back, created_by)
      values (w.id, w.supplier, w.account_code, w.amount_cents, w.tax_cents, v_on, w.paid_by, w.pay_back, w.created_by) returning * into e;
    update app.expense_plan set charged = charged + 1 where id = w.id returning * into w;
    perform app._expense_opened(e);
    n := n + 1;
  end loop;
  return n;
end $$;

create function app.expense_add(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare e app.expense; v_cents bigint; v_tax bigint; v_on date; v_by uuid := nullif(p ->> 'paid_by', '')::uuid; v_monthly boolean := coalesce(p ->> 'monthly', '') in ('on', 'true', '1'); v_back boolean := coalesce(p ->> 'pay_back', '') in ('on', 'true', '1');
  v_name text := btrim(coalesce(p ->> 'supplier', '')); v_plan uuid; v_n integer;
begin
  if length(v_name) not between 2 and 120 then raise exception 'Say who was paid, 2 to 120 letters.' using errcode = '22023'; end if;
  if not exists (select 1 from app.ledger_account where code = p ->> 'account' and code between '5200' and '5299' and active) then raise exception 'Choose what it was for.' using errcode = '22023'; end if;
  if coalesce(p ->> 'amount', '') !~ '^\d{1,6}(\.\d{1,2})?$' or (p ->> 'amount')::numeric not between 0.01 and 100000 then raise exception 'Type the amount with HST, for example 45.20.' using errcode = '22023'; end if;
  if coalesce(p ->> 'tax', '') !~ '^\d{1,6}(\.\d{1,2})?$' then raise exception 'Type the HST that is in the amount. Type 0 when the receipt shows none.' using errcode = '22023'; end if;
  v_cents := round((p ->> 'amount')::numeric * 100); v_tax := round((p ->> 'tax')::numeric * 100);
  if v_tax > v_cents * 15 / 115 + 1 then raise exception 'The HST is more than the amount can hold. Check both numbers on the receipt.' using errcode = '22023'; end if;
  begin v_on := (p ->> 'spent_on')::date; exception when others then v_on := null; end;
  if v_on is null then raise exception 'Choose the day it was paid.' using errcode = '22023'; end if;
  if v_on > app.today() + (case when v_monthly then 31 else 0 end) or v_on < app.today() - 366 then raise exception 'Choose a day in the last 12 months.' using errcode = '22023'; end if;
  if v_by is not null and not exists (select 1 from app.staff where id = v_by and active) then raise exception 'Choose who paid.' using errcode = '22023'; end if;
  if v_back and v_by is null then raise exception 'The company paid it, so nobody is paid back. Choose the person who paid, or take the tick off.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('app.expense:' || lower(v_name)));
  if coalesce(p ->> 'anyway', '') not in ('on', 'true', '1') and exists (select 1 from app.expense where voided_at is null and lower(supplier) = lower(v_name) and amount_cents = v_cents and spent_on = v_on) then
    raise exception 'The same amount to % on this day is on record already. Tick "Record it anyway" when it is a second one.', v_name using errcode = '22023';
  end if;
  if v_monthly then
    if exists (select 1 from app.expense_plan where lower(supplier) = lower(v_name) and amount_cents = v_cents and ended_on is null) then raise exception 'This subscription is on the list already.' using errcode = '22023'; end if;
    insert into app.expense_plan (supplier, account_code, amount_cents, tax_cents, paid_by, pay_back, first_on, created_by) values (v_name, p ->> 'account', v_cents, v_tax, v_by, v_back, v_on, p_staff) returning id into v_plan;
    v_n := app._expense_charges(v_plan, app.today());
    select * into e from app.expense where plan_id = v_plan order by spent_on desc limit 1;
  else
    insert into app.expense (supplier, account_code, note, amount_cents, tax_cents, spent_on, paid_by, pay_back, created_by)
      values (v_name, p ->> 'account', nullif(btrim(left(p ->> 'note', 300)), ''), v_cents, v_tax, v_on, v_by, v_back, p_staff) returning * into e;
    perform app._expense_opened(e);
  end if;
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'id', e.id, 'message', case when v_monthly and v_n = 0 then 'Saved. The first charge is recorded on its day.' when v_monthly then 'Saved. Each charge is recorded on its day from now on. Add the receipt below.' else e.number || ' is recorded. Add the receipt below.' end);
end $$;

create function app._expense_one(p jsonb) returns app.expense language plpgsql set search_path = app, pg_temp as $$
declare e app.expense;
begin
  select * into e from app.expense where id::text = p ->> 'id' for update;
  if e.id is null then raise exception 'That expense was not found.' using errcode = 'P0002'; end if;
  if e.voided_at is not null then raise exception 'This expense was taken back already.' using errcode = '22023'; end if;
  return e;
end $$;
-- the reminder of a month is done when no subscription of it waits for a receipt
create function app._expense_receipts_done(p_on date) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.expense where plan_id is not null and receipt_key is null and voided_at is null and date_trunc('month', spent_on) = date_trunc('month', p_on)) then
    perform app.todo_close('expense_receipts', md5('expense_receipts:' || to_char(p_on, 'YYYY-MM'))::uuid);
  end if;
end $$;
create function app.expense_void(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare e app.expense := app._expense_one(p);
begin
  if e.back_on is not null then raise exception 'The money for this expense was paid back already, so it stays. Ask your accountant how to put it right.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Say why it is taken back.' using errcode = '22023'; end if;
  update app.expense set voided_at = now(), void_reason = left(btrim(p ->> 'reason'), 300) where id = e.id;
  perform app.todo_close('expense_back', e.id);
  perform app._expense_receipts_done(e.spent_on);
  insert into app.activity (kind, summary, url, actor) values ('payout', e.number || ' taken back: ' || left(btrim(p ->> 'reason'), 200), '/staff/expenses?on=' || e.id, p_staff::text);
  perform app.live_bump(array['money', 'activity']);
  return jsonb_build_object('ok', true);
end $$;
create function app.expense_receipt_set(p jsonb) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare e app.expense := app._expense_one(p);
begin
  if coalesce(p ->> 'storage_key', '') !~ '^expense-receipts/[a-zA-Z0-9/_-]+\.(pdf|jpg)$' or p ->> 'content_type' not in ('application/pdf', 'image/jpeg') then raise exception 'The file could not be read. Try again.' using errcode = '22023'; end if;
  update app.expense set receipt_key = p ->> 'storage_key', receipt_type = p ->> 'content_type', receipt_at = now() where id = e.id;
  perform app._expense_receipts_done(e.spent_on);
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'replaced', e.receipt_key);
end $$;
create function app.expense_paid_back(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare e app.expense := app._expense_one(p); v_on date := coalesce(nullif(p ->> 'paid_on', '')::date, app.today());
begin
  if not e.pay_back then raise exception 'Nobody is paid back for this expense.' using errcode = '22023'; end if;
  if e.back_on is not null then raise exception 'This is on record as paid back already.' using errcode = '22023'; end if;
  if coalesce(p ->> 'method', '') not in ('etransfer', 'cheque', 'bank', 'cash', 'payroll', 'other') then raise exception 'Choose how it was sent.' using errcode = '22023'; end if;
  if v_on > app.today() or v_on < e.spent_on then raise exception 'Choose the day the money was sent, today at the latest.' using errcode = '22023'; end if;
  update app.expense set back_on = v_on, back_method = p ->> 'method', back_reference = nullif(btrim(left(p ->> 'reference', 120)), ''), back_by = p_staff where id = e.id;
  perform app.todo_close('expense_back', e.id);
  insert into app.activity (kind, summary, url, actor) values ('payout', e.number || ' paid back: ' || app.money_text(e.amount_cents), '/staff/expenses?on=' || e.id, p_staff::text);
  perform app.live_bump(array['money', 'activity']);
  return jsonb_build_object('ok', true);
end $$;
create function app.expense_plan_end(p jsonb) returns jsonb language plpgsql set search_path = app, pg_temp as $$
begin
  update app.expense_plan set ended_on = app.today() where id::text = p ->> 'id' and ended_on is null;
  if not found then raise exception 'That subscription was not found, or it ended already.' using errcode = 'P0002'; end if;
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'message', 'Ended. Charges until today stay on record.');
end $$;

create function app.expenses_view() returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'month_cents', (select coalesce(sum(amount_cents), 0) from app.expense where voided_at is null and spent_on >= date_trunc('month', app.today())),
    'back_cents', (select coalesce(sum(amount_cents), 0) from app.expense where voided_at is null and pay_back and back_on is null),
    'no_receipt', (select count(*) from app.expense where voided_at is null and receipt_key is null),
    'accounts', (select jsonb_agg(jsonb_build_object('code', code, 'name', name) order by code) from app.ledger_account where code between '5200' and '5299' and active),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]') from app.staff s where active and not app._agent_is(s.id)),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'supplier', w.supplier, 'account', a.name, 'amount_cents', w.amount_cents, 'tax_cents', w.tax_cents, 'paid_by', s.name, 'pay_back', w.pay_back,
        'next_on', (w.first_on + make_interval(months => w.charged))::date) order by w.supplier), '[]') from app.expense_plan w join app.ledger_account a on a.code = w.account_code left join app.staff s on s.id = w.paid_by where w.ended_on is null),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'number', e.number, 'supplier', e.supplier, 'account', a.name, 'note', e.note, 'amount_cents', e.amount_cents, 'tax_cents', e.tax_cents, 'spent_on', e.spent_on, 'monthly', e.plan_id is not null,
        'paid_by', s.name, 'pay_back', e.pay_back, 'back_on', e.back_on, 'back_method', e.back_method, 'back_reference', e.back_reference, 'receipt', case e.receipt_type when 'application/pdf' then 'pdf' when 'image/jpeg' then 'jpg' end, 'void_reason', e.void_reason,
        'recorded_by', c.name) order by e.spent_on desc, e.number desc), '[]')
      from (select * from app.expense x order by (x.voided_at is null and (x.receipt_key is null or x.pay_back and x.back_on is null)) desc, x.spent_on desc, x.created_at desc limit 300) e
        join app.ledger_account a on a.code = e.account_code left join app.staff s on s.id = e.paid_by left join app.staff c on c.id = e.created_by)) $$;
create function app.expense_receipt_file(p jsonb) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('storage_key', receipt_key, 'content_type', receipt_type, 'number', number) from app.expense where id::text = p ->> 'id' and receipt_key is not null $$;

-- each night: the charges of the day, and once a month one To do for the subscriptions of last month with no receipt
create function app.job_expenses(p_today date default app.today()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare w record; n integer := 0; v_month date := (date_trunc('month', p_today) - interval '1 month')::date; v_key uuid := md5('expense_receipts:' || to_char(date_trunc('month', p_today) - interval '1 month', 'YYYY-MM'))::uuid; v_first uuid; v_open integer;
begin
  for w in select id from app.expense_plan where ended_on is null order by id loop n := n + app._expense_charges(w.id, p_today); end loop;
  select count(*), (array_agg(id order by spent_on))[1] into v_open, v_first from app.expense where plan_id is not null and receipt_key is null and voided_at is null and spent_on >= v_month and spent_on < v_month + interval '1 month';
  if v_open > 0 and not exists (select 1 from app.todo where kind = 'expense_receipts' and subject_id = v_key) then
    perform app.todo_open('expense_receipts', v_key, 'Add the receipt of ' || case when v_open = 1 then '1 subscription' else v_open || ' subscriptions' end || ' of ' || to_char(v_month, 'FMMonth'), 'finance', '/staff/expenses?on=' || v_first, p_today + 7, 3);
  end if;
  if n > 0 then perform app.live_bump(array['money']); end if;
  return jsonb_build_object('recorded', n);
end $$;
insert into app.todo_rule (src, role) values ('expense_receipts', 'finance');
insert into app.todo_rule (src, role, admin_only) values ('expense_back', 'admin', 'Only an Admin pays money out.');

-- ------------------------------------------------------------------ the books: each expense once, a take-back once, the money paid back once
create function app._expense_post(p_key text, p_o integer, p_i uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare e app.expense; s integer := case when p_o = 47 then -1 else 1 end; v_from text;
begin
  select * into e from app.expense where id = p_i;
  if p_o = 69 then
    perform app.ledger_post(p_key, 'expense_paid_back', e.back_on, e.number, 'Paid back to ' || (select name from app.staff where id = e.paid_by) || ' for ' || e.supplier,
      jsonb_build_array(jsonb_build_object('a', '2020', 'cents', e.amount_cents), jsonb_build_object('a', '1010', 'cents', -e.amount_cents)));
  else
    -- paid by the company, by a person who gets it back, or by a person as their own money in the company
    v_from := case when e.paid_by is null then '1010' when e.pay_back then '2020' else '3000' end;
    perform app.ledger_post(p_key, case p_o when 46 then 'expense' else 'expense_void' end, case p_o when 46 then e.spent_on else (e.voided_at at time zone 'America/Toronto')::date end, e.number, case p_o when 46 then '' else 'Take back ' end || e.supplier,
      jsonb_build_array(jsonb_build_object('a', e.account_code, 'cents', s * (e.amount_cents - e.tax_cents)), jsonb_build_object('a', '1300', 'cents', s * e.tax_cents), jsonb_build_object('a', v_from, 'cents', -s * e.amount_cents)));
  end if;
end $$;
select pg_temp.patch_fn('app.ledger_extra_due(integer)'::regprocedure, $o$    union all select 'tip_share:'$o$, $n$    union all select 'exp:' || e.id, 46, e.id::text from app.expense e where not exists (select 1 from app.journal j where j.source_key = 'exp:' || e.id)
    union all select 'exp_void:' || e.id, 47, e.id::text from app.expense e where e.voided_at is not null and exists (select 1 from app.journal j where j.source_key = 'exp:' || e.id) and not exists (select 1 from app.journal j where j.source_key = 'exp_void:' || e.id)
    union all select 'exp_back:' || e.id, 69, e.id::text from app.expense e where e.back_on is not null and not exists (select 1 from app.journal j where j.source_key = 'exp_back:' || e.id)
    union all select 'tip_share:'$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text,integer,text)'::regprocedure, $o$  elsif p_o = 45 then$o$, $n$  elsif p_o in (46, 47, 69) then
    perform app._expense_post(p_key, p_o, p_i::uuid);
  elsif p_o = 45 then$n$);

revoke all on function app._expense_opened(app.expense), app._expense_charges(uuid, date), app.expense_add(jsonb, uuid), app._expense_one(jsonb), app._expense_receipts_done(date), app.expense_void(jsonb, uuid), app.expense_receipt_set(jsonb), app.expense_paid_back(jsonb, uuid),
  app.expense_plan_end(jsonb), app.expenses_view(), app.expense_receipt_file(jsonb), app.job_expenses(date), app._expense_post(text, integer, uuid) from public, anon, authenticated, service_role;
grant execute on function app.job_expenses(date) to service_role;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'statement_approve', $o$, $n$'statement_approve', 'expense_add', 'expense_void', 'expense_receipt_set', 'expense_plan_end', $n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'admin_do:distributor_payout_paid'$o$, $n$    when 'staff_read:expenses', 'staff_read:expense_receipt_file', 'staff_do:expense_add', 'staff_do:expense_void', 'staff_do:expense_receipt_set', 'staff_do:expense_plan_end', 'admin_do:expense_paid_back' then
      if v_role not in ('admin', 'finance') and not v_owner or app._agent_is(p_staff) then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'expenses' then app.expenses_view() when 'expense_receipt_file' then app.expense_receipt_file(p) when 'expense_add' then app.expense_add(p, p_staff) when 'expense_void' then app.expense_void(p, p_staff)
        when 'expense_receipt_set' then app.expense_receipt_set(p) when 'expense_plan_end' then app.expense_plan_end(p) else app.expense_paid_back(p, p_staff) end;
    when 'admin_do:distributor_payout_paid'$n$);

update app.schema_marker set version = 209, applied_at = now();
