-- The print partner. A supplier who prints for us; one print order per run, made from the approved proofs; a private page
-- for the printer (only the hash of its link is kept) with the files, sizes and quantities and never a price or a contact
-- of an advertiser; and the agreed cost as a bill an Admin pays outside the site. The bill posts to the books by itself.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('print_due_days', '3', 'Prints due this many days before the run', 'runs', false),
  ('print_deliver_to', '""', 'Delivery address for printed pieces', 'runs', false) on conflict (key) do nothing;
insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) values
  ('print_job', 'The printer answered a print order', 'runs', '{admin,ops}', 'normal', 'runs', true, false, 'Open the print order to agree the cost or follow the delivery.'),
  ('print_late', 'A print order is late', 'runs', '{admin,ops}', 'urgent', 'runs', true, false, 'Call the printer. The run may need another date.') on conflict (rule) do nothing;
insert into app.ledger_account (code, name, type, cra_line, note) values ('2010', 'Supplier bills to pay', 'liability', null, 'Agreed print orders, until an Admin records the bill as paid');
update app.ledger_account set note = 'Posted from each agreed print order; other printer bills are entered by hand' where code = '5100';

create table app.supplier (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  name         text not null check (length(btrim(name)) between 2 and 120),
  contact_name text check (length(contact_name) <= 120),
  email        text not null check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone        text check (length(phone) <= 40),
  price_notes  text check (length(price_notes) <= 4000),
  charges_hst  boolean not null default true,
  terms_days   integer not null default 30 check (terms_days between 0 and 120),
  status       text not null default 'active' check (status in ('active', 'ended')),
  created_by   uuid references app.staff (id) on delete set null
);
create index supplier_created_by on app.supplier (created_by);
comment on table app.supplier is 'A print partner: who prints a run, their contact and price notes (0095)';

create sequence app.print_order_number start 1001;
create table app.print_order (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique default 'PO-' || nextval('app.print_order_number'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  run_id        uuid not null references app.run (id),
  supplier_id   uuid not null references app.supplier (id),
  status        text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'printed', 'shipped', 'received', 'cancelled')),
  paper         text check (length(paper) <= 300),
  due_on        date not null,
  deliver_to    text check (length(deliver_to) <= 500),
  note          text check (length(note) <= 2000),
  link_hashes   text[] not null default '{}',
  cost_cents    bigint check (cost_cents between 1 and 100000000),
  ready_on      date,
  printer_note  text check (length(printer_note) <= 1000),
  agreed_at     timestamptz,
  tracking      text check (length(tracking) <= 200),
  photo_key     text check (photo_key ~ '^print/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(png|jpg)$'),
  sent_at       timestamptz, accepted_at timestamptz, printed_at timestamptz, shipped_at timestamptz, received_at timestamptz, cancelled_at timestamptz,
  cancel_reason text check (length(cancel_reason) <= 500),
  late_alerted_at timestamptz,
  created_by    uuid references app.staff (id) on delete set null,
  check (agreed_at is null or cost_cents is not null)
);
create unique index print_order_one_open on app.print_order (run_id) where status <> 'cancelled';
create index print_order_run on app.print_order (run_id);
create index print_order_supplier on app.print_order (supplier_id, created_at desc);
create index print_order_created_by on app.print_order (created_by);
create index print_order_links on app.print_order using gin (link_hashes);
comment on table app.print_order is 'One print order per run (0095). Only hashes of the printer''s private links are kept';

create table app.print_order_line (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references app.print_order (id) on delete cascade,
  booking_id uuid not null references app.slot_booking (id) on delete cascade,
  label      text not null, size text, sides text, colour text, paper text,
  quantity   integer not null check (quantity between 1 and 1000000),
  file_id    uuid references app.artwork_file (id) on delete set null,
  unique (order_id, booking_id)
);
create index print_order_line_booking on app.print_order_line (booking_id);
create index print_order_line_file on app.print_order_line (file_id);
comment on table app.print_order_line is 'What to print for one advertiser of the run (0095): the approved file, its size and how many';

create table app.supplier_bill (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  order_id     uuid not null references app.print_order (id),
  supplier_id  uuid not null references app.supplier (id),
  billed_on    date not null,
  amount_cents bigint not null check (amount_cents > 0),
  tax_cents    bigint not null default 0 check (tax_cents >= 0),
  due_on       date not null,
  status       text not null default 'to_pay' check (status in ('to_pay', 'paid', 'void')),
  method       text check (method in ('etransfer', 'cheque', 'bank', 'other')),
  reference    text check (length(reference) <= 120),
  paid_on      date, paid_by uuid references app.staff (id) on delete set null, voided_at timestamptz,
  check ((status = 'paid') = (paid_on is not null))
);
create unique index supplier_bill_one_open on app.supplier_bill (order_id) where status <> 'void';
create index supplier_bill_order on app.supplier_bill (order_id);
create index supplier_bill_supplier on app.supplier_bill (supplier_id);
create index supplier_bill_paid_by on app.supplier_bill (paid_by);
comment on table app.supplier_bill is 'The agreed cost of a print order (0095). The site never pays it: an Admin pays it and records it here';

do $$ declare t text; begin
  foreach t in array array['supplier', 'print_order', 'print_order_line', 'supplier_bill'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence app.print_order_number from public, anon, authenticated;

-- ------------------------------------------------------------------ staff side
create function app.supplier_save(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := nullif(p ->> 'id', '')::uuid; v_days integer;
begin
  if length(btrim(coalesce(p ->> 'name', ''))) < 2 then raise exception 'Enter the printer''s name.' using errcode = 'P0001'; end if;
  if coalesce(btrim(p ->> 'email'), '') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Enter an email the print orders go to.' using errcode = 'P0001'; end if;
  begin v_days := coalesce(nullif(btrim(p ->> 'terms_days'), '')::integer, 30); exception when others then v_days := -1; end;
  if v_days not between 0 and 120 then raise exception 'Days to pay must be between 0 and 120.' using errcode = 'P0001'; end if;
  if v is null then
    insert into app.supplier (name, contact_name, email, phone, price_notes, charges_hst, terms_days, created_by)
      values (left(btrim(p ->> 'name'), 120), nullif(left(btrim(p ->> 'contact_name'), 120), ''), lower(btrim(p ->> 'email')), nullif(left(btrim(p ->> 'phone'), 40), ''), nullif(left(btrim(p ->> 'price_notes'), 4000), ''), coalesce(p ->> 'charges_hst', 'true') = 'true', v_days, p_staff) returning id into v;
  else
    update app.supplier set name = left(btrim(p ->> 'name'), 120), contact_name = nullif(left(btrim(p ->> 'contact_name'), 120), ''), email = lower(btrim(p ->> 'email')), phone = nullif(left(btrim(p ->> 'phone'), 40), ''),
      price_notes = nullif(left(btrim(p ->> 'price_notes'), 4000), ''), charges_hst = coalesce(p ->> 'charges_hst', 'true') = 'true', terms_days = v_days,
      status = case when p ->> 'status' in ('active', 'ended') then p ->> 'status' else status end, updated_at = now() where id = v;
    if not found then raise exception 'That printer was not found.' using errcode = 'P0001'; end if;
  end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'id', v);
end $$;

/* one line for each booked slot with an approved proof; a quantity staff changed is kept */
create function app.print_lines_sync(p_order uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_run uuid;
begin
  select run_id into v_run from app.print_order where id = p_order;
  delete from app.print_order_line l using app.slot_booking b where l.order_id = p_order and b.id = l.booking_id
    and (b.run_id is distinct from v_run or b.status not in ('booked', 'artwork_ok', 'printed') or app.own_prints(b) or not app.booking_ready(b));
  insert into app.print_order_line (order_id, booking_id, label, size, sides, colour, paper, quantity, file_id)
  select p_order, b.id, coalesce(ad.business_name, 'Slot ' || b.number), b.config ->> 'size', b.config ->> 'sides', b.config ->> 'color', b.config ->> 'paper',
    coalesce(case when b.config ->> 'printQuantity' ~ '^[1-9][0-9]{0,5}$' then (b.config ->> 'printQuantity')::integer end, b.quantity, 1),
    -- the file the advertiser saw and approved: the newest one when the proof was sent, or the newest one there is
    (select f.id from app.artwork_file f where f.booking_id = b.id order by (b.proof_sent_at is not null and f.created_at <= b.proof_sent_at) desc, f.created_at desc limit 1)
  from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id
  where b.run_id = v_run and b.status in ('booked', 'artwork_ok', 'printed') and not app.own_prints(b) and app.booking_ready(b)
  on conflict (order_id, booking_id) do update set label = excluded.label, size = excluded.size, sides = excluded.sides, colour = excluded.colour, paper = excluded.paper, file_id = excluded.file_id;
end $$;

create function app.print_order_new(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.run; v uuid;
begin
  select * into r from app.run where id = nullif(p ->> 'run_id', '')::uuid for update;
  if r.id is null then raise exception 'Pick the run.' using errcode = 'P0001'; end if;
  if r.status not in ('planned', 'printing') then raise exception 'This run is past printing.' using errcode = 'P0001'; end if;
  if app.run_open_slots(r.id) >= r.capacity then raise exception 'Nothing is booked on this run yet, so there is nothing to print.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.supplier where id = nullif(p ->> 'supplier_id', '')::uuid and status = 'active') then raise exception 'Pick the printer.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.print_order where run_id = r.id and status <> 'cancelled') then raise exception 'This run has a print order already.' using errcode = 'P0001'; end if;
  insert into app.print_order (run_id, supplier_id, due_on, deliver_to, created_by)
    values (r.id, (p ->> 'supplier_id')::uuid, greatest(r.run_date - app.setting_int('print_due_days', 3), (now() at time zone 'America/Toronto')::date),
      nullif((select value #>> '{}' from app.setting where key = 'print_deliver_to'), ''), p_staff) returning id into v;
  perform app.print_lines_sync(v);
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'id', v);
end $$;

create function app.print_order_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.print_order; v_due date;
begin
  select * into o from app.print_order where id = (p ->> 'id')::uuid for update;
  if o.id is null then raise exception 'That print order was not found.' using errcode = 'P0001'; end if;
  if o.status <> 'draft' then raise exception 'The printer has this order. Cancel it to change it.' using errcode = 'P0001'; end if;
  begin v_due := (p ->> 'due_on')::date; exception when others then v_due := null; end;
  if v_due is null then raise exception 'Pick the date the prints are due.' using errcode = 'P0001'; end if;
  if v_due > (select run_date from app.run where id = o.run_id) then raise exception 'The prints are due on or before the run date.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'supplier_id', '') is not null and not exists (select 1 from app.supplier where id = (p ->> 'supplier_id')::uuid and status = 'active') then raise exception 'Pick the printer.' using errcode = 'P0001'; end if;
  update app.print_order set supplier_id = coalesce(nullif(p ->> 'supplier_id', '')::uuid, supplier_id), paper = nullif(left(btrim(p ->> 'paper'), 300), ''), due_on = v_due,
    deliver_to = nullif(left(btrim(p ->> 'deliver_to'), 500), ''), note = nullif(left(btrim(p ->> 'note'), 2000), ''), updated_at = now() where id = o.id;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true);
end $$;

create function app.print_line_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if coalesce(p ->> 'quantity', '') !~ '^[1-9][0-9]{0,5}$' then raise exception 'Enter how many to print.' using errcode = 'P0001'; end if;
  update app.print_order_line l set quantity = (p ->> 'quantity')::integer from app.print_order o where l.id = (p ->> 'id')::uuid and o.id = l.order_id and o.status = 'draft';
  if not found then raise exception 'The printer has this order. Cancel it to change it.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true);
end $$;

/* the email to the printer, with a fresh private link: every link of an order works until staff make a new one */
create function app.print_mail(p_order uuid, p_code text, p_vars jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.print_order; s app.supplier; v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update app.print_order set link_hashes = link_hashes || encode(sha256(convert_to(v, 'UTF8')), 'hex') where id = p_order returning * into o;
  select * into s from app.supplier where id = o.supplier_id;
  return jsonb_build_array(jsonb_build_object('code', p_code, 'to', s.email, 'dedupe', p_code || ':' || o.id || ':' || left(v, 12),
    'vars', jsonb_build_object('name', coalesce(s.contact_name, s.name), 'number', o.number, 'due_on', o.due_on, 'token', v,
      'total', (select sum(quantity) from app.print_order_line where order_id = o.id), 'files', (select count(*) from app.print_order_line where order_id = o.id)) || p_vars));
end $$;

create function app.print_order_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.print_order; s app.supplier; b app.supplier_bill; v_what text := p ->> 'what'; v_note text := nullif(btrim(left(p ->> 'note', 500)), ''); v_no text; v_today date := (now() at time zone 'America/Toronto')::date; v_mail jsonb := '[]'; v_status text;
begin
  select * into o from app.print_order where id = (p ->> 'id')::uuid for update;
  if o.id is null then raise exception 'That print order was not found.' using errcode = 'P0001'; end if;
  select * into s from app.supplier where id = o.supplier_id;
  if v_what = 'send' then
    if o.status <> 'draft' then raise exception 'This order is with the printer already.' using errcode = 'P0001'; end if;
    if o.deliver_to is null then raise exception 'Add the delivery address first.' using errcode = 'P0001'; end if;
    if o.due_on < v_today then raise exception 'The due date has passed. Pick another one.' using errcode = 'P0001'; end if;
    perform app.print_lines_sync(o.id);
    if not exists (select 1 from app.print_order_line where order_id = o.id) then raise exception 'No proof is approved yet, so there is nothing to print.' using errcode = 'P0001'; end if;
    select string_agg(k.number, ', ' order by k.number) into v_no from app.print_order_line l join app.slot_booking k on k.id = l.booking_id where l.order_id = o.id and l.file_id is null;
    if v_no is not null then raise exception 'No print file is on %. Add it to the booking first.', v_no using errcode = 'P0001'; end if;
    select status into v_status from app.run where id = o.run_id for update;
    -- the same guard as the run page: nothing goes to print with a proof still open unless staff say so
    if v_status = 'planned' then perform app.run_move(jsonb_build_object('id', o.run_id, 'to', 'printing', 'anyway', p ->> 'anyway'));
    elsif v_status <> 'printing' then raise exception 'This run is past printing.' using errcode = 'P0001'; end if;
    update app.print_order set status = 'sent', sent_at = now(), updated_at = now() where id = o.id;
    v_mail := app.print_mail(o.id, 'printer_job_sent', '{}');
  elsif v_what = 'link' then
    if o.status not in ('sent', 'accepted', 'printed', 'shipped') then raise exception 'The printer has no open order here.' using errcode = 'P0001'; end if;
    update app.print_order set link_hashes = '{}' where id = o.id;
    v_mail := app.print_mail(o.id, 'printer_job_sent', '{}');
  elsif v_what = 'agree' then
    if o.status not in ('accepted', 'printed', 'shipped') or o.cost_cents is null or o.agreed_at is not null then raise exception 'There is no cost to agree here.' using errcode = 'P0001'; end if;
    if nullif(p ->> 'cost_cents', '') is not null and p ->> 'cost_cents' <> o.cost_cents::text then raise exception 'The printer changed the cost. Look at it again.' using errcode = 'P0001'; end if;
    update app.print_order set agreed_at = now(), updated_at = now() where id = o.id;
    insert into app.supplier_bill (order_id, supplier_id, billed_on, amount_cents, tax_cents, due_on)
      values (o.id, s.id, v_today, o.cost_cents, case when s.charges_hst then round(o.cost_cents::numeric * app.setting_int('tax_rate_bp', 1300) / 10000)::bigint else 0 end, v_today + s.terms_days) returning * into b;
    perform app.todo_close('print_cost', o.id);
    perform app.todo_open('supplier_bill', b.id, 'Pay ' || to_char((b.amount_cents + b.tax_cents) / 100.0, 'FM$999,990.00') || ' to ' || s.name || ' for ' || o.number, 'admin', '/staff/bills', b.due_on, 2);
    v_mail := app.print_mail(o.id, 'printer_job_update', jsonb_build_object('what', 'agreed', 'amount_cents', o.cost_cents));
  elsif v_what = 'ask' then
    if o.status <> 'accepted' or o.agreed_at is not null then raise exception 'There is no cost to change here.' using errcode = 'P0001'; end if;
    if v_note is null then raise exception 'Say what should change.' using errcode = 'P0001'; end if;
    update app.print_order set status = 'sent', cost_cents = null, ready_on = null, accepted_at = null, updated_at = now() where id = o.id;
    perform app.todo_close('print_cost', o.id);
    v_mail := app.print_mail(o.id, 'printer_job_update', jsonb_build_object('what', 'changes', 'answer', v_note));
  elsif v_what = 'receive' then
    if o.status not in ('accepted', 'printed', 'shipped') then raise exception 'The printer has not accepted this order yet.' using errcode = 'P0001'; end if;
    if o.agreed_at is null then raise exception 'Agree the cost first, so the bill is made.' using errcode = 'P0001'; end if;
    update app.print_order set status = 'received', received_at = now(), updated_at = now() where id = o.id;
    update app.slot_booking k set status = 'printed', updated_at = now() from app.print_order_line l where l.order_id = o.id and k.id = l.booking_id and k.status = 'artwork_ok';
  elsif v_what = 'cancel' then
    if o.status in ('received', 'cancelled') then raise exception 'This order is closed.' using errcode = 'P0001'; end if;
    if o.status <> 'draft' and v_note is null then raise exception 'Say why, so the printer knows.' using errcode = 'P0001'; end if;
    select * into b from app.supplier_bill where order_id = o.id and status <> 'void' for update;
    if b.status = 'paid' then raise exception 'The bill for this order is paid, so it cannot be cancelled.' using errcode = 'P0001'; end if;
    if b.id is not null then
      update app.supplier_bill set status = 'void', voided_at = now() where id = b.id;
      perform app.todo_close('supplier_bill', b.id);
    end if;
    perform app.todo_close('print_cost', o.id);
    if o.status <> 'draft' then v_mail := app.print_mail(o.id, 'printer_job_update', jsonb_build_object('what', 'cancelled', 'answer', v_note)); end if;
    update app.print_order set status = 'cancelled', cancelled_at = now(), cancel_reason = v_note, updated_at = now() where id = o.id;
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  insert into app.activity (kind, summary, url, actor) values ('print', o.number || ': ' || case v_what when 'send' then 'sent to ' || s.name when 'link' then 'new link sent to ' || s.name when 'agree' then 'cost agreed'
    when 'ask' then 'another price asked' when 'receive' then 'prints received' else 'cancelled' end, '/staff/print/' || o.id, p_staff::text);
  perform app.live_bump(array['runs', 'bookings', 'money', 'activity']);
  return jsonb_build_object('ok', true, 'mail', v_mail);
end $$;

create function app.supplier_bill_paid(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.supplier_bill; v_on date; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if coalesce(p ->> 'method', '') not in ('etransfer', 'cheque', 'bank', 'other') then raise exception 'Pick how the money was sent.' using errcode = 'P0001'; end if;
  begin v_on := coalesce(nullif(p ->> 'paid_on', '')::date, v_today); exception when others then raise exception 'Enter the date as YYYY-MM-DD.' using errcode = 'P0001'; end;
  if v_on > v_today then raise exception 'The date paid cannot be in the future.' using errcode = 'P0001'; end if;
  update app.supplier_bill set status = 'paid', method = p ->> 'method', reference = nullif(left(btrim(p ->> 'reference'), 120), ''), paid_on = v_on, paid_by = p_staff where id = (p ->> 'id')::uuid and status = 'to_pay' returning * into b;
  if b.id is null then raise exception 'Only an open bill can be recorded as paid.' using errcode = 'P0001'; end if;
  perform app.todo_close('supplier_bill', b.id);
  insert into app.activity (kind, summary, url, actor) select 'payout', 'Bill paid: ' || s.name || ', ' || o.number, '/staff/bills', p_staff::text from app.supplier s, app.print_order o where s.id = b.supplier_id and o.id = b.order_id;
  perform app.live_bump(array['money', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ staff reads
create function app.suppliers_list() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'contact_name', s.contact_name, 'email', s.email, 'phone', s.phone, 'price_notes', s.price_notes, 'charges_hst', s.charges_hst, 'terms_days', s.terms_days, 'status', s.status,
    'open_orders', (select count(*) from app.print_order o where o.supplier_id = s.id and o.status not in ('received', 'cancelled')), 'orders', (select count(*) from app.print_order o where o.supplier_id = s.id and o.status <> 'cancelled'),
    'late', (select count(*) from app.print_order o where o.supplier_id = s.id and o.late_alerted_at is not null)) order by (s.status = 'ended'), s.name), '[]') from app.supplier s $$;

create function app.print_total(p_order uuid) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(quantity), 0) from app.print_order_line where order_id = p_order $$;
create function app.print_is_late(o app.print_order) returns boolean language sql stable set search_path = app, pg_temp as $$
  select o.status in ('sent', 'accepted', 'printed') and coalesce(greatest(o.ready_on, o.due_on), o.due_on) < (now() at time zone 'America/Toronto')::date $$;

create function app.print_orders_list() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(x order by x ->> 'closed', x ->> 'due_on'), '[]') from (
    select jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status, 'run_id', o.run_id, 'area', a.name, 'run_date', r.run_date, 'supplier', s.name, 'due_on', o.due_on, 'ready_on', o.ready_on, 'total', app.print_total(o.id),
      'cost_cents', o.cost_cents, 'agreed', o.agreed_at is not null, 'late', app.print_is_late(o), 'closed', o.status in ('received', 'cancelled')) x
    from app.print_order o join app.run r on r.id = o.run_id join app.area a on a.id = r.area_id join app.supplier s on s.id = o.supplier_id order by o.created_at desc limit 200) q $$;

create function app.print_order_view(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status, 'run_id', o.run_id, 'area', a.name, 'run_date', r.run_date, 'supplier_id', s.id, 'supplier', s.name, 'supplier_email', s.email, 'supplier_phone', s.phone, 'charges_hst', s.charges_hst,
    'paper', o.paper, 'due_on', o.due_on, 'deliver_to', o.deliver_to, 'note', o.note, 'cost_cents', o.cost_cents, 'agreed_at', o.agreed_at, 'ready_on', o.ready_on, 'printer_note', o.printer_note, 'tracking', o.tracking, 'photo', o.photo_key is not null,
    'sent_at', o.sent_at, 'accepted_at', o.accepted_at, 'printed_at', o.printed_at, 'shipped_at', o.shipped_at, 'received_at', o.received_at, 'cancelled_at', o.cancelled_at, 'cancel_reason', o.cancel_reason, 'late', app.print_is_late(o),
    'total', app.print_total(o.id), 'unready', to_jsonb(app.run_unready(o.run_id)),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'booking_id', l.booking_id, 'number', b.number, 'label', l.label, 'size', l.size, 'sides', l.sides, 'colour', l.colour, 'paper', l.paper, 'quantity', l.quantity, 'file_id', l.file_id) order by l.label), '[]')
      from app.print_order_line l join app.slot_booking b on b.id = l.booking_id where l.order_id = o.id),
    'bill', (select jsonb_build_object('id', b.id, 'status', b.status, 'amount_cents', b.amount_cents, 'tax_cents', b.tax_cents, 'due_on', b.due_on, 'paid_on', b.paid_on) from app.supplier_bill b where b.order_id = o.id and b.status <> 'void'))
  from app.print_order o join app.run r on r.id = o.run_id join app.area a on a.id = r.area_id join app.supplier s on s.id = o.supplier_id where o.id = (p ->> 'id')::uuid $$;

create function app.supplier_bills_list() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('to_pay_cents', (select coalesce(sum(amount_cents + tax_cents), 0) from app.supplier_bill where status = 'to_pay'), 'rows', (select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', b.id, 'order_id', o.id, 'number', o.number, 'supplier', s.name, 'supplier_email', s.email, 'billed_on', b.billed_on, 'amount_cents', b.amount_cents, 'tax_cents', b.tax_cents, 'due_on', b.due_on, 'status', b.status, 'method', b.method,
      'reference', b.reference, 'paid_on', b.paid_on, 'overdue', b.status = 'to_pay' and b.due_on < (now() at time zone 'America/Toronto')::date) x
    from app.supplier_bill b join app.print_order o on o.id = b.order_id join app.supplier s on s.id = b.supplier_id order by (b.status <> 'to_pay'), case when b.status = 'to_pay' then b.due_on end, b.created_at desc limit 200) q)) $$;

create function app.print_photo(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('storage_key', photo_key, 'number', number) from app.print_order where id = (p ->> 'id')::uuid and photo_key is not null $$;

create function app.run_print(p_run uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status, 'due_on', o.due_on, 'ready_on', o.ready_on, 'supplier', s.name, 'late', app.print_is_late(o))
  from app.print_order o join app.supplier s on s.id = o.supplier_id where o.run_id = p_run and o.status <> 'cancelled' $$;
select pg_temp.patch_fn('app.staff_run(jsonb)'::regprocedure, $o$'unready', to_jsonb$o$, $n$'print', app.run_print(r.id), 'unready', to_jsonb$n$);
select pg_temp.patch_fn('app.runs_plan(jsonb)'::regprocedure, $o$'ready', c.ready$o$, $n$'ready', c.ready, 'print', app.run_print(r.id)$n$);
-- a draft follows its run: a new date moves the due date, a skipped run drops the draft
select pg_temp.patch_fn('app.run_date_set(jsonb)'::regprocedure, 'update app.run set run_date = v_day where id = r.id;',
  $n$update app.run set run_date = v_day where id = r.id;
  update app.print_order set due_on = greatest(v_day - app.setting_int('print_due_days', 3), (now() at time zone 'America/Toronto')::date), updated_at = now() where run_id = r.id and status = 'draft';$n$);
select pg_temp.patch_fn('app.run_skip(jsonb)'::regprocedure, $o$update app.run set status = 'skipped'$o$,
  $n$update app.print_order set status = 'cancelled', cancelled_at = now(), cancel_reason = 'The run was skipped', updated_at = now() where run_id = r.id and status = 'draft';
  update app.run set status = 'skipped'$n$);

-- ------------------------------------------------------------------ the printer's page
create function app.print_by_token(p_token text) returns app.print_order language sql stable security definer set search_path = app, pg_temp as $$
  select o.* from app.print_order o join app.supplier s on s.id = o.supplier_id where s.status <> 'ended' and coalesce(o.received_at, o.cancelled_at, now()) > now() - interval '60 days' and p_token ~ '^[0-9a-f]{64}$' and o.link_hashes @> array[encode(sha256(convert_to(p_token, 'UTF8')), 'hex')] $$;

create function app.print_job_view(p_token text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare o app.print_order := app.print_by_token(p_token);
begin
  if o.id is null then return null; end if;
  return (select jsonb_build_object('number', o.number, 'status', o.status, 'printer', s.name, 'area', a.name, 'paper', o.paper, 'due_on', o.due_on, 'deliver_to', o.deliver_to, 'note', o.note, 'cost_cents', o.cost_cents, 'agreed', o.agreed_at is not null,
    'ready_on', o.ready_on, 'printer_note', o.printer_note, 'tracking', o.tracking, 'photo', o.photo_key is not null, 'cancel_reason', o.cancel_reason, 'total', app.print_total(o.id), 'charges_hst', s.charges_hst,
    'lines', case when o.status = 'cancelled' then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('label', l.label, 'size', l.size, 'sides', l.sides, 'colour', l.colour, 'paper', l.paper, 'quantity', l.quantity,
      'file', case when o.status not in ('received', 'cancelled') then l.file_id end, 'file_type', f.content_type, 'file_bytes', f.bytes) order by l.label), '[]') from app.print_order_line l left join app.artwork_file f on f.id = l.file_id where l.order_id = o.id) end)
    from app.supplier s, app.run r join app.area a on a.id = r.area_id where s.id = o.supplier_id and r.id = o.run_id);
end $$;

/* a file of this order, while the order is open */
create function app.print_job_file(p_token text, p_id uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare o app.print_order := app.print_by_token(p_token);
begin
  if o.id is null or o.status in ('draft', 'received', 'cancelled') then return null; end if;
  return (select jsonb_build_object('storage_key', f.storage_key, 'content_type', f.content_type, 'number', o.number || '-' || b.number)
    from app.print_order_line l join app.artwork_file f on f.id = l.file_id join app.slot_booking b on b.id = l.booking_id where l.order_id = o.id and l.file_id = p_id limit 1);
end $$;

create function app.print_job_act(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.print_order := app.print_by_token(p_token); v_what text := p ->> 'what'; v_day date; v_cost bigint; v_name text; v_said text; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if o.id is null then raise exception 'This link does not work any more. Ask AdRunners for a new one.' using errcode = 'P0001'; end if;
  select * into o from app.print_order where id = o.id for update;
  select name into v_name from app.supplier where id = o.supplier_id;
  if v_what in ('accept', 'date') then
    begin v_day := (p ->> 'ready_on')::date; exception when others then v_day := null; end;
    if v_day is null or v_day < v_today or v_day > v_today + 365 then raise exception 'Pick the day the prints will be ready, from today on.' using errcode = 'P0001'; end if;
  end if;
  if v_what = 'accept' then
    if o.status not in ('sent', 'accepted') or o.agreed_at is not null then raise exception 'This order is accepted already.' using errcode = 'P0001'; end if;
    if coalesce(p ->> 'cost_cents', '') !~ '^[1-9][0-9]{0,8}$' or (p ->> 'cost_cents')::bigint > 100000000 then raise exception 'Enter your price before tax.' using errcode = 'P0001'; end if;
    v_cost := (p ->> 'cost_cents')::bigint;
    update app.print_order set status = 'accepted', accepted_at = now(), cost_cents = v_cost, ready_on = v_day, printer_note = nullif(left(btrim(p ->> 'note'), 1000), ''), late_alerted_at = null, updated_at = now() where id = o.id;
    perform app.todo_open('print_cost', o.id, 'Agree the print cost of ' || o.number || ' with ' || v_name, 'ops', '/staff/print/' || o.id, v_today + 1, 1);
    v_said := 'accepted: ' || to_char(v_cost / 100.0, 'FM$999,999,990.00') || ' before tax, ready ' || to_char(v_day, 'Mon FMDD') || case when v_day > o.due_on then ', after the due date' else '' end;
  elsif v_what = 'date' then
    if o.status not in ('accepted', 'printed') then raise exception 'Accept the order first.' using errcode = 'P0001'; end if;
    update app.print_order set ready_on = v_day, late_alerted_at = null, updated_at = now() where id = o.id;
    v_said := 'new ready date ' || to_char(v_day, 'Mon FMDD') || case when v_day > o.due_on then ', after the due date' else '' end;
  elsif v_what = 'printed' then
    if o.status <> 'accepted' or o.agreed_at is null then raise exception 'We agree the cost first, then you print.' using errcode = 'P0001'; end if;
    update app.print_order set status = 'printed', printed_at = now(), updated_at = now() where id = o.id;
    v_said := 'printed';
  elsif v_what = 'shipped' then
    if o.status <> 'printed' then raise exception 'Mark it as printed first.' using errcode = 'P0001'; end if;
    if nullif(btrim(p ->> 'tracking'), '') is null and nullif(p ->> 'photo_key', '') is null then raise exception 'Add a tracking number or a photo of the delivery.' using errcode = 'P0001'; end if;
    update app.print_order set status = 'shipped', shipped_at = now(), tracking = nullif(left(btrim(p ->> 'tracking'), 200), ''), photo_key = nullif(p ->> 'photo_key', ''), updated_at = now() where id = o.id;
    v_said := 'shipped' || coalesce(', tracking ' || nullif(left(btrim(p ->> 'tracking'), 200), ''), ' with a photo');
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  perform app.alert_raise('print_job', o.number || ' ' || case v_what when 'accept' then 'accepted' when 'date' then 'has a new date' else v_what end, v_name || ' ' || v_said || '.', '/staff/print/' || o.id);
  insert into app.activity (kind, summary, url) values ('print', o.number || ': ' || v_name || ' ' || v_said, '/staff/print/' || o.id);
  perform app.live_bump(array['runs', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

create function app.job_print_late() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.print_order; n integer := 0;
begin
  for o in select x.* from app.print_order x where x.late_alerted_at is null and app.print_is_late(x) for update skip locked loop
    update app.print_order set late_alerted_at = now() where id = o.id;
    perform app.alert_raise('print_late', o.number || ' is late', (select s.name || ' had it due on ' || to_char(greatest(o.due_on, o.ready_on), 'Mon FMDD') || ' for the ' || a.name || ' run of ' || to_char(r.run_date, 'Mon FMDD') || '.'
      from app.supplier s, app.run r join app.area a on a.id = r.area_id where s.id = o.supplier_id and r.id = o.run_id), '/staff/print/' || o.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ the books
select pg_temp.patch_fn('app.ledger_extra_due(integer)'::regprocedure, E') q\n  limit greatest(p_limit, 1)', $n$
    union all select 'pbill:' || b.id, 42, b.id::text from app.supplier_bill b where not exists (select 1 from app.journal j where j.source_key = 'pbill:' || b.id)
    union all select 'pbill_void:' || b.id, 43, b.id::text from app.supplier_bill b where b.status = 'void' and exists (select 1 from app.journal j where j.source_key = 'pbill:' || b.id) and not exists (select 1 from app.journal j where j.source_key = 'pbill_void:' || b.id)
    union all select 'pbill_paid:' || b.id, 68, b.id::text from app.supplier_bill b where b.status = 'paid' and not exists (select 1 from app.journal j where j.source_key = 'pbill_paid:' || b.id)) q
  limit greatest(p_limit, 1)$n$);
create function app.ledger_supplier_post(p_key text, p_o integer, p_i uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.supplier_bill; v_name text; v_no text; s integer := case when p_o = 43 then -1 else 1 end;
begin
  select * into b from app.supplier_bill where id = p_i;
  select x.name, o.number into v_name, v_no from app.supplier x, app.print_order o where x.id = b.supplier_id and o.id = b.order_id;
  if p_o in (42, 43) then
    perform app.ledger_post(p_key, case p_o when 42 then 'supplier_bill' else 'supplier_bill_void' end, case p_o when 42 then b.billed_on else (b.voided_at at time zone 'America/Toronto')::date end, v_no, case p_o when 42 then 'Printing by ' else 'Void printing by ' end || v_name,
      jsonb_build_array(jsonb_build_object('a', '5100', 'cents', s * b.amount_cents), jsonb_build_object('a', '1300', 'cents', s * b.tax_cents), jsonb_build_object('a', '2010', 'cents', -s * (b.amount_cents + b.tax_cents), 'party', b.supplier_id)));
  else
    perform app.ledger_post(p_key, 'supplier_bill_paid', b.paid_on, coalesce(b.reference, v_no), 'Bill paid to ' || v_name,
      jsonb_build_array(jsonb_build_object('a', '2010', 'cents', b.amount_cents + b.tax_cents, 'party', b.supplier_id), jsonb_build_object('a', '1010', 'cents', -(b.amount_cents + b.tax_cents))));
  end if;
end $$;
select pg_temp.patch_fn('app.ledger_extra_post(text,integer,text)'::regprocedure, E'  else\n    raise exception ''No posting rule', E'  elsif p_o in (42, 43, 68) then\n    perform app.ledger_supplier_post(p_key, p_o, p_i::uuid);\n  else\n    raise exception ''No posting rule');

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_read:runs_plan' then$o$,
  $n$when 'staff_read:suppliers', 'staff_read:print_orders', 'staff_read:print_order', 'staff_read:supplier_bills', 'staff_read:print_photo' then
      if v_role not in ('admin', 'ops', 'finance') and not v_owner then raise exception 'This is for Operations, Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'suppliers' then app.suppliers_list() when 'print_orders' then app.print_orders_list() when 'print_order' then app.print_order_view(p) when 'supplier_bills' then app.supplier_bills_list() else app.print_photo(p) end;
    when 'ops_do:supplier_save' then return app.supplier_save(p, p_staff);
    when 'ops_do:print_order_new' then return app.print_order_new(p, p_staff);
    when 'ops_do:print_order_save' then return app.print_order_save(p);
    when 'ops_do:print_line_set' then return app.print_line_set(p);
    when 'ops_do:print_order_act' then return app.print_order_act(p, p_staff);
    when 'admin_do:supplier_bill_paid' then return app.supplier_bill_paid(p, p_staff);
    when 'staff_read:runs_plan' then$n$);

revoke all on function app.supplier_save(jsonb, uuid), app.print_lines_sync(uuid), app.print_order_new(jsonb, uuid), app.print_order_save(jsonb), app.print_line_set(jsonb), app.print_mail(uuid, text, jsonb), app.print_order_act(jsonb, uuid),
  app.supplier_bill_paid(jsonb, uuid), app.suppliers_list(), app.print_total(uuid), app.print_is_late(app.print_order), app.print_orders_list(), app.print_order_view(jsonb), app.supplier_bills_list(), app.print_photo(jsonb), app.run_print(uuid),
  app.print_by_token(text), app.print_job_view(text), app.print_job_file(text, uuid), app.print_job_act(text, jsonb), app.job_print_late(), app.ledger_supplier_post(text, integer, uuid) from public, anon, authenticated;
grant execute on function app.print_job_view(text), app.print_job_file(text, uuid), app.print_job_act(text, jsonb), app.job_print_late() to service_role;

update app.schema_marker set version = 95, applied_at = now();
