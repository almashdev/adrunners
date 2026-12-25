-- Money that arrives on a closed card link is recorded and handed to Finance, and money taken by hand can be given back by
-- hand on the record. 0082 booked the slot when a card was charged on a link that had closed: the price or the run may have
-- moved since, so now the money is kept on record, nothing is booked and Finance decides (book it, or refund it), as in the
-- sister brands. A card only authorized on a link that closed or ran out of time is let go (kit 0.49.2 asks payreq_settle
-- before it captures).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ money on a closed link
select pg_temp.patch_fn('app.payreq_settle(uuid, jsonb)'::regprocedure, $o$  if r.status in ('canceled', 'expired') and r.kind = 'charge' and p_intent ->> 'status' = 'succeeded' then
    r.intent_id := coalesce(r.intent_id, p_intent ->> 'id');
  elsif r.status <> 'open' then$o$, $n$  -- a card form left open past the link's time: the authorization is let go (the kit voids it on this answer)
  if r.status = 'open' and r.expires_at <= now() and v_status = 'requires_capture' then
    update app.payment_request set status = 'expired' where id = r.id;
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;
  if r.status in ('canceled', 'expired') and r.kind = 'charge' and v_status = 'succeeded' then
    if coalesce(r.intent_id, p_intent ->> 'id') is distinct from p_intent ->> 'id' then return jsonb_build_object('ok', false, 'reason', 'other_intent'); end if;
    if coalesce((p_intent ->> 'amount')::bigint, -1) <> r.amount_cents then return jsonb_build_object('ok', false, 'reason', 'amount'); end if;
    return app.payreq_held(r, p_intent);
  elsif r.status <> 'open' then$n$);

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('closed_link_paid', 'Paid on a closed card link', 'bookings', array['admin', 'finance'], 'urgent', 'bookings', true, 'Book the slot or refund the money: the booking page has both.')
on conflict (rule) do nothing;

-- The money is on record against the booking, so it is never asked for twice; the slot is not booked. The link stays closed
-- and names its payment. The same report again (the webhook after the page) changes nothing.
create function app.payreq_held(r app.payment_request, p_intent jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_payment uuid; v_cents bigint;
begin
  if r.payment_id is not null then return jsonb_build_object('ok', false, 'reason', 'held', 'payment_id', r.payment_id); end if;
  v_payment := app.payment_record(jsonb_build_object('reference', r.reference, 'party_id', r.party_id, 'kind', r.kind, 'intent', p_intent));
  update app.payment_request set intent_id = coalesce(intent_id, p_intent ->> 'id'), payment_id = v_payment, settled_at = now() where id = r.id;
  select captured_cents into v_cents from app.payment where id = v_payment;
  select * into b from app.slot_booking where number = r.reference;
  if b.id is not null then
    perform app.pay_links_follow(b.id);   -- another open link would take the same money twice
    perform app.todo_open('closed_link_paid', r.id, app.money_text(v_cents) || ' came in on a closed card link for ' || b.number || ': book the slot or refund it', 'finance', '/staff/bookings/' || b.id, (now() at time zone 'America/Toronto')::date, 1);
    perform app.alert_raise('closed_link_paid', 'Paid on a closed card link: ' || b.number, app.money_text(v_cents), '/staff/bookings/' || b.id);
    perform app.notify('advertiser_payment_review', b.id, jsonb_build_object('paid_cents', v_cents), false, 'advertiser', 'held:' || r.id);
    insert into app.activity (kind, summary, url) values ('payment', 'Money on a closed card link for ' || b.number, '/staff/bookings/' || b.id);
    perform app.live_bump(array['bookings', 'activity']);
  end if;
  return jsonb_build_object('ok', false, 'reason', 'held', 'payment_id', v_payment);
end $$;

create function app.money_text(p_cents bigint) returns text language sql immutable set search_path = '' as $$ select to_char(p_cents / 100.0, 'FM$999,999,990.00') $$;

-- Finance (or an Admin) keeps the money and books the slot, once what came in covers the price. The advertiser gets the
-- same receipt as for any payment.
create function app.held_payment_book(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_role text := current_setting('app.staff_role', true); v_staff uuid := nullif(current_setting('app.staff_id', true), '')::uuid; v_pay uuid; v_due bigint; v_q record;
begin
  if v_role not in ('admin', 'finance') and not coalesce((select owner from app.staff where id = v_staff), false) then raise exception 'Finance or an Admin decides on this money.' using errcode = '42501'; end if;
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  select q.payment_id into v_pay from app.payment_request q join app.payment y on y.id = q.payment_id
    where q.reference = b.number and q.status in ('canceled', 'expired') and y.captured_cents > y.refunded_cents order by q.settled_at desc limit 1;
  if v_pay is null or b.paid_at is not null then raise exception 'There is no payment waiting for a decision on this booking.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.payment where reference = b.number and refunded_cents > 0) or exists (select 1 from app.refund_ask where booking_id = b.id and status in ('waiting', 'approved')) then
    raise exception 'A refund was started on this booking, so it cannot be booked with this money.' using errcode = 'P0001';
  end if;
  if b.status <> 'quoted' or b.quote_cents is null then raise exception 'Send the quote again first, then book it with this money.' using errcode = 'P0001'; end if;
  if app.booking_balance(b.id) > 0 then
    raise exception 'The price is now higher: % is still to pay. Ask the advertiser to pay the rest from their request page, or refund.', app.money_text(app.booking_balance(b.id)) using errcode = 'P0001';
  end if;
  -- what the slot takes from the held payments, oldest first; the rest stays in front of Finance
  v_due := coalesce(b.quote_cents, 0) + coalesce(b.tax_cents, 0) - coalesce((select sum(y.captured_cents) from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual') and y.status = 'succeeded'
    and not exists (select 1 from app.payment_request q where q.payment_id = y.id and q.status in ('canceled', 'expired'))), 0);
  for v_q in select q.id, y.captured_cents cents from app.payment_request q join app.payment y on y.id = q.payment_id where q.reference = b.number and q.status in ('canceled', 'expired') order by q.settled_at, q.id loop
    update app.payment_request set used_cents = greatest(0, least(v_due, v_q.cents)) where id = v_q.id;
    v_due := v_due - v_q.cents;
  end loop;
  update app.slot_booking set status = 'booked', paid_at = now(), payment_id = v_pay where id = b.id;
  perform app.notify('advertiser_booking_confirmed', b.id, jsonb_build_object('paid_cents', app.booking_paid_cents(b.number)), false, 'advertiser', 'paid:' || b.id);
  insert into app.activity (kind, summary, url, actor) values ('payment', 'Booked with money from a closed link: ' || b.number, '/staff/bookings/' || b.id, v_staff::text);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

-- What of one held payment is not used for the slot: that part can only go back. `used_cents` is what the slot was booked with.
alter table app.payment_request add column used_cents bigint not null default 0 check (used_cents >= 0);
comment on column app.payment_request.used_cents is 'Money that came in on a closed link: the part the slot was booked with (0095)';
create function app.held_over_cents(q app.payment_request) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select case when q.payment_id is null or q.status not in ('canceled', 'expired') then 0 else coalesce((select greatest(0, y.captured_cents - y.refunded_cents - q.used_cents) from app.payment y where y.id = q.payment_id), 0) end $$;
-- What staff see on the booking: money that waits for the decision (`booked`: the slot does not need it, so it goes back).
create function app.held_payments(p_number text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('payment_id', q.payment_id, 'cents', app.held_over_cents(q), 'booked', b.paid_at is not null or b.status = 'cancelled', 'at', q.settled_at) order by q.settled_at), '[]'::jsonb)
  from app.payment_request q join app.slot_booking b on b.number = q.reference
  where q.reference = p_number and app.held_over_cents(q) > 0 $$;

-- The To do of a payment closes by itself once the slot uses all of it or the rest is back.
create function app.held_payment_todos() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.todo_close('closed_link_paid', q.id) from app.payment_request q
    where q.payment_id is not null and (case when tg_table_name = 'slot_booking' then q.reference = to_jsonb(new) ->> 'number' else q.payment_id = new.id end) and app.held_over_cents(q) = 0;
  return null;
end $$;
create trigger slot_booking_held_todos after update of paid_at on app.slot_booking for each row when (new.paid_at is not null and old.paid_at is null) execute function app.held_payment_todos();
create trigger payment_held_todos after update of refunded_cents on app.payment for each row when (new.refunded_cents > old.refunded_cents) execute function app.held_payment_todos();

-- A payment the webhook saw before the pay page recorded it was left in the list of payments the site does not know. Recording
-- it takes it off that list.
create function app.payment_known() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.payment_unlinked set resolution = 'linked', payment_id = new.id, resolved_at = now() where intent_id = new.intent_id and resolution is null;
  return null;
end $$;
create trigger payment_known after insert on app.payment for each row when (new.intent_id is not null) execute function app.payment_known();
update app.payment_unlinked u set resolution = 'linked', payment_id = y.id, resolved_at = now() from app.payment y where y.intent_id = u.intent_id and u.resolution is null;

-- What was paid before a slot is booked is what is still held: money given back in full can be asked for again. Once the slot
-- is booked a refund never reopens the balance (as before).
create function app.booking_net_cents(p_booking uuid) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select app.booking_paid_cents(b.number) - case when b.paid_at is null and b.status in ('requested', 'quoted') then coalesce((select sum(y.refunded_cents) from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual')), 0) else 0 end
  from app.slot_booking b where b.id = p_booking $$;
select pg_temp.patch_fn('app.booking_balance(uuid)'::regprocedure, 'app.booking_paid_cents(b.number)', 'app.booking_net_cents(b.id)');
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$'paid_cents', app.booking_paid_cents(b.number)$o$, $n$'paid_cents', app.booking_net_cents(b.id)$n$);
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $o$'paid_cents', app.booking_paid_cents(b.number)$o$, $n$'paid_cents', app.booking_net_cents(b.id)$n$);
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure, 'app.booking_paid_cents(number) = 0', 'app.booking_net_cents(id) = 0');
select pg_temp.patch_fn('app.pay_begin(jsonb)'::regprocedure, 'app.booking_paid_cents(b.number) = 0', 'app.booking_net_cents(b.id) = 0');
-- nobody is chased for a balance of zero, or after their money went back
select pg_temp.patch_fn('app.job_promo_balance()'::regprocedure, 'quote_expires_at <= now() and app.booking_paid_cents(number) > 0', 'quote_expires_at <= now() and app.booking_net_cents(id) > 0 and app.booking_balance(id) > 0');

-- the pay page says what happened instead of asking for the money again
select pg_temp.patch_fn('app.pay_view(text)'::regprocedure, $o$'terms_version', b.terms_version)$o$, $n$'terms_version', b.terms_version, 'held', f.payment_id is not null and f.status <> 'paid', 'paid_before_cents', case when f.status = 'open' then app.booking_net_cents(b.id) else 0 end)$n$);
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $o$'terms_sign_id', b.terms_sign_id,$o$, $n$'held', app.held_payments(b.number), 'terms_sign_id', b.terms_sign_id,$n$);

-- ------------------------------------------------------------------ refunds of money taken by hand
-- An e-Transfer, a cheque or cash could be recorded but never given back on the record: the books, the bank matching and the
-- advertiser's page kept the money. Finance asks for the refund like any other (the same limit and Admin approval); once
-- approved it is an Admin To do to send the money, and the Admin records it as sent.
alter table app.refund_ask add column by_hand boolean not null default false;
comment on column app.refund_ask.by_hand is 'The payment was taken by hand: an Admin sends the money back and records it (0095)';

select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$  select * into y from app.payment where reference = b.number and kind = 'charge' and status = 'succeeded' and captured_cents > refunded_cents order by created_at desc limit 1 for update;
  if y.id is null then raise exception 'There is no card payment on this booking to refund.' using errcode = 'P0001'; end if;$o$,
$n$  -- the payment picked on the form, else the latest one with money left on it (card payments first)
  select * into y from app.payment where reference = b.number and kind in ('charge', 'manual') and status = 'succeeded' and captured_cents > refunded_cents
    and (nullif(p ->> 'payment_id', '') is null or id = (p ->> 'payment_id')::uuid) order by kind, created_at desc limit 1 for update;
  if y.id is null then raise exception 'There is no payment on this booking to refund.' using errcode = 'P0001'; end if;$n$);
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$asked_by, status, decided_by, decided_at)
    values (b.id, y.id,$o$, $n$asked_by, by_hand, status, decided_by, decided_at)
    values (b.id, y.id,$n$);
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$v_staff, case when v_cents <= v_limit then 'approved'$o$, $n$v_staff, y.kind = 'manual', case when v_cents <= v_limit then 'approved'$n$);

create or replace function app.refund_ready(a app.refund_ask) returns jsonb language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; y app.payment;
begin
  select * into b from app.slot_booking where id = a.booking_id;
  select * into y from app.payment where id = a.payment_id;
  if not a.by_hand then
    return jsonb_build_object('ready', true, 'ask_id', a.id, 'intent_id', y.intent_id, 'charge_id', y.charge_id, 'amount_cents', a.amount_cents, 'number', b.number, 'key', 'refund:' || a.id);
  end if;
  perform app.todo_open('refund_by_hand', a.id, 'Send ' || app.money_text(a.amount_cents) || ' back for ' || b.number || ' (paid by ' || case y.method when 'etransfer' then 'e-Transfer' when 'bank' then 'bank transfer' else y.method end || '), then record it',
    'admin', '/staff/bookings/' || b.id, (now() at time zone 'America/Toronto')::date + 2, 1);
  return jsonb_build_object('ready', false, 'by_hand', true, 'ask_id', a.id);
end $$;
revoke all on function app.refund_ready(app.refund_ask) from public, anon, authenticated, service_role;

-- An Admin records that the money was sent. The refund goes to the books against the bank and the advertiser is emailed.
create function app.refund_sent(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.refund_ask; y app.payment; v_id uuid; v_staff uuid := nullif(current_setting('app.staff_id', true), '')::uuid;
begin
  select * into a from app.refund_ask where id = (p ->> 'id')::uuid for update;
  if a.id is null or not a.by_hand or a.status <> 'approved' then raise exception 'There is no approved refund to record here.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'method', '') not in ('cash', 'etransfer', 'cheque', 'bank', 'other') then raise exception 'Choose how the money was sent.' using errcode = 'P0001'; end if;
  select * into y from app.payment where id = a.payment_id for update;
  if y.captured_cents - y.refunded_cents < a.amount_cents then raise exception 'Refund up to %.', app.money_text(y.captured_cents - y.refunded_cents) using errcode = 'P0001'; end if;
  insert into app.payment (reference, party_id, kind, method, status, amount_cents, currency, parent_id, note, recorded_by)
    values (y.reference, y.party_id, 'refund', p ->> 'method', 'succeeded', a.amount_cents, y.currency, y.id, nullif(btrim(left(p ->> 'reference', 120)), ''), v_staff) returning id into v_id;
  update app.payment set updated_at = now(), refunded_cents = refunded_cents + a.amount_cents where id = y.id;
  update app.refund_ask set status = 'done' where id = a.id;
  perform app.todo_close('refund_by_hand', a.id);
  insert into app.audit_log (actor, action, subject, detail) values (v_staff::text, 'payment.refund_by_hand', v_id::text, jsonb_build_object('reference', y.reference, 'amount_cents', a.amount_cents, 'method', p ->> 'method'));
  perform app.live_bump(array['bookings', 'money']);
  return jsonb_build_object('ok', true);
end $$;
-- An ask is done when its own refund went through. Any refund on the payment used to close every open ask on it, and a refund
-- the bank had only received counted as made. The ask now keeps the number of its refund and follows that one.
alter table app.refund_ask add column refund_id text;
create unique index refund_ask_refund on app.refund_ask (refund_id) where refund_id is not null;
comment on column app.refund_ask.refund_id is 'The refund at the card processor; while the ask is approved it waits for the bank (0095)';
select pg_temp.patch_fn('app.slot_payment_notice()'::regprocedure, $o$
    update app.refund_ask set status = 'done' where payment_id = new.id and status = 'approved';$o$, '');

-- Money that still has to go back after a cancellation is a To do again when its refund was refused or declined.
create function app.refund_todo_again(p_booking uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; c app.change_ask; v_left bigint;
begin
  select * into b from app.slot_booking where id = p_booking;
  if b.id is null or b.status <> 'cancelled' then return; end if;
  select * into c from app.change_ask where booking_id = b.id and kind = 'cancel' and status = 'approved' order by decided_at desc limit 1;
  select case when c.id is null then coalesce((select sum(y.captured_cents - y.refunded_cents) from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual') and y.status = 'succeeded'), 0) else c.refund_cents end
    - coalesce((select sum(r.amount_cents) from app.refund_ask r join app.payment y on y.id = r.payment_id where y.reference = b.number
        and (r.status in ('waiting', 'approved') or (c.id is not null and r.status = 'done' and r.created_at >= c.decided_at))), 0) into v_left;
  if v_left > 0 then
    perform app.todo_open('cancel_refund', coalesce(c.id, b.id), 'Refund ' || app.money_text(v_left) || ' for cancelled ' || b.number || ': the last refund did not go through', 'finance', '/staff/bookings/' || b.id, null, 1);
  end if;
end $$;

create function app.refund_ask_follow(p_payment uuid, p_row uuid, p jsonb, p_status text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.refund_ask; v_kept text;
begin
  select * into a from app.refund_ask where refund_id = p ->> 'refund_id' for update;
  if a.id is null then
    -- the ask the refund names, else the oldest open one of the same amount (a refund seen first by the webhook)
    select * into a from app.refund_ask r where r.payment_id = p_payment and not r.by_hand and r.refund_id is null
        and case when nullif(p ->> 'ask_id', '') is not null then r.id::text = p ->> 'ask_id' and r.status in ('approved', 'failed') else r.status = 'approved' and r.amount_cents = (p ->> 'amount')::bigint end
      order by r.created_at limit 1 for update;
  end if;
  select status into v_kept from app.payment where id = p_row;
  if p_status in ('failed', 'canceled') and v_kept = 'succeeded' then
    -- the bank sent back a refund that had gone through: the books say it is refunded, so a person looks at it
    perform app.todo_open('refund_bounced', p_row, 'The bank returned a refund on ' || (select reference from app.payment where id = p_row) || ': look at it in Airwallex and pay the person another way', 'finance', '/staff/approvals', (now() at time zone 'America/Toronto')::date, 1);
    return;
  end if;
  if a.id is null then return; end if;
  update app.refund_ask set refund_id = p ->> 'refund_id', status = case when p_status = 'succeeded' then 'done' when p_status in ('failed', 'canceled') then 'failed' else 'approved' end,
    error = case when p_status in ('failed', 'canceled') then coalesce(left(p ->> 'failure_reason', 300), 'The bank refused it.') end where id = a.id;
  if p_status in ('failed', 'canceled') and a.status <> 'failed' then perform app.refund_todo_again(a.booking_id); end if;
  perform app.live_bump(array['bookings']);
end $$;
select pg_temp.patch_fn('app.refund_event(jsonb)'::regprocedure, $o$    where id = v_parent.id;
  return v_id;$o$, $n$    where id = v_parent.id;
  if not coalesce((p ->> 'total')::boolean, false) then perform app.refund_ask_follow(v_parent.id, v_id, p, v_status); end if;
  return v_id;$n$);
create or replace function app.refund_result(p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.refund_ask;
begin
  -- the provider refused before it made a refund; one it made is followed by refund_event
  if (p ->> 'ok')::boolean then return; end if;
  update app.refund_ask set status = 'failed', error = left(p ->> 'error', 300) where id = (p ->> 'id')::uuid and status = 'approved' and refund_id is null returning * into a;
  if a.id is not null then perform app.refund_todo_again(a.booking_id); perform app.live_bump(array['bookings']); end if;
end $$;
select pg_temp.patch_fn('app.refund_decide(jsonb)'::regprocedure, $o$  if not v_approve then return$o$, $n$  if not v_approve then perform app.refund_todo_again(a.booking_id); end if;
  if not v_approve then return$n$);
-- The provider did not answer: the refund may have gone out. The ask stays approved and is sent again with its own key, so the
-- provider makes it once at most; a new ask would have a new key.
create function app.refund_retry(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.refund_ask;
begin
  if current_setting('app.staff_role', true) not in ('admin', 'finance') and not coalesce((select owner from app.staff where id = nullif(current_setting('app.staff_id', true), '')::uuid), false) then raise exception 'Refunds are made by Finance or an Admin.' using errcode = '42501'; end if;
  select * into a from app.refund_ask where id = (p ->> 'id')::uuid for update;
  if a.id is null or a.by_hand or a.status <> 'approved' or a.refund_id is not null then raise exception 'This refund is not waiting for an answer.' using errcode = 'P0001'; end if;
  return app.refund_ready(a);
end $$;
select pg_temp.patch_fn('app.staff_approvals()'::regprocedure, $o$'reason', a.reason,$o$, $n$'reason', a.reason, 'by_hand', a.by_hand,$n$);
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $o$'reason', a.reason,$o$, $n$'reason', a.reason, 'by_hand', a.by_hand, 'at_bank', a.refund_id is not null and a.status = 'approved',$n$);
-- a refund by hand shows on the advertiser's page too
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$where y.reference = b.number and y.kind = 'charge')$o$, $n$where y.reference = b.number and y.kind in ('charge', 'manual'))$n$);
-- the books: a refund leaves the account its payment came into (the bank for money taken by hand); it always left the card
-- balance, because the lines read were only the credits
select pg_temp.patch_fn('app.ledger_refund(app.payment)'::regprocedure, $o$  if jsonb_array_length(v_parts) = 0 then return null; end if;$o$, $n$  if jsonb_array_length(v_parts) = 0 then return null; end if;
  select l.account_code into v_cash from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key = 'pay:' || x.parent_id and l.debit_cents > 0 and l.account_code in ('1000', '1010') limit 1;$n$);

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_do:refund_ask'$o$, $n$when 'staff_do:refund_retry' then return app.refund_retry(p);
    when 'staff_do:held_payment_book' then return app.held_payment_book(p);
    when 'admin_do:refund_sent' then return app.refund_sent(p);
    when 'staff_do:refund_ask'$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$'refund_ask', 'payment_manual',$o$, $n$'refund_ask', 'refund_retry', 'held_payment_book', 'payment_manual',$n$);

do $g$ declare r record; begin
  for r in select p.oid::regprocedure f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.proname in ('payreq_held', 'money_text', 'held_payment_book', 'held_payments', 'held_payment_todos', 'payment_known', 'refund_sent', 'refund_retry', 'held_over_cents', 'booking_net_cents', 'refund_todo_again', 'refund_ask_follow') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', r.f);
  end loop;
end $g$;
update app.schema_marker set version = 95, applied_at = now();
