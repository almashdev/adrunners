-- 0108: To dos that close by themselves, "I sent an e-Transfer", a confirmation text for a new enquiry, no late texts (REQ-003).
--   1. Every To do whose reason can end closes the moment it ends. A To do that is a person's decision stays.
--   2. An advertiser says they sent an e-Transfer. It is a claim, never a payment: Finance confirms it (through the
--      by-hand payment path) or says it was not found. The bank lines of 0057 find it too.
--   3. An enquiry with a phone number gets one confirmation text a day per number. STOP and quiet hours are kept.
--   4. An automatic text that waited too long is dropped with a reason. A text a person typed fails and that person is told.
--      Admins hear that texts are not going out after 10 minutes, long before the queue runs out.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1. To dos ------------------------------------------------------------------------------------------------------------

-- the money To dos of one booking: each closes when its reason is over
create function app.booking_money_todos(p_booking uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_held bigint;
begin
  select * into b from app.slot_booking where id = p_booking;
  if b.id is null then return; end if;
  v_held := app.booking_held_cents(b.number);
  if b.status = 'cancelled' or b.paid_at is not null or b.quote_expires_at > now() or app.booking_balance(b.id) = 0 or app.booking_net_cents(b.id) <= 0 then
    perform app.todo_close('balance_overdue', b.id);
  end if;
  if b.status not in ('requested', 'quoted') or v_held = 0 then perform app.todo_close('paid_not_booked', b.id); end if;
  if v_held = 0 then
    perform app.todo_close('cancel_refund', b.id);
    perform app.todo_close('cancel_refund', c.id) from app.change_ask c where c.booking_id = b.id and c.kind = 'cancel';
  end if;
  if b.status in ('printed', 'delivered', 'cancelled') or b.proof_status <> 'changes' then perform app.todo_close('proof_changes', b.id); end if;
  if b.status = 'cancelled' then perform app.todo_close('landing_check', b.id); end if;
end $$;

create function app.booking_money_follow() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if tg_table_name = 'payment' then
    perform app.booking_money_todos(b.id) from app.slot_booking b where b.number = new.reference;
    return null;
  end if;
  -- paid in full, but its run could not take it: moved to a run that can, it is booked there at once
  if new.run_id is not null and new.run_id is distinct from old.run_id and new.paid_at is not null and new.status in ('requested', 'quoted')
     and app.booking_balance(new.id) = 0 and app.booking_held_cents(new.number) > 0 then
    begin
      update app.slot_booking set status = 'booked' where id = new.id and status in ('requested', 'quoted');
    exception when others then null;  -- that run cannot take it either: the To do stays
    end;
  end if;
  perform app.booking_money_todos(new.id);
  return null;
end $$;
create trigger slot_booking_money_todos after update on app.slot_booking for each row execute function app.booking_money_follow();
create trigger payment_money_todos after insert or update of status, captured_cents, refunded_cents on app.payment for each row execute function app.booking_money_follow();

-- an enquiry is answered when it moves on or when somebody was in touch: its reply and its game call close together
select pg_temp.patch_fn('app.lead_todos()'::regprocedure, $o$  if new.status <> 'new' then perform app.todo_close('lead_reply', new.id); end if;$o$,
$n$  if new.status <> 'new' or new.last_contact_at is distinct from old.last_contact_at then
    perform app.todo_close('lead_reply', new.id);
    perform app.todo_close('game_lead', new.id);
  end if;$n$);

-- a call or a text by a person answers the enquiries of that number. An automatic text answers nobody.
create or replace function app.phone_call_todos() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if tg_table_name = 'phone_call' then
    if new.direction <> 'out' and new.answered_at is null then return null; end if;
  elsif new.direction <> 'out' or (new.sent_by is null and exists (select 1 from app.text_outbox o where o.thread_id = new.thread_id and o.sent_by is null and o.body = new.body and o.created_at > now() - interval '2 days')) then
    return null;
  end if;
  perform app.todo_close('call_back', new.thread_id);
  update app.lead l set last_contact_at = now() from app.phone_thread t
   where t.id = new.thread_id and l.status = 'new' and l.last_contact_at is null and app.phone_e164(l.phone) = t.phone;
  return null;
end $$;

-- a skipped run is not late
select pg_temp.patch_fn('app.run_todos()'::regprocedure, $o$if new.status = 'done' then perform app.todo_close('run_late'$o$, $n$if new.status in ('done', 'skipped') then perform app.todo_close('run_late'$n$);
select pg_temp.patch_fn('app.job_routes(date)'::regprocedure, $o$where u.status <> 'done' and u.run_date < p_today$o$, $n$where u.status not in ('done', 'skipped') and u.run_date < p_today$n$);

-- each dispute closes its own To dos, also while another dispute still waits
create function app.dispute_todos() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.status not in ('needs_response', 'warning_needs_response') then
    perform app.todo_close('dispute', md5('dispute:' || new.dispute_id || ':' || d)::uuid) from unnest(array[1, 3, 7]) d;
  end if;
  return null;
end $$;
create trigger payment_dispute_todos after insert or update of status on app.payment_dispute for each row execute function app.dispute_todos();

-- new bank details take the place of the old ones: only the new ones wait for a check
select pg_temp.patch_fn('app.distributor_bank_save(text, jsonb)'::regprocedure, $o$  perform app.todo_open('payout_bank', v_id,$o$,
$n$  perform app.todo_close('payout_bank', k.id) from app.payout_bank k where k.party_id = d.id and not k.is_current;
  perform app.todo_open('payout_bank', v_id,$n$);

-- one To do per payout that was sent but not recorded (it opened again on every tick), closed when it is recorded
select pg_temp.patch_fn('app.distributor_payouts_awx_settle()'::regprocedure, $o$      values (format('Distributor payout paid through Airwallex (%s) but not recorded: %s. Record it as sent by bank.', r.transfer_id, left(sqlerrm, 200)), current_date, 1, 'payout_settle:' || r.id::text)
      on conflict do nothing;$o$,
$n$      select format('Distributor payout paid through Airwallex (%s) but not recorded: %s. Record it as sent by bank.', r.transfer_id, left(sqlerrm, 200)), current_date, 1, 'payout_settle:' || r.id::text
       where not exists (select 1 from app.todo where source = 'payout_settle:' || r.id::text and done_at is null);$n$);

-- the To dos kept by their source: the payout recorded, the money event posted, the fix switched on again, the message answered
create function app.source_todos() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if tg_table_name = 'journal' then
    update app.todo set done_at = now() where subject = 'ledger:' || new.source_key and kind = 'ledger_failed' and done_at is null;
  else
    update app.todo set done_at = now() where done_at is null and source = case tg_table_name when 'distributor_payout' then 'payout_settle:' || new.id
      when 'heal_playbook' then 'heal_breaker:' || new.id else 'reply_unanswered:' || (to_jsonb(new) ->> 'channel') || ':' || (to_jsonb(new) ->> 'ref') end;
  end if;
  if found then perform app.live_bump(array['todos']); end if;
  return null;
end $$;
create trigger distributor_payout_todos after update of status on app.distributor_payout for each row when (new.status <> 'prepared') execute function app.source_todos();
create trigger heal_playbook_todos after update of enabled on app.heal_playbook for each row when (new.enabled and not old.enabled) execute function app.source_todos();
create trigger reply_event_todos after update of replied_at on app.reply_event for each row when (new.replied_at is not null) execute function app.source_todos();
create trigger journal_todos after insert on app.journal for each row execute function app.source_todos();

-- a refunded tip leaves nothing to pay the salesperson
select pg_temp.patch_fn('app.tip_sync(uuid)'::regprocedure, $o$' the tips they are owed', 'admin', '/staff/tips', null, 2);
      end if;$o$, $n$' the tips they are owed', 'admin', '/staff/tips', null, 2);
      elsif r.staff_id is not null and (select coalesce(sum(amount_cents), 0) from app.tip_share where staff_id = r.staff_id and status = 'owed') <= 0 then
        perform app.todo_close('tip_staff', r.staff_id);
      end if;$n$);

-- last month's AI spend is over
select pg_temp.patch_fn('app.ai_spend(timestamptz)'::regprocedure, $o$  if v_usd >= v_alert and not exists$o$,
$n$  update app.todo set done_at = now() where done_at is null and source like 'ai\_spend\_%' and right(source, 7) < v_key;
  if v_usd >= v_alert and not exists$n$);

-- 2. "I sent an e-Transfer" ---------------------------------------------------------------------------------------------

create table app.etransfer_report (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  booking_id     uuid not null references app.slot_booking (id),
  reference      text not null check (length(reference) between 1 and 200),
  amount_cents   bigint not null check (amount_cents between 1 and 10000000),
  bank_reference text check (bank_reference ~ '^[A-Z0-9-]{3,40}$'),
  status         text not null default 'waiting' check (status in ('waiting', 'confirmed', 'not_found', 'closed')),
  payment_id     uuid references app.payment (id),
  decided_by     uuid references app.staff (id) on delete set null,
  decided_at     timestamptz,
  note           text check (length(note) <= 500),
  check ((status = 'waiting') = (decided_at is null)),
  check ((status = 'confirmed') = (payment_id is not null))
);
comment on table app.etransfer_report is 'What an advertiser says they sent by e-Transfer (0108). A claim, never a payment: only app.payment counts as paid.';
create unique index etransfer_report_waiting on app.etransfer_report (reference) where status = 'waiting';
create index etransfer_report_booking on app.etransfer_report (booking_id, created_at desc);
create index etransfer_report_payment on app.etransfer_report (payment_id);
create index etransfer_report_decided_by on app.etransfer_report (decided_by);
alter table app.etransfer_report enable row level security;
revoke all on app.etransfer_report from public, anon, authenticated;

create function app.etransfer_waiting(p_reference text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.etransfer_report where reference = p_reference and status = 'waiting') $$;

-- the latest one of a booking (or of a tip), for the advertiser's own pages
create function app.etransfer_public(p_reference text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('status', status, 'amount_cents', amount_cents, 'at', created_at) from app.etransfer_report where reference = p_reference order by created_at desc limit 1 $$;

-- the advertiser, on the payment page: the link's own hash is the key
create function app.etransfer_sent(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare f app.payment_request; b app.slot_booking; v_tip app.tip; v_typed text := regexp_replace(coalesce(p ->> 'amount', ''), '[$,[:space:]]', '', 'g'); v_cents bigint;
  v_ref text := nullif(left(regexp_replace(upper(coalesce(p ->> 'bank_reference', '')), '[^A-Z0-9-]', '', 'g'), 40), ''); r app.etransfer_report;
begin
  select * into f from app.payment_request where token_sha256 = p ->> 'token_sha256' and kind = 'charge';
  if f.id is null then raise exception 'That payment link was not found.' using errcode = 'P0001'; end if;
  select * into v_tip from app.tip where reference = f.reference;
  select * into b from app.slot_booking where case when v_tip.id is null then number = f.reference else id = v_tip.booking_id end for update;
  if b.id is null then raise exception 'This link is paid by card only.' using errcode = 'P0001'; end if;
  if f.status = 'paid' or v_tip.status = 'paid' or (v_tip.id is null and b.quote_cents is not null and app.booking_balance(b.id) = 0) then raise exception 'This is already paid. Thank you.' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'This request is cancelled. Reply to any email from us and a person helps.' using errcode = 'P0001'; end if;
  if v_typed !~ '^[0-9]{1,7}(\.[0-9]{1,2})?$' then raise exception 'Enter the amount you sent, in dollars.' using errcode = 'P0001'; end if;
  v_cents := round(v_typed::numeric * 100);
  if v_cents < 1 or v_cents > 10000000 then raise exception 'Enter the amount you sent, in dollars.' using errcode = 'P0001'; end if;
  if length(v_ref) < 3 then v_ref := null; end if;
  insert into app.etransfer_report (booking_id, reference, amount_cents, bank_reference) values (b.id, f.reference, v_cents, v_ref)
  on conflict (reference) where status = 'waiting' do nothing returning * into r;
  if r.id is null then return jsonb_build_object('ok', true, 'repeat', true); end if;
  perform app.todo_open('etransfer_check', r.id, 'Check the e-Transfer of ' || app.money_text(v_cents) || ' for ' || f.reference, 'finance', '/staff/reconciliation', (now() at time zone 'America/Toronto')::date, 1);
  perform app.alert_raise('etransfer_sent', 'e-Transfer sent for ' || f.reference, 'The advertiser says they sent ' || app.money_text(v_cents) || '. Look for it at the bank.', '/staff/reconciliation');
  insert into app.activity (kind, summary, url) values ('payment', 'The advertiser says an e-Transfer is on its way for ' || f.reference, '/staff/bookings/' || b.id);
  perform app.live_bump(array['money', 'bookings', 'activity']);
  return jsonb_build_object('ok', true, 'repeat', false);
end $$;

-- money recorded by hand for the same amount, or for this very report, settles it
create function app.etransfer_settle() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.etransfer_report;
begin
  update app.etransfer_report set status = 'confirmed', payment_id = new.id, decided_by = new.recorded_by, decided_at = now()
   where status = 'waiting' and reference = new.reference and (id::text = current_setting('app.etransfer_report', true) or (amount_cents = new.captured_cents and new.method in ('etransfer', 'bank')))
  returning * into r;
  if r.id is not null then perform app.todo_close('etransfer_check', r.id); end if;
  return null;
end $$;
create trigger payment_etransfer after insert on app.payment for each row when (new.kind = 'manual' and new.status = 'succeeded') execute function app.etransfer_settle();

-- a person found it: the payment is recorded the way every by-hand payment is, with that person's limit
create function app.etransfer_found(p_id uuid, p_staff uuid, p_amount text default null) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.etransfer_report; v jsonb; v_payment uuid;
begin
  select * into r from app.etransfer_report where id = p_id for update;
  if r.id is null then raise exception 'That e-Transfer was not found.' using errcode = 'P0001'; end if;
  if r.status <> 'waiting' then raise exception 'That e-Transfer is already settled.' using errcode = 'P0001'; end if;
  if app._agent_is(p_staff) then raise exception 'A person confirms an e-Transfer.' using errcode = '42501'; end if;
  v := jsonb_build_object('id', r.booking_id, 'method', 'etransfer', 'amount', coalesce(nullif(btrim(p_amount), ''), to_char(r.amount_cents / 100.0, 'FM999999990.00')),
    'note', 'The advertiser told us about this e-Transfer.' || coalesce(' Bank reference ' || r.bank_reference || '.', ''));
  perform set_config('app.etransfer_report', r.id::text, true);
  if exists (select 1 from app.tip where reference = r.reference) then perform app.tip_manual(v, p_staff); else perform app.slot_manual_payment(v); end if;
  perform set_config('app.etransfer_report', '', true);
  select payment_id into v_payment from app.etransfer_report where id = r.id;
  if v_payment is null then raise exception 'The payment could not be recorded. Record it on the booking.' using errcode = 'P0001'; end if;
  return v_payment;
end $$;

create function app.etransfer_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.etransfer_report; v_note text := nullif(btrim(left(p ->> 'note', 500)), '');
begin
  if p ->> 'what' = 'confirm' then
    perform app.etransfer_found((p ->> 'id')::uuid, p_staff, p ->> 'amount');
  elsif p ->> 'what' in ('not_found', 'other') then
    if app._agent_is(p_staff) then raise exception 'A person answers an e-Transfer.' using errcode = '42501'; end if;
    if p ->> 'what' = 'other' and coalesce(length(v_note), 0) < 3 then raise exception 'Write a note that says why it is closed.' using errcode = 'P0001'; end if;
    update app.etransfer_report set status = case p ->> 'what' when 'other' then 'closed' else 'not_found' end, decided_by = p_staff, decided_at = now(), note = v_note
     where id = (p ->> 'id')::uuid and status = 'waiting' returning * into r;
    if r.id is null then raise exception 'That e-Transfer is already settled.' using errcode = 'P0001'; end if;
    perform app.todo_close('etransfer_check', r.id);
    if r.status = 'not_found' then
      -- two days to answer before the quote can expire
      update app.slot_booking set quote_expires_at = greatest(quote_expires_at, now() + interval '2 days') where id = r.booking_id and number = r.reference and status = 'quoted' and paid_at is null;
      perform app.notify('advertiser_etransfer_not_found', r.booking_id, jsonb_build_object('paid_cents', r.amount_cents), true, 'advertiser', 'etransfer:' || r.id);
    end if;
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  perform app.live_bump(array['money', 'bookings']);
  return jsonb_build_object('ok', true);
end $$;

-- the reviewed list, the matches of a bank line, and what a paste does with them
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$    'overpaid', coalesce($o$,
$n$    'etransfers', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'number', e.reference, 'booking_id', e.booking_id, 'amount_cents', e.amount_cents, 'bank_reference', e.bank_reference, 'at', e.created_at,
        'cancelled', b.status = 'cancelled', 'owed_cents', case when e.reference = b.number then app.booking_balance(b.id) else (select amount_cents from app.tip where reference = e.reference) end) order by e.created_at)
      from app.etransfer_report e join app.slot_booking b on b.id = e.booking_id where e.status = 'waiting'), '[]'::jsonb),
    'overpaid', coalesce($n$);
select pg_temp.patch_fn('app.recon_candidates(uuid)'::regprocedure, $o$    union all
    select jsonb_build_object('kind', 'refund',$o$,
$n$    union all
    select jsonb_build_object('kind', 'etransfer', 'id', e.id, 'label', 'e-Transfer the advertiser sent for ' || e.reference || coalesce(' (' || e.bank_reference || ')', ''), 'on', (e.created_at at time zone 'America/Toronto')::date,
      'days', (e.created_at at time zone 'America/Toronto')::date - l.line_on)
    from app.bank_line l join app.etransfer_report e on e.status = 'waiting' and e.amount_cents = l.amount_cents
    where l.id = p_line and l.amount_cents > 0 and abs((e.created_at at time zone 'America/Toronto')::date - l.line_on) <= 10
    union all
    select jsonb_build_object('kind', 'refund',$n$);
select pg_temp.patch_fn('app.bank_line_act(jsonb, uuid)'::regprocedure, $o$    update app.bank_line set status = 'matched', match_kind = v_kind, match_id = v_id,$o$,
$n$    -- money an advertiser told us about: the payment is recorded first, then the line is matched to it
    if v_kind = 'etransfer' then v_id := app.etransfer_found(v_id, p_staff); v_kind := 'payment'; end if;
    update app.bank_line set status = 'matched', match_kind = v_kind, match_id = v_id,$n$);
create function app.etransfer_paste(p_line uuid, p_candidates jsonb, p_text text, p_staff uuid) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_ids uuid[]; v_payment uuid;
begin
  -- a payment already on record may be this very line: a person picks, so one transfer is never counted twice
  if exists (select 1 from jsonb_array_elements(p_candidates) c where c ->> 'kind' = 'payment') then return false; end if;
  -- recorded at once only when the bank line names the slot or the bank's own reference; otherwise a person picks
  select array_agg(e.id) into v_ids from jsonb_array_elements(p_candidates) c join app.etransfer_report e on c ->> 'kind' = 'etransfer' and e.id = (c ->> 'id')::uuid
   where upper(p_text) ~ ('\m' || e.reference || '\M') or (length(e.bank_reference) >= 5 and upper(p_text) ~ ('\m' || e.bank_reference || '\M'));
  if coalesce(cardinality(v_ids), 0) <> 1 then return false; end if;
  v_payment := app.etransfer_found(v_ids[1], p_staff);
  update app.bank_line set status = 'matched', match_kind = 'payment', match_id = v_payment, note = 'Matched on paste', matched_at = now(), matched_by = p_staff where id = p_line;
  return true;
exception when others then return false;  -- over this person's limit, or no longer owed: the line stays open
end $$;
select pg_temp.patch_fn('app.bank_lines_add(jsonb, uuid)'::regprocedure, $o$    if jsonb_array_length(v_c) = 1 and abs((v_c -> 0 ->> 'days')::integer) <= 3 then$o$,
$n$    if app.etransfer_paste(v_id, v_c, v_desc, p_staff) then
      v_matched := v_matched + 1;
    elsif jsonb_array_length(v_c) = 1 and v_c -> 0 ->> 'kind' <> 'etransfer' and abs((v_c -> 0 ->> 'days')::integer) <= 3 then$n$);

-- the advertiser's own pages show it; nobody is chased for money they told us they sent
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$'balance_cents', app.booking_balance(b.id),$o$, $n$'balance_cents', app.booking_balance(b.id), 'etransfer', app.etransfer_public(b.number),$n$);
select pg_temp.patch_fn('app.pay_view(text)'::regprocedure, $o$  select coalesce(app.pay_view_slot(p_token_sha256), ($o$,
  $n$  select jsonb_build_object('etransfer', (select app.etransfer_public(q.reference) from app.payment_request q where q.token_sha256 = p_token_sha256)) || coalesce(app.pay_view_slot(p_token_sha256), ($n$);
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure, $o$where status = 'quoted' and quote_reminded_at is null$o$, $n$where status = 'quoted' and not app.etransfer_waiting(number) and quote_reminded_at is null$n$);
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure, $o$where status = 'quoted' and quote_expires_at <= now()$o$, $n$where status = 'quoted' and not app.etransfer_waiting(number) and quote_expires_at <= now()$n$);
select pg_temp.patch_fn('app.job_promo_balance()'::regprocedure, $o$where status = 'quoted' and paid_at is null$o$, $n$where status = 'quoted' and not app.etransfer_waiting(number) and paid_at is null$n$);
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$'advertiser_payment_review',$o$, $n$'advertiser_payment_review', 'advertiser_etransfer_not_found',$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$'bank_lines_add', 'bank_line_act', 'data_check_answer'$o$, $n$'bank_lines_add', 'bank_line_act', 'etransfer_act', 'data_check_answer'$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:reconciliation', 'staff_do:bank_lines_add', 'staff_do:bank_line_act' then$o$,
$n$    when 'staff_do:etransfer_act' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      return app.etransfer_act(p, p_staff);
    when 'staff_read:reconciliation', 'staff_do:bank_lines_add', 'staff_do:bank_line_act' then$n$);

-- while the claim waits, no quote expires and no balance is chased: its To do is answered on Reconciliation, not ticked off
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$      update app.todo set done_at = now() where id = (p ->> 'id')::uuid and done_at is null;$o$,
$n$      if exists (select 1 from app.todo t join app.etransfer_report e on e.id = t.subject_id where t.id = (p ->> 'id')::uuid and t.kind = 'etransfer_check' and e.status = 'waiting') then
        raise exception 'Answer this e-Transfer on Reconciliation. The To do closes by itself.' using errcode = 'P0001'; end if;
      update app.todo set done_at = now() where id = (p ->> 'id')::uuid and done_at is null;$n$);

-- 3 and 4. Texts --------------------------------------------------------------------------------------------------------

alter table app.text_outbox add column due_at timestamptz not null default now(), add column dedupe text;
comment on column app.text_outbox.due_at is 'When the text is due. Tries that wait do not move it, so a late text can be told (0108).';
comment on column app.text_outbox.dedupe is 'One text per key, for example one enquiry confirmation per number per day (0108).';
update app.text_outbox set due_at = created_at where status = 'queued';
create unique index text_outbox_dedupe on app.text_outbox (dedupe);
alter table app.text_outbox drop constraint text_outbox_status_check, add constraint text_outbox_status_check check (status in ('queued', 'sent', 'failed', 'dropped'));

insert into app.setting (key, value, label, section, is_public) values
  ('lead_text_on', 'true', 'Text a person who sends us their phone number that we got their message (once a day per number)', 'phone', false),
  ('text_stale_minutes', '120', 'Minutes an automatic text may wait before it is dropped instead of sent late', 'phone', false);
insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) values
  ('etransfer_sent', 'An advertiser says they sent an e-Transfer', 'bookings', array['admin', 'finance'], 'normal', 'payments', true, false, 'Look for it at the bank, then confirm it on Reconciliation.'),
  ('text_failed', 'A text could not be sent', 'bookings', array['admin', 'sales'], 'normal', 'bookings', true, false, 'The thread shows the text and why. Email or call instead.'),
  ('texts_failing', 'Texts are not going out', 'site', array['admin'], 'urgent', 'site', true, true, 'Raised after 10 minutes, before any text is dropped. Check the shared line in the hub.');

-- the next time inside texting hours (08:00 to 21:00 in Toronto): now, or the coming morning
create function app.text_hours(p_at timestamptz) returns timestamptz
language sql stable set search_path = pg_catalog as $$
  select case when t.h >= 8 and t.h < 21 then p_at else (t.d + case when t.h >= 21 then 1 else 0 end + time '08:00') at time zone 'America/Toronto' end
  from (select extract(hour from p_at at time zone 'America/Toronto') h, (p_at at time zone 'America/Toronto')::date d) t $$;

-- an enquiry with a phone number: one short confirmation. The hub adds the business name to it, as to every automatic text.
create function app.lead_text() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_phone text := app.phone_e164(new.phone); v_first text := (regexp_match(btrim(coalesce(new.name, '')), '^([[:alpha:]][[:alpha:]''-]{0,29})(\s|$)'))[1]; v_thread uuid; v_at timestamptz := app.text_hours(now());
begin
  if v_phone is null or new.status <> 'new' or not app.setting_bool('lead_text_on', true) or not app.setting_bool('texts_on', true) or nullif(app.setting_text('phone'), '') is null
     or app._agent_test_contact(new.email, new.name) or exists (select 1 from app.advertiser where id = new.advertiser_id and (blocked or deleted_at is not null))
     or exists (select 1 from app.phone_thread where phone = v_phone and marketing_opt_out) then return null; end if;
  v_thread := app.phone_thread_for(v_phone);
  insert into app.text_outbox (thread_id, to_phone, body, kind, send_after, due_at, dedupe)
  values (v_thread, v_phone, left('Hi ' || case when new.kind = 'game' and new.name = 'Game player' then 'there' else coalesce(v_first, 'there') end || ', we got your ' ||
    case new.kind when 'slot_request' then 'slot request' when 'estimate' then 'estimate request' when 'game' then 'game entry and your code is in your email' else 'message' end || '. ' ||
    coalesce(app.setting_text('reply_promise'), '') || ' Reply here to add anything. Reply STOP to opt out.', 600), 'transactional', v_at, v_at,
    'lead:' || v_phone || ':' || (now() at time zone 'America/Toronto')::date)
  on conflict (dedupe) do nothing;
  return null;
exception when others then
  raise warning 'lead text skipped: %', sqlstate;  -- the enquiry is kept whatever happens to its text
  return null;
end $$;
create trigger lead_text after insert on app.lead for each row execute function app.lead_text();

-- who hears that a text did not go: the person who typed it, else Admins and Sales (at most once an hour)
create function app.text_not_sent(p_text app.text_outbox, p_why text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_url text := '/staff/phone?thread=' || p_text.thread_id;
begin
  if p_text.sent_by is not null and not app._agent_is(p_text.sent_by) and exists (select 1 from app.staff where id = p_text.sent_by and active) then
    insert into app.alert (staff_id, code, tier, title, body, url, grp) values (p_text.sent_by, 'text_failed', 'urgent', 'Your text was not sent', p_why || ' Call or email instead, or send it again.', v_url, 'bookings');
    perform app.live_bump(array['alerts']);
  elsif coalesce(p_text.dedupe, '') not like 'lead:%' and not exists (select 1 from app.alert where code = 'text_failed' and title = 'A text could not be sent' and created_at > now() - interval '1 hour') then
    perform app.alert_raise('text_failed', 'A text could not be sent', p_why, v_url);
  end if;
end $$;

-- before anything is sent: a text past its use is not sent, and Admins hear when texts wait
create function app.texts_watch() returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.text_outbox; v_limit integer := greatest(15, app.setting_int('text_stale_minutes', 120)); v_why text; v_n integer;
begin
  -- STOP said after a confirmation was queued: it is not sent, and it is no fault of the line
  update app.text_outbox q set status = 'dropped', last_error = 'This number said STOP.' where q.status = 'queued' and q.dedupe like 'lead:%'
     and exists (select 1 from app.phone_thread t where t.id = q.thread_id and t.marketing_opt_out);
  for o in select * from app.text_outbox where status = 'queued' and due_at < now() - make_interval(mins => v_limit) order by due_at for update skip locked loop
    v_why := 'It waited more than ' || v_limit || ' minutes, so it was not sent late.' || coalesce(' Last answer: ' || left(o.last_error, 160), '');
    update app.text_outbox set status = case when o.sent_by is null or app._agent_is(o.sent_by) then 'dropped' else 'failed' end, last_error = v_why where id = o.id;
    perform app.text_not_sent(o, v_why);
    perform app.live_bump(array['texts']);
  end loop;
  select count(*) into v_n from app.text_outbox q where q.status = 'queued' and q.attempts > 0 and q.due_at < now() - interval '10 minutes'
     and not exists (select 1 from app.text_outbox s where s.status = 'sent' and s.sent_at > q.due_at);
  if v_n > 0 and not exists (select 1 from app.todo where kind = 'texts_failing' and created_at > now() - interval '6 hours') then
    insert into app.todo (title, priority, source, kind, role, url, subject) values ('Texts are not going out: check the shared line in the hub', 1, 'auto', 'texts_failing', 'admin', '/staff/phone', 'texts:failing')
    on conflict (subject) where done_at is null do nothing;
    perform app.alert_raise('texts_failing', 'Texts are not going out', v_n || case when v_n = 1 then ' text has' else ' texts have' end || ' waited over 10 minutes. After ' || v_limit || ' minutes a text is not sent any more.', '/staff/phone');
    perform app.live_bump(array['todos']);
  end if;
end $$;

create or replace function app.texts_due(p_limit integer default 20) returns jsonb
language plpgsql volatile security definer set search_path = app, pg_temp as $$
begin
  perform app.texts_watch();
  return (select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', o.id, 'to', o.to_phone, 'body', o.body, 'kind', o.kind, 'attempts', o.attempts) x
    from app.text_outbox o where o.status = 'queued' and o.send_after <= now() order by o.send_after limit least(greatest(p_limit, 1), 100)) q);
end $$;

select pg_temp.patch_fn('app.texts_result(jsonb)'::regprocedure, $o$      on conflict (id) do nothing;$o$, $n$      on conflict (id) do nothing;
      update app.todo set done_at = now() where kind = 'texts_failing' and done_at is null;$n$);
select pg_temp.patch_fn('app.texts_result(jsonb)'::regprocedure, $o$      perform app.alert_raise('text_failed', 'A text could not be sent', left(r ->> 'error', 200), '/staff/phone?thread=' || o.thread_id);$o$,
$n$      perform app.text_not_sent(o, coalesce(left(r ->> 'error', 200), 'No answer') || '.');
    elsif r ->> 'error' like '%quiet\_hours%' then  -- held until the morning: due then, so it is not late then
      update app.text_outbox set last_error = left(r ->> 'error', 300), send_after = greatest(app.text_hours(now()), now() + interval '15 minutes'), due_at = greatest(app.text_hours(now()), now() + interval '15 minutes') where id = o.id;$n$);

-- the thread says why a text did not go
select pg_temp.patch_fn('app.staff_thread(jsonb)'::regprocedure, $o$'by', s.name, 'status', o.status)$o$, $n$'by', s.name, 'status', o.status, 'why', case when o.status in ('failed', 'dropped') then o.last_error end)$n$);

-- what is open now and already over -------------------------------------------------------------------------------------

select app.booking_money_todos(b.id) from app.slot_booking b
 where exists (select 1 from app.todo t where t.done_at is null and t.subject_id = b.id) or exists (select 1 from app.change_ask c join app.todo t on t.subject_id = c.id and t.done_at is null where c.booking_id = b.id);
update app.todo t set done_at = now() where t.done_at is null and (
  (t.kind in ('lead_reply', 'game_lead') and exists (select 1 from app.lead l where l.id = t.subject_id and (l.status <> 'new' or l.last_contact_at is not null)))
  or (t.kind = 'run_late' and exists (select 1 from app.run r where r.id = t.subject_id and r.status in ('done', 'skipped')))
  or (t.kind = 'payout_bank' and exists (select 1 from app.payout_bank k where k.id = t.subject_id and not k.is_current))
  or (t.kind = 'tip_staff' and coalesce((select sum(x.amount_cents) from app.tip_share x where x.staff_id = t.subject_id and x.status = 'owed'), 0) <= 0)
  or (t.kind = 'ledger_failed' and exists (select 1 from app.journal j where 'ledger:' || j.source_key = t.subject))
  or (t.kind = 'dispute' and not exists (select 1 from app.payment_dispute d, unnest(array[1, 3, 7]) n where d.status in ('needs_response', 'warning_needs_response') and md5('dispute:' || d.dispute_id || ':' || n)::uuid = t.subject_id))
  or (t.source like 'payout\_settle:%' and (exists (select 1 from app.distributor_payout o where 'payout_settle:' || o.id = t.source and o.status <> 'prepared')
      or exists (select 1 from app.todo x where x.source = t.source and x.done_at is null and (x.created_at, x.id) < (t.created_at, t.id))))
  or (t.source like 'heal\_breaker:%' and exists (select 1 from app.heal_playbook h where 'heal_breaker:' || h.id = t.source and h.enabled))
  or (t.source like 'reply\_unanswered:%' and exists (select 1 from app.reply_event e where 'reply_unanswered:' || e.channel || ':' || e.ref = t.source and e.replied_at is not null))
  or (t.source like 'ai\_spend\_%' and right(t.source, 7) < to_char(now() at time zone 'America/Toronto', 'YYYY-MM')));

do $$
declare f text;
begin
  foreach f in array array['booking_money_todos(uuid)', 'booking_money_follow()', 'dispute_todos()', 'source_todos()', 'etransfer_waiting(text)', 'etransfer_public(text)', 'etransfer_sent(jsonb)', 'etransfer_settle()',
      'etransfer_found(uuid, uuid, text)', 'etransfer_act(jsonb, uuid)', 'etransfer_paste(uuid, jsonb, text, uuid)', 'text_hours(timestamptz)', 'lead_text()', 'text_not_sent(app.text_outbox, text)', 'texts_watch()'] loop
    execute format('revoke execute on function app.%s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.etransfer_sent(jsonb) to service_role;

update app.schema_marker set version = 108, applied_at = now();
