-- 0198 invoices to anyone, and gift cards (almash REQ-150). See docs/changes/0198_invoices_gift_cards.md.
--   1. Finance writes an invoice to any person or company and sends it with a private page to pay it.
--   2. A gift card is bought, sent and used on a slot. Selling them is off until the owner turns on gift_cards_on.
--   3. Both take money through the payments that exist (card link, e-Transfer, by hand, the bank email) under their own
--      reference, INV-1001 and GIFT-1001, like a tip does. What is paid is always read from app.payment.
--   4. The books: an invoice is income and HST when it is paid, like a slot. A gift card sold is money we owe (2300);
--      it is income and HST when it is used on a slot. Money that nothing asked for waits on 2400.
-- Nothing goes to old rows: no email, notice or alert is made here.
-- locks-ok: new tables, and checks and nullable columns on payment, refund_ask and etransfer_report, all small, read once.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_invoices_gift_cards.sql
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

-- Tables
create sequence app.invoice_no start 1001;
create sequence app.gift_no start 1001;
create table app.invoice (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  number         text not null unique default 'INV-' || nextval('app.invoice_no'),
  public_token   text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') check (length(public_token) = 64),
  status         text not null default 'draft' check (status in ('draft', 'open', 'paid', 'void')),
  advertiser_id  uuid references app.advertiser(id),
  bill_to        text not null check (length(bill_to) between 2 and 120),
  contact_name   text check (length(contact_name) <= 120),
  email          text not null check (email = lower(email) and length(email) <= 200),
  address        text check (length(address) <= 300),
  note           text check (length(note) <= 1000),
  subtotal_cents bigint not null default 0,
  tax_rate_bp    integer not null check (tax_rate_bp between 0 and 10000),
  tax_cents      bigint not null default 0,
  total_cents    bigint not null default 0 check (total_cents = subtotal_cents + tax_cents),
  due_on         date not null,
  sent_at        timestamptz,
  reminded_at    timestamptz,
  paid_at        timestamptz,
  voided_at      timestamptz,
  void_reason    text check (length(void_reason) <= 300),
  created_by     uuid references app.staff(id),
  check (status = 'draft' or status = 'void' or total_cents > 0 and sent_at is not null),
  check ((status = 'paid') = (paid_at is not null)),
  check ((status = 'void') = (voided_at is not null))
);
create index invoice_advertiser on app.invoice (advertiser_id);
create index invoice_created_by on app.invoice (created_by);
create index invoice_email on app.invoice (email);
create index invoice_open on app.invoice (due_on) where status = 'open';
create table app.invoice_line (
  invoice_id uuid not null references app.invoice(id),
  position   integer not null check (position between 1 and 30),
  label      text not null check (length(label) between 1 and 200),
  quantity   numeric(10,2) not null check (quantity > 0),
  unit_cents bigint not null check (unit_cents between -10000000 and 10000000),
  cents      bigint not null check (cents = round(quantity * unit_cents)),
  primary key (invoice_id, position)
);
-- 64 random bits (the two fixed marks of a uuid are left out)
create function app.gift_code_new() returns text language sql volatile set search_path = app, pg_temp as $$ select upper(left(u, 12) || right(u, 4)) from (select replace(gen_random_uuid()::text, '-', '') as u) x $$;
create table app.gift_card (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  number        text not null unique default 'GIFT-' || nextval('app.gift_no'),
  -- What the receiver types. Only the buyer's own page and the receiver's email show it.
  code          text not null unique default app.gift_code_new() check (code ~ '^[0-9A-F]{16}$'),
  public_token  text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') check (length(public_token) = 64),
  status        text not null default 'waiting' check (status in ('waiting', 'active', 'closed')),
  amount_cents  bigint not null check (amount_cents > 0),
  value_cents   bigint not null default 0,
  balance_cents bigint not null default 0,
  buyer_name    text not null check (length(buyer_name) between 2 and 120),
  buyer_email   text not null check (buyer_email = lower(buyer_email) and length(buyer_email) <= 200),
  to_name       text check (length(to_name) <= 120),
  to_email      text check (to_email = lower(to_email) and length(to_email) <= 200),
  message       text check (length(message) <= 500),
  send_on       date,
  activated_at  timestamptz,
  closed_at     timestamptz,
  close_reason  text check (length(close_reason) <= 300),
  -- never more on it than what was paid for it, and never below zero
  check (value_cents between 0 and amount_cents),
  check (balance_cents between 0 and value_cents),
  check (status = 'active' or balance_cents = 0)
);
create index gift_card_buyer on app.gift_card (buyer_email);
create index gift_card_to on app.gift_card (to_email);
-- Every change of a balance. 'books' is money that moves between the liability and a loss, with the balance as it is.
create table app.gift_move (
  id           uuid primary key default gen_random_uuid(),
  gift_id      uuid not null references app.gift_card(id),
  at           timestamptz not null default now(),
  kind         text not null check (kind in ('load', 'use', 'back', 'out', 'books')),
  cents        bigint not null check (cents <> 0),
  left_cents   bigint not null check (left_cents >= 0),
  booking_id   uuid references app.slot_booking(id),
  payment_id   uuid references app.payment(id)
);
create index gift_move_gift on app.gift_move (gift_id, at desc);
create index gift_move_booking on app.gift_move (booking_id);
create index gift_move_payment on app.gift_move (payment_id);
alter table app.invoice enable row level security;
alter table app.invoice_line enable row level security;
alter table app.gift_card enable row level security;
alter table app.gift_move enable row level security;

-- a slot paid with a gift card: no person and no bank stands behind the row, the card does
alter table app.payment drop constraint payment_method_check, drop constraint payment_check3,
  add constraint payment_method_check check (method in ('card', 'cash', 'etransfer', 'cheque', 'bank', 'other', 'gift_card')),
  add constraint payment_check3 check (kind <> 'manual' or method <> 'card' and (recorded_by is not null or bank_reference is not null or method = 'gift_card'));
alter table app.refund_ask alter column booking_id drop not null;
alter table app.etransfer_report alter column booking_id drop not null;

insert into app.ledger_account (code, name, type, cra_line, note) values
  ('2300', 'Gift cards not used yet', 'liability', null, 'Gift cards sold and paid, less what was used. Income and HST are booked when a card is used on a slot'),
  ('4030', 'Invoiced services revenue', 'revenue', '101', 'Invoices written by Finance, booked when they are paid');
insert into app.setting (key, value, label, section, is_public) values
  ('gift_cards_on', 'false', 'Gift cards: sell them on the site and in the app. Cards that are sold keep working when this is off', 'payments', true),
  ('gift_min_cents', '2500', 'Gift cards: the smallest amount', 'payments', true),
  ('gift_max_cents', '100000', 'Gift cards: the largest amount', 'payments', true);
insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) values
  ('invoice_paid', 'An invoice is paid', 'money', '{admin,finance}', 'normal', 'money', true, false, 'Nothing to do: the receipt is sent and the books follow.'),
  ('gift_card_sold', 'A gift card is sold', 'money', '{admin,finance}', 'normal', 'money', true, false, 'Nothing to do: the card works and its email is on its way.');

-- What is paid. A payment lost in a dispute is money that is gone, as a refund is.
create function app.side_money(p_ref text, out gross bigint, out net bigint, out lost bigint) language sql stable set search_path = app, pg_temp as $$
  select coalesce(sum(y.captured_cents), 0)::bigint, coalesce(sum(y.captured_cents - case when l.lost then y.captured_cents else y.refunded_cents end), 0)::bigint, coalesce(sum(y.captured_cents) filter (where l.lost), 0)::bigint
    from app.payment y cross join lateral (select exists (select 1 from app.payment_dispute d where d.payment_id = y.id and d.status = 'lost') as lost) l
   where y.reference = p_ref and y.kind in ('charge', 'manual') and y.status = 'succeeded' $$;
-- One way to look at what a reference stands for, an invoice or a gift card. owed_cents is what may still be paid on it.
create function app.side_item(p_ref text) returns table (kind text, id uuid, number text, state text, names text[], person text, email text, advertiser_id uuid, asked_cents bigint, owed_cents bigint, extra_cents bigint, url text, page text)
language sql stable set search_path = app, pg_temp as $$
  select 'invoice', i.id, i.number, i.status, array_remove(array[i.bill_to, i.contact_name], null), coalesce(i.contact_name, i.bill_to), i.email, i.advertiser_id, i.total_cents,
      case when i.status = 'open' then greatest(0, i.total_cents - m.net) else 0 end, greatest(0, m.net - case when i.status = 'void' then 0 else i.total_cents end), '/staff/invoices/' || i.id, '/invoice/' || i.public_token
    from app.invoice i cross join lateral app.side_money(i.number) m where i.number = p_ref
  union all
  select 'gift', g.id, g.number, g.status, array[g.buyer_name], g.buyer_name, g.buyer_email, null, g.amount_cents,
      case when g.status = 'waiting' then greatest(0, g.amount_cents - m.net) else 0 end, greatest(0, m.net - case when g.status = 'closed' then 0 else g.amount_cents end), '/staff/gift-cards#' || g.number, '/gift-cards/' || g.public_token
    from app.gift_card g cross join lateral app.side_money(g.number) m where g.number = p_ref $$;
-- asked back and not sent yet
create function app.side_asked(p_ref text) returns bigint language sql stable set search_path = app, pg_temp as $$
  select coalesce(sum(a.amount_cents), 0)::bigint from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = p_ref and a.status in ('waiting', 'approved') $$;
-- Before any payment row of it is locked, so two ways to pay never wait on each other.
create function app.side_lock(p_ref text) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  perform 1 from app.invoice where number = p_ref for update;
  perform 1 from app.gift_card where number = p_ref for update;
end $$;
create function app.side_mail(p_code text, p_to text, p_dedupe text, p_vars jsonb, p_at timestamptz default now()) returns void language sql set search_path = app, pg_temp as $$
  insert into app.notice (audience, code, vars, dedupe, created_at)
  select 'distributor', p_code, jsonb_build_object('mail', jsonb_build_object('code', p_code, 'to', p_to, 'dedupe', p_dedupe, 'vars', jsonb_strip_nulls(p_vars))), p_dedupe, p_at where p_to is not null
  on conflict (dedupe) do nothing $$;
-- the mail of a gift waits for its day
select pg_temp.patch_fn('app.notices_due(integer)'::regprocedure, $o$where n.state = 'queued' and n.held_for is null$o$, $n$where n.state = 'queued' and n.held_for is null and n.created_at <= now()$n$);

create function app.gift_code_words(p_code text) returns text language sql immutable set search_path = app, pg_temp as $$ select regexp_replace(p_code, '(.{4})(?=.)', '\1-', 'g') $$;
create function app.gift_deliver(g app.gift_card, p_key text) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  perform app.side_mail('gift_delivered', g.to_email, 'gift:' || g.id || ':' || p_key, jsonb_build_object('name', g.to_name, 'from', g.buyer_name, 'message', g.message, 'amount_cents', g.balance_cents, 'code', app.gift_code_words(g.code), 'path', '/gift-cards#balance'),
    case when g.send_on is null then now() else greatest(now(), (g.send_on + time '09:00') at time zone 'America/Toronto') end);
end $$;

-- The money of an invoice or a gift card moved: everything that follows reads the end result.
create function app.side_sync(p_ref text, y app.payment, p_in boolean, p_back bigint) returns void language plpgsql set search_path = app, pg_temp as $$
declare i app.invoice; g app.gift_card; m record; s record; v_new bigint; v_take bigint; v_gap bigint; v_first boolean := false; v_path text;
begin
  perform app.side_lock(p_ref);
  select * into m from app.side_money(p_ref);
  select * into i from app.invoice where number = p_ref;
  if i.id is not null then
    if i.status = 'open' and m.net >= i.total_cents then  -- what is here, not what once came in
      update app.invoice set status = 'paid', paid_at = now(), updated_at = now() where id = i.id returning * into i;
      perform app.todo_close('invoice_overdue', i.id);
      perform app.alert_raise('invoice_paid', i.number || ' is paid', i.bill_to || ', ' || app.money_text(i.total_cents), '/staff/invoices/' || i.id);
    elsif i.status = 'paid' and m.gross < i.total_cents then  -- a payment was taken back
      update app.invoice set status = 'open', paid_at = null, updated_at = now() where id = i.id returning * into i;
    end if;
  else
    select * into g from app.gift_card where number = p_ref;
    if g.id is null then return; end if;
    v_new := case when g.status = 'closed' then 0 when g.status = 'waiting' and m.net < g.amount_cents then 0 else least(g.amount_cents, greatest(m.net, 0)) end;
    if g.status = 'waiting' and v_new = g.amount_cents then
      v_first := g.activated_at is null;
      update app.gift_card set status = 'active', value_cents = v_new, balance_cents = v_new, activated_at = coalesce(activated_at, now()), updated_at = now() where id = g.id returning * into g;
      insert into app.gift_move (gift_id, kind, cents, left_cents, payment_id) values (g.id, 'load', v_new, v_new, y.id);
    elsif g.status = 'active' and v_new < g.value_cents then
      v_take := least(g.value_cents - v_new, g.balance_cents); v_gap := g.value_cents - v_new - v_take;
      update app.gift_card set value_cents = v_new, balance_cents = balance_cents - v_take, updated_at = now(),
        status = case when v_new > 0 then 'active' when m.gross < amount_cents then 'waiting' else 'closed' end, closed_at = case when v_new = 0 and m.gross >= amount_cents then now() end,
        close_reason = case when v_new = 0 and m.gross >= amount_cents then case when m.lost > 0 then 'The card payment was lost in a dispute' else 'Refunded' end end where id = g.id returning * into g;
      if v_take > 0 then insert into app.gift_move (gift_id, kind, cents, left_cents, payment_id) values (g.id, 'out', -v_take, g.balance_cents, y.id); end if;
      -- lost in a dispute: what was still owed on the card softens the loss. Refunded after it was used: the used part is the loss
      if m.lost > 0 and v_take > 0 then insert into app.gift_move (gift_id, kind, cents, left_cents, payment_id) values (g.id, 'books', v_take, g.balance_cents, y.id);
      elsif m.lost = 0 and v_gap > 0 then insert into app.gift_move (gift_id, kind, cents, left_cents, payment_id) values (g.id, 'books', -v_gap, g.balance_cents, y.id); end if;
      if v_gap > 0 then perform app.todo_open('gift_gap', g.id, app.money_text(v_gap) || ' of ' || g.number || ' was used and its money went back: decide with the buyer', 'finance', '/staff/gift-cards#' || g.number, (now() at time zone 'America/Toronto')::date, 1); end if;
    end if;
    -- a card that does not work sends no gift email later, and one that is paid again gets its email again
    if g.status <> 'active' then delete from app.notice where state = 'queued' and code = 'gift_delivered' and dedupe like 'gift:' || g.id || ':%'; end if;
  end if;
  select * into s from app.side_item(p_ref);
  update app.payment_request set status = 'canceled' where reference = p_ref and status = 'open' and kind = 'charge' and amount_cents <> s.owed_cents and payment_id is distinct from y.id
    and not (y.kind = 'charge' and intent_id is not distinct from y.intent_id);
  if s.extra_cents > 0 then
    perform app.todo_open('side_extra', s.id, app.money_text(s.extra_cents) || ' came in for ' || s.number || ' that it did not ask for: refund it', 'finance', s.url, (now() at time zone 'America/Toronto')::date, 1);
  else perform app.todo_close('side_extra', s.id); end if;
  v_path := case when s.kind = 'invoice' and s.state = 'draft' then null else s.page end;
  if p_in and v_first then
    perform app.side_mail('gift_bought', g.buyer_email, 'paid:' || y.id, jsonb_build_object('name', g.buyer_name, 'number', g.number, 'amount_cents', g.amount_cents, 'method', y.method, 'to_name', coalesce(g.to_name, g.to_email), 'from_on', g.send_on, 'path', v_path));
    if g.to_email is not null then perform app.gift_deliver(g, 'first'); end if;
    perform app.alert_raise('gift_card_sold', g.number || ' is sold: ' || app.money_text(g.amount_cents), null, '/staff/gift-cards#' || g.number);
  elsif p_in then
    perform app.side_mail('payer_payment_received', s.email, 'paid:' || y.id, jsonb_build_object('name', s.person, 'number', s.number, 'what', s.kind, 'amount_cents', y.captured_cents, 'method', y.method, 'balance_cents', nullif(s.owed_cents, 0), 'waiting', case when s.extra_cents > 0 then 'yes' end, 'path', v_path));
  end if;
  if p_back > 0 then
    perform app.side_mail('payer_refund', s.email, 'refund:' || y.id || ':' || y.refunded_cents, jsonb_build_object('name', s.person, 'number', s.number, 'what', s.kind, 'amount_cents', p_back, 'message', case when y.card_last4 is not null then 'the card ending in ' || y.card_last4 end, 'path', v_path));
  end if;
  if p_in or p_back > 0 then
    insert into app.activity (kind, summary, url) values ('payment', case when p_in then app.money_text(y.captured_cents) || ' came in for ' else app.money_text(p_back) || ' went back for ' end || s.number, s.url);
  end if;
  perform app.live_bump(array['money', 'activity']);
end $$;
create function app.side_payment() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'succeeded' then perform app.side_sync(new.reference, new, true, 0); end if;
  elsif new.status is distinct from old.status or new.captured_cents <> old.captured_cents or new.refunded_cents <> old.refunded_cents then
    perform app.side_sync(new.reference, new, new.status = 'succeeded' and old.status <> 'succeeded', greatest(0, new.refunded_cents - old.refunded_cents));
  end if;
  return null;
end $$;
create trigger payment_side after insert or update of status, captured_cents, refunded_cents on app.payment for each row
  when (new.kind in ('charge', 'manual') and (new.reference like 'INV-%' or new.reference like 'GIFT-%')) execute function app.side_payment();
create function app.side_dispute() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payment;
begin
  select * into y from app.payment where id = new.payment_id;
  if y.reference like 'INV-%' or y.reference like 'GIFT-%' then perform app.side_sync(y.reference, y, false, 0); end if;
  return null;
end $$;
create trigger payment_dispute_side after insert or update of status on app.payment_dispute for each row when (new.status = 'lost') execute function app.side_dispute();
select pg_temp.patch_fn('app.disputes_view()'::regprocedure, $o$'number', (select number from app.slot_booking where id = app.dispute_booking(d))$o$,
  $n$'number', coalesce((select number from app.slot_booking where id = app.dispute_booking(d)), (select reference from app.payment where id = d.payment_id))$n$);

-- Money that comes in by a card link or an event of the processor: our row first, and a closed link that was paid is still counted.
select pg_temp.patch_fn('app.payreq_settle(uuid,jsonb)'::regprocedure, $o$  select * into r from app.payment_request where id = p_id for update;$o$, $n$  perform app.side_lock((select reference from app.payment_request where id = p_id));
  select * into r from app.payment_request where id = p_id for update;$n$);
select pg_temp.patch_fn('app.payreq_settle(uuid,jsonb)'::regprocedure, $o$exists (select 1 from app.tip where reference = r.reference) then$o$, $n$(exists (select 1 from app.tip where reference = r.reference) or exists (select 1 from app.side_item(r.reference))) then$n$);
select pg_temp.patch_fn('app.payment_intent_event(jsonb)'::regprocedure, $o$    perform 1 from app.slot_booking where number = v_row.reference for update;$o$, $n$    perform 1 from app.slot_booking where number = v_row.reference for update;
    perform app.side_lock(v_row.reference);$n$);
select pg_temp.patch_fn('app.refund_event(jsonb)'::regprocedure, $o$  select * into v_parent from app.payment$o$, $n$  perform app.side_lock(y.reference) from app.payment y where y.kind in ('charge', 'hold') and (y.intent_id = p ->> 'intent_id' or y.charge_id = p ->> 'charge_id');
  select * into v_parent from app.payment$n$);
select pg_temp.patch_fn('app.pay_view(text)'::regprocedure, $o$    where f.token_sha256 = p_token_sha256))$o$, $n$    where f.token_sha256 = p_token_sha256), (
    select jsonb_build_object('side', s.kind, 'number', s.number, 'reference', s.number, 'token', split_part(s.page, '/', 3), 'status', case when s.state in ('void', 'closed') then 'cancelled' else s.state end, 'name', s.names[1], 'total_cents', f.amount_cents,
      'held', false, 'paid_up', s.state in ('paid', 'active'), 'paid_before_cents', case when f.status = 'open' then greatest(0, s.asked_cents - s.owed_cents) else 0 end)
    from app.payment_request f cross join lateral app.side_item(f.reference) s where f.token_sha256 = p_token_sha256))$n$);

-- A payment a person, the bank email or an e-Transfer report records. What it does to the invoice or the card is in side_sync.
create function app.side_manual(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare s record; v_cents bigint; v_id uuid;
begin
  perform app.side_lock(p ->> 'ref');
  select * into s from app.side_item(p ->> 'ref');
  if s.id is null then raise exception 'That was not found.' using errcode = 'P0001'; end if;
  if s.state = 'draft' then raise exception 'Send the invoice first, so the receipt has something to stand on.' using errcode = 'P0001'; end if;
  if s.state in ('void', 'closed') then raise exception '% is closed, so no money can go on it.', s.number using errcode = 'P0001'; end if;
  if s.owed_cents = 0 then raise exception '% is paid in full.', s.number using errcode = 'P0001'; end if;
  begin v_cents := round(nullif(app._amount_text(p ->> 'amount'), '')::numeric * 100); exception when others then v_cents := null; end;
  if coalesce(v_cents, 0) <= 0 then raise exception 'Enter the amount received, in dollars.' using errcode = 'P0001'; end if;
  if v_cents > s.owed_cents then raise exception 'Only % is open on %. Record up to that amount.', app.money_text(s.owed_cents), s.number using errcode = 'P0001'; end if;
  if coalesce(p ->> 'method', '') not in ('cash', 'etransfer', 'cheque', 'bank', 'other') then raise exception 'Choose how the payment was made.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.payment where reference = s.number and kind = 'charge' and status = 'pending' and updated_at > now() - interval '1 hour') then raise exception 'A card payment on % is being checked. Try again when it is settled.', s.number using errcode = 'P0001'; end if;
  perform app._bank_hand_check(p, s.kind || ':' || s.id, s.number, v_cents);
  begin
    v_id := app.manual_payment_record(p_staff, jsonb_build_object('reference', s.number, 'party_id', s.advertiser_id, 'amount_cents', v_cents, 'method', p ->> 'method', 'note', nullif(btrim(left(p ->> 'note', 500)), '')));
  exception when sqlstate '42501' or sqlstate '22023' then raise exception '%', sqlerrm using errcode = 'P0001';
  end;
  return jsonb_build_object('ok', true, 'id', v_id, 'left_cents', s.owed_cents - v_cents);
end $$;
-- Recorded by mistake: taken back, with the books turned round, the way the payment of a slot is (0184).
create function app.side_take_back(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare y app.payment; s record; g app.gift_card; l app.journal; r app.staff; v_limit bigint; v_reason text := btrim(regexp_replace(coalesce(p ->> 'reason', ''), '\s+', ' ', 'g'));
begin
  if length(v_reason) not between 5 and 300 then raise exception 'Say why it is taken back, in 5 to 300 letters. The payer reads it.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  perform app.side_lock((select reference from app.payment where id = (p ->> 'payment_id')::uuid));
  select * into y from app.payment where id = (p ->> 'payment_id')::uuid for update;
  select * into s from app.side_item(y.reference);
  if s.id is null or y.kind <> 'manual' then raise exception 'Only a payment that was recorded by hand or from a bank email is taken back here. A card payment is refunded.' using errcode = 'P0001'; end if;
  if y.status <> 'succeeded' then raise exception 'This payment was taken back already.' using errcode = 'P0001'; end if;
  if y.refunded_cents > 0 or exists (select 1 from app.refund_ask where payment_id = y.id and status in ('waiting', 'approved')) then raise exception 'A refund was asked or made on this payment, so it stays as it is. Finish or decline the refund first.' using errcode = 'P0001'; end if;
  select * into r from app.staff where id = p_staff;
  select max_cents into v_limit from app.manual_payment_limit where role = r.role;
  if not r.owner and y.amount_cents > coalesce(v_limit, 0) then raise exception 'Your role can put right up to % at a time. Ask an administrator.', app.money_text(coalesce(v_limit, 0)) using errcode = 'P0001'; end if;
  -- extra that is already asked back does not cover this one
  if s.kind = 'gift' and s.extra_cents - app.side_asked(s.number) < y.captured_cents then
    select * into g from app.gift_card where id = s.id;
    if g.status = 'active' and g.balance_cents < g.value_cents then raise exception '% was used already, so its payment stays. Talk to an Admin.', g.number using errcode = 'P0001'; end if;
  end if;
  update app.notice set state = 'done', vars = '{}' where state = 'queued' and dedupe = 'paid:' || y.id;
  update app.payment set status = 'canceled', error = left('Taken back: ' || v_reason, 300), updated_at = now() where id = y.id;
  if s.kind = 'gift' then update app.gift_card set activated_at = null where id = s.id and status = 'waiting'; end if;
  select * into l from app.journal where source_key = 'pay:' || y.id;
  if l.id is not null then
    perform app.ledger_post('payback:' || y.id, 'payment_back', (now() at time zone 'America/Toronto')::date, l.ref, left('Payment put right on ' || y.reference || ': ' || v_reason, 300),
      (select jsonb_agg(jsonb_build_object('a', x.account_code, 'party', x.party_id, 'cents', x.credit_cents - x.debit_cents)) from app.journal_line x where x.journal_id = l.id), p_staff);
  end if;
  update app.bank_receipt set status = 'ignored', payment_ref = null, payer_of = null, how = 'by a person', settled_by = p_staff, settled_at = now(), note = left('Taken back from ' || y.reference || ': ' || v_reason, 500) where payment_ref = y.id::text;
  update app.etransfer_report set status = 'closed', payment_id = null, note = left('The payment was taken back: ' || v_reason, 500) where payment_id = y.id;
  update app.bank_line set status = 'open', match_kind = null, match_id = null, note = null, matched_at = null, matched_by = null where match_kind = 'payment' and match_id = y.id;
  select * into s from app.side_item(y.reference);
  perform app.side_mail('payer_payment_corrected', s.email, 'takeback:' || y.id, jsonb_build_object('name', s.person, 'number', s.number, 'what', s.kind, 'amount_cents', y.amount_cents, 'reason', v_reason, 'balance_cents', nullif(s.owed_cents, 0), 'path', s.page));
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payment.take_back', y.id::text, jsonb_build_object('reference', y.reference, 'amount_cents', y.amount_cents, 'reason', v_reason));
  insert into app.activity (kind, summary, url, actor) values ('payment', app.money_text(y.amount_cents) || ' taken back on ' || y.reference, s.url, p_staff::text);
  return jsonb_build_object('ok', true, 'left_cents', s.owed_cents);
end $$;

-- e-Transfer: "I sent it", found, not found, and the bank email
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, 'declare f app.payment_request;', 'declare s record; f app.payment_request;');
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, $o$  if b.id is null then raise exception 'This link$o$, $n$  perform app.side_lock(f.reference);
  select * into s from app.side_item(f.reference);
  if b.id is null and s.id is null then raise exception 'This link$n$);
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, $o$  if f.status = 'paid' or$o$, $n$  if s.state in ('void', 'closed') then raise exception '% is closed, so there is nothing to pay.', s.number using errcode = 'P0001'; end if;
  if f.status = 'paid' or s.owed_cents = 0 or$n$);
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, $o$'The advertiser says they sent '$o$, $n$case when s.id is null then 'The advertiser' else s.names[1] end || ' says they sent '$n$);
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, $o$'The advertiser says an e-Transfer is on its way for ' || f.reference, '/staff/bookings/' || b.id$o$, $n$case when s.id is null then 'The advertiser' else s.names[1] end || ' says an e-Transfer is on its way for ' || f.reference, coalesce(s.url, '/staff/bookings/' || b.id)$n$);
select pg_temp.patch_fn('app.etransfer_found(uuid,uuid,text)'::regprocedure, $o$perform app.tip_manual(v, p_staff); else$o$, $n$perform app.tip_manual(v, p_staff);
  elsif r.booking_id is null then perform app.side_manual(v || jsonb_build_object('ref', r.reference, 'note', replace(v ->> 'note', 'The advertiser', 'The payer')), p_staff); else$n$);
create function app._side_etransfer_no(r app.etransfer_report, p_reason text, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare s record;
begin
  perform app.side_lock(r.reference);
  select * into s from app.side_item(r.reference);
  if s.owed_cents = 0 then raise exception 'Nothing is open to pay on %, so there is no e-Transfer to send again. Close it with a note.', s.number using errcode = 'P0001'; end if;
  if exists (select 1 from app.bank_receipt x cross join lateral app._bank_candidates(x) k where x.status = 'new' and k.item = s.kind || ':' || s.id and (k.by_number or k.name_full or k.fits and cardinality(app._bank_numbers(x.memo)) = 0)) then
    raise exception 'A bank email that may be for % waits on Reconciliation. Settle that one first, so nobody pays twice.', s.number using errcode = 'P0001'; end if;
  update app.etransfer_report set status = 'not_found', decided_by = p_staff, decided_at = now(), told = p_reason where id = r.id;
  perform app.todo_close('etransfer_check', r.id);
  perform app.side_mail('payer_etransfer_not_found', s.email, 'etransfer:' || r.id, jsonb_build_object('name', s.person, 'number', s.number, 'what', s.kind, 'amount_cents', r.amount_cents, 'reason', p_reason, 'path', s.page));
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'etransfer.not_found', s.number, jsonb_strip_nulls(jsonb_build_object('reason', p_reason, 'left_cents', s.owed_cents)));
  insert into app.activity (kind, summary, url, actor) values ('payment', 'The e-Transfer for ' || s.number || ' did not work: the payer was told', s.url, p_staff::text);
  perform app.live_bump(array['money', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'left_cents', s.owed_cents);
end $$;
select pg_temp.patch_fn('app._etransfer_no(jsonb,uuid)'::regprocedure, $o$r.status <> 'waiting' then raise exception 'That e-Transfer is already settled.' using errcode = 'P0001'; end if;$o$, $n$r.status <> 'waiting' then raise exception 'That e-Transfer is already settled.' using errcode = 'P0001'; end if;
    if r.booking_id is null then return app._side_etransfer_no(r, v_reason, p_staff); end if;$n$);
select pg_temp.patch_fn('app._bank_numbers(text)'::regprocedure, $o$(AR[ -]?[0-9]{3,}(?:[ -]?TIP[ -]?[0-9]*)?)$o$, $n$(AR[ -]?[0-9]{3,}(?:[ -]?TIP[ -]?[0-9]*)?|(?:INV|GIFT)[ -]?[0-9]{4,})$n$);
select pg_temp.patch_fn('app._bank_owed()'::regprocedure, $o$t.created_at > now() - interval '60 days'$o$, $n$t.created_at > now() - interval '60 days'
  union all
  select s.kind || ':' || s.id, s.number, s.names, s.owed_cents, null, s.url from (select number from app.invoice where status = 'open' union all select number from app.gift_card where status = 'waiting' and created_at > now() - interval '60 days') o cross join lateral app.side_item(o.number) s where s.owed_cents > 0$n$);
select pg_temp.patch_fn('app._bank_paid(date)'::regprocedure, $o$y.created_at >= p_since::timestamp at time zone 'America/Toronto'$o$, $n$y.created_at >= p_since::timestamp at time zone 'America/Toronto'
  union all
  select s.kind || ':' || s.id, y.reference, s.names, y.captured_cents, (y.created_at at time zone 'America/Toronto')::date, coalesce(y.bank_reference, (select e.bank_reference from app.etransfer_report e where e.payment_id = y.id and e.bank_reference is not null limit 1),
           (select w from regexp_split_to_table(upper(coalesce(y.note, '')), '[^A-Z0-9]+') w where length(w) between 8 and 40 and w ~ '[0-9]' and w ~ '[A-Z]' limit 1)), y.id::text
    from app.payment y cross join lateral app.side_item(y.reference) s
   where (y.reference like 'INV-%' or y.reference like 'GIFT-%') and y.kind = 'manual' and y.method in ('etransfer', 'bank', 'other') and y.status = 'succeeded' and y.created_at >= p_since::timestamp at time zone 'America/Toronto'$n$);
select pg_temp.patch_fn('app._bank_stop(app.bank_receipt,text)'::regprocedure, $o$  if p_item like 'tip:%' then$o$, $n$  if p_item like 'invoice:%' or p_item like 'gift:%' then
    return (select case when exists (select 1 from app.payment y where y.reference = o.number and y.kind = 'charge' and y.status = 'pending' and y.updated_at > now() - interval '1 hour') then 'A card payment on ' || o.number || ' is being checked.'
      when exists (select 1 from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = o.number and a.status in ('waiting', 'approved')) then 'A refund on ' || o.number || ' is not finished.' end
      from (select number from app.invoice where id = split_part(p_item, ':', 2)::uuid union all select number from app.gift_card where id = split_part(p_item, ':', 2)::uuid) o);
  end if;
  if p_item like 'tip:%' then$n$);
select pg_temp.patch_fn('app._bank_record(text,bigint,date,text,uuid)'::regprocedure, $o$  else v := app.slot_manual_payment$o$, $n$  elsif p_item like 'invoice:%' or p_item like 'gift:%' then
    v := app.side_manual(v || jsonb_build_object('ref', (select number from app.invoice where id = v_id union all select number from app.gift_card where id = v_id)), p_staff);
  else v := app.slot_manual_payment$n$);

-- anyone orders a gift card under any name and amount with no person looking, so money reaches one only by its number or by a person
select pg_temp.patch_fn('app._bank_judge(app.bank_receipt)'::regprocedure, $o$  v_who := app._bank_typed(r, o.number, o.names);$o$, $n$  if cardinality(v_nums) = 0 and o.item like 'gift:%' then return v_fit || jsonb_build_object('do', 'ask', 'why', 'It may be for a gift card, and the message does not name its number. A person decides.'); end if;
  v_who := app._bank_typed(r, o.number, o.names);$n$);
select pg_temp.patch_fn('app._bank_pick(uuid,text,text)'::regprocedure, $o$  if not (k.by_number or k.name_full) then$o$, $n$  if k.item like 'gift:%' and not k.by_number then raise exception 'A gift card is matched by its number.' using errcode = 'P0001'; end if;
  if not (k.by_number or k.name_full) then$n$);

-- Refunds. The ask, the approval and "sent by hand" are the ones of a slot.
create function app.side_refund_ask(p jsonb, p_staff uuid, p_admin boolean) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare s record; g app.gift_card; y app.payment; a app.refund_ask; v_cents bigint; v_left bigint; v_now boolean; v_free bigint; v_reason text := btrim(left(coalesce(p ->> 'reason', ''), 500));
begin
  perform app.side_lock(p ->> 'ref');
  select * into s from app.side_item(p ->> 'ref');
  if s.id is null then raise exception 'That was not found.' using errcode = 'P0001'; end if;
  if length(v_reason) < 3 then raise exception 'Write why this refund is made.' using errcode = 'P0001'; end if;
  begin v_cents := round(nullif(app._amount_text(p ->> 'amount'), '')::numeric * 100); exception when others then v_cents := null; end;
  if coalesce(v_cents, 0) <= 0 then raise exception 'Enter the amount to refund, in dollars.' using errcode = 'P0001'; end if;
  v_free := greatest(0, s.extra_cents - app.side_asked(s.number));  -- extra that is not asked back already
  if s.kind = 'gift' and v_cents > v_free then
    select * into g from app.gift_card where id = s.id;
    if g.status = 'closed' then raise exception '% has no money to give back.', g.number using errcode = 'P0001'; end if;
    -- a card that only part of the money came in for never worked: what came in goes back as it is
    if g.status = 'active' then
    if g.balance_cents < g.value_cents then raise exception '% was used, so it is not refunded. What is left on it stays good.', g.number using errcode = 'P0001'; end if;
    if v_cents <> g.value_cents then raise exception 'A gift card is refunded as a whole: %.', app.money_text(g.value_cents) using errcode = 'P0001'; end if;
    end if;
  end if;
  select q.* into y from app.payment q where q.reference = s.number and q.kind in ('charge', 'manual') and q.status = 'succeeded' and not q.disputed and q.captured_cents - q.refunded_cents > 0
    and (nullif(p ->> 'payment_id', '') is null or q.id = (p ->> 'payment_id')::uuid)
    order by q.captured_cents - q.refunded_cents - coalesce((select sum(k.amount_cents) from app.refund_ask k where k.payment_id = q.id and k.status in ('waiting', 'approved')), 0) >= v_cents desc, q.kind, q.created_at desc limit 1 for update;
  if y.id is null then raise exception 'There is no payment on % to refund.', s.number using errcode = 'P0001'; end if;
  v_left := y.captured_cents - y.refunded_cents - coalesce((select sum(amount_cents) from app.refund_ask where payment_id = y.id and status in ('waiting', 'approved')), 0);
  if v_cents > v_left then raise exception 'Refund up to % of this payment. Each payment is refunded on its own.', app.money_text(greatest(v_left, 0)) using errcode = 'P0001'; end if;
  -- an unused card is given back only by an Admin; the rest follows the limit of a slot
  v_now := v_cents <= app.setting_int('refund_finance_limit_cents', 50000) and (p_admin or s.kind = 'invoice' or v_cents <= v_free);
  insert into app.refund_ask (payment_id, amount_cents, reason, asked_by, by_hand, status, decided_by, decided_at)
    values (y.id, v_cents, v_reason, p_staff, y.kind = 'manual', case when v_now then 'approved' else 'waiting' end, case when v_now then p_staff end, case when v_now then now() end) returning * into a;
  if not v_now then
    perform app.alert_raise('refund_approval', 'Refund waits for approval: ' || s.number, app.money_text(v_cents), '/staff/approvals?on=' || a.id);
    perform app.live_bump(array['money']);
    return jsonb_build_object('ready', false, 'ask_id', a.id);
  end if;
  return app.refund_ready(a);
end $$;
-- A slot that was paid with a gift card gets its money back on that card, at once: no money leaves the business.
create function app.gift_return(a app.refund_ask, y app.payment) returns void language plpgsql set search_path = app, pg_temp as $$
declare g app.gift_card;
begin
  select * into g from app.gift_card where id = (select gift_id from app.gift_move where payment_id = y.id and kind = 'use') for update;
  if g.status is distinct from 'active' or g.balance_cents + a.amount_cents > g.value_cents then raise exception 'The gift card % is closed, so this cannot go back on it. Ask an Admin.', g.number using errcode = 'P0001'; end if;
  insert into app.payment (reference, party_id, kind, method, status, amount_cents, currency, parent_id, recorded_by) values (y.reference, y.party_id, 'refund', 'gift_card', 'succeeded', a.amount_cents, y.currency, y.id, a.decided_by);
  update app.payment set updated_at = now(), refunded_cents = refunded_cents + a.amount_cents where id = y.id;
  update app.refund_ask set status = 'done' where id = a.id;
  update app.gift_card set balance_cents = balance_cents + a.amount_cents, updated_at = now() where id = g.id returning * into g;
  insert into app.gift_move (gift_id, kind, cents, left_cents, booking_id, payment_id) values (g.id, 'back', a.amount_cents, g.balance_cents, a.booking_id, y.id);
  perform app.live_bump(array['money', 'bookings']);
end $$;
select pg_temp.patch_fn('app.refund_ready(app.refund_ask)'::regprocedure, $o$  if not a.by_hand then$o$, $n$  if y.method = 'gift_card' then
    perform app.gift_return(a, y);
    return jsonb_build_object('ready', false, 'to_card', true, 'ask_id', a.id);
  end if;
  if not a.by_hand then$n$);
select pg_temp.patch_fn('app.refund_ready(app.refund_ask)'::regprocedure, $o$'number', b.number$o$, $n$'number', y.reference$n$);
select pg_temp.patch_fn('app.refund_ready(app.refund_ask)'::regprocedure, $o$ || b.number || $o$, $n$ || y.reference || $n$);
select pg_temp.patch_fn('app.refund_ready(app.refund_ask)'::regprocedure, $o$'/staff/bookings/' || b.id$o$, $n$coalesce('/staff/bookings/' || b.id, (select url from app.side_item(y.reference)))$n$);
select pg_temp.patch_fn('app.refund_decide(jsonb)'::regprocedure, $o$  select * into a from app.refund_ask where id = (p ->> 'id')::uuid for update;$o$, $n$  perform app.side_lock((select z.reference from app.refund_ask r join app.payment z on z.id = r.payment_id where r.id = (p ->> 'id')::uuid));
  select * into a from app.refund_ask where id = (p ->> 'id')::uuid for update;$n$);
select pg_temp.patch_fn('app.refund_sent(jsonb)'::regprocedure, $o$  select * into a from app.refund_ask where id = (p ->> 'id')::uuid for update;$o$, $n$  perform app.side_lock((select z.reference from app.refund_ask r join app.payment z on z.id = r.payment_id where r.id = (p ->> 'id')::uuid));
  select * into a from app.refund_ask where id = (p ->> 'id')::uuid for update;$n$);
select pg_temp.patch_fn('app.staff_approvals()'::regprocedure, $o$ a join app.slot_booking b on b.id = a.booking_id
    join app.advertiser ad$o$, $n$ a join app.payment p on p.id = a.payment_id left join app.slot_booking b on b.id = a.booking_id left join lateral app.side_item(p.reference) i on true
    left join app.advertiser ad$n$);
select pg_temp.patch_fn('app.staff_approvals()'::regprocedure, $o$'number', b.number, 'business_name', ad.business_name,$o$, $n$'number', p.reference, 'business_name', coalesce(ad.business_name, i.names[1]), 'url', coalesce('/staff/bookings/' || b.id, i.url),$n$);
select pg_temp.patch_fn('app.staff_approvals()'::regprocedure, $o$ where y.reference = b.number and$o$, $n$ where y.reference = p.reference and$n$);
select pg_temp.patch_fn('app.internal_approvals()'::regprocedure, $o$from app.refund_ask r join app.slot_booking b on b.id = r.booking_id$o$, $n$from app.refund_ask r join app.payment p on p.id = r.payment_id left join app.slot_booking b on b.id = r.booking_id$n$);
select pg_temp.patch_fn('app.internal_approvals()'::regprocedure, $o$'Refund on ' || b.number$o$, $n$'Refund on ' || p.reference$n$);
select pg_temp.patch_fn('app.staff_desk(uuid,text)'::regprocedure, $o$b.number || coalesce(', ' || a.reason, ''), '/staff/approvals', a.created_at, null::date from app.refund_ask a join app.slot_booking b on b.id = a.booking_id$o$, $n$b.reference || coalesce(', ' || a.reason, ''), '/staff/approvals', a.created_at, null::date from app.refund_ask a join app.payment b on b.id = a.payment_id$n$);

-- Invoices
create function app.invoice_json(i app.invoice) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('id', i.id, 'number', i.number, 'token', i.public_token, 'status', i.status, 'bill_to', i.bill_to, 'contact_name', i.contact_name, 'email', i.email, 'address', i.address, 'note', i.note,
    'subtotal_cents', i.subtotal_cents, 'tax_cents', i.tax_cents, 'tax_rate_bp', i.tax_rate_bp, 'total_cents', i.total_cents, 'paid_cents', m.net, 'owed_cents', case when i.status = 'open' then greatest(0, i.total_cents - m.net) else 0 end,
    'due_on', i.due_on, 'late', i.status = 'open' and i.due_on < (now() at time zone 'America/Toronto')::date, 'created_at', i.created_at, 'sent_at', i.sent_at, 'reminded_at', i.reminded_at, 'paid_at', i.paid_at, 'voided_at', i.voided_at, 'void_reason', i.void_reason,
    'etransfer', app.etransfer_public(i.number),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('label', l.label, 'quantity', l.quantity, 'unit_cents', l.unit_cents, 'cents', l.cents) order by l.position), '[]') from app.invoice_line l where l.invoice_id = i.id))
  from app.side_money(i.number) m $$;
create function app.side_payments(p_ref text) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'kind', y.kind, 'method', y.method, 'status', y.status, 'cents', y.captured_cents, 'refunded_cents', y.refunded_cents, 'card', nullif(concat_ws(' ', y.card_brand, y.card_last4), ''), 'note', y.note, 'at', y.created_at,
        'can_take_back', y.kind = 'manual' and y.status = 'succeeded' and y.refunded_cents = 0) order by y.created_at desc), '[]') from app.payment y where y.reference = p_ref and y.kind in ('charge', 'manual') and y.captured_cents > 0),
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'amount_cents', a.amount_cents, 'reason', a.reason, 'status', a.status, 'by_hand', a.by_hand, 'at_bank', a.refund_id is not null and a.status = 'approved', 'at', a.created_at) order by a.created_at desc), '[]')
      from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = p_ref),
    'extra_cents', (select extra_cents from app.side_item(p_ref))) $$;
create function app.invoice_save(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare i app.invoice; x jsonb; v_lines jsonb; v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_name text := btrim(regexp_replace(coalesce(p ->> 'bill_to', ''), '\s+', ' ', 'g')); v_contact text := nullif(btrim(left(p ->> 'contact_name', 120)), '');
  ad app.advertiser; v_due date; v_n integer := 0; v_q numeric; v_u numeric; v_sub bigint := 0; v_tax bigint; v_label text; v_rate integer := coalesce(app.setting_int('tax_rate_bp'), 1300);
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'Enter the email address the invoice goes to.' using errcode = 'P0001'; end if;
  select * into ad from app.advertiser where email = v_email and deleted_at is null;
  if v_name = '' then v_name := coalesce(ad.business_name, ad.contact_name, (select business_name from app.referral_partner where lower(email) = v_email limit 1), (select name from app.distributor where lower(email) = v_email limit 1), ''); end if;
  if length(v_name) not between 2 and 120 then raise exception 'Write who the invoice is for.' using errcode = 'P0001'; end if;
  begin v_due := (p ->> 'due_on')::date; exception when others then v_due := null; end;
  if v_due is null then raise exception 'Choose the day it is due.' using errcode = 'P0001'; end if;
  begin v_lines := case jsonb_typeof(p -> 'lines') when 'array' then p -> 'lines' else (p ->> 'lines')::jsonb end; exception when others then v_lines := null; end;
  if jsonb_typeof(v_lines) is distinct from 'array' or jsonb_array_length(v_lines) = 0 then raise exception 'Add at least one line.' using errcode = 'P0001'; end if;
  if jsonb_array_length(v_lines) > 30 then raise exception 'An invoice has 30 lines at most.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'id', '') is not null then
    select * into i from app.invoice where id = (p ->> 'id')::uuid for update;
    if i.id is null then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
    if i.status <> 'draft' then raise exception '% was sent, so it stays as it is. Void it and make a copy to change it.', i.number using errcode = 'P0001'; end if;
    update app.invoice set bill_to = v_name, contact_name = v_contact, email = v_email, address = nullif(btrim(left(p ->> 'address', 300)), ''), note = nullif(btrim(left(p ->> 'note', 1000)), ''), due_on = v_due, advertiser_id = ad.id, updated_at = now() where id = i.id;
    delete from app.invoice_line where invoice_id = i.id;
  else
    insert into app.invoice (bill_to, contact_name, email, address, note, due_on, advertiser_id, tax_rate_bp, created_by) values (v_name, v_contact, v_email, nullif(btrim(left(p ->> 'address', 300)), ''), nullif(btrim(left(p ->> 'note', 1000)), ''), v_due, ad.id, v_rate, p_staff) returning * into i;
  end if;
  for x in select * from jsonb_array_elements(v_lines) loop
    v_n := v_n + 1; v_label := btrim(regexp_replace(coalesce(x ->> 'label', ''), '\s+', ' ', 'g'));
    if length(v_label) not between 1 and 200 then raise exception 'Line %: say what it is for.', v_n using errcode = 'P0001'; end if;
    begin v_q := app._amount_text(x ->> 'quantity')::numeric; exception when others then v_q := null; end;
    if v_q is null or v_q <= 0 or v_q > 1000000 or v_q <> round(v_q, 2) then raise exception 'Line %: enter how many, like 1 or 2.5.', v_n using errcode = 'P0001'; end if;
    begin v_u := app._amount_text(x ->> 'unit')::numeric; exception when others then v_u := null; end;
    if v_u is null or abs(v_u) > 100000 or v_u <> round(v_u, 2) then raise exception 'Line %: enter the price of one, in dollars.', v_n using errcode = 'P0001'; end if;
    insert into app.invoice_line (invoice_id, position, label, quantity, unit_cents, cents) values (i.id, v_n, v_label, v_q, v_u * 100, round(v_q * v_u * 100));
    v_sub := v_sub + round(v_q * v_u * 100);
  end loop;
  if v_sub <= 0 then raise exception 'The lines add up to nothing to pay. Check the prices.' using errcode = 'P0001'; end if;
  v_tax := round(v_sub * v_rate / 10000.0);
  if v_sub + v_tax > 10000000 then raise exception 'One invoice goes up to $100,000. Split it in two.' using errcode = 'P0001'; end if;
  -- the button pressed twice: the same bill to the same address is made once
  if nullif(p ->> 'id', '') is null then
    perform pg_advisory_xact_lock(hashtextextended('invoice:' || v_email, 0));
    select o.number into v_label from app.invoice o where o.id <> i.id and o.email = v_email and o.status <> 'void' and o.created_at > now() - interval '10 minutes'
      and (select jsonb_agg(jsonb_build_array(l.label, l.quantity, l.unit_cents) order by l.position) from app.invoice_line l where l.invoice_id = o.id)
        = (select jsonb_agg(jsonb_build_array(l.label, l.quantity, l.unit_cents) order by l.position) from app.invoice_line l where l.invoice_id = i.id) limit 1;
    if v_label is not null then raise exception 'You made this invoice just now: %. Nothing was made twice.', v_label using errcode = 'P0001'; end if;
  end if;
  update app.invoice set tax_rate_bp = v_rate, subtotal_cents = v_sub, tax_cents = v_tax, total_cents = v_sub + v_tax where id = i.id returning * into i;
  if p ->> 'send' in ('true', 'on') then return app.invoice_act(jsonb_build_object('id', i.id, 'what', 'send'), p_staff); end if;
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'id', i.id, 'number', i.number);
end $$;
create function app.invoice_act(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare i app.invoice; v_what text := p ->> 'what'; v_id uuid; v_reason text := btrim(regexp_replace(coalesce(p ->> 'reason', ''), '\s+', ' ', 'g')); v_today date := (now() at time zone 'America/Toronto')::date; s record;
begin
  select * into i from app.invoice where id = (p ->> 'id')::uuid for update;
  if i.id is null then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
  select * into s from app.side_item(i.number);
  if v_what = 'send' then
    if i.status <> 'draft' then raise exception '% was sent already.', i.number using errcode = 'P0001'; end if;
    if i.due_on < v_today then raise exception 'The day it is due has passed. Choose a new one first.' using errcode = 'P0001'; end if;
    update app.invoice set status = 'open', sent_at = now(), updated_at = now() where id = i.id;
    perform app.side_mail('payer_invoice', i.email, 'invoice:' || i.id, jsonb_build_object('name', s.person, 'number', i.number, 'amount_cents', i.total_cents, 'due_on', i.due_on, 'message', i.note, 'items', (select string_agg(label, ', ' order by position) from app.invoice_line where invoice_id = i.id and position <= 3), 'path', s.page));
  elsif v_what = 'remind' then
    if i.status <> 'open' then raise exception 'Only an open invoice gets a reminder.' using errcode = 'P0001'; end if;
    if app.etransfer_waiting(i.number) then raise exception 'They say an e-Transfer is on its way. Answer that on Reconciliation first.' using errcode = 'P0001'; end if;
    if coalesce(i.reminded_at, i.sent_at) > now() - interval '20 hours' then raise exception 'They had an email about it less than a day ago. Wait until tomorrow.' using errcode = 'P0001'; end if;
    update app.invoice set reminded_at = now(), updated_at = now() where id = i.id;
    perform app.side_mail('payer_invoice_reminder', i.email, 'invoice_remind:' || i.id || ':' || v_today, jsonb_build_object('name', s.person, 'number', i.number, 'amount_cents', s.owed_cents, 'due_on', i.due_on, 'waiting', case when i.due_on < v_today then 'yes' end, 'path', s.page));
    perform app.todo_close('invoice_overdue', i.id);
  elsif v_what = 'void' then
    if i.status = 'void' then raise exception '% is void already.', i.number using errcode = 'P0001'; end if;
    if length(v_reason) not between 3 and 300 then raise exception 'Say why it is void, in 3 to 300 letters.' using errcode = 'P0001'; end if;
    if (select net from app.side_money(i.number)) > 0 then raise exception '% has money on it. Refund it or take the payment back first.', i.number using errcode = 'P0001'; end if;
    if app.etransfer_waiting(i.number) then raise exception 'They say an e-Transfer is on its way. Answer that on Reconciliation first.' using errcode = 'P0001'; end if;
    if exists (select 1 from app.payment where reference = i.number and kind = 'charge' and status = 'pending' and updated_at > now() - interval '1 hour') then raise exception 'A card payment on % is being checked. Try again when it is settled.', i.number using errcode = 'P0001'; end if;
    update app.invoice set status = 'void', voided_at = now(), void_reason = v_reason, paid_at = null, updated_at = now() where id = i.id;
    update app.payment_request set status = 'canceled' where reference = i.number and status = 'open';
    update app.notice set state = 'done', vars = '{}' where state = 'queued' and (dedupe = 'invoice:' || i.id or dedupe like 'invoice\_remind:' || i.id || ':%');
    perform app.todo_close('invoice_overdue', i.id);
    if i.status in ('open', 'paid') then perform app.side_mail('payer_invoice_void', i.email, 'invoice_void:' || i.id, jsonb_build_object('name', s.person, 'number', i.number, 'amount_cents', i.total_cents, 'reason', v_reason, 'path', s.page)); end if;
  elsif v_what = 'copy' then
    insert into app.invoice (bill_to, contact_name, email, address, note, due_on, advertiser_id, tax_rate_bp, subtotal_cents, tax_cents, total_cents, created_by)
      values (i.bill_to, i.contact_name, i.email, i.address, i.note, greatest(i.due_on, v_today + 14), i.advertiser_id, i.tax_rate_bp, i.subtotal_cents, i.tax_cents, i.total_cents, p_staff) returning id into v_id;
    insert into app.invoice_line (invoice_id, position, label, quantity, unit_cents, cents) select v_id, position, label, quantity, unit_cents, cents from app.invoice_line where invoice_id = i.id;
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'invoice.' || v_what, i.number, jsonb_strip_nulls(jsonb_build_object('total_cents', i.total_cents, 'reason', nullif(v_reason, ''))));
  insert into app.activity (kind, summary, url, actor) values ('invoice', i.number || case v_what when 'send' then ' was sent' when 'remind' then ' got a reminder' when 'void' then ' is void' else ' was copied' end, '/staff/invoices/' || i.id, p_staff::text);
  perform app.live_bump(array['money', 'activity']);
  return jsonb_build_object('ok', true, 'id', coalesce(v_id, i.id), 'number', i.number);
end $$;
create function app.invoice_public(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.invoice_json(i) - 'id' - 'reminded_at' - 'created_at' || jsonb_build_object('hst_number', nullif(app.setting_text('hst_number'), '')) from app.invoice i where i.public_token = p_token and i.sent_at is not null $$;
-- a pay link for what is open, for an invoice or a gift card that waits for its money
create function app.side_link(p_ref text, p_sha text, p_reason text) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare s record; v_id uuid;
begin
  if coalesce(p_sha, '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  select * into s from app.side_item(p_ref);
  if s.owed_cents = 0 then return jsonb_build_object('nothing_due', true); end if;
  if exists (select 1 from app.payment where reference = p_ref and kind = 'charge' and status = 'pending' and updated_at > now() - interval '1 hour') then raise exception 'Your payment is being checked. Please do not pay again. We email you when it is done.' using errcode = 'P0001'; end if;
  update app.payment_request set status = 'canceled' where reference = p_ref and status = 'open';
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at) values (p_sha, p_ref, s.advertiser_id, 'charge', s.owed_cents, p_reason, now() + interval '2 hours') returning id into v_id;
  return jsonb_build_object('payreq_id', v_id, 'reference', p_ref, 'amount_cents', s.owed_cents, 'currency', 'cad', 'page', s.page, 'party', jsonb_build_object('id', coalesce(s.advertiser_id, s.id), 'email', s.email, 'name', s.person),
    'customer_id', (select customer_id from app.payment_customer where party_id = coalesce(s.advertiser_id, s.id)));
end $$;
create function app.invoice_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice;
begin
  select * into i from app.invoice where public_token = p ->> 'token' and sent_at is not null for update;
  if i.id is null then raise exception 'That invoice was not found.' using errcode = 'P0001'; end if;
  if i.status = 'void' then raise exception 'This invoice was taken back, so there is nothing to pay.' using errcode = 'P0001'; end if;
  return app.side_link(i.number, p ->> 'token_sha256', 'Invoice ' || i.number);
end $$;

-- Gift cards
create function app.gift_hold(g app.gift_card) returns boolean language sql stable set search_path = app, pg_temp as $$
  select exists (select 1 from app.payment where reference = g.number and disputed and status = 'succeeded')
    or coalesce((select sum(a.amount_cents) from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = g.number and a.status in ('waiting', 'approved')), 0) > (select extra_cents from app.side_item(g.number)) $$;
create function app.gift_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.gift_card; v_cents bigint; v_today date := (now() at time zone 'America/Toronto')::date; v_name text := btrim(regexp_replace(coalesce(p ->> 'buyer_name', ''), '\s+', ' ', 'g')); v_email text := lower(btrim(coalesce(p ->> 'buyer_email', '')));
  v_to text := nullif(lower(btrim(coalesce(p ->> 'to_email', ''))), ''); v_on date; v_min integer := app.setting_int('gift_min_cents', 2500); v_max integer := app.setting_int('gift_max_cents', 100000); c_mail constant text := '^[^@\s]+@[^@\s]+\.[^@\s]+$';
begin
  if not app.setting_bool('gift_cards_on', false) then raise exception 'Gift cards are not on sale right now.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'token', '') is not null then
    select * into g from app.gift_card where public_token = p ->> 'token' for update;
    if g.id is null then raise exception 'That gift card was not found.' using errcode = 'P0001'; end if;
  else
    begin v_cents := round(nullif(app._amount_text(p ->> 'amount'), '')::numeric * 100); exception when others then v_cents := null; end;
    if v_cents is null then raise exception 'Enter the amount of the card, in dollars.' using errcode = 'P0001'; end if;
    if v_cents < v_min or v_cents > v_max then raise exception 'A gift card is % to %.', app.money_text(v_min), app.money_text(v_max) using errcode = 'P0001'; end if;
    if length(v_name) not between 2 and 120 then raise exception 'Write your name. The card says who it is from.' using errcode = 'P0001'; end if;
    if v_email !~ c_mail or length(v_email) > 200 then raise exception 'Enter your email address. Your receipt goes there.' using errcode = 'P0001'; end if;
    if v_to is not null and (v_to !~ c_mail or length(v_to) > 200) then raise exception 'Check the email address of the person who gets the card.' using errcode = 'P0001'; end if;
    if length(coalesce(p ->> 'message', '')) > 500 then raise exception 'Keep the message under 500 letters.' using errcode = 'P0001'; end if;
    begin v_on := nullif(p ->> 'send_on', '')::date; exception when others then raise exception 'Check the day to send it.' using errcode = 'P0001'; end;
    if v_on is not null and (v_to is null or v_on < v_today or v_on > v_today + 365) then raise exception 'Choose a day to send it from today to one year ahead, and who gets it.' using errcode = 'P0001'; end if;
    insert into app.gift_card (amount_cents, buyer_name, buyer_email, to_name, to_email, message, send_on)
      values (v_cents, v_name, v_email, nullif(btrim(left(p ->> 'to_name', 120)), ''), v_to, nullif(btrim(p ->> 'message'), ''), nullif(v_on, v_today)) returning * into g;
  end if;
  if g.status = 'closed' then raise exception 'This gift card is closed.' using errcode = 'P0001'; end if;
  return app.side_link(g.number, p ->> 'token_sha256', 'Gift card ' || g.number);
end $$;
create function app.gift_json(g app.gift_card) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('number', g.number, 'status', g.status, 'held', g.status = 'active' and app.gift_hold(g), 'amount_cents', g.amount_cents, 'balance_cents', g.balance_cents, 'owed_cents', (select owed_cents from app.side_item(g.number)),
    'buyer_name', g.buyer_name, 'to_name', g.to_name, 'message', g.message, 'send_on', g.send_on, 'created_at', g.created_at, 'activated_at', g.activated_at, 'closed_at', g.closed_at, 'etransfer', app.etransfer_public(g.number),
    'moves', (select coalesce(jsonb_agg(jsonb_build_object('at', m.at, 'kind', m.kind, 'cents', m.cents, 'left_cents', m.left_cents) order by m.at desc), '[]') from app.gift_move m where m.gift_id = g.id and m.kind <> 'books')) $$;
create function app.gift_public(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.gift_json(g) || jsonb_build_object('token', g.public_token, 'to_email', g.to_email, 'code', case when g.status = 'active' then app.gift_code_words(g.code) end) from app.gift_card g where g.public_token = p_token $$;
-- 'on': on sale. 'use': not on sale, and a card that was sold still pays for a slot. 'off': nobody sees a word about them.
create function app.gift_cards_state() returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when app.setting_bool('gift_cards_on', false) then 'on' when exists (select 1 from app.gift_card where status = 'active' and balance_cents > 0) then 'use' else 'off' end $$;
-- O for 0 and I or L for 1 are what people type
create function app.gift_by_code(p_code text) returns uuid language sql stable set search_path = app, pg_temp as $$
  select id from app.gift_card where code = regexp_replace(translate(upper(left(coalesce(p_code, ''), 60)), 'OIL', '011'), '[^0-9A-Z]', '', 'g') $$;
create function app.gift_balance(p_code text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare g app.gift_card;
begin
  select * into g from app.gift_card where id = app.gift_by_code(p_code);
  if g.id is null then raise exception 'That code does not match a gift card. Check the 16 letters and numbers.' using errcode = 'P0001'; end if;
  if g.status = 'waiting' then raise exception 'This gift card is not paid yet, so it cannot be used.' using errcode = 'P0001'; end if;
  if g.status = 'closed' then raise exception 'This gift card is closed.' using errcode = 'P0001'; end if;
  return jsonb_build_object('balance_cents', g.balance_cents, 'held', app.gift_hold(g));
end $$;
-- Use a card on the slot of an open pay link (the terms are signed and the amount is checked there). It takes what is open,
-- or all that is left on the card, and opens the next link for the rest. The slot is locked first, then the card, so a card is spent once.
create function app.gift_use(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare f app.payment_request; b app.slot_booking; g app.gift_card; ad app.advertiser; v_cents bigint; v_pay uuid; v_left bigint; v_id uuid; v_problem text;
begin
  select * into f from app.payment_request where token_sha256 = p ->> 'token_sha256' and kind = 'charge';
  if f.id is null then raise exception 'That payment link was not found.' using errcode = 'P0001'; end if;
  select * into b from app.slot_booking where number = f.reference for update;
  if b.id is null then raise exception 'A gift card pays for a slot. Pay this one another way.' using errcode = 'P0001'; end if;
  select * into f from app.payment_request where id = f.id for update;
  if f.status <> 'open' or f.expires_at <= now() or f.amount_cents <> app.booking_balance(b.id) then raise exception 'This payment page is no longer open. Start again from your request.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'next_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  if b.status not in ('quoted', 'booked', 'artwork_ok', 'printed', 'delivered') then raise exception 'There is nothing to pay on this request.' using errcode = 'P0001'; end if;
  if b.status = 'quoted' then
    v_problem := app.run_problem(b.id);
    if b.terms_accepted_at is null then raise exception 'Sign the advertising terms to pay.' using errcode = 'P0001'; end if;
    if v_problem is not null then raise exception '%', v_problem using errcode = 'P0001'; end if;
  end if;
  if app.held_cents(b.number) > 0 or exists (select 1 from app.payment y where y.reference = b.number and y.kind = 'charge' and y.status = 'pending' and y.updated_at > now() - interval '1 hour') then
    raise exception 'A card payment on this slot is being checked. Please wait for it, so nothing is paid twice.' using errcode = 'P0001'; end if;
  select * into g from app.gift_card where id = app.gift_by_code(p ->> 'code') for update;
  if g.id is null then raise exception 'That code does not match a gift card. Check the 16 letters and numbers.' using errcode = 'P0001'; end if;
  if g.status = 'waiting' then raise exception 'This gift card is not paid yet, so it cannot be used.' using errcode = 'P0001'; end if;
  if g.status = 'closed' then raise exception 'This gift card is closed.' using errcode = 'P0001'; end if;
  if app.gift_hold(g) then raise exception 'This gift card is on hold while its payment is looked at. Write to us and a person helps.' using errcode = 'P0001'; end if;
  if g.balance_cents = 0 then raise exception 'This gift card is used up.' using errcode = 'P0001'; end if;
  v_cents := least(g.balance_cents, f.amount_cents);
  perform set_config('app.gift_id', g.id::text, true);
  v_pay := (app.slot_manual_payment(jsonb_build_object('id', b.id, 'method', 'gift_card', 'amount', to_char(v_cents / 100.0, 'FM999999990.00'), 'note', 'Gift card ' || g.number)) ->> 'id')::uuid;
  perform set_config('app.gift_id', '', true);
  update app.gift_card set balance_cents = balance_cents - v_cents, updated_at = now() where id = g.id returning * into g;
  insert into app.gift_move (gift_id, kind, cents, left_cents, booking_id, payment_id) values (g.id, 'use', -v_cents, g.balance_cents, b.id, v_pay);
  perform app.side_mail('gift_used', coalesce(g.to_email, g.buyer_email), 'gift_used:' || v_pay, jsonb_build_object('name', case when g.to_email is null then g.buyer_name else g.to_name end, 'amount_cents', v_cents, 'balance_cents', nullif(g.balance_cents, 0), 'number', g.number, 'path', '/gift-cards#balance'));
  v_left := app.booking_balance(b.id);
  if v_left = 0 then return jsonb_build_object('nothing_due', true, 'used_cents', v_cents, 'card_left_cents', g.balance_cents, 'token', b.public_token); end if;
  select * into ad from app.advertiser where id = b.advertiser_id;
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at) values (p ->> 'next_sha256', b.number, b.advertiser_id, 'charge', v_left, f.reason, now() + interval '2 hours') returning id into v_id;
  return jsonb_build_object('payreq_id', v_id, 'reference', b.number, 'amount_cents', v_left, 'currency', 'cad', 'used_cents', v_cents, 'card_left_cents', g.balance_cents, 'token', b.public_token,
    'party', jsonb_build_object('id', ad.id, 'email', ad.email, 'name', coalesce(ad.contact_name, ad.business_name, '')), 'customer_id', (select customer_id from app.payment_customer where party_id = ad.id));
end $$;
-- the method counts only while gift_use holds the card: no form can name it
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $o$not in ('cash', 'etransfer', 'cheque', 'bank', 'other') then$o$, $n$not in ('cash', 'etransfer', 'cheque', 'bank', 'other') and not (p ->> 'method' = 'gift_card' and coalesce(current_setting('app.gift_id', true), '') <> '') then$n$);
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $o$case when v_staff is null then$o$, $n$case when p ->> 'method' = 'gift_card' then 'Paid with a gift card: ' when v_staff is null then$n$);
select pg_temp.patch_fn('app.manual_payment_record(uuid,jsonb)'::regprocedure, $o$if p_staff is null and v_bank is not null then$o$, $n$if p_staff is null and (v_bank is not null or p ->> 'method' = 'gift_card' and coalesce(current_setting('app.gift_id', true), '') <> '') then$n$);
select pg_temp.patch_fn('app.manual_payment_record(uuid,jsonb)'::regprocedure, $o$not in ('cash', 'etransfer', 'cheque', 'bank', 'other') then$o$, $n$not in ('cash', 'etransfer', 'cheque', 'bank', 'other') and not (p ->> 'method' = 'gift_card' and coalesce(current_setting('app.gift_id', true), '') <> '') then$n$);
select pg_temp.patch_fn('app.payment_fix(jsonb,uuid)'::regprocedure, $o$  if y.status <> 'succeeded' then$o$, $n$  if y.method = 'gift_card' then raise exception 'This was paid with a gift card. Refund it, and it goes back on the card.' using errcode = 'P0001'; end if;
  if y.status <> 'succeeded' then$n$);
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $o$'can_fix', y.kind = 'manual' and$o$, $n$'can_fix', y.kind = 'manual' and y.method <> 'gift_card' and$n$);
select pg_temp.patch_fn('app.slot_payment_notice()'::regprocedure, $o$'card_last4', new.card_last4)$o$, $n$'card_last4', new.card_last4, 'gift', case when new.method = 'gift_card' then 'yes' end)$n$);
create function app.gift_act(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare g app.gift_card; v_to text := nullif(lower(btrim(coalesce(p ->> 'to_email', ''))), ''); v_reason text := btrim(regexp_replace(coalesce(p ->> 'reason', ''), '\s+', ' ', 'g'));
begin
  select * into g from app.gift_card where id = (p ->> 'id')::uuid for update;
  if g.id is null then raise exception 'That gift card was not found.' using errcode = 'P0001'; end if;
  if p ->> 'what' = 'send' then
    if g.status <> 'active' or g.balance_cents = 0 then raise exception 'Only a card with money on it is sent.' using errcode = 'P0001'; end if;
    if v_to is not null and v_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Check the email address.' using errcode = 'P0001'; end if;
    if coalesce(v_to, g.to_email) is null then raise exception 'Write the email address it goes to.' using errcode = 'P0001'; end if;
    if not app.rate_check('gift_send:' || g.id, 3, '1 hour') then raise exception 'This card was just sent. Wait an hour before you send it again.' using errcode = 'P0001'; end if;
    update app.notice set state = 'done', vars = '{}' where state = 'queued' and dedupe = 'gift:' || g.id || ':first';
    update app.gift_card set to_email = coalesce(v_to, to_email), send_on = null, updated_at = now() where id = g.id returning * into g;
    perform app.gift_deliver(g, 'again:' || extract(epoch from clock_timestamp())::bigint);
  elsif p ->> 'what' = 'cancel' then
    if g.status <> 'waiting' then raise exception 'Only an order that is not paid is closed here. A paid card is refunded.' using errcode = 'P0001'; end if;
    if length(v_reason) not between 3 and 300 then raise exception 'Say why it is closed, in 3 to 300 letters.' using errcode = 'P0001'; end if;
    if (select net from app.side_money(g.number)) > 0 then raise exception '% has money on it. Take the payment back or refund it first.', g.number using errcode = 'P0001'; end if;
    if app.etransfer_waiting(g.number) then raise exception 'They say an e-Transfer is on its way. Answer that on Reconciliation first.' using errcode = 'P0001'; end if;
    update app.gift_card set status = 'closed', closed_at = now(), close_reason = v_reason, updated_at = now() where id = g.id;
    update app.payment_request set status = 'canceled' where reference = g.number and status = 'open';
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'gift_card.' || (p ->> 'what'), g.number, jsonb_strip_nulls(jsonb_build_object('new_address', v_to is not null, 'reason', nullif(v_reason, ''))));
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'number', g.number);
end $$;

-- The staff pages
create function app.invoices_view(p jsonb) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('tax_rate_bp', coalesce(app.setting_int('tax_rate_bp'), 1300), 'rows', (select coalesce(jsonb_agg(app.invoice_json(i) - 'lines' - 'token' - 'address' - 'note' order by i.created_at desc), '[]') from (select * from app.invoice order by created_at desc limit 500) i),
    'owed_cents', (select coalesce(sum(s.owed_cents), 0) from app.invoice i cross join lateral app.side_item(i.number) s where i.status = 'open'),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'email', x.email, 'kind', x.kind) order by x.name), '[]') from (
      (select coalesce(business_name, contact_name) as name, email, 'Advertiser' as kind from app.advertiser where email is not null and deleted_at is null and coalesce(business_name, contact_name) is not null order by created_at desc limit 300)
      union all (select business_name, lower(email), 'Referral partner' from app.referral_partner where email is not null limit 200)
      union all (select name, lower(email), 'Distributor' from app.distributor where email is not null limit 200)
      union all (select name, lower(email), 'Supplier' from app.supplier where email is not null limit 200)) x)) $$;
create function app.gift_cards_view() returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('gift_cards_on', false), 'unused_cents', (select coalesce(sum(balance_cents), 0) from app.gift_card),
    'books_cents', (select coalesce(sum(l.credit_cents - l.debit_cents), 0) from app.journal_line l where l.account_code = '2300'),
    'rows', (select coalesce(jsonb_agg(app.gift_json(g) || app.side_payments(g.number) || jsonb_build_object('id', g.id, 'buyer_email', g.buyer_email, 'to_email', g.to_email, 'code_end', right(g.code, 4), 'close_reason', g.close_reason) order by g.created_at desc), '[]')
      from (select * from app.gift_card order by created_at desc limit 300) g)) $$;
create function app.side_door(p_name text, p jsonb, p_staff uuid, p_role text, p_admin boolean) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare i app.invoice;
begin
  if p_role not in ('admin', 'finance') and not p_admin or app._agent_is(p_staff) then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
  case p_name
    when 'invoices' then return app.invoices_view(p);
    when 'invoice' then
      select * into i from app.invoice where id = (p ->> 'id')::uuid;
      if i.id is null then return null; end if;
      return app.invoice_json(i) || app.side_payments(i.number);
    when 'gift_cards' then return app.gift_cards_view();
    when 'invoice_save' then return app.invoice_save(p, p_staff);
    when 'invoice_act' then return app.invoice_act(p, p_staff);
    when 'gift_act' then return app.gift_act(p, p_staff);
    when 'side_payment' then return app.side_manual(p, p_staff);
    when 'side_take_back' then return app.side_take_back(p, p_staff);
    when 'side_refund_ask' then return app.side_refund_ask(p, p_staff, p_admin);
  end case;
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'tip_manual', 'tip_no_distributor', 'payment_manual',$o$, $n$'tip_manual', 'tip_no_distributor', 'invoice_save', 'invoice_act', 'gift_act', 'side_payment', 'side_take_back', 'side_refund_ask', 'payment_manual',$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_read:tips',$o$, $n$    when 'staff_read:invoices', 'staff_read:invoice', 'staff_read:gift_cards', 'staff_do:invoice_save', 'staff_do:invoice_act', 'staff_do:gift_act', 'staff_do:side_payment', 'staff_do:side_take_back', 'staff_do:side_refund_ask' then
      return app.side_door(p_name, p, p_staff, v_role, v_owner or v_role = 'admin');
    when 'staff_read:tips',$n$);

-- Where the money of the business is added up: an open invoice is owed, and a gift card used is not money that came in again
select pg_temp.patch_fn('app.day_summary()'::regprocedure, $o$where kind in ('charge', 'manual') and status$o$, $n$where kind in ('charge', 'manual') and method <> 'gift_card' and status$n$);
select pg_temp.patch_fn('app.staff_desk(uuid,text)'::regprocedure, $o$y.kind in ('charge', 'manual') and y.status$o$, $n$y.kind in ('charge', 'manual') and y.method <> 'gift_card' and y.status$n$);
select pg_temp.patch_fn('app.staff_desk(uuid,text)'::regprocedure, $o$y.kind = 'refund' and y.status$o$, $n$y.kind = 'refund' and y.method <> 'gift_card' and y.status$n$);
select pg_temp.patch_fn('app.staff_desk(uuid,text)'::regprocedure, $o$select 4, 'owing', count(*), sum(app.slot_owed_cents(b))::bigint from app.slot_booking b where v_fin and app.slot_owed_cents(b) > 0$o$,
  $n$select 4, 'owing', count(*), sum(o.cents)::bigint from (select app.slot_owed_cents(b) as cents from app.slot_booking b union all select s.owed_cents from app.invoice i cross join lateral app.side_item(i.number) s where i.status = 'open') o where v_fin and o.cents > 0$n$);
select pg_temp.patch_fn('app.recon_candidates(uuid)'::regprocedure, $o$p.kind = 'manual' and p.status$o$, $n$p.kind = 'manual' and p.method <> 'gift_card' and p.status$n$);
select pg_temp.patch_fn('app.recon_candidates(uuid)'::regprocedure, $o$p.kind = 'refund' and p.status$o$, $n$p.kind = 'refund' and p.method <> 'gift_card' and p.status$n$);
select pg_temp.patch_fn('app.recon_candidates(uuid)'::regprocedure, $o$'e-Transfer the advertiser sent for '$o$, $n$'e-Transfer the payer sent for '$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$p.kind = 'manual' and p.status$o$, $n$p.kind = 'manual' and p.method <> 'gift_card' and p.status$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$      where app.slot_owed_cents(b) > 0), '[]'::jsonb),$o$, $n$      where app.slot_owed_cents(b) > 0), '[]'::jsonb) || coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'number', s.number, 'status', 'invoice', 'name', s.names[1], 'total_cents', s.asked_cents, 'paid_cents', s.asked_cents - s.owed_cents, 'owed_cents', s.owed_cents, 'run_date', null, 'due_on', i.due_on, 'url', s.url) order by i.due_on)
      from app.invoice i cross join lateral app.side_item(i.number) s where i.status = 'open' and s.owed_cents > 0), '[]'::jsonb),$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$from app.etransfer_report e join app.slot_booking b on b.id = e.booking_id where$o$, $n$from app.etransfer_report e left join app.slot_booking b on b.id = e.booking_id left join lateral app.side_item(e.reference) s on true where$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$'booking_id', e.booking_id,$o$, $n$'booking_id', e.booking_id, 'url', s.url,$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$'cancelled', b.status = 'cancelled', 'owed_cents', case when e.reference$o$, $n$'cancelled', coalesce(b.status = 'cancelled', s.state in ('void', 'closed')), 'owed_cents', case when s.id is not null then s.owed_cents when e.reference$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$n.cents > coalesce(b.quote_cents, 0) + coalesce(b.tax_cents, 0)), '[]'::jsonb)$o$, $n$n.cents > coalesce(b.quote_cents, 0) + coalesce(b.tax_cents, 0)), '[]'::jsonb) || coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'number', s.number, 'status', s.state, 'total_cents', s.asked_cents, 'paid_cents', n.cents, 'extra_cents', s.extra_cents, 'url', s.url) order by s.number)
      from net n cross join lateral app.side_item(n.reference) s where (n.reference like 'INV-%' or n.reference like 'GIFT-%') and s.extra_cents > 0), '[]'::jsonb)$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$where t.reference = p.reference)), '[]'::jsonb)$o$, $n$where t.reference = p.reference) and not exists (select 1 from app.side_item(p.reference))), '[]'::jsonb)$n$);
select pg_temp.patch_fn('app.staff_jump(jsonb)'::regprocedure, $o$    union all
    (select 3,$o$, $n$    union all
    (select 2, i.created_at, 'invoice', i.number || ', ' || i.bill_to, app.money_text(i.total_cents), '/staff/invoices/' || i.id from app.invoice i where current_setting('app.staff_role', true) in ('admin', 'finance') and (lower(i.number) like v_like or lower(i.bill_to) like v_like or i.email like v_like) order by i.created_at desc limit 4)
    union all
    (select 2, g.created_at, 'gift card', g.number || ', ' || g.buyer_name, app.money_text(g.balance_cents) || ' left', '/staff/gift-cards#' || g.number from app.gift_card g where current_setting('app.staff_role', true) in ('admin', 'finance') and (lower(g.number) like v_like or lower(g.buyer_name) like v_like or g.buyer_email like v_like or g.to_email like v_like) order by g.created_at desc limit 4)
    union all
    (select 3,$n$);
select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $o$    'documents', (select$o$, $n$    'invoices', (select coalesce(jsonb_agg(app.invoice_json(i) - 'id' - 'lines' - 'reminded_at' order by i.created_at desc), '[]') from app.invoice i where i.sent_at is not null and (i.advertiser_id = ad.id or i.email = any (app.advertiser_proven(ad.id)))),
    'gift_cards', (select coalesce(jsonb_agg(app.gift_json(g) - 'moves' || jsonb_build_object('mine', g.buyer_email = any (app.advertiser_proven(ad.id)), 'token', case when g.buyer_email = any (app.advertiser_proven(ad.id)) then g.public_token end, 'code', case when g.status = 'active' then app.gift_code_words(g.code) end) order by g.created_at desc), '[]')
      from app.gift_card g where g.buyer_email = any (app.advertiser_proven(ad.id)) and (g.status <> 'waiting' or g.created_at > now() - interval '30 days') or g.to_email = any (app.advertiser_proven(ad.id)) and g.status = 'active' and (g.send_on is null or g.send_on <= (now() at time zone 'America/Toronto')::date)),
    'documents', (select$n$);
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure, $o$  if n_rem + n_exp + n_art > 0$o$, $n$  perform app.todo_open('invoice_overdue', s.id, s.number || ' for ' || s.names[1] || ' is overdue: ' || app.money_text(s.owed_cents) || ' is open. Send a reminder', 'finance', s.url, v_today, 2)
    from app.invoice i cross join lateral app.side_item(i.number) s where i.status = 'open' and i.due_on < v_today and coalesce(i.reminded_at, '-infinity') < now() - interval '7 days' and not app.etransfer_waiting(i.number);
  if n_rem + n_exp + n_art > 0$n$);

-- The books
select pg_temp.patch_fn('app.ledger_parts(text,text)'::regprocedure, $o$jsonb_build_array(jsonb_build_object('a', '2050', 'cents', 1)) when$o$, $n$jsonb_build_array(jsonb_build_object('a', '2050', 'cents', 1)) when p_ref like 'GIFT-%' and exists (select 1 from app.gift_card where number = p_ref) then jsonb_build_array(jsonb_build_object('a', '2300', 'cents', 1)) when$n$);
-- one payment of an invoice: its share of the price and of the HST, to the cent over all its payments, and what it did not ask for on 2400
create function app.invoice_parts(x app.payment) returns jsonb language plpgsql stable set search_path = app, pg_temp as $$
declare i app.invoice; v_before bigint; v_after bigint; v_tax bigint;
begin
  select * into i from app.invoice where number = x.reference;
  if i.id is null then return null; end if;
  select coalesce(sum(y.captured_cents), 0) into v_before from app.payment y where y.reference = x.reference and y.kind in ('charge', 'manual') and y.status = 'succeeded' and y.id <> x.id and (y.created_at, y.id) < (x.created_at, x.id);
  -- what was given back before the invoice was paid did not pay any of it, so the money that replaces it is income
  v_before := v_before - (select coalesce(sum(r.amount_cents), 0) from app.payment r join app.payment y on y.id = r.parent_id
    where y.reference = x.reference and (y.created_at, y.id) < (x.created_at, x.id) and y.status = 'succeeded' and r.kind = 'refund' and r.status = 'succeeded' and r.created_at <= x.created_at and (i.paid_at is null or r.created_at < i.paid_at));
  v_before := least(v_before, i.total_cents); v_after := case when i.status = 'void' then v_before else least(v_before + x.captured_cents, i.total_cents) end;
  v_tax := round(v_after::numeric * i.tax_cents / i.total_cents) - round(v_before::numeric * i.tax_cents / i.total_cents);
  return jsonb_build_array(jsonb_build_object('a', '4030', 'cents', v_after - v_before - v_tax), jsonb_build_object('a', '2100', 'cents', v_tax), jsonb_build_object('a', '2400', 'cents', x.captured_cents - (v_after - v_before)));
end $$;
select pg_temp.patch_fn('app.ledger_payment(app.payment)'::regprocedure, $o$v_cash text := case when x.kind = 'manual'$o$, $n$v_cash text := case when x.method = 'gift_card' then '2300' when x.kind = 'manual'$n$);
select pg_temp.patch_fn('app.ledger_payment(app.payment)'::regprocedure, $o$  v_parts := app.ledger_parts(x.reference, x.kind);$o$, $n$  v_parts := coalesce(case when x.reference like 'INV-%' then app.invoice_parts(x) end, app.ledger_parts(x.reference, x.kind));$n$);
select pg_temp.patch_fn('app.ledger_payment(app.payment)'::regprocedure, $o$case x.kind when 'hold' then 'Deposit hold collected for ' when 'manual' then$o$, $n$case when x.method = 'gift_card' then 'Gift card used on ' when x.kind = 'hold' then 'Deposit hold collected for ' when x.kind = 'manual' then$n$);
select pg_temp.patch_fn('app.ledger_refund(app.payment)'::regprocedure, $o$('1000', '1010')$o$, $n$('1000', '1010', '2300')$n$);
select pg_temp.patch_fn('app.ledger_extra_due(integer)'::regprocedure, $o$    union all select 'tip_share:'$o$, $n$    union all select 'gift:' || g.id, 30, g.id::text from app.gift_move g where g.kind = 'books' and not exists (select 1 from app.journal j where j.source_key = 'gift:' || g.id)
    union all select 'tip_share:'$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text,integer,text)'::regprocedure, $o$  elsif p_o = 45 then$o$, $n$  elsif p_o = 30 then
    perform app.ledger_post(p_key, 'gift_card', (g.at at time zone 'America/Toronto')::date, c.number, case when g.cents > 0 then 'Gift card closed after a lost dispute: ' else 'Gift card refunded after it was used: ' end || c.number,
      jsonb_build_array(jsonb_build_object('a', '2300', 'cents', g.cents), jsonb_build_object('a', '5010', 'cents', -g.cents))) from app.gift_move g join app.gift_card c on c.id = g.gift_id where g.id = p_i::uuid;
  elsif p_o = 45 then$n$);

do $$ declare f text; begin
  foreach f in array array['gift_code_new()', 'side_asked(text)', 'side_money(text)', 'side_item(text)', 'side_lock(text)', 'side_mail(text,text,text,jsonb,timestamptz)', 'gift_code_words(text)', 'gift_deliver(app.gift_card,text)', 'side_sync(text,app.payment,boolean,bigint)', 'side_payment()', 'side_dispute()', 'side_manual(jsonb,uuid)', 'side_take_back(jsonb,uuid)',
    '_side_etransfer_no(app.etransfer_report,text,uuid)', 'side_refund_ask(jsonb,uuid,boolean)', 'gift_return(app.refund_ask,app.payment)', 'invoice_json(app.invoice)', 'side_payments(text)', 'invoice_save(jsonb,uuid)', 'invoice_act(jsonb,uuid)', 'invoice_public(text)', 'side_link(text,text,text)', 'invoice_begin(jsonb)',
    'gift_hold(app.gift_card)', 'gift_begin(jsonb)', 'gift_json(app.gift_card)', 'gift_public(text)', 'gift_cards_state()', 'gift_by_code(text)', 'gift_balance(text)', 'gift_use(jsonb)', 'gift_act(jsonb,uuid)', 'invoices_view(jsonb)', 'gift_cards_view()', 'side_door(text,jsonb,uuid,text,boolean)', 'invoice_parts(app.payment)'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function app.invoice_public(text), app.invoice_begin(jsonb), app.gift_begin(jsonb), app.gift_public(text), app.gift_cards_state(), app.gift_balance(text), app.gift_use(jsonb) to service_role;

update app.schema_marker set version = 196, applied_at = now();
