-- R2 payments, part 2 of 2: quotes paid on one page, proofs approved by the advertiser, refunds with an Admin
-- approval above the Finance limit, and the notices each step sends (email always, a text only when it is urgent,
-- and the same notice in the advertiser's own pages).
-- Ported in shape from the reference platform's 0129_offers_and_rentals (one quote per request, expiry, reminders), 0019_booking_app
-- (sign and pay on one page), 0250 (refund limits and approvals), 0230 (notices per booking moment); AdRunners nouns.
-- Rules held here: a quote needs a run that can still take the slot; a quote is paid once and books the slot; a
-- paid slot the run can no longer take is never lost (staff are told at once); a refund is never above what was
-- taken; a refund above the Finance limit waits for an Admin who did not ask for it.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('quote_valid_days',          '14',            'Days a quote can be paid before it expires',                                  'payments', false),
  ('quote_reminder_days',       '3',             'Days before a quote expires when the advertiser gets one reminder',          'payments', false),
  ('tax_rate_bp',               '1300',          'Sales tax on slot bookings, in hundredths of a percent (1300 is 13 percent HST)', 'payments', true),
  ('refund_finance_limit_cents', '50000',        'Refunds above this amount (cents) wait for an Admin approval',                 'payments', false),
  ('terms_version',             '"2026-11-15"', 'Version of the advertising terms an advertiser accepts when paying',           'payments', true),
  ('artwork_deadline_days',     '10',            'Days before the run when the artwork is due (one reminder if it is missing)', 'artwork',  true),
  ('artwork_min_short_px',      '1275',          'Smallest short side of an image file, in pixels (300 dpi on a 4.25 inch side)', 'artwork', true),
  ('artwork_min_long_px',       '3300',          'Smallest long side of an image file, in pixels (300 dpi on an 11 inch side)', 'artwork',  true),
  ('texts_urgent_on',           'true',          'Text advertisers when a notice is urgent (a failed payment, artwork due soon)', 'phone',  false),
  ('review_url',                '""',            'Where a finished campaign asks for a review (blank: no review button)',       'brand',    false)
on conflict (key) do nothing;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('quote_paid',       'A quote was paid',                       'bookings', array['admin', 'sales', 'finance'], 'normal', 'bookings', false, null),
  ('payment_failed',   'A card payment did not go through',      'bookings', array['admin', 'sales', 'finance'], 'normal', 'bookings', false, 'The advertiser was emailed and texted a link to try again.'),
  ('paid_not_booked',  'Paid, but the run could not take the slot', 'bookings', array['admin', 'sales'],        'urgent', 'bookings', true,  'Pick another run with the advertiser, or refund.'),
  ('refund_approval',  'A refund waits for an Admin',            'bookings', array['admin'],                    'urgent', 'bookings', true,  null),
  ('proof_answered',   'An advertiser answered a proof',         'bookings', array['admin', 'sales', 'ops'],    'normal', 'bookings', false, null)
on conflict (rule) do nothing;

-- a quote that expires goes back to a request staff can quote again
insert into app.status_flow (entity, from_status, to_status) values ('slot_booking', 'quoted', 'requested') on conflict do nothing;

alter table app.slot_booking
  add column quote_cents        integer check (quote_cents > 0),
  add column tax_cents          integer check (tax_cents >= 0),
  add column quote_note         text check (length(quote_note) <= 1000),
  add column quote_sent_at      timestamptz,
  add column quote_expires_at   timestamptz,
  add column quote_reminded_at  timestamptz,
  add column terms_version      text,
  add column terms_accepted_at  timestamptz,
  add column paid_at            timestamptz,
  add column payment_id         uuid references app.payment (id),
  add column proof_status       text not null default 'none' check (proof_status in ('none', 'sent', 'approved', 'changes')),
  add column proof_note         text check (length(proof_note) <= 1000),
  add column proof_sent_at      timestamptz,
  add column artwork_reminded_at timestamptz;
create index slot_booking_payment on app.slot_booking (payment_id);
create index slot_booking_quote_due on app.slot_booking (quote_expires_at) where status = 'quoted';

-- ------------------------------------------------------------------ notices
-- One row per moment and person. The tick renders the email in AdRunners' look, adds a text when the notice is urgent
-- and the advertiser has a phone, and the advertiser sees the same notice on their request page and in their account.
create table app.notice (
  id            uuid primary key default gen_random_uuid(),
  audience      text not null check (audience in ('advertiser', 'staff')),
  advertiser_id uuid references app.advertiser (id) on delete cascade,
  booking_id    uuid references app.slot_booking (id) on delete cascade,
  code          text not null check (code ~ '^[a-z][a-z_]{2,59}$'),
  vars          jsonb not null default '{}'::jsonb,
  urgent        boolean not null default false,
  dedupe        text unique,
  state         text not null default 'queued' check (state in ('queued', 'done')),
  created_at    timestamptz not null default now(),
  sent_at       timestamptz,
  texted        boolean not null default false,
  check (audience = 'staff' or advertiser_id is not null)
);
create index notice_advertiser on app.notice (advertiser_id, created_at desc);
create index notice_booking on app.notice (booking_id, created_at desc);
create index notice_due on app.notice (created_at) where state = 'queued';
alter table app.notice enable row level security;
revoke all on app.notice from public, anon, authenticated;

create function app.notify(p_code text, p_booking uuid, p_vars jsonb default '{}'::jsonb, p_urgent boolean default false, p_audience text default 'advertiser', p_dedupe text default null) returns void
language plpgsql security definer set search_path = app as $$
begin
  insert into app.notice (audience, advertiser_id, booking_id, code, vars, urgent, dedupe)
  select p_audience, b.advertiser_id, b.id, p_code, coalesce(p_vars, '{}'::jsonb), p_urgent, p_dedupe from app.slot_booking b where b.id = p_booking
  on conflict (dedupe) do nothing;
end $$;

-- A phone number written by a person, as E.164, or null (Canada and the US only).
create function app.phone_e164(p text) returns text language sql immutable set search_path = app as $$
  select case when d ~ '^[2-9][0-9]{9}$' then '+1' || d when d ~ '^1[2-9][0-9]{9}$' then '+' || d end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') d) x $$;

-- What the tick sends now: the notice with the booking's facts, the address, and the phone for an urgent text.
create function app.notices_due(p_limit integer default 50) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x order by x ->> 'created_at'), '[]') from (
    select jsonb_build_object('id', n.id, 'code', n.code, 'audience', n.audience, 'urgent', n.urgent, 'created_at', n.created_at,
      'to', case when n.audience = 'staff' then nullif(app.setting_text('staff_alert_email'), '') else ad.email end,
      'phone', case when n.audience = 'advertiser' and n.urgent and app.setting_bool('texts_urgent_on', true) and nullif(app.setting_text('phone'), '') is not null then app.phone_e164(ad.phone) end,
      'vars', n.vars || jsonb_build_object('booking_id', b.id, 'number', b.number, 'token', b.public_token, 'name', coalesce(ad.contact_name, ad.business_name, ''),
        'area', a.name, 'run_date', r.run_date, 'slot_type', st.name, 'quantity', b.quantity, 'quote_cents', b.quote_cents, 'tax_cents', b.tax_cents,
        'total_cents', b.quote_cents + coalesce(b.tax_cents, 0), 'quote_expires_at', b.quote_expires_at, 'quote_note', b.quote_note, 'proof_note', b.proof_note,
        'artwork_due', case when r.run_date is not null then r.run_date - app.setting_int('artwork_deadline_days', 10) end, 'review_url', nullif(app.setting_text('review_url'), ''))) x
    from app.notice n left join app.slot_booking b on b.id = n.booking_id left join app.advertiser ad on ad.id = n.advertiser_id
      left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id left join app.slot_type st on st.id = b.slot_type_id
    where n.state = 'queued' order by n.created_at limit least(greatest(p_limit, 1), 200)) q $$;

-- The tick reports what it did. p: [{id, text}] where text is the body of the urgent text (null: no text).
create function app.notices_sent(p jsonb) returns integer language plpgsql security definer set search_path = app as $$
declare r jsonb; n app.notice; v_phone text; v_thread uuid; c integer := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    select * into n from app.notice where id = (r ->> 'id')::uuid and state = 'queued' for update;
    continue when n.id is null;
    if nullif(r ->> 'text', '') is not null and n.urgent and n.audience = 'advertiser' and nullif(app.setting_text('phone'), '') is not null then
      select app.phone_e164(phone) into v_phone from app.advertiser where id = n.advertiser_id;
      if v_phone is not null then
        v_thread := app.phone_thread_for(v_phone);
        insert into app.text_outbox (thread_id, to_phone, body, kind) values (v_thread, v_phone, left(r ->> 'text', 600), 'transactional');
        update app.notice set texted = true where id = n.id;
      end if;
    end if;
    update app.notice set state = 'done', sent_at = now() where id = n.id;
    c := c + 1;
  end loop;
  if c > 0 then perform app.live_bump(array['texts']); end if;
  return c;
end $$;

-- What an advertiser sees in their pages: the notices about their bookings, newest first.
create function app.notices_for(p_advertiser uuid, p_booking uuid default null) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', n.code, 'at', n.created_at, 'number', b.number, 'vars', n.vars) order by n.created_at desc), '[]')
  from (select * from app.notice where audience = 'advertiser' and advertiser_id = p_advertiser and (p_booking is null or booking_id = p_booking)
        order by created_at desc limit 20) n left join app.slot_booking b on b.id = n.booking_id $$;

-- ------------------------------------------------------------------ quotes
-- Staff send one price per request (Sales, Operations, Admin). Sending again replaces the price and the open pay link.
create function app.quote_send(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; v_cents integer; v_at bigint := floor(extract(epoch from clock_timestamp()));
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if b.status not in ('requested', 'quoted') then raise exception 'A quote can be sent only before the slot is booked.' using errcode = 'P0001'; end if;
  begin v_cents := round((nullif(btrim(p ->> 'amount'), ''))::numeric * 100); exception when others then v_cents := null; end;
  if v_cents is null or v_cents <= 0 then raise exception 'Enter the price in dollars, before tax.' using errcode = 'P0001'; end if;
  if v_cents > 10000000 then raise exception 'That price is above $100,000. Check the amount.' using errcode = 'P0001'; end if;
  if b.run_id is null then raise exception 'Pick a run before sending the quote.' using errcode = 'P0001'; end if;
  perform app.run_check(b.run_id, b.industry_id, b.id);
  update app.slot_booking set quote_cents = v_cents, tax_cents = round(v_cents * app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer, estimate_cents = v_cents,
    quote_note = nullif(btrim(left(p ->> 'note', 1000)), ''), quote_sent_at = now(), quote_reminded_at = null,
    quote_expires_at = now() + make_interval(days => app.setting_int('quote_valid_days', 14)), status = 'quoted'
  where id = b.id;
  update app.payment_request set status = 'canceled' where reference = b.number and status = 'open';
  perform app.notify('advertiser_quote_ready', b.id, '{}'::jsonb, false, 'advertiser', 'quote:' || b.id || ':' || v_at);
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', 'Quote sent for ' || b.number, '/staff/bookings/' || b.id, current_setting('app.staff_id', true));
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'number', b.number);
end $$;

-- The advertiser starts paying the quote from their request page (the request link is the key). One open pay link per
-- booking; the server made the pay link's token and passes only its hash. Paying accepts the advertising terms.
create function app.pay_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; ad app.advertiser; v_id uuid;
begin
  select * into b from app.slot_booking where public_token = p ->> 'token' and length(p ->> 'token') = 64 for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if b.paid_at is not null or b.status in ('booked', 'artwork_ok', 'printed', 'delivered') then raise exception 'This slot is already paid.' using errcode = 'P0001'; end if;
  if b.status <> 'quoted' or b.quote_cents is null then raise exception 'There is no quote to pay on this request yet.' using errcode = 'P0001'; end if;
  if b.quote_expires_at < now() then raise exception 'This quote has expired. Reply to the quote email and we send a fresh one.' using errcode = 'P0001'; end if;
  if not coalesce((p ->> 'terms')::boolean, false) then raise exception 'Tick the box to accept the advertising terms.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  perform app.run_check(b.run_id, b.industry_id, b.id);
  select * into ad from app.advertiser where id = b.advertiser_id;
  if ad.blocked then raise exception 'This account cannot pay online. Write to us.' using errcode = 'P0001'; end if;
  update app.payment_request set status = 'canceled' where reference = b.number and status = 'open';
  update app.slot_booking set terms_version = app.setting_text('terms_version'), terms_accepted_at = now() where id = b.id;
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at)
    values (p ->> 'token_sha256', b.number, b.advertiser_id, 'charge', b.quote_cents + coalesce(b.tax_cents, 0), 'Slot ' || b.number, now() + interval '2 hours')
    returning id into v_id;
  return jsonb_build_object('payreq_id', v_id, 'reference', b.number, 'amount_cents', b.quote_cents + coalesce(b.tax_cents, 0), 'currency', 'cad',
    'party', jsonb_build_object('id', ad.id, 'email', ad.email, 'name', coalesce(ad.contact_name, ad.business_name, '')),
    'customer_id', (select customer_id from app.payment_customer where party_id = ad.id));
end $$;

-- What the pay page shows for a pay link (the link is the key).
create function app.pay_view(p_token_sha256 text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('number', b.number, 'token', b.public_token, 'status', b.status, 'area', a.name, 'run_date', r.run_date, 'slot_type', st.name, 'quantity', b.quantity,
    'quote_cents', b.quote_cents, 'tax_cents', b.tax_cents, 'total_cents', f.amount_cents, 'terms_version', b.terms_version)
  from app.payment_request f join app.slot_booking b on b.number = f.reference join app.slot_type st on st.id = b.slot_type_id
    left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id
  where f.token_sha256 = p_token_sha256 $$;

-- A paid link books the slot at once, for the pay page and the webhook alike. If the run can no longer take it, the
-- money is kept on record, nothing is lost, and staff are told to move it to another run or refund.
create function app.slot_paid() returns trigger language plpgsql security definer set search_path = app as $$
declare b app.slot_booking;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' and new.kind = 'charge' then
    select * into b from app.slot_booking where number = new.reference for update;
    if b.id is null then return new; end if;
    update app.slot_booking set paid_at = coalesce(paid_at, now()), payment_id = new.payment_id where id = b.id;
    begin
      update app.slot_booking set status = 'booked' where id = b.id and status = 'quoted';
    exception when others then
      perform app.alert_raise('paid_not_booked', 'Paid, not booked: ' || b.number, left(sqlerrm, 200), '/staff/bookings/' || b.id);
      perform app.todo_open('paid_not_booked', b.id, 'Paid, not booked: ' || b.number, 'sales', '/staff/bookings/' || b.id, null, 1);
    end;
    perform app.notify('advertiser_booking_confirmed', b.id, jsonb_build_object('paid_cents', new.amount_cents), false, 'advertiser', 'paid:' || b.id);
    perform app.notify('staff_quote_paid', b.id, jsonb_build_object('paid_cents', new.amount_cents), false, 'staff', 'staffpaid:' || b.id);
    perform app.alert_raise('quote_paid', 'Paid: ' || b.number, null, '/staff/bookings/' || b.id);
    insert into app.activity (kind, summary, url) values ('payment', 'Slot ' || b.number || ' was paid', '/staff/bookings/' || b.id);
    perform app.live_bump(array['bookings', 'activity']);
  end if;
  return new;
end $$;
create trigger payment_request_slot_paid after update of status on app.payment_request for each row execute function app.slot_paid();

-- A card that did not go through, and money given back: the advertiser hears at once.
create function app.slot_payment_notice() returns trigger language plpgsql security definer set search_path = app as $$
declare b app.slot_booking;
begin
  select * into b from app.slot_booking where number = new.reference;
  if b.id is null then return new; end if;
  if new.kind = 'charge' and new.status = 'failed' and (tg_op = 'INSERT' or old.status is distinct from 'failed') then
    perform app.notify('advertiser_payment_failed', b.id, jsonb_build_object('error', left(new.error, 200)), true, 'advertiser', 'payfail:' || new.id);
    perform app.notify('staff_payment_failed', b.id, '{}'::jsonb, false, 'staff', 'staffpayfail:' || new.id);
    perform app.alert_raise('payment_failed', 'Card did not go through: ' || b.number, null, '/staff/bookings/' || b.id);
  end if;
  if tg_op = 'UPDATE' and new.kind in ('charge', 'manual') and new.refunded_cents > old.refunded_cents then
    perform app.notify('advertiser_refund_issued', b.id, jsonb_build_object('refund_cents', new.refunded_cents - old.refunded_cents, 'card_last4', new.card_last4), false, 'advertiser',
      'refund:' || new.id || ':' || new.refunded_cents);
    update app.refund_ask set status = 'done' where payment_id = new.id and status = 'approved';
  end if;
  return new;
end $$;

-- ------------------------------------------------------------------ refunds
create table app.refund_ask (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references app.slot_booking (id),
  payment_id   uuid not null references app.payment (id),
  amount_cents integer not null check (amount_cents > 0),
  reason       text not null check (length(reason) between 3 and 500),
  asked_by     uuid not null references app.staff (id),
  status       text not null default 'waiting' check (status in ('waiting', 'approved', 'declined', 'done', 'failed')),
  decided_by   uuid references app.staff (id),
  decided_at   timestamptz,
  error        text,
  created_at   timestamptz not null default now()
);
create index refund_ask_booking on app.refund_ask (booking_id, created_at desc);
create index refund_ask_payment on app.refund_ask (payment_id);
create index refund_ask_asked_by on app.refund_ask (asked_by);
create index refund_ask_decided_by on app.refund_ask (decided_by);
create index refund_ask_waiting on app.refund_ask (created_at) where status = 'waiting';
alter table app.refund_ask enable row level security;
revoke all on app.refund_ask from public, anon, authenticated;

create trigger payment_slot_notice after insert or update of status, refunded_cents on app.payment for each row execute function app.slot_payment_notice();

-- What the server needs to ask the processor for an approved refund.
create function app.refund_ready(a app.refund_ask) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('ready', true, 'ask_id', a.id, 'intent_id', y.intent_id, 'charge_id', y.charge_id, 'amount_cents', a.amount_cents, 'number', b.number, 'key', 'refund:' || a.id)
  from app.payment y join app.slot_booking b on b.id = a.booking_id where y.id = a.payment_id $$;

-- Finance or an Admin asks for a refund of a card payment on a booking. Within the Finance limit it is ready at once;
-- above it, it waits for an Admin other than the person who asked.
create function app.refund_ask(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; y app.payment; a app.refund_ask; v_cents integer; v_staff uuid := nullif(current_setting('app.staff_id', true), '')::uuid;
  v_role text := current_setting('app.staff_role', true); v_owner boolean; v_left bigint; v_limit integer := app.setting_int('refund_finance_limit_cents', 50000);
begin
  select owner into v_owner from app.staff where id = v_staff;
  if v_role not in ('admin', 'finance') and not coalesce(v_owner, false) then raise exception 'Refunds are made by Finance or an Admin.' using errcode = '42501'; end if;
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  select * into y from app.payment where reference = b.number and kind = 'charge' and status = 'succeeded' and captured_cents > refunded_cents order by created_at desc limit 1 for update;
  if y.id is null then raise exception 'There is no card payment on this booking to refund.' using errcode = 'P0001'; end if;
  begin v_cents := round((nullif(btrim(p ->> 'amount'), ''))::numeric * 100); exception when others then v_cents := null; end;
  v_left := y.captured_cents - y.refunded_cents - coalesce((select sum(amount_cents) from app.refund_ask where payment_id = y.id and status in ('waiting', 'approved')), 0);
  if v_cents is null or v_cents <= 0 then raise exception 'Enter the amount to refund, in dollars.' using errcode = 'P0001'; end if;
  if v_cents > v_left then raise exception 'Refund up to $%.', to_char(v_left / 100.0, 'FM999999990.00') using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write why this refund is made.' using errcode = 'P0001'; end if;
  insert into app.refund_ask (booking_id, payment_id, amount_cents, reason, asked_by, status, decided_by, decided_at)
    values (b.id, y.id, v_cents, btrim(left(p ->> 'reason', 500)), v_staff, case when v_cents <= v_limit then 'approved' else 'waiting' end,
      case when v_cents <= v_limit then v_staff end, case when v_cents <= v_limit then now() end)
    returning * into a;
  if a.status = 'waiting' then
    perform app.alert_raise('refund_approval', 'Refund waits for approval: ' || b.number, to_char(v_cents / 100.0, 'FM$999999990.00'), '/staff/approvals');
    perform app.notify('staff_approval_needed', b.id, jsonb_build_object('refund_cents', v_cents, 'reason', a.reason), false, 'staff', 'approval:' || a.id);
    perform app.live_bump(array['bookings']);
    return jsonb_build_object('ready', false, 'ask_id', a.id);
  end if;
  return app.refund_ready(a);
end $$;

-- An Admin approves or declines a waiting refund. Nobody approves their own.
create function app.refund_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare a app.refund_ask; v_staff uuid := nullif(current_setting('app.staff_id', true), '')::uuid; v_approve boolean := coalesce((p ->> 'approve')::boolean, false);
begin
  select * into a from app.refund_ask where id = (p ->> 'id')::uuid for update;
  if a.id is null or a.status <> 'waiting' then raise exception 'That refund is not waiting for a decision.' using errcode = 'P0001'; end if;
  if a.asked_by = v_staff then raise exception 'You asked for this refund, so another Admin approves it.' using errcode = '42501'; end if;
  update app.refund_ask set status = case when v_approve then 'approved' else 'declined' end, decided_by = v_staff, decided_at = now() where id = a.id returning * into a;
  perform app.live_bump(array['bookings']);
  if not v_approve then return jsonb_build_object('ready', false, 'declined', true); end if;
  return app.refund_ready(a);
end $$;

-- The processor's answer to a refund the server asked for.
create function app.refund_result(p jsonb) returns void language plpgsql security definer set search_path = app as $$
begin
  update app.refund_ask set status = case when (p ->> 'ok')::boolean then 'done' else 'failed' end, error = left(p ->> 'error', 300)
  where id = (p ->> 'id')::uuid and status = 'approved';
  perform app.live_bump(array['bookings']);
end $$;

create function app.staff_approvals() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'booking_id', a.booking_id, 'number', b.number, 'business_name', ad.business_name, 'amount_cents', a.amount_cents,
    'reason', a.reason, 'status', a.status, 'asked_by', s.name, 'asked_by_id', a.asked_by, 'decided_by', d.name, 'created_at', a.created_at, 'error', a.error) order by a.created_at desc), '[]')
  from (select * from app.refund_ask order by (status = 'waiting') desc, created_at desc limit 100) a join app.slot_booking b on b.id = a.booking_id
    join app.advertiser ad on ad.id = b.advertiser_id left join app.staff s on s.id = a.asked_by left join app.staff d on d.id = a.decided_by $$;

-- ------------------------------------------------------------------ proofs
-- Staff send the proof once the artwork is in; the advertiser approves it or asks for a change from their page.
create function app.proof_send(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; v_at bigint := floor(extract(epoch from clock_timestamp()));
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if b.status in ('printed', 'delivered', 'cancelled') then raise exception 'This slot booking is closed.' using errcode = 'P0001'; end if;
  if b.artwork_status = 'missing' then raise exception 'Add the artwork file before sending the proof.' using errcode = 'P0001'; end if;
  if b.proof_status = 'approved' then raise exception 'The advertiser already approved the proof.' using errcode = 'P0001'; end if;
  update app.slot_booking set proof_status = 'sent', proof_sent_at = now(), proof_note = nullif(btrim(left(p ->> 'note', 1000)), '') where id = b.id;
  perform app.todo_close('proof_changes', b.id);
  perform app.notify('advertiser_proof_ready', b.id, '{}'::jsonb, false, 'advertiser', 'proof:' || b.id || ':' || v_at);
  insert into app.activity (kind, summary, url, actor) values ('artwork', 'Proof sent for ' || b.number, '/staff/bookings/' || b.id, current_setting('app.staff_id', true));
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

-- The advertiser's answer, from the request link (the server checks the rate first). Approving a paid slot moves it to
-- artwork approved; a change asked opens a To-do for staff.
create function app.proof_answer(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; v_note text := nullif(btrim(left(p ->> 'note', 1000)), '');
begin
  select * into b from app.slot_booking where public_token = p_token and length(p_token) = 64 for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if b.proof_status <> 'sent' then raise exception 'There is no proof waiting for your answer.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'approve')::boolean, false) then
    update app.slot_booking set proof_status = 'approved', artwork_status = 'approved' where id = b.id;
    if b.status = 'booked' then update app.slot_booking set status = 'artwork_ok' where id = b.id; end if;
    perform app.notify('staff_proof_answered', b.id, jsonb_build_object('approved', true), false, 'staff', 'proofok:' || b.id);
    perform app.alert_raise('proof_answered', 'Proof approved: ' || b.number, null, '/staff/bookings/' || b.id);
  else
    if v_note is null or length(v_note) < 3 then raise exception 'Write what you would like changed.' using errcode = 'P0001'; end if;
    update app.slot_booking set proof_status = 'changes', proof_note = v_note where id = b.id;
    perform app.todo_open('proof_changes', b.id, 'Proof changes asked: ' || b.number, 'sales', '/staff/bookings/' || b.id, null, 1);
    perform app.notify('staff_proof_answered', b.id, jsonb_build_object('approved', false, 'note', v_note), false, 'staff', 'proofchange:' || b.id || ':' || floor(extract(epoch from clock_timestamp())));
    perform app.alert_raise('proof_answered', 'Proof changes asked: ' || b.number, v_note, '/staff/bookings/' || b.id);
  end if;
  insert into app.activity (kind, summary, url) values ('artwork', 'The advertiser answered the proof for ' || b.number, '/staff/bookings/' || b.id);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ booking moments
create function app.slot_booking_notices() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'cancelled' then
      perform app.notify('advertiser_booking_cancelled_by_us', new.id, jsonb_build_object('paid', new.paid_at is not null), false, 'advertiser', 'cancel:' || new.id);
    elsif new.status = 'delivered' then
      perform app.notify('advertiser_run_done', new.id, '{}'::jsonb, false, 'advertiser', 'done:' || new.id);
    end if;
  end if;
  return null;
end $$;
create trigger slot_booking_notices after update of status on app.slot_booking for each row execute function app.slot_booking_notices();

-- The run goes out: each advertiser on it hears that their doors are being reached.
create function app.run_notices() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.status = 'out' and old.status is distinct from 'out' then
    perform app.notify('advertiser_run_started', b.id, '{}'::jsonb, false, 'advertiser', 'out:' || b.id)
    from app.slot_booking b where b.run_id = new.id and b.status in ('booked', 'artwork_ok', 'printed');
  end if;
  return null;
end $$;
create trigger run_notices after update of status on app.run for each row execute function app.run_notices();

-- Daily: one reminder before a quote expires, quotes past their time go back to requests, and one reminder (urgent:
-- email and text) when the artwork of a booked slot is due and still missing.
create function app.job_booking_followups() returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; n_rem integer := 0; n_exp integer := 0; n_art integer := 0; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  for b in select * from app.slot_booking where status = 'quoted' and quote_reminded_at is null and quote_expires_at > now()
             and quote_expires_at <= now() + make_interval(days => app.setting_int('quote_reminder_days', 3)) for update skip locked loop
    perform app.notify('advertiser_quote_reminder', b.id, '{}'::jsonb, false, 'advertiser', 'quoterem:' || b.id || ':' || b.quote_sent_at);
    update app.slot_booking set quote_reminded_at = now() where id = b.id;
    n_rem := n_rem + 1;
  end loop;
  for b in select * from app.slot_booking where status = 'quoted' and quote_expires_at <= now() and paid_at is null for update skip locked loop
    update app.payment_request set status = 'canceled' where reference = b.number and status = 'open';
    update app.slot_booking set status = 'requested' where id = b.id;
    perform app.notify('advertiser_quote_expired', b.id, '{}'::jsonb, false, 'advertiser', 'quoteexp:' || b.id || ':' || b.quote_sent_at);
    insert into app.activity (kind, summary, url) values ('slot_booking', 'Quote expired for ' || b.number, '/staff/bookings/' || b.id);
    n_exp := n_exp + 1;
  end loop;
  for b in select sb.* from app.slot_booking sb join app.run r on r.id = sb.run_id
             where sb.status = 'booked' and sb.artwork_status = 'missing' and sb.artwork_reminded_at is null
               and r.run_date - app.setting_int('artwork_deadline_days', 10) <= v_today + 2 and r.run_date > v_today for update of sb skip locked loop
    perform app.notify('advertiser_artwork_reminder', b.id, '{}'::jsonb, true, 'advertiser', 'artrem:' || b.id);
    update app.slot_booking set artwork_reminded_at = now() where id = b.id;
    n_art := n_art + 1;
  end loop;
  if n_rem + n_exp + n_art > 0 then perform app.live_bump(array['bookings', 'activity']); end if;
  return jsonb_build_object('quote_reminders', n_rem, 'quotes_expired', n_exp, 'artwork_reminders', n_art);
end $$;

-- ------------------------------------------------------------------ reads
create function app.booking_money_public(p_booking uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('quote_cents', b.quote_cents, 'tax_cents', b.tax_cents, 'total_cents', b.quote_cents + coalesce(b.tax_cents, 0), 'quote_note', b.quote_note,
    'quote_open', b.status = 'quoted' and b.quote_cents is not null and b.paid_at is null and b.quote_expires_at > now(),
    'quote_expires_at', b.quote_expires_at, 'paid_at', b.paid_at, 'proof_status', b.proof_status, 'proof_note', b.proof_note, 'terms_version', app.setting_text('terms_version'),
    'refunded_cents', (select coalesce(sum(y.refunded_cents), 0) from app.payment y where y.reference = b.number and y.kind = 'charge'),
    'artwork_due', (select r.run_date - app.setting_int('artwork_deadline_days', 10) from app.run r where r.id = b.run_id),
    'notices', app.notices_for(b.advertiser_id, b.id))
  from app.slot_booking b where b.id = p_booking $$;

create function app.booking_money_staff(p_booking uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('quote_cents', b.quote_cents, 'tax_cents', b.tax_cents, 'quote_note', b.quote_note, 'quote_sent_at', b.quote_sent_at, 'quote_expires_at', b.quote_expires_at,
    'paid_at', b.paid_at, 'terms_version', b.terms_version, 'terms_accepted_at', b.terms_accepted_at, 'proof_status', b.proof_status, 'proof_note', b.proof_note, 'proof_sent_at', b.proof_sent_at,
    'refund_limit_cents', app.setting_int('refund_finance_limit_cents', 50000), 'tax_rate_bp', app.setting_int('tax_rate_bp', 1300),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'kind', y.kind, 'method', y.method, 'status', y.status, 'amount_cents', y.amount_cents, 'captured_cents', y.captured_cents,
        'refunded_cents', y.refunded_cents, 'card', nullif(concat_ws(' ', y.card_brand, y.card_last4), ''), 'error', y.error, 'created_at', y.created_at) order by y.created_at desc), '[]')
      from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual')),
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'amount_cents', a.amount_cents, 'reason', a.reason, 'status', a.status, 'asked_by', s.name, 'created_at', a.created_at) order by a.created_at desc), '[]')
      from app.refund_ask a left join app.staff s on s.id = a.asked_by where a.booking_id = b.id))
  from app.slot_booking b where b.id = p_booking $$;

select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$'service', b.service)$o$, $n$'service', b.service, 'id', b.id) || app.booking_money_public(b.id)$n$);
select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $o$'token', b.public_token,$o$,
  $n$'token', b.public_token, 'quote_cents', b.quote_cents, 'tax_cents', b.tax_cents, 'quote_expires_at', b.quote_expires_at, 'paid_at', b.paid_at, 'proof_status', b.proof_status,$n$);
select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $o$'phone', ad.phone,$o$, $n$'phone', ad.phone, 'notices', app.notices_for(ad.id),$n$);
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$'assignee_staff_id', b.assignee_staff_id,$o$, $n$'assignee_staff_id', b.assignee_staff_id, 'money', app.booking_money_staff(b.id),$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_read:industries'$o$, $n$when 'staff_do:booking_quote' then return app.quote_send(p);
    when 'staff_do:proof_send' then return app.proof_send(p);
    when 'staff_do:refund_ask' then return app.refund_ask(p);
    when 'admin_do:refund_decide' then return app.refund_decide(p);
    when 'staff_read:approvals' then return app.staff_approvals();
    when 'staff_read:industries'$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$p_name not in ('todo_close', 'alert_read', 'thread_read', 'bug_report')$o$,
  $n$p_name not in ('todo_close', 'alert_read', 'thread_read', 'bug_report', 'refund_ask')$n$);

revoke all on function app.notify(text, uuid, jsonb, boolean, text, text), app.phone_e164(text), app.notices_due(integer), app.notices_sent(jsonb), app.notices_for(uuid, uuid),
  app.quote_send(jsonb), app.pay_begin(jsonb), app.pay_view(text), app.slot_paid(), app.slot_payment_notice(), app.refund_ready(app.refund_ask), app.refund_ask(jsonb),
  app.refund_decide(jsonb), app.refund_result(jsonb), app.staff_approvals(), app.proof_send(jsonb), app.proof_answer(text, jsonb), app.slot_booking_notices(), app.run_notices(),
  app.job_booking_followups(), app.booking_money_public(uuid), app.booking_money_staff(uuid) from public, anon, authenticated;
grant execute on function app.notices_due(integer), app.notices_sent(jsonb), app.pay_begin(jsonb), app.pay_view(text), app.refund_result(jsonb), app.proof_answer(text, jsonb),
  app.job_booking_followups() to service_role;

update app.schema_marker set version = 26, applied_at = now();
