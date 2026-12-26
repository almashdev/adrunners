-- 0136 What the advertiser still owes (almash REQ-112, Dec 25 2026). See docs/changes/0136_still_to_pay.md
--   Every open amount in one list, a price that changes after booking, "do not email this change", and a fresh quote in one tap.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- what is kept
-- settled_cents: the money that counts toward a slot, kept only from the moment its price can move after the payment (a changed
-- price, or a slot booked before the rest was paid). Empty on every slot of today, and an empty one is never shown as owed once booked.
alter table app.slot_booking add column settled_cents bigint check (settled_cents >= 0), add column balance_due_on date, add column late_bp integer check (late_bp between 0 and 10000);
-- the late booking extra an open quote was sent with stays the same when another line changes
update app.slot_booking set late_bp = round(late_cents * 10000.0 / base_cents)::integer where status = 'quoted' and paid_at is null and base_cents > 0 and late_cents <= base_cents;

create table app.price_change (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references app.slot_booking (id) on delete cascade,
  kind        text not null check (kind in ('quote', 'price')),
  from_cents  bigint,
  to_cents    bigint not null,
  reason      text check (length(reason) <= 1000),
  by_staff    uuid references app.staff (id),
  created_at  timestamptz not null default clock_timestamp(),
  told_at     timestamptz
);
create index price_change_booking on app.price_change (booking_id, created_at);
create index price_change_by_staff on app.price_change (by_staff);
alter table app.price_change enable row level security;
revoke all on app.price_change from public, anon, authenticated, service_role;

-- a refund prepared because the price went down; the person may be missing when the advertiser's own promo code did it
alter table app.refund_ask add column price_credit boolean not null default false;
alter table app.refund_ask alter column asked_by drop not null;
alter table app.change_ask drop constraint change_ask_kind_check;
alter table app.change_ask add constraint change_ask_kind_check check (kind in ('move_run', 'extra_run', 'cancel', 'other', 'new_quote'));
select pg_temp.patch_fn('app.change_words(text)'::regprocedure, $o$when 'cancel' then 'Cancel the slot'$o$, $n$when 'cancel' then 'Cancel the slot' when 'new_quote' then 'A fresh quote'$n$);

-- ---------------------------------------------------------------- no email from a quiet change
-- One switch for the whole change: whatever it sets off, the advertiser is not written to.
create function app.quiet_set(p jsonb) returns void language sql set search_path = pg_catalog, pg_temp as $$
  select set_config('app.quiet', case when p ->> 'tell' = 'false' then '1' else '' end, true) $$;
select pg_temp.patch_fn('app.notify(text,uuid,jsonb,boolean,text,text)'::regprocedure, $o$begin
  insert into app.notice$o$, $n$begin
  if p_audience = 'advertiser' and current_setting('app.quiet', true) = '1' then return; end if;
  insert into app.notice$n$);
create function app.price_untold(p_booking uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.price_change where booking_id = p_booking and told_at is null) $$;

-- ---------------------------------------------------------------- the sum
create function app.price_credits(p_booking uuid, p_status text[]) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(amount_cents), 0)::bigint from app.refund_ask where booking_id = p_booking and price_credit and status = any (p_status) $$;
-- a refund given for another reason never reopens a balance: only the credits of a price change count here
create or replace function app.booking_net_cents(p_booking uuid) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select case when b.settled_cents is not null then b.settled_cents - app.price_credits(b.id, '{approved,done}')
    else app.booking_paid_cents(b.number) - case when b.paid_at is null and b.status in ('requested', 'quoted') then coalesce((select sum(y.refunded_cents) from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual')), 0) else 0 end end
  from app.slot_booking b where b.id = p_booking $$;

-- What an advertiser is told is left. A slot that staff booked before all the money was recorded says nothing: the rest may have come
-- another way, so it is owed only when staff said so (settled_cents).
create function app.booking_due_cents(p_booking uuid) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select case when b.settled_cents is null and b.status not in ('requested', 'quoted') then 0 else app.booking_balance(b.id) end from app.slot_booking b where b.id = p_booking $$;
-- Money on a closed link has one rule for what still waits for a person: what came in, less what the slot uses, less what went back or
-- is asked back. The refund of a lower price is paid from the part the slot uses, so it never makes this smaller.
create or replace function app.held_over_cents(q app.payment_request) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select case when q.payment_id is null or q.status not in ('canceled', 'expired') then 0 else coalesce((select greatest(0, y.captured_cents - q.used_cents - y.refunded_cents
    + coalesce((select sum(case when r.price_credit then case when r.status = 'done' then r.amount_cents else 0 end when r.status in ('waiting', 'approved') then -r.amount_cents else 0 end) from app.refund_ask r where r.payment_id = y.id), 0))
    from app.payment y where y.id = q.payment_id), 0)::bigint end $$;
create function app.held_cents(p_number text) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(app.held_over_cents(q)), 0)::bigint from app.payment_request q where q.reference = p_number and q.payment_id is not null $$;
-- the slot uses up to this much of it, the oldest first; gives what it took
create function app.held_use(p_number text, p_cents bigint) returns bigint language plpgsql security definer set search_path = app, pg_temp as $$
declare q app.payment_request; v_take bigint; v_sum bigint := 0;
begin
  for q in select * from app.payment_request where reference = p_number and payment_id is not null order by settled_at, id loop
    v_take := least(p_cents - v_sum, app.held_over_cents(q));
    if v_take > 0 then
      update app.payment_request set used_cents = used_cents + v_take where id = q.id;
      v_sum := v_sum + v_take;
    end if;
  end loop;
  return v_sum;
end $$;
-- The first time the money of a slot is counted (it is paid, booked with the rest open, or its price changes), the slot uses the held
-- money that is in that count. What was given back before the booking is not in it, as in booking_net_cents.
create function app.held_count(b app.slot_booking, p_open boolean) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.held_use(b.number, coalesce(b.settled_cents, coalesce(b.quote_cents, 0) + coalesce(b.tax_cents, 0)) - coalesce((
    select sum(case when q.id is not null then q.used_cents else y.captured_cents - case when p_open then y.refunded_cents else 0 end end)
    from app.payment y left join app.payment_request q on q.payment_id = y.id and q.status in ('canceled', 'expired') where y.reference = b.number and y.kind in ('charge', 'manual') and y.status = 'succeeded'), 0)::bigint) $$;
create function app.slot_held_count() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.held_count(new, old.status in ('requested', 'quoted'));
  return null;
end $$;
drop trigger slot_booking_held_todos on app.slot_booking;
create trigger slot_booking_held_count after update of paid_at, settled_cents on app.slot_booking for each row
  when (old.settled_cents is null and (new.settled_cents is not null or old.paid_at is null and new.paid_at is not null)) execute function app.slot_held_count();
-- its To do is open while something waits, and says how much
create or replace function app.held_payment_todos() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v record; v_payment uuid := case when tg_table_name = 'payment' then to_jsonb(new) ->> 'id' else to_jsonb(new) ->> 'payment_id' end;
begin
  for v in select q.id, b.id booking_id, app.held_over_cents(q) cents, app.money_text(app.held_over_cents(q)) || ' came in on a closed card link for ' || b.number || ': book the slot or refund it' title
    from app.payment_request q join app.slot_booking b on b.number = q.reference where q.payment_id = v_payment and q.status in ('canceled', 'expired') loop
    if v.cents = 0 then
      perform app.todo_close('closed_link_paid', v.id);
    else
      perform app.todo_open('closed_link_paid', v.id, v.title, 'finance', '/staff/bookings/' || v.booking_id, (now() at time zone 'America/Toronto')::date, 1);
      update app.todo set title = v.title where kind = 'closed_link_paid' and subject_id = v.id and done_at is null and title <> v.title;
    end if;
  end loop;
  return null;
end $$;
create trigger payment_request_held_todos after update of payment_id, used_cents on app.payment_request for each row when (new.payment_id is not null) execute function app.held_payment_todos();
create trigger refund_ask_held_todos after insert or update of status, amount_cents on app.refund_ask for each row execute function app.held_payment_todos();
-- paid slots of before this release: money on a closed link that the price needs is not shown as money to give back
select app.held_count(b, false) from app.slot_booking b where b.paid_at is not null and b.status <> 'cancelled' and app.held_cents(b.number) > 0;

-- One refund that waits for an Admin and follows the price up and down. Never more than the price came down, nor more than is left
-- on the payments. The largest payment first, so it is one refund whenever one payment covers it. A refund that is already approved is not touched: a price that goes up again is then a balance.
create function app.price_credit_sync(p_booking uuid, p_staff uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; y app.payment; a app.refund_ask; v_due bigint; v_take bigint; v_reason constant text := 'The price went down after it was paid';
begin
  perform 1 from app.refund_ask where booking_id = p_booking and price_credit for update;
  select * into b from app.slot_booking where id = p_booking;
  v_due := case when b.settled_cents is null or b.status = 'cancelled' then 0
    else greatest(0, app.booking_net_cents(b.id) - coalesce(b.quote_cents, 0) - coalesce(b.tax_cents, 0)) end;
  for y in select * from app.payment where reference = b.number and kind in ('charge', 'manual') and status = 'succeeded' order by captured_cents desc, created_at, id for update loop
    select * into a from app.refund_ask where payment_id = y.id and price_credit and status = 'waiting';
    v_take := least(v_due, greatest(0, y.captured_cents - y.refunded_cents
      - coalesce((select sum(app.held_over_cents(q)) from app.payment_request q where q.payment_id = y.id), 0)
      - coalesce((select sum(r.amount_cents) from app.refund_ask r where r.payment_id = y.id and r.id is distinct from a.id and r.status in ('waiting', 'approved')), 0)));
    if v_take > 0 and a.id is not null then
      update app.refund_ask set amount_cents = v_take where id = a.id and amount_cents <> v_take;
    elsif v_take > 0 then
      insert into app.refund_ask (booking_id, payment_id, amount_cents, reason, asked_by, by_hand, price_credit) values (b.id, y.id, v_take, v_reason, p_staff, y.kind = 'manual', true) returning * into a;
      perform app.alert_raise('refund_approval', 'Refund waits for approval: ' || b.number, app.money_text(v_take) || '. ' || v_reason || '.', '/staff/approvals');
      perform app.notify('staff_approval_needed', b.id, jsonb_build_object('refund_cents', v_take, 'reason', v_reason), false, 'staff', 'approval:' || a.id);
    elsif a.id is not null then
      update app.refund_ask set status = 'declined', decided_at = now(), error = case when b.status = 'cancelled' then 'Cancelled: its own refund covers this' else 'Not needed any more: the price changed again, or its first refund went through' end where id = a.id;
    end if;
    v_due := v_due - v_take;
  end loop;
end $$;
-- The bank refused such a refund: it waits for approval again. After a cancellation it joins what that cancellation gives back.
-- When the bank says later that it went through after all (a minus amount), both are taken back.
create function app.price_credit_turned(a app.refund_ask, p_cents bigint) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not a.price_credit then return; end if;
  update app.change_ask set refund_cents = greatest(0, refund_cents + p_cents) where id = (select c.id from app.change_ask c join app.slot_booking b on b.id = c.booking_id
    where c.booking_id = a.booking_id and b.status = 'cancelled' and c.kind = 'cancel' and c.status = 'approved' order by c.decided_at desc limit 1);
  if not found then perform app.price_credit_sync(a.booking_id, a.asked_by); end if;
end $$;
select pg_temp.patch_fn('app.refund_result(jsonb)'::regprocedure, $o$  update app.refund_ask set$o$, $n$  perform 1 from app.slot_booking where id = (select booking_id from app.refund_ask where id = (p ->> 'id')::uuid) for update;
  update app.refund_ask set$n$);
select pg_temp.patch_fn('app.refund_result(jsonb)'::regprocedure, $o$then perform app.refund_todo_again$o$, $n$then perform app.price_credit_turned(a, a.amount_cents); perform app.refund_todo_again$n$);
select pg_temp.patch_fn('app.refund_ask_follow(uuid,uuid,jsonb,text)'::regprocedure, $o$and a.status <> 'failed' then perform app.refund_todo_again$o$, $n$and a.status <> 'failed' then perform app.price_credit_turned(a, a.amount_cents); perform app.refund_todo_again$n$);
select pg_temp.patch_fn('app.refund_ask_follow(uuid,uuid,jsonb,text)'::regprocedure, $o$  perform app.live_bump(array['bookings']);
end$o$, $n$  if p_status = 'succeeded' and a.status = 'failed' then perform app.price_credit_turned(a, -a.amount_cents); perform app.refund_todo_again(a.booking_id); end if;
  perform app.live_bump(array['bookings']);
end$n$);
-- a price refund on its way is not part of what the cancellation gives back
select pg_temp.patch_fn('app.refund_todo_again(uuid)'::regprocedure, $o$(r.status in ('waiting', 'approved') or$o$, $n$(r.status in ('waiting', 'approved') and not (c.id is not null and r.price_credit) or$n$);
select pg_temp.patch_fn('app.refund_todo_again(uuid)'::regprocedure, $o$the last refund did not go through', 'finance', '/staff/bookings/' || b.id, null, 1);$o$, $n$the last refund did not go through', 'finance', '/staff/bookings/' || b.id, null, 1);
    update app.todo set title = 'Refund ' || app.money_text(v_left) || ' for cancelled ' || b.number || ': the last refund did not go through' where kind = 'cancel_refund' and subject_id = coalesce(c.id, b.id) and done_at is null;
  else
    perform app.todo_close('cancel_refund', coalesce(c.id, b.id));$n$);
-- staff cancel a slot: the To do leaves out what goes back already
select pg_temp.patch_fn('app.slot_booking_notices()'::regprocedure, $o$        if v_held > 0 then$o$, $n$        v_held := v_held - coalesce((select sum(amount_cents) from app.refund_ask where booking_id = new.id and status in ('waiting', 'approved')), 0);
        if v_held > 0 then$n$);
-- everything that moves money of a slot takes the slot first, then its refunds and payments, so two at the same moment take turns
select pg_temp.patch_fn('app.refund_event(jsonb)'::regprocedure, $o$  select * into v_parent from app.payment$o$, $n$  perform 1 from app.slot_booking where number in (select reference from app.payment where kind in ('charge', 'hold') and (intent_id = p ->> 'intent_id' or charge_id = p ->> 'charge_id')) for update;
  select * into v_parent from app.payment$n$);
select pg_temp.patch_fn('app.payment_intent_event(jsonb)'::regprocedure, $o$  if found then
    perform app.payment_record$o$, $n$  if found then
    perform 1 from app.slot_booking where number = v_row.reference for update;
    perform app.payment_record$n$);
select pg_temp.patch_fn('app.refund_sent(jsonb)'::regprocedure, $o$  select * into a from app.refund_ask$o$, $n$  perform 1 from app.slot_booking where id = (select booking_id from app.refund_ask where id = (p ->> 'id')::uuid) for update;
  select * into a from app.refund_ask$n$);
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$from app.slot_booking where id = (p ->> 'id')::uuid;$o$, $n$from app.slot_booking where id = (p ->> 'id')::uuid for update;$n$);
-- one price cut is given back once: while its refund waits, no other refund of this slot (a tip and money on a closed link are apart)
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$  insert into app.refund_ask (booking_id$o$, $n$  if nullif(p ->> 'tip_id', '') is null and app.price_credits(b.id, '{waiting}') > 0
     and v_cents > coalesce((select sum(app.held_over_cents(q)) from app.payment_request q where q.payment_id = y.id), 0) then
    raise exception 'A refund of % for the lower price waits under Approvals. An Admin decides on that one first.', app.money_text(app.price_credits(b.id, '{waiting}')) using errcode = 'P0001';
  end if;
  insert into app.refund_ask (booking_id$n$);
select pg_temp.patch_fn('app.refund_decide(jsonb)'::regprocedure, $o$  select * into a from app.refund_ask$o$, $n$  perform 1 from app.slot_booking where id = (select booking_id from app.refund_ask where id = (p ->> 'id')::uuid) for update;
  select * into a from app.refund_ask$n$);
select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, $o$  select * into a from app.change_ask$o$, $n$  perform 1 from app.slot_booking where id = (select booking_id from app.change_ask where id = (p ->> 'id')::uuid) for update;
  select * into a from app.change_ask$n$);
-- the person who changed a price never approves its refund. A first quote is no change.
select pg_temp.patch_fn('app.refund_decide(jsonb)'::regprocedure, $o$  update app.refund_ask set status = case when v_approve$o$,
  $n$  if a.price_credit and v_approve and exists (select 1 from app.price_change c where c.booking_id = a.booking_id and c.by_staff = v_staff and c.from_cents is not null) then
    raise exception 'You changed the price of this slot, so another Admin approves the refund.' using errcode = '42501';
  end if;
  -- it follows the price, so the amount can move while the page is open: only the amount that was seen is approved
  if a.price_credit and v_approve and (p ->> 'amount_cents') is distinct from a.amount_cents::text then
    raise exception 'The refund is now %. Open Approvals again and check it.', app.money_text(a.amount_cents) using errcode = 'P0001';
  end if;
  update app.refund_ask set status = case when v_approve$n$);
select pg_temp.patch_fn('app.staff_approvals()'::regprocedure, $o$'asked_by_id', a.asked_by,$o$,
  $n$'asked_by_id', a.asked_by, 'changed_price', a.price_credit and exists (select 1 from app.price_change c where c.booking_id = a.booking_id and c.by_staff::text = current_setting('app.staff_id', true) and c.from_cents is not null),
      'refunded_cents', (select coalesce(sum(y.refunded_cents), 0) from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual'))
        + (select coalesce(sum(o.amount_cents), 0) from app.refund_ask o join app.payment y on y.id = o.payment_id where y.reference = b.number and o.status = 'approved' and o.id <> a.id),$n$);
-- a credit that is approved and still on its way is not given back again by a cancellation
select pg_temp.patch_fn('app.cancel_refund_cents(uuid)'::regprocedure, $o$greatest(0, app.booking_held_cents(number) - case$o$, $n$greatest(0, app.booking_held_cents(number) - app.price_credits(id, '{approved}') - case$n$);
select pg_temp.patch_fn('app.cancel_refund_cents(uuid)'::regprocedure, $o$least(app.booking_paid_cents(b.number),$o$, $n$least(case when b.settled_cents is null then app.booking_paid_cents(b.number) else app.booking_net_cents(b.id) end,$n$);
-- a cancellation asked for before a refund was approved: the form, the list and the decision leave out what goes back already
create function app.cancel_ask_cents(c app.change_ask) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select case when c.kind = 'cancel' and c.status = 'waiting' and exists (select 1 from app.refund_ask r where r.booking_id = c.booking_id and r.decided_at >= c.created_at and r.status in ('approved', 'done'))
    then least(c.refund_cents, app.cancel_refund_cents(c.booking_id)) else c.refund_cents end $$;
select pg_temp.patch_fn('app.booking_changes(uuid)'::regprocedure, $o$'refund_cents', c.refund_cents$o$, $n$'refund_cents', app.cancel_ask_cents(c)$n$);
select pg_temp.patch_fn('app.staff_changes()'::regprocedure, $o$'refund_cents', c.refund_cents$o$, $n$'refund_cents', app.cancel_ask_cents(c)$n$);
select pg_temp.patch_fn('app.internal_approvals()'::regprocedure, $o$'amount_cents', a.refund_cents$o$, $n$'amount_cents', app.cancel_ask_cents(a)$n$);
select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, $o$app.cancel_refund_cents(b.id))), app.booking_held_cents(b.number));$o$, $n$app.cancel_refund_cents(b.id))), app.booking_held_cents(b.number) - app.price_credits(b.id, '{approved}'));$n$);
-- a referral fee counts the lower price once, not the price and its refund
select pg_temp.patch_fn('app.referral_base(uuid)'::regprocedure, $o$select coalesce(sum(p.refunded_cents), 0) refunded$o$,
  $n$select greatest(0, coalesce(sum(p.refunded_cents), 0) - app.price_credits(p_booking, '{approved,done}')) refunded$n$);
-- a fee that was paid out follows the price both ways. What was not paid out yet of an earlier correction is dropped, and one new line
-- says the difference: taken off the next payout, or added after approval.
alter table app.referral_earning drop constraint referral_earning_kind_check;
alter table app.referral_earning add constraint referral_earning_kind_check check (kind in ('earning', 'clawback', 'top_up'));
select pg_temp.patch_fn('app.referral_sync(uuid)'::regprocedure, $o$      if v_left > v_amount then$o$, $n$      if v_left > v_amount or v_left < v_amount and v_earned then
        update app.referral_earning set status = 'void', reason = 'The price changed again', updated_at = now() where clawback_of = c.id and status in ('pending_approval', 'approved') and payout_id is null;
        v_left := c.amount_cents + (select coalesce(sum(amount_cents), 0) from app.referral_earning where clawback_of = c.id and status <> 'void');
      end if;
      if v_left < v_amount and v_earned then
        insert into app.referral_earning (booking_id, partner_id, kind, clawback_of, rate_kind, flat_cents, rate_bp, base_cents, amount_cents, status, reason, earned_at)
        values (c.booking_id, c.partner_id, 'top_up', c.id, c.rate_kind, c.flat_cents, c.rate_bp, v_base, v_amount - v_left, 'pending_approval', 'The price went up after payment', now());
        perform app.alert_raise('referral_fee_due', 'Referral fee to approve: ' || b.number, pr.business_name, '/staff/referral-partners/' || pr.id);
      elsif v_left > v_amount then$n$);
select pg_temp.patch_fn('app.referral_close(uuid,text,uuid)'::regprocedure, $o$    -- what is still with the partner$o$, $n$    update app.referral_earning set status = 'void', reason = p_reason, updated_at = now() where clawback_of = c.id and kind = 'top_up' and status in ('pending_approval', 'approved') and payout_id is null;
    -- what is still with the partner$n$);
select pg_temp.patch_fn('app.change_ask_fee()'::regprocedure, $o$greatest(0, app.booking_paid_cents(b.number)$o$, $n$greatest(0, case when b.settled_cents is null then app.booking_paid_cents(b.number) else app.booking_net_cents(b.id) end$n$);
select pg_temp.patch_fn('app.receipt_for(uuid,text,text)'::regprocedure, $o$v_paid := app.booking_paid_cents(b.number);$o$, $n$v_paid := case when b.settled_cents is null then app.booking_paid_cents(b.number) else app.booking_net_cents(b.id) end;$n$);
-- booked by staff with a part on record: the invoice names no balance, because the rest may have come another way
select pg_temp.patch_fn('app.receipt_for(uuid,text,text)'::regprocedure, $o$'balance_cents', greatest(0, v_total - v_paid)$o$,
  $n$'balance_cents', case when v_paid < v_total and b.settled_cents is null and b.status not in ('requested', 'quoted') then null else greatest(0, v_total - v_paid) end$n$);

-- ---------------------------------------------------------------- an open quote
-- Its next version: written in the history, and emailed unless the change is a quiet one.
create function app.quote_out(p_booking uuid, p_from bigint, p_reason text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_id uuid; v_quiet boolean := coalesce(current_setting('app.quiet', true), '') = '1';
begin
  select * into b from app.slot_booking where id = p_booking;
  insert into app.price_change (booking_id, kind, from_cents, to_cents, reason, by_staff, told_at)
    values (b.id, 'quote', p_from, b.quote_cents + coalesce(b.tax_cents, 0), p_reason, nullif(current_setting('app.staff_id', true), '')::uuid, case when not v_quiet then now() end) returning id into v_id;
  if v_quiet or b.status <> 'quoted' then return; end if;   -- paid in full by the new price: its confirmation went out
  update app.price_change set told_at = now() where booking_id = b.id and told_at is null;
  perform app.notify('advertiser_quote_ready', b.id, jsonb_build_object('old_total_cents', nullif(p_from, b.quote_cents + coalesce(b.tax_cents, 0))), false, 'advertiser', 'quote:' || v_id);
end $$;

-- A lower price can mean that what was paid is enough: the slot is booked, and the rest waits as a refund. Money that came in on a
-- closed link still waits for Finance.
create function app.slot_settle(p_booking uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_in bigint; v_total bigint; v_pay uuid;
begin
  select * into b from app.slot_booking where id = p_booking;
  if b.status <> 'quoted' or b.paid_at is not null or b.quote_cents is null then return; end if;
  v_total := b.quote_cents + coalesce(b.tax_cents, 0);
  select sum(y.captured_cents - y.refunded_cents), (array_agg(y.id order by y.created_at desc))[1] into v_in, v_pay from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual') and y.status = 'succeeded'
    and not exists (select 1 from app.payment_request q where q.payment_id = y.id and q.status in ('canceled', 'expired'));
  if coalesce(v_in, 0) < v_total then return; end if;
  update app.slot_booking set paid_at = now(), payment_id = v_pay, settled_cents = case when v_in > v_total then v_in end where id = b.id;
  begin
    update app.slot_booking set status = 'booked' where id = b.id;
  exception when others then
    perform app.alert_raise('paid_not_booked', 'Paid, not booked: ' || b.number, left(sqlerrm, 200), '/staff/bookings/' || b.id);
    perform app.todo_open('paid_not_booked', b.id, 'Paid, not booked: ' || b.number, 'sales', '/staff/bookings/' || b.id, null, 1);
  end;
  perform app.notify('advertiser_booking_confirmed', b.id, jsonb_build_object('paid_cents', v_in), false, 'advertiser', 'paid:' || b.id);
  perform app.notify('staff_quote_paid', b.id, jsonb_build_object('paid_cents', v_in), false, 'staff', 'staffpaid:' || b.id);
  if v_in > v_total then perform app.price_credit_sync(b.id, nullif(current_setting('app.staff_id', true), '')::uuid); end if;
end $$;

-- late_bp is empty when the quote is sent or its run changes: then the late booking extra and the days to pay are worked out again. The
-- pay-by date is always before the run
select pg_temp.patch_fn('app.quote_reprice(uuid)'::regprocedure, $o$  v_late := round($o$, $n$  v_late_bp := coalesce(b.late_bp, v_late_bp);
  v_late := round($n$);
select pg_temp.patch_fn('app.quote_reprice(uuid)'::regprocedure, $o$set bundle_cents = v_bundle, late_cents = v_late,$o$,
  $n$set bundle_cents = v_bundle, late_cents = v_late, late_bp = v_late_bp, quote_expires_at = least(case when b.late_bp is null then greatest(b.quote_expires_at, now() + make_interval(days => app.setting_int('quote_valid_days', 14))) else b.quote_expires_at end, (select r.run_date::timestamp at time zone 'America/Toronto' - interval '1 minute' from app.run r where r.id = b.run_id)),$n$);
select pg_temp.patch_fn('app.quote_reprice(uuid)'::regprocedure, $o$  perform app.pay_links_follow(b.id);$o$, $n$  perform app.pay_links_follow(b.id);
  perform app.slot_settle(b.id);$n$);

select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $o$v_at bigint := floor(extract(epoch from clock_timestamp()));$o$, $n$v_ask uuid;$n$);
select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $o$  update app.slot_booking set base_cents = v_cents,$o$, $n$  perform app.quiet_set(p);
  update app.slot_booking set late_bp = null, base_cents = v_cents,$n$);
select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $o$  perform app.notify('advertiser_quote_ready', b.id, '{}'::jsonb, false, 'advertiser', 'quote:' || b.id || ':' || v_at);
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', 'Quote sent for ' || b.number,$o$,
  $n$  perform app.quote_out(b.id, case when b.status = 'quoted' then b.quote_cents + coalesce(b.tax_cents, 0) end, nullif(btrim(left(p ->> 'note', 1000)), ''));
  update app.change_ask set status = 'approved', decided_by = nullif(current_setting('app.staff_id', true), '')::uuid, decided_at = now() where booking_id = b.id and kind = 'new_quote' and status = 'waiting' returning id into v_ask;
  if v_ask is not null then perform app.todo_close('change_ask', v_ask); end if;
  perform app.quiet_set('{}');
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', case when p ->> 'tell' = 'false' then 'Quote saved without an email for ' else 'Quote sent for ' end || b.number,$n$);
select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $o$return jsonb_build_object('ok', true, 'number', b.number);$o$, $n$return jsonb_build_object('ok', true, 'number', b.number, 'quiet', p ->> 'tell' = 'false');$n$);

-- another run for a quoted slot is a new version of its quote
select pg_temp.patch_fn('app.booking_set(jsonb)'::regprocedure, $o$  return jsonb_build_object('ok', true);$o$, $n$  if b.status = 'quoted' and b.paid_at is null and b.quote_cents is not null and nullif(p ->> 'run_id', '') is not null and (p ->> 'run_id')::uuid is distinct from b.run_id then
    perform app.quiet_set(p);
    update app.slot_booking set late_bp = null where id = b.id;
    perform app.quote_reprice(b.id);
    perform app.quote_out(b.id, b.quote_cents + coalesce(b.tax_cents, 0), 'A new run date');
    perform app.quiet_set('{}');
    return jsonb_build_object('ok', true, 'quiet', p ->> 'tell' = 'false');
  end if;
  return jsonb_build_object('ok', true);$n$);
select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, $o$set run_id = a.run_id, artwork_reminded_at = null where$o$, $n$set run_id = a.run_id, artwork_reminded_at = null, late_bp = null where$n$);
select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, $o$'answer', v_answer, 'new_run_date', v_date), false, 'advertiser', 'askok:' || a.id);
    elsif a.kind = 'extra_run'$o$, $n$'answer', v_answer, 'new_run_date', v_date, 'new_total_cents',
        (select n.quote_cents + coalesce(n.tax_cents, 0) from app.slot_booking n where n.id = b.id and n.quote_cents + coalesce(n.tax_cents, 0) <> b.quote_cents + coalesce(b.tax_cents, 0))), false, 'advertiser', 'askok:' || a.id);
    elsif a.kind = 'extra_run'$n$);
select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, $o$  if not v_ok then$o$, $n$  if v_ok and a.kind = 'new_quote' then raise exception 'Send the new quote under Quote and payment. It answers this by itself.' using errcode = 'P0001'; end if;
  if not v_ok then$n$);
-- a slot joined or left the campaign, so the saving of the others changed: each open quote sends its next version
select pg_temp.patch_fn('app.campaign_follow()'::regprocedure, $o$declare v_id uuid;$o$, $n$declare v_id uuid; v_from bigint;$n$);
select pg_temp.patch_fn('app.campaign_follow()'::regprocedure, $o$    perform app.quote_reprice(v_id);$o$, $n$    select quote_cents + coalesce(tax_cents, 0) into v_from from app.slot_booking where id = v_id;
    perform app.quote_reprice(v_id);
    if (select quote_cents + coalesce(tax_cents, 0) from app.slot_booking where id = v_id) <> v_from then
      perform app.quote_out(v_id, v_from, 'The number of slots in your campaign changed');
    end if;$n$);

-- ---------------------------------------------------------------- the price of a booked slot
create function app.price_out(p_booking uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v record; v_balance bigint := app.booking_balance(p_booking);
begin
  if v_balance > 0 then
    update app.slot_booking set balance_due_on = greatest(balance_due_on, (now() at time zone 'America/Toronto')::date + app.setting_int('balance_chase_days', 7)) where id = p_booking;
  end if;
  select * into b from app.slot_booking where id = p_booking;
  select (array_agg(from_cents order by created_at))[1] from_cents, string_agg(reason, '; ' order by created_at) what, (array_agg(id order by created_at desc))[1] id
    into v from app.price_change where booking_id = b.id and kind = 'price' and told_at is null;
  update app.price_change set told_at = now() where booking_id = b.id and told_at is null;
  perform app.notify('advertiser_price_changed', b.id, jsonb_build_object('what', v.what, 'old_total_cents', v.from_cents, 'balance_cents', nullif(v_balance, 0),
    'due_on', case when v_balance > 0 then b.balance_due_on end, 'credit_cents', nullif(app.price_credits(b.id, '{waiting,approved}'), 0)), false, 'advertiser', 'price:' || v.id);
end $$;

create function app.price_change_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_base integer; v_quote bigint; v_tax integer; v_from bigint; v_net bigint; v_balance bigint; v_staff uuid := nullif(current_setting('app.staff_id', true), '')::uuid;
  v_reason text := nullif(btrim(left(p ->> 'reason', 500)), ''); v_quiet boolean := coalesce(p ->> 'tell', '') = 'false';
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if b.status not in ('booked', 'artwork_ok', 'printed', 'delivered') then raise exception 'Send a new quote instead: this slot is not booked.' using errcode = 'P0001'; end if;
  if b.quote_cents is null then raise exception 'This slot was booked without a quote, so it has no price to change here.' using errcode = 'P0001'; end if;
  if b.settled_cents is null and (b.paid_at is null or app.booking_balance(b.id) > 0) then
    raise exception 'The payment of this slot is not recorded yet. Ask Finance to record it, then change the price.' using errcode = 'P0001';
  end if;
  begin v_base := round((nullif(btrim(p ->> 'amount'), ''))::numeric * 100); exception when others then v_base := null; end;
  if v_base is null or v_base <= 0 then raise exception 'Enter the price in dollars, before tax.' using errcode = 'P0001'; end if;
  if v_base > 10000000 then raise exception 'That price is above $100,000. Check the amount.' using errcode = 'P0001'; end if;
  if length(coalesce(v_reason, '')) < 3 then raise exception 'Write what changed. The advertiser reads it.' using errcode = 'P0001'; end if;
  -- only the slot price moves: savings, the code and the late booking extra stay as they were agreed
  v_quote := v_base::bigint - b.bundle_cents - b.promo_cents - b.reward_cents + b.late_cents;
  if v_quote <= 0 then raise exception 'The savings on this slot are larger than that price. Enter a higher price.' using errcode = 'P0001'; end if;
  if v_quote = b.quote_cents then raise exception 'That is the price already.' using errcode = 'P0001'; end if;
  v_tax := round(v_quote * app.setting_int('tax_rate_bp', 1300) / 10000.0);
  v_from := b.quote_cents + coalesce(b.tax_cents, 0);
  v_net := coalesce(b.settled_cents, v_from) - app.price_credits(b.id, '{approved,done}');
  v_balance := greatest(0, v_quote + v_tax - v_net);
  insert into app.price_change (booking_id, kind, from_cents, to_cents, reason, by_staff) values (b.id, 'price', v_from, v_quote + v_tax, v_reason, v_staff);
  update app.slot_booking set base_cents = v_base, quote_cents = v_quote, tax_cents = v_tax, settled_cents = coalesce(settled_cents, v_from),
    balance_due_on = case when v_balance > 0 then coalesce(balance_due_on, (now() at time zone 'America/Toronto')::date + app.setting_int('balance_chase_days', 7)) end,
    paid_at = case when v_balance = 0 then coalesce(paid_at, now()) else paid_at end where id = b.id;
  perform app.pay_links_follow(b.id);
  perform app.price_credit_sync(b.id, v_staff);
  if not v_quiet then perform app.price_out(b.id); end if;
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', 'Price of ' || b.number || ' changed from ' || app.money_text(v_from) || ' to ' || app.money_text(v_quote + v_tax) || case when v_quiet then ', not emailed' else '' end, '/staff/bookings/' || b.id, v_staff::text);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'quiet', v_quiet, 'balance_cents', v_balance);
end $$;

-- the email of a quiet change, sent later: once, with where things stand now
create function app.price_tell(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking;
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if b.status in ('cancelled', 'requested') or not app.price_untold(b.id) then raise exception 'There is no change waiting to be emailed.' using errcode = 'P0001'; end if;
  if b.status = 'quoted' then
    update app.price_change set told_at = now() where booking_id = b.id and told_at is null;
    perform app.notify('advertiser_quote_ready', b.id, '{}'::jsonb, false, 'advertiser', 'quote:' || b.id || ':' || clock_timestamp());
  elsif exists (select 1 from app.price_change where booking_id = b.id and kind = 'price' and told_at is null) then
    perform app.price_out(b.id);
  else
    update app.price_change set told_at = now() where booking_id = b.id and told_at is null;
    perform app.notify('advertiser_booking_confirmed', b.id, jsonb_build_object('paid_cents', app.booking_net_cents(b.id)), false, 'advertiser', 'paid:' || b.id);
  end if;
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', 'The change of ' || b.number || ' was emailed', '/staff/bookings/' || b.id, current_setting('app.staff_id', true));
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'told', 1);
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_do:proof_send'$o$, $n$    when 'staff_do:booking_price' then return app.price_change_save(p);
    when 'staff_do:booking_tell' then return app.price_tell(p);
    when 'staff_do:proof_send'$n$);

-- ---------------------------------------------------------------- paying a balance
-- Booked by staff with a part paid on record: the rest came another way, unless they tick that it is still to be paid.
-- What was given back is not counted. A refund that is not finished yet comes first: its answer decides what is still to be paid.
select pg_temp.patch_fn('app.booking_move(jsonb)'::regprocedure, $o$declare v_number text;
begin$o$, $n$declare b app.slot_booking; v_number text; v_in bigint;
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if p ->> 'to' = 'booked' and p ->> 'rest_owed' = 'true' and b.status in ('requested', 'quoted') and b.paid_at is null and b.quote_cents is not null then
    if exists (select 1 from app.refund_ask where booking_id = b.id and status in ('waiting', 'approved')) then
      raise exception 'A refund on this slot is not finished. Finish or decline it first, then book the slot with the rest still to be paid.' using errcode = 'P0001';
    end if;
    v_in := app.booking_net_cents(b.id);
    if v_in >= b.quote_cents + coalesce(b.tax_cents, 0) then v_in := null; end if;
  end if;$n$);
select pg_temp.patch_fn('app.booking_move(jsonb)'::regprocedure, $o$set status = p ->> 'to' where$o$, $n$set status = p ->> 'to', settled_cents = coalesce(settled_cents, v_in),
    balance_due_on = case when v_in is null then balance_due_on else (now() at time zone 'America/Toronto')::date + app.setting_int('balance_chase_days', 7) end where$n$);

create function app.balance_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; ad app.advertiser; v_id uuid; v_cents bigint;
begin
  select * into b from app.slot_booking where public_token = p ->> 'token' and length(p ->> 'token') = 64 for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  select * into ad from app.advertiser where id = b.advertiser_id;
  if ad.blocked then raise exception 'This account cannot pay online. Write to us.' using errcode = 'P0001'; end if;
  v_cents := app.booking_balance(b.id);
  if b.settled_cents is null or v_cents = 0 or b.status not in ('booked', 'artwork_ok', 'printed', 'delivered') then return jsonb_build_object('nothing_due', true); end if;
  if app.held_cents(b.number) > 0 then raise exception 'Your payment is being checked. Please do not pay again. We email you when it is done.' using errcode = 'P0001'; end if;
  update app.payment_request set status = 'canceled' where reference = b.number and status = 'open';
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at)
    values (p ->> 'token_sha256', b.number, b.advertiser_id, 'charge', v_cents, 'Balance of slot ' || b.number, now() + interval '2 hours') returning id into v_id;
  return jsonb_build_object('payreq_id', v_id, 'reference', b.number, 'amount_cents', v_cents, 'currency', 'cad',
    'party', jsonb_build_object('id', ad.id, 'email', ad.email, 'name', coalesce(ad.contact_name, ad.business_name, '')), 'customer_id', (select customer_id from app.payment_customer where party_id = ad.id));
end $$;

select pg_temp.patch_fn('app.pay_begin(jsonb)'::regprocedure, $o$Reply to the quote email and we send a fresh one.$o$, $n$Ask for a fresh one on this page.$n$);
select pg_temp.patch_fn('app.slot_paid()'::regprocedure, $o$payment_id = new.payment_id where id = b.id;$o$, $n$payment_id = coalesce(payment_id, new.payment_id), settled_cents = settled_cents + new.amount_cents where id = b.id;
    update app.price_change set told_at = now() where booking_id = b.id and told_at is null;   -- they paid the new amount, so they know it
    if b.settled_cents is not null then perform app.referral_sync(b.id); end if;
    if b.paid_at is not null then
      perform app.notify('advertiser_payment_received', b.id, jsonb_build_object('paid_cents', new.amount_cents, 'balance_cents', nullif(app.booking_balance(b.id), 0), 'method', 'card', 'extra', true), false, 'advertiser', 'balance_paid:' || new.id);
      perform app.notify('staff_quote_paid', b.id, jsonb_build_object('paid_cents', new.amount_cents), false, 'staff', 'staffpaid:' || new.id);
    end if;$n$);
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $o$  perform app.pay_links_follow(b.id);
  if app.booking_balance(b.id) = 0 then$o$, $n$  if b.settled_cents is not null then
    update app.slot_booking set settled_cents = settled_cents + v_cents where id = b.id;
    perform app.referral_sync(b.id);
    perform app.price_credit_sync(b.id, v_staff);
  end if;
  perform app.pay_links_follow(b.id);
  if app.booking_balance(b.id) = 0 then update app.price_change set told_at = now() where booking_id = b.id and told_at is null; end if;
  if app.booking_balance(b.id) = 0 and b.paid_at is null then$n$);
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $o$'balance_cents', app.booking_balance(b.id), 'method', p ->> 'method')$o$,
  $n$'balance_cents', nullif(app.booking_due_cents(b.id), 0), 'method', p ->> 'method', 'extra', b.settled_cents is not null)$n$);
-- an e-Transfer they told us about can be recorded after the price came down: what is too much waits as a refund
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $o$  if v_bal <= 0 then$o$, $n$  if b.settled_cents is not null then
    v_bal := greatest(v_bal, coalesce((select amount_cents from app.etransfer_report where id::text = current_setting('app.etransfer_report', true) and reference = b.number), 0));
  end if;
  if v_bal <= 0 then$n$);
select pg_temp.patch_fn('app.slot_payment_notice()'::regprocedure, $o$jsonb_build_object('error', left(new.error, 200))$o$, $n$jsonb_build_object('error', left(new.error, 200), 'balance_cents', new.amount_cents, 'extra', b.settled_cents is not null)$n$);

select pg_temp.patch_fn('app.payreq_held(app.payment_request,jsonb)'::regprocedure, $o$b.id, jsonb_build_object('paid_cents', v_cents)$o$, $n$b.id, jsonb_build_object('paid_cents', v_cents, 'extra', b.settled_cents is not null)$n$);
select pg_temp.patch_fn('app.payreq_held(app.payment_request,jsonb)'::regprocedure, $o$    perform app.pay_links_follow(b.id);$o$, $n$    if b.settled_cents is not null then update app.payment_request set status = 'canceled' where reference = b.number and status = 'open'; end if;
    perform app.pay_links_follow(b.id);$n$);
-- the same person who books a quote with such money puts it toward what is left on a booked slot. More than that stays in front of them.
create function app.held_to_balance(p_booking uuid, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_left bigint := app.booking_balance(p_booking); v_sum bigint;
begin
  select * into b from app.slot_booking where id = p_booking;
  v_sum := app.held_use(b.number, v_left);
  if v_sum = 0 then raise exception 'Nothing is left to pay on this slot, so this money goes back. Refund it.' using errcode = 'P0001'; end if;
  update app.slot_booking set settled_cents = settled_cents + v_sum, paid_at = case when v_sum = v_left then coalesce(paid_at, now()) else paid_at end where id = b.id;
  update app.price_change set told_at = now() where booking_id = b.id and told_at is null;
  perform app.referral_sync(b.id);
  perform app.notify('advertiser_payment_received', b.id, jsonb_build_object('paid_cents', v_sum, 'balance_cents', nullif(v_left - v_sum, 0), 'method', 'card', 'extra', true), false, 'advertiser', 'held_paid:' || b.id || ':' || clock_timestamp());
  insert into app.activity (kind, summary, url, actor) values ('payment', app.money_text(v_sum) || ' from a closed link paid toward ' || b.number, '/staff/bookings/' || b.id, p_staff::text);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.held_payment_book(jsonb)'::regprocedure, $o$  if v_pay is null or b.paid_at$o$, $n$  if app.held_cents(b.number) > 0 and b.settled_cents is not null and b.status in ('booked', 'artwork_ok', 'printed', 'delivered') then return app.held_to_balance(b.id, v_staff); end if;
  if v_pay is null or b.settled_cents is not null or b.paid_at$n$);
-- booking a quote with it: what the slot uses is worked out when it is marked as paid, and the To do opens with the money
do $$ declare d text := pg_get_functiondef('app.held_payment_book(jsonb)'::regprocedure); a integer := position('  -- what the slot takes from' in d); z integer := position('  update app.slot_booking set status' in d);
begin
  if a = 0 or z < a then raise exception 'the text to change was not found in app.held_payment_book'; end if;
  execute replace(left(d, a - 1) || substr(d, z), ' v_due bigint; v_q record;', '');
end $$;
select pg_temp.patch_fn('app.payreq_held(app.payment_request,jsonb)'::regprocedure, $o$    perform app.todo_open('closed_link_paid', r.id, app.money_text(v_cents) || ' came in on a closed card link for ' || b.number || ': book the slot or refund it', 'finance', '/staff/bookings/' || b.id, (now() at time zone 'America/Toronto')::date, 1);
$o$, '');
select pg_temp.patch_fn('app.held_payments(text)'::regprocedure, $o$b.paid_at is not null or b.status = 'cancelled',$o$, $n$b.status = 'cancelled' or b.paid_at is not null and app.booking_balance(b.id) = 0, 'balance', b.settled_cents is not null,$n$);

-- the pay page: what is left now, so a link closed by a payment in another tab says "paid"
select pg_temp.patch_fn('app.pay_view_slot(text)'::regprocedure, $o$'terms_version', b.terms_version,$o$,
  $n$'terms_version', b.terms_version, 'extra', b.settled_cents is not null, 'paid_up', b.paid_at is not null and app.booking_balance(b.id) = 0,$n$);

-- ---------------------------------------------------------------- the To dos and the chase
-- a cancelled slot, or a quote taken back, cannot be paid on a link that was still open; its price refund is not asked for twice
select pg_temp.patch_fn('app.booking_money_todos(uuid)'::regprocedure, $o$  if b.status = 'cancelled' or b.paid_at is not null or b.quote_expires_at > now() or app.booking_balance$o$, $n$  if b.status in ('cancelled', 'requested') then update app.payment_request set status = 'canceled' where reference = b.number and status = 'open'; end if;
  if b.status = 'cancelled' and app.price_credits(b.id, '{waiting}') > 0 then perform app.price_credit_sync(b.id, null); end if;
  if b.status = 'cancelled' or b.settled_cents is null and (b.paid_at is not null or b.quote_expires_at > now()) or app.booking_balance$n$);

-- no reminder while the last change was not emailed, and none for a run that is over
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure, $o$and quote_reminded_at is null and quote_expires_at > now()$o$,
  $n$and quote_reminded_at is null and quote_expires_at > now() and not app.price_untold(id) and not exists (select 1 from app.run r where r.id = run_id and r.run_date <= v_today)$n$);
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure, $o$and quote_expires_at <= now() and paid_at is null$o$,
  $n$and (quote_expires_at <= now() or exists (select 1 from app.run r where r.id = run_id and r.run_date <= v_today)) and paid_at is null$n$);
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure, $o$    update app.slot_booking set status = 'requested' where id = b.id;
    perform app.notify('advertiser_quote_expired', b.id, '{}'::jsonb, false, 'advertiser', 'quoteexp:' || b.id || ':' || b.quote_sent_at);$o$, $n$    update app.slot_booking set status = 'requested' where id = b.id;
    if not app.price_untold(b.id) then perform app.notify('advertiser_quote_expired', b.id, '{}'::jsonb, false, 'advertiser', 'quoteexp:' || b.id || ':' || b.quote_sent_at); end if;$n$);
select pg_temp.patch_fn('app.job_promo_balance()'::regprocedure, $o$status = 'quoted' and not app.etransfer_waiting(number) and paid_at is null and quote_expires_at <= now() and$o$,
  $n$(status = 'quoted' and paid_at is null and quote_expires_at <= now() or settled_cents is not null and status in ('booked', 'artwork_ok', 'printed', 'delivered') and balance_due_on < (now() at time zone 'America/Toronto')::date)
             and not app.etransfer_waiting(number) and not app.price_untold(id) and app.held_cents(number) = 0 and$n$);
select pg_temp.patch_fn('app.job_promo_balance()'::regprocedure, $o$    perform app.notify('advertiser_balance_overdue', b.id, jsonb_build_object('balance_cents', app.booking_balance(b.id), 'paid_cents', app.booking_paid_cents(b.number)), true, 'advertiser',
      'balance:' || b.id || ':' || floor(extract(epoch from now()) / 86400));$o$, $n$    if b.settled_cents is not null or exists (select 1 from app.run r where r.id = b.run_id and r.run_date > (now() at time zone 'America/Toronto')::date) then
      perform app.notify('advertiser_balance_overdue', b.id, jsonb_build_object('balance_cents', app.booking_balance(b.id), 'paid_cents', app.booking_net_cents(b.id), 'extra', b.settled_cents is not null), true, 'advertiser',
        'balance:' || b.id || ':' || floor(extract(epoch from now()) / 86400));
    end if;$n$);

-- ---------------------------------------------------------------- a fresh quote in one tap
create function app.run_problem(p_booking uuid) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.run_check(b.run_id, b.industry_id, b.id) from app.slot_booking b where b.id = p_booking;
  return null;
exception when sqlstate 'P0001' then return sqlerrm;
end $$;
select pg_temp.patch_fn('app.change_ask_create(text,jsonb)'::regprocedure, $o$('move_run', 'extra_run', 'cancel', 'other')$o$, $n$('move_run', 'extra_run', 'cancel', 'other', 'new_quote')$n$);
select pg_temp.patch_fn('app.change_ask_create(text,jsonb)'::regprocedure, $o$  elsif v_note is null or length(v_note) < 3 then$o$, $n$  elsif v_kind = 'new_quote' then
    if b.quote_cents is null or b.paid_at is not null or b.status not in ('requested', 'quoted') then raise exception 'There is no old quote to renew here.' using errcode = 'P0001'; end if;
    if b.status = 'quoted' and b.quote_expires_at > now() and app.run_problem(b.id) is null then raise exception 'Your quote is still open. You can pay it on this page.' using errcode = 'P0001'; end if;
    v_note := coalesce(v_note, app.run_problem(b.id), 'The pay-by date passed.');
  elsif v_note is null or length(v_note) < 3 then$n$);

-- ---------------------------------------------------------------- the list
-- Every open amount of one advertiser, or of one slot. An open quote is here because paying it is how it is accepted; an expired one,
-- or one whose run no longer takes it, is not. A booked slot is here only when settled_cents says that money is still counted.
create function app.owed_rows(p_advertiser uuid, p_booking uuid default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', x.number, 'token', x.public_token, 'kind', x.kind, 'cents', x.cents, 'due_on', x.due_on, 'overdue', x.kind <> 'quote' and x.due_on < x.today, 'area', x.area, 'run_date', x.run_date,
      'transfer', app.etransfer_public(x.number), 'what', x.what,
      'checking', app.held_cents(x.number) > 0 or exists (select 1 from app.payment y where y.reference = x.number and y.kind = 'charge' and y.status = 'pending' and y.updated_at > now() - interval '1 hour')) order by x.due_on nulls last, x.number), '[]')
  from (select b.id, b.number, b.public_token, a.name area, r.run_date, app.booking_balance(b.id) cents, (now() at time zone 'America/Toronto')::date today,
      case when b.status <> 'quoted' then 'balance' when app.booking_net_cents(b.id) > 0 then 'rest' else 'quote' end kind,
      case when b.status = 'quoted' then (b.quote_expires_at at time zone 'America/Toronto')::date else b.balance_due_on end due_on,
      (select c.reason from app.price_change c where c.booking_id = b.id and c.kind = 'price' order by c.created_at desc limit 1) what
    from app.slot_booking b left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id
    where b.advertiser_id = p_advertiser and (p_booking is null or b.id = p_booking) and b.quote_cents is not null
      and (b.status = 'quoted' and b.paid_at is null and (b.quote_expires_at > now() or app.booking_net_cents(b.id) > 0)
        or b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and b.settled_cents is not null)) x where x.cents > 0 and (x.kind = 'balance' or app.run_problem(x.id) is null) $$;

select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $o$'notices', app.notices_for(ad.id),$o$, $n$'notices', app.notices_for(ad.id), 'owed', app.owed_rows(ad.id),$n$);
select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $o$app.booking_balance(b.id)$o$, $n$app.booking_due_cents(b.id)$n$);
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$'balance_cents', app.booking_balance(b.id)$o$, $n$'balance_cents', app.booking_due_cents(b.id)$n$);
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$'quote_expires_at', b.quote_expires_at, 'paid_at', b.paid_at,$o$, $n$'quote_expires_at', b.quote_expires_at, 'paid_at', b.paid_at,
    'owed', app.owed_rows(b.advertiser_id, b.id), 'quote_problem', case when b.status = 'quoted' and b.paid_at is null then app.run_problem(b.id) end, 'credit_cents', app.price_credits(b.id, '{waiting,approved}'),
    'price_changes', (select coalesce(jsonb_agg(jsonb_build_object('at', c.created_at, 'reason', c.reason, 'from_cents', c.from_cents, 'to_cents', c.to_cents) order by c.created_at), '[]') from app.price_change c where c.booking_id = b.id and c.kind = 'price'),$n$);
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $o$'paid_at', b.paid_at,$o$, $n$'paid_at', b.paid_at, 'balance_due_on', b.balance_due_on, 'untold', app.price_untold(b.id) and b.status not in ('cancelled', 'requested'), 'credit_cents', app.price_credits(b.id, '{waiting,approved}'),
    'can_reprice', b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and b.quote_cents is not null and (b.settled_cents is not null or b.paid_at is not null),
    'price_changes', (select coalesce(jsonb_agg(jsonb_build_object('at', c.created_at, 'kind', c.kind, 'reason', c.reason, 'from_cents', c.from_cents, 'to_cents', c.to_cents, 'by', s.name, 'told', c.told_at is not null) order by c.created_at desc), '[]')
      from app.price_change c left join app.staff s on s.id = c.by_staff where c.booking_id = b.id),$n$);
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$'advertiser_payment_received',$o$, $n$'advertiser_payment_received', 'advertiser_price_changed',$n$);

do $$
declare f regprocedure;
begin
  foreach f in array array['app.quiet_set(jsonb)', 'app.price_untold(uuid)', 'app.price_credits(uuid,text[])', 'app.price_credit_sync(uuid,uuid)', 'app.booking_due_cents(uuid)', 'app.held_cents(text)', 'app.held_over_cents(app.payment_request)', 'app.held_use(text,bigint)', 'app.held_count(app.slot_booking,boolean)', 'app.slot_held_count()', 'app.price_credit_turned(app.refund_ask,bigint)', 'app.cancel_ask_cents(app.change_ask)', 'app.held_to_balance(uuid,uuid)', 'app.quote_out(uuid,bigint,text)', 'app.slot_settle(uuid)', 'app.price_out(uuid)',
    'app.price_change_save(jsonb)', 'app.price_tell(jsonb)', 'app.balance_begin(jsonb)', 'app.run_problem(uuid)', 'app.owed_rows(uuid,uuid)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.balance_begin(jsonb) to service_role;
update app.schema_marker set version = 136, applied_at = now();
