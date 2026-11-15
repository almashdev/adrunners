-- R2 part 2: campaigns and bundles, late-booking pricing, promo codes, saved cards, payments recorded by hand with a
-- balance chase, advertising terms signed electronically with the copy kept in the document store, change requests,
-- extra runs and cancellations by tier, delete my account, the discount game, and the staff digests.
-- Ported in shape from the reference platform's 0016 and 0161 (promo codes and their end dates), 0360 (lead-time pricing,
-- here late booking), 0139 and 0148 (long rentals, here multi-month campaigns), 0040 and 0480 (change requests and
-- extensions, here extra runs), 0003 and 0241 (cancellation tiers), 0044 (manual payments), 0193 (e-signature
-- everywhere), 0390 (account deletion), 0069 and 0081 (discount games), 0583 (staff digests); AdRunners nouns.
-- Rules held here: a quote is the staff price less the bundle saving and the promo code, plus the late-booking extra,
-- and discounts together never pass the set cap; a paid price never changes; a promo code is checked again when paying;
-- a payment recorded by hand stays within the role's limit and the balance, and books the slot once it is paid in full;
-- paying needs the advertising terms signed (the signature is evidence that never changes); one open change request
-- per booking; a cancellation refunds by tier; an account with a paid run not yet delivered cannot be deleted.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('bundle_tiers',                 '[[2, 500], [3, 1000], [6, 1500]]', 'Bundle saving by slots in one campaign: [slots, saving in hundredths of a percent]', 'pricing', true),
  ('late_booking_on',              'true',        'Add the late-booking extra to quotes for runs that are close',                       'pricing',  true),
  ('late_booking_tiers',           '[[7, 2000], [14, 1000]]', 'Late booking: [days or fewer before the run, extra in hundredths of a percent]', 'pricing', true),
  ('discount_cap_bp',              '3000',        'Most a quote can be lowered by the bundle saving and a promo code together (hundredths of a percent)', 'pricing', true),
  ('campaign_months_max',          '12',          'Most months an advertiser can book in one campaign from the request form',            'pricing',  true),
  ('cancel_after_proof_refund_bp', '5000',        'Refund on a cancellation after the proof is approved: the distribution part, in hundredths of a percent of what was paid', 'payments', true),
  ('balance_chase_days',           '7',           'Days between reminders of a balance still owed',                                        'payments', false),
  ('terms_esign',                  'true',        'Advertisers sign the advertising terms electronically when they pay',                  'payments', false),
  ('game_on',                      'true',        'Show the discount game on the public site',                                             'games',    true),
  ('game_delay_seconds',           '25',          'Seconds on the site before the discount game shows',                                    'games',    true),
  ('game_exit_intent',             'true',        'Also show the game when a visitor on a computer moves to leave the page',               'games',    true),
  ('game_code_days',               '14',          'Days a code won in the game can be used',                                               'games',    true),
  ('game_replay_days',             '30',          'Days before the same visitor or email can play again',                                  'games',    false),
  ('game_prizes',                  '[{"label": "5% off your first run", "percent_bp": 500, "weight": 50}, {"label": "10% off your first run", "percent_bp": 1000, "weight": 35}, {"label": "15% off your first run", "percent_bp": 1500, "weight": 12}, {"label": "$100 off your first run", "amount_cents": 10000, "weight": 3}]',
                                                 'Prizes of the discount game and how often each is drawn (weight)',                     'games',    false),
  ('digests_on',                   'true',        'Each staff member gets a morning email of what waits for their role, and Admins an end-of-day summary', 'email', false)
on conflict (key) do nothing;

-- Who may record a payment made another way, and up to how much at a time (owners always can). Sales and Operations cannot.
insert into app.manual_payment_limit (role, max_cents) values ('finance', 500000), ('admin', 2000000) on conflict (role) do nothing;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('change_asked',   'An advertiser asked for a change, an extra run or a cancellation', 'bookings', array['admin', 'sales', 'ops'], 'normal', 'bookings', false, 'Answer it from the slot booking or under Approvals.'),
  ('game_lead',      'A visitor won a code in the discount game',                         'leads',    array['admin', 'sales'],        'normal', 'leads',    false, 'A first call within the hour books the most runs.'),
  ('manual_payment', 'A payment was recorded by hand',                                    'bookings', array['admin', 'finance'],      'normal', 'bookings', false, null)
on conflict (rule) do nothing;

-- ------------------------------------------------------------------ tables
create sequence app.campaign_number start 1001;
create table app.campaign (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique default 'CM-' || nextval('app.campaign_number'),
  advertiser_id uuid not null references app.advertiser (id),
  created_at    timestamptz not null default now()
);
create index campaign_advertiser on app.campaign (advertiser_id);
alter table app.campaign enable row level security;
revoke all on app.campaign from public, anon, authenticated;

create table app.promo_code (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{2,23}$'),
  label          text not null check (length(label) between 3 and 120),
  percent_bp     integer check (percent_bp between 1 and 5000),
  amount_cents   integer check (amount_cents between 1 and 1000000),
  starts_at      timestamptz not null default now(),
  ends_at        timestamptz,
  max_uses       integer check (max_uses > 0),
  first_run_only boolean not null default false,
  advertiser_id  uuid references app.advertiser (id),
  source         text not null default 'staff' check (source in ('staff', 'game')),
  active         boolean not null default true,
  remind         boolean not null default false,
  reminded_3d_at timestamptz,
  reminded_1d_at timestamptz,
  created_by     uuid references app.staff (id),
  created_at     timestamptz not null default now(),
  check ((percent_bp is null) <> (amount_cents is null)),
  check (ends_at is null or ends_at > starts_at)
);
create index promo_code_advertiser on app.promo_code (advertiser_id);
create index promo_code_created_by on app.promo_code (created_by);
create index promo_code_ending on app.promo_code (ends_at) where active and advertiser_id is not null;
alter table app.promo_code enable row level security;
revoke all on app.promo_code from public, anon, authenticated;

alter table app.advertiser add column keep_card boolean not null default false, add column deleted_at timestamptz;

alter table app.slot_booking
  add column campaign_id      uuid references app.campaign (id),
  add column copied_from      uuid references app.slot_booking (id),
  add column base_cents       integer check (base_cents > 0),
  add column bundle_cents     integer not null default 0 check (bundle_cents >= 0),
  add column late_cents       integer not null default 0 check (late_cents >= 0),
  add column promo_id         uuid references app.promo_code (id),
  add column promo_cents      integer not null default 0 check (promo_cents >= 0),
  add column terms_sign_id    uuid references app.sign_request (id),
  add column balance_chased_at timestamptz;
create index slot_booking_campaign on app.slot_booking (campaign_id);
create index slot_booking_copied_from on app.slot_booking (copied_from);
create index slot_booking_promo on app.slot_booking (promo_id);
create index slot_booking_terms_sign on app.slot_booking (terms_sign_id);

create table app.promo_redemption (
  promo_id      uuid not null references app.promo_code (id),
  booking_id    uuid not null unique references app.slot_booking (id),
  advertiser_id uuid not null references app.advertiser (id),
  cents         integer not null check (cents >= 0),
  created_at    timestamptz not null default now(),
  primary key (promo_id, booking_id)
);
create index promo_redemption_advertiser on app.promo_redemption (advertiser_id);
alter table app.promo_redemption enable row level security;
revoke all on app.promo_redemption from public, anon, authenticated;

create table app.change_ask (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid not null references app.slot_booking (id),
  kind           text not null check (kind in ('move_run', 'extra_run', 'cancel', 'other')),
  run_id         uuid references app.run (id),
  note           text check (length(note) <= 1000),
  status         text not null default 'waiting' check (status in ('waiting', 'approved', 'declined')),
  answer         text check (length(answer) <= 1000),
  refund_cents   integer check (refund_cents >= 0),
  new_booking_id uuid references app.slot_booking (id),
  decided_by     uuid references app.staff (id),
  decided_at     timestamptz,
  created_at     timestamptz not null default now(),
  check (kind not in ('move_run', 'extra_run') or run_id is not null)
);
create unique index change_ask_one_open on app.change_ask (booking_id) where status = 'waiting';
create index change_ask_booking on app.change_ask (booking_id, created_at desc);
create index change_ask_run on app.change_ask (run_id);
create index change_ask_new_booking on app.change_ask (new_booking_id);
create index change_ask_decided_by on app.change_ask (decided_by);
create index change_ask_waiting on app.change_ask (created_at) where status = 'waiting';
alter table app.change_ask enable row level security;
revoke all on app.change_ask from public, anon, authenticated;

create table app.game_play (
  id            uuid primary key default gen_random_uuid(),
  email         text check (email = lower(email)),
  phone         text,
  visitor       text,
  advertiser_id uuid references app.advertiser (id),
  promo_id      uuid references app.promo_code (id),
  prize         text not null,
  path          text,
  created_at    timestamptz not null default now()
);
create index game_play_email on app.game_play (email, created_at desc);
create index game_play_visitor on app.game_play (visitor, created_at desc);
create index game_play_advertiser on app.game_play (advertiser_id);
create index game_play_promo on app.game_play (promo_id);
alter table app.game_play enable row level security;
revoke all on app.game_play from public, anon, authenticated;

-- ------------------------------------------------------------------ money on a booking
-- What has been taken for a booking (card and by hand), and what is still owed on its quote.
create function app.booking_paid_cents(p_number text) returns bigint language sql stable security definer set search_path = app as $$
  select coalesce(sum(captured_cents), 0) from app.payment where reference = p_number and kind in ('charge', 'manual') and status = 'succeeded' $$;
create function app.booking_balance(p_booking uuid) returns bigint language sql stable security definer set search_path = app as $$
  select greatest(0, coalesce(b.quote_cents, 0) + coalesce(b.tax_cents, 0) - app.booking_paid_cents(b.number)) from app.slot_booking b where b.id = p_booking $$;

-- Why a promo code cannot be used on this booking, in plain words, or null when it can.
create function app.promo_problem(p_promo uuid, p_booking uuid) returns text language plpgsql stable security definer set search_path = app as $$
declare c app.promo_code; b app.slot_booking;
begin
  select * into c from app.promo_code where id = p_promo;
  select * into b from app.slot_booking where id = p_booking;
  if c.id is null or not c.active then return 'That code is not valid.'; end if;
  if c.starts_at > now() then return 'That code is not open yet.'; end if;
  if c.ends_at is not null and c.ends_at <= now() then return 'That code ended on ' || to_char(c.ends_at at time zone 'America/Toronto', 'FMMonth FMDD, YYYY') || '.'; end if;
  if c.advertiser_id is not null and c.advertiser_id <> b.advertiser_id then return 'That code is not valid for this request.'; end if;
  if c.max_uses is not null and (select count(*) from app.promo_redemption r where r.promo_id = c.id and r.booking_id <> b.id) >= c.max_uses then return 'That code has been used up.'; end if;
  if exists (select 1 from app.promo_redemption r where r.promo_id = c.id and r.advertiser_id = b.advertiser_id and r.booking_id <> b.id) then return 'You have already used that code.'; end if;
  if c.first_run_only and exists (select 1 from app.slot_booking o where o.advertiser_id = b.advertiser_id and o.id <> b.id and o.paid_at is not null) then
    return 'That code is for a first run, and you have run with us before.';
  end if;
  return null;
end $$;

-- The quote from the staff price: less the bundle saving (by slots in the campaign) and the promo code, plus the
-- late-booking extra (by days to the run). Discounts together stop at the cap. A paid booking is never repriced.
create function app.quote_reprice(p_booking uuid) returns void language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; c app.promo_code; v_n integer := 1; v_days integer; v_bp integer := 0; v_late_bp integer := 0; t jsonb;
  v_bundle integer := 0; v_late integer := 0; v_promo integer := 0; v_cap integer; v_quote integer;
begin
  select * into b from app.slot_booking where id = p_booking for update;
  if b.id is null or b.base_cents is null or b.paid_at is not null or b.status not in ('requested', 'quoted') then return; end if;
  if b.campaign_id is not null then select count(*) into v_n from app.slot_booking where campaign_id = b.campaign_id and status <> 'cancelled'; end if;
  for t in select * from jsonb_array_elements(coalesce((select value from app.setting where key = 'bundle_tiers'), '[]')) loop
    if v_n >= (t ->> 0)::integer then v_bp := greatest(v_bp, (t ->> 1)::integer); end if;
  end loop;
  v_bundle := round(b.base_cents * v_bp / 10000.0);
  select r.run_date - (now() at time zone 'America/Toronto')::date into v_days from app.run r where r.id = b.run_id;
  if v_days is not null and app.setting_bool('late_booking_on', true) then
    for t in select * from jsonb_array_elements(coalesce((select value from app.setting where key = 'late_booking_tiers'), '[]')) order by (value ->> 0)::integer loop
      if v_days <= (t ->> 0)::integer then v_late_bp := (t ->> 1)::integer; exit; end if;
    end loop;
  end if;
  v_late := round(b.base_cents * v_late_bp / 10000.0);
  if b.promo_id is not null then
    select * into c from app.promo_code where id = b.promo_id;
    v_promo := case when c.percent_bp is not null then round((b.base_cents - v_bundle) * c.percent_bp / 10000.0) else least(c.amount_cents, b.base_cents - v_bundle) end;
  end if;
  v_cap := round(b.base_cents * app.setting_int('discount_cap_bp', 3000) / 10000.0);
  v_bundle := least(v_bundle, v_cap);
  v_promo := greatest(0, least(v_promo, v_cap - v_bundle));
  v_quote := greatest(1, b.base_cents - v_bundle - v_promo + v_late);
  update app.slot_booking set bundle_cents = v_bundle, late_cents = v_late, promo_cents = v_promo, quote_cents = v_quote,
    tax_cents = round(v_quote * app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer
  where id = b.id;
end $$;

-- When a campaign grows or shrinks, the unpaid quotes in it follow (the bundle saving is by the campaign's size).
create function app.campaign_follow() returns trigger language plpgsql security definer set search_path = app as $$
declare v_id uuid;
begin
  for v_id in select id from app.slot_booking where campaign_id in (new.campaign_id, case when tg_op = 'UPDATE' then old.campaign_id end)
                and id <> new.id and status = 'quoted' and paid_at is null loop
    perform app.quote_reprice(v_id);
  end loop;
  return null;
end $$;
create trigger slot_booking_campaign_follow after insert or update of campaign_id, status on app.slot_booking
  for each row when (new.campaign_id is not null) execute function app.campaign_follow();

-- A code used on a paid booking is redeemed (it counts against its uses).
create function app.promo_redeem() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.paid_at is not null and old.paid_at is null and new.promo_id is not null then
    insert into app.promo_redemption (promo_id, booking_id, advertiser_id, cents) values (new.promo_id, new.id, new.advertiser_id, new.promo_cents) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger slot_booking_promo_redeem after update of paid_at on app.slot_booking for each row execute function app.promo_redeem();

-- The advertiser adds a promo code to an unpaid quote from their request page (the request link is the key; the
-- server checks the rate first), or takes it off.
create function app.promo_apply(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; v_code text := upper(btrim(coalesce(p ->> 'code', ''))); v_promo uuid; v_problem text;
begin
  select * into b from app.slot_booking where public_token = p_token and length(p_token) = 64 for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if b.paid_at is not null or b.status not in ('requested', 'quoted') then raise exception 'A code can be added only before the slot is paid.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'remove')::boolean, false) then
    update app.slot_booking set promo_id = null where id = b.id;
    perform app.quote_reprice(b.id);
    return jsonb_build_object('ok', true, 'removed', true);
  end if;
  if v_code = '' then raise exception 'Type the code.' using errcode = 'P0001'; end if;
  select id into v_promo from app.promo_code where code = v_code;
  v_problem := case when v_promo is null then 'That code is not valid.' else app.promo_problem(v_promo, b.id) end;
  if v_problem is not null then raise exception '%', v_problem using errcode = 'P0001'; end if;
  update app.slot_booking set promo_id = v_promo where id = b.id;
  perform app.quote_reprice(b.id);
  return jsonb_build_object('ok', true, 'code', v_code);
end $$;

-- ------------------------------------------------------------------ quotes and paying (patches of 0026)
select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure,
  $o$update app.slot_booking set quote_cents = v_cents, tax_cents = round(v_cents * app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer, estimate_cents = v_cents,$o$,
  $n$update app.slot_booking set base_cents = v_cents, quote_cents = v_cents, tax_cents = 0, estimate_cents = v_cents,$n$);
select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $o$  perform app.notify('advertiser_quote_ready'$o$, $n$  perform app.quote_reprice(b.id);
  perform app.notify('advertiser_quote_ready'$n$);

-- Paying needs the advertising terms signed for this booking (when e-signature is on), a code still good, and pays
-- the balance (what is left after any payment recorded by hand). Keeping the card is the advertiser's choice.
select pg_temp.patch_fn('app.pay_begin(jsonb)'::regprocedure,
  $o$  update app.slot_booking set terms_version = app.setting_text('terms_version'), terms_accepted_at = now() where id = b.id;$o$,
  $n$  if app.setting_bool('terms_esign', true) and not exists (select 1 from app.sign_request q where q.id = nullif(p ->> 'sign_id', '')::uuid and q.subject = b.number and q.status = 'signed') then
    raise exception 'Sign the advertising terms to pay.' using errcode = 'P0001';
  end if;
  if b.promo_id is not null and app.promo_problem(b.promo_id, b.id) is not null then
    raise exception 'Your promo code: %. Take it off to pay the new total.', rtrim(app.promo_problem(b.promo_id, b.id), '.') using errcode = 'P0001';
  end if;
  if app.booking_balance(b.id) <= 0 then raise exception 'This slot is already paid.' using errcode = 'P0001'; end if;
  update app.slot_booking set terms_version = app.setting_text('terms_version'), terms_accepted_at = now(), terms_sign_id = coalesce(nullif(p ->> 'sign_id', '')::uuid, terms_sign_id) where id = b.id;
  if p ? 'keep_card' then update app.advertiser set keep_card = coalesce((p ->> 'keep_card')::boolean, false) where id = b.advertiser_id; end if;$n$);
select pg_temp.patch_fn('app.pay_begin(jsonb)'::regprocedure, $o$values (p ->> 'token_sha256', b.number, b.advertiser_id, 'charge', b.quote_cents + coalesce(b.tax_cents, 0), 'Slot ' || b.number$o$,
  $n$values (p ->> 'token_sha256', b.number, b.advertiser_id, 'charge', app.booking_balance(b.id), 'Slot ' || b.number$n$);
select pg_temp.patch_fn('app.pay_begin(jsonb)'::regprocedure, $o$'amount_cents', b.quote_cents + coalesce(b.tax_cents, 0), 'currency', 'cad',$o$,
  $n$'amount_cents', app.booking_balance(b.id), 'currency', 'cad', 'keep_card', (select keep_card from app.advertiser where id = ad.id),
    'method_id', (select y.method_id from app.payment_customer y join app.advertiser k on k.id = y.party_id where y.party_id = ad.id and k.keep_card),$n$);

select pg_temp.patch_fn('app.pay_begin(jsonb)'::regprocedure, $o$if b.quote_expires_at < now() then$o$, $n$if b.quote_expires_at < now() and app.booking_paid_cents(b.number) = 0 then$n$);

-- A quote with money on it never expires back to a request; its balance is chased instead.
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure,
  $o$where status = 'quoted' and quote_expires_at <= now() and paid_at is null for update skip locked loop$o$,
  $n$where status = 'quoted' and quote_expires_at <= now() and paid_at is null and app.booking_paid_cents(number) = 0 for update skip locked loop$n$);

-- The advertiser forgets the saved card (from their account).
create function app.card_forget(p_auth uuid) returns void language plpgsql security definer set search_path = app as $$
declare v_id uuid;
begin
  update app.advertiser set keep_card = false, updated_at = now() where auth_user_id = p_auth returning id into v_id;
  if v_id is null then raise exception 'Sign in again.' using errcode = 'P0001'; end if;
  update app.payment_customer set method_id = null, card_brand = null, card_last4 = null, card_exp_month = null, card_exp_year = null, updated_at = now() where party_id = v_id;
end $$;

-- ------------------------------------------------------------------ payments recorded by hand
-- Finance or an Admin records an e-Transfer, a cheque or cash against the quote (within the role's limit and the
-- balance). Paid in full, the slot is booked and the advertiser gets the receipt; a part payment is acknowledged.
create function app.slot_manual_payment(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; v_staff uuid := nullif(current_setting('app.staff_id', true), '')::uuid; v_cents bigint; v_bal bigint; v_id uuid;
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'This slot booking is cancelled.' using errcode = 'P0001'; end if;
  if b.quote_cents is null then raise exception 'Send the quote first, so the receipt shows the price.' using errcode = 'P0001'; end if;
  begin v_cents := round((nullif(btrim(p ->> 'amount'), ''))::numeric * 100); exception when others then v_cents := null; end;
  if v_cents is null or v_cents <= 0 then raise exception 'Enter the amount received, in dollars.' using errcode = 'P0001'; end if;
  v_bal := app.booking_balance(b.id);
  if v_bal <= 0 then raise exception 'This booking is paid in full.' using errcode = 'P0001'; end if;
  if v_cents > v_bal then raise exception 'The balance is $%. Record up to that amount.', to_char(v_bal / 100.0, 'FM999999990.00') using errcode = 'P0001'; end if;
  if coalesce(p ->> 'method', '') not in ('cash', 'etransfer', 'cheque', 'bank', 'other') then raise exception 'Choose how the payment was made.' using errcode = 'P0001'; end if;
  begin
    v_id := app.manual_payment_record(v_staff, jsonb_build_object('reference', b.number, 'party_id', b.advertiser_id, 'amount_cents', v_cents, 'method', p ->> 'method', 'note', nullif(btrim(left(p ->> 'note', 500)), '')));
  exception when sqlstate '42501' or sqlstate '22023' then raise exception '%', sqlerrm using errcode = 'P0001';
  end;
  if app.booking_balance(b.id) = 0 then
    update app.slot_booking set paid_at = now(), payment_id = v_id where id = b.id;
    begin
      update app.slot_booking set status = 'booked' where id = b.id and status in ('requested', 'quoted');
    exception when others then
      perform app.alert_raise('paid_not_booked', 'Paid, not booked: ' || b.number, left(sqlerrm, 200), '/staff/bookings/' || b.id);
      perform app.todo_open('paid_not_booked', b.id, 'Paid, not booked: ' || b.number, 'sales', '/staff/bookings/' || b.id, null, 1);
    end;
    perform app.notify('advertiser_booking_confirmed', b.id, jsonb_build_object('paid_cents', app.booking_paid_cents(b.number)), false, 'advertiser', 'paid:' || b.id);
    perform app.notify('staff_quote_paid', b.id, jsonb_build_object('paid_cents', app.booking_paid_cents(b.number)), false, 'staff', 'staffpaid:' || b.id);
  else
    perform app.notify('advertiser_payment_received', b.id, jsonb_build_object('paid_cents', v_cents, 'balance_cents', app.booking_balance(b.id), 'method', p ->> 'method'), false, 'advertiser', 'manual:' || v_id);
  end if;
  perform app.alert_raise('manual_payment', 'Payment recorded for ' || b.number, to_char(v_cents / 100.0, 'FM$999999990.00'), '/staff/bookings/' || b.id);
  insert into app.activity (kind, summary, url, actor) values ('payment', 'Payment recorded by hand for ' || b.number, '/staff/bookings/' || b.id, v_staff::text);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'balance_cents', app.booking_balance(b.id));
end $$;

-- ------------------------------------------------------------------ e-signed terms
-- The signed copy is filed by the PDF job: it belongs to the person who signed, who hears that it is in their account.
create function app.terms_signed_notice() returns trigger language plpgsql security definer set search_path = app as $$
declare v_booking uuid;
begin
  if new.document_id is not null and old.document_id is null and new.status = 'signed' then
    update app.document set party_id = coalesce(new.party_id, (select advertiser_id from app.slot_booking where number = new.subject)) where id = new.document_id and party_id is null;
    select id into v_booking from app.slot_booking where number = new.subject;
    if v_booking is not null then perform app.notify('advertiser_terms_signed', v_booking, '{}'::jsonb, false, 'advertiser', 'signed:' || new.id); end if;
  end if;
  return null;
end $$;
create trigger sign_request_terms_notice after update of document_id on app.sign_request for each row execute function app.terms_signed_notice();

-- Who may download a stored document: the advertiser it belongs to, or active staff.
create function app.document_for(p_doc uuid, p_auth uuid default null, p_staff uuid default null) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('storage_key', d.storage_key, 'content_type', d.content_type, 'filename', coalesce(d.filename, d.kind || '-' || d.subject || '.pdf'))
  from app.document d
  where d.id = p_doc and ((p_auth is not null and exists (select 1 from app.advertiser a where a.auth_user_id = p_auth and a.id = d.party_id and not a.blocked))
     or (p_staff is not null and exists (select 1 from app.staff s where s.id = p_staff and s.active))) $$;

-- ------------------------------------------------------------------ campaigns
-- Months booked from the request form: one slot per month on the first run of each following month in the same area
-- (no run planned that month yet: the slot waits for staff to pick one). A promo code typed on the form is kept.
create function app.request_extras(p_booking uuid, p jsonb) returns void language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; v_n integer; v_cmp uuid; v_from date; v_run uuid; v_promo uuid; i integer;
begin
  select * into b from app.slot_booking where id = p_booking for update;
  if b.id is null then return; end if;
  select id into v_promo from app.promo_code where code = upper(btrim(coalesce(p ->> 'promo', ''))) and active;
  if v_promo is not null and app.promo_problem(v_promo, b.id) is null then update app.slot_booking set promo_id = v_promo where id = b.id; end if;
  v_n := case when (p ->> 'months') ~ '^[0-9]{1,2}$' then least((p ->> 'months')::integer, app.setting_int('campaign_months_max', 12)) else 1 end;
  if v_n <= 1 or b.area_id is null then return; end if;
  insert into app.campaign (advertiser_id) values (b.advertiser_id) returning id into v_cmp;
  update app.slot_booking set campaign_id = v_cmp where id = b.id;
  v_from := date_trunc('month', coalesce((select run_date from app.run where id = b.run_id), (now() at time zone 'America/Toronto')::date))::date;
  for i in 1 .. v_n - 1 loop
    select r.id into v_run from app.run r where r.area_id = b.area_id and r.status = 'planned' and r.run_date >= (v_from + make_interval(months => i))::date
      and r.run_date < (v_from + make_interval(months => i + 1))::date and app.run_open_slots(r.id) > 0 order by r.run_date limit 1;
    insert into app.slot_booking (advertiser_id, lead_id, area_id, run_id, slot_type_id, industry_id, service, quantity, config, estimate_cents, landing_page, message, campaign_id, copied_from, promo_id)
    values (b.advertiser_id, b.lead_id, b.area_id, v_run, b.slot_type_id, b.industry_id, b.service, b.quantity, b.config, b.estimate_cents, b.landing_page,
            'Month ' || (i + 1) || ' of ' || v_n || ' in the campaign started by ' || b.number, v_cmp, b.id, null);
    v_run := null;
  end loop;
  perform app.live_bump(array['bookings']);
end $$;
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$    returning id, number, public_token into v_booking, v_number, v_token;$o$,
  $n$    returning id, number, public_token into v_booking, v_number, v_token;
    perform app.request_extras(v_booking, p);$n$);

-- Staff copy a slot booking to another area, run or slot type in the same campaign (multi-area and flyer plus
-- door-hanger bundles). The copy is a new request in the campaign, quoted on its own.
create function app.booking_copy(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; v_cmp uuid; v_area uuid := coalesce(nullif(p ->> 'area_id', '')::uuid, null); v_run uuid := nullif(p ->> 'run_id', '')::uuid; v_slot text; v_id uuid; v_number text;
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  v_area := coalesce(v_area, b.area_id);
  v_slot := coalesce(nullif(p ->> 'slot_type', ''), b.slot_type_id);
  if not exists (select 1 from app.area where id = v_area and active) then raise exception 'Pick an area.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.slot_type where id = v_slot and active) then raise exception 'Pick a slot type.' using errcode = 'P0001'; end if;
  if v_run is not null then
    if not exists (select 1 from app.run where id = v_run and area_id = v_area and status = 'planned') then raise exception 'That run is not open in this area.' using errcode = 'P0001'; end if;
    perform app.run_check(v_run, b.industry_id);
  end if;
  v_cmp := b.campaign_id;
  if v_cmp is null then
    insert into app.campaign (advertiser_id) values (b.advertiser_id) returning id into v_cmp;
    update app.slot_booking set campaign_id = v_cmp where id = b.id;
  end if;
  insert into app.slot_booking (advertiser_id, lead_id, area_id, run_id, slot_type_id, industry_id, service, quantity, config, landing_page, message, campaign_id, copied_from)
  values (b.advertiser_id, b.lead_id, v_area, v_run, v_slot, b.industry_id, b.service, b.quantity, b.config, b.landing_page, 'Added to the campaign of ' || b.number, v_cmp, b.id)
  returning id, number into v_id, v_number;
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', v_number || ' added to the campaign of ' || b.number, '/staff/bookings/' || v_id, current_setting('app.staff_id', true));
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'id', v_id, 'number', v_number);
end $$;

create function app.campaign_of(p_booking uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('number', c.number, 'slots', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status, 'area', a.name, 'run_date', r.run_date, 'token', o.public_token) order by r.run_date nulls last, o.number), '[]')
      from app.slot_booking o left join app.area a on a.id = o.area_id left join app.run r on r.id = o.run_id where o.campaign_id = c.id))
  from app.slot_booking b join app.campaign c on c.id = b.campaign_id where b.id = p_booking $$;

-- ------------------------------------------------------------------ change requests, extra runs, cancellations
create function app.change_words(p_kind text) returns text language sql immutable set search_path = app as $$
  select case p_kind when 'move_run' then 'Move to another run date' when 'extra_run' then 'Add an extra run' when 'cancel' then 'Cancel the slot' else 'A change' end $$;

-- What a cancellation refunds today: everything before the proof is approved, the distribution part after it,
-- nothing once the run is out or done.
create function app.cancel_refund_cents(p_booking uuid) returns bigint language sql stable security definer set search_path = app as $$
  select case when b.status in ('printed', 'delivered') or r.status in ('out', 'done') then 0
              when b.proof_status = 'approved' then round(app.booking_paid_cents(b.number) * app.setting_int('cancel_after_proof_refund_bp', 5000) / 10000.0)::bigint
              else app.booking_paid_cents(b.number) end
       - coalesce((select sum(y.refunded_cents) from app.payment y where y.reference = b.number and y.kind in ('charge', 'manual')), 0)
  from app.slot_booking b left join app.run r on r.id = b.run_id where b.id = p_booking $$;

-- The advertiser asks from the request page (the request link is the key; the server checks the rate first).
-- An unpaid request is cancelled at once; anything else waits for staff.
create function app.change_ask_create(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; a app.change_ask; v_kind text := p ->> 'kind'; v_run uuid := nullif(p ->> 'run_id', '')::uuid; v_note text := nullif(btrim(left(p ->> 'note', 1000)), '');
  v_rs text; v_target date; v_paid bigint;
begin
  select * into b from app.slot_booking where public_token = p_token and length(p_token) = 64 for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if v_kind is null or v_kind not in ('move_run', 'extra_run', 'cancel', 'other') then raise exception 'Pick what you would like to change.' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'This request is cancelled.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.change_ask where booking_id = b.id and status = 'waiting') then raise exception 'We are still answering your last request about this slot. You hear from us soon.' using errcode = 'P0001'; end if;
  select status into v_rs from app.run where id = b.run_id;
  v_paid := app.booking_paid_cents(b.number);
  if v_kind in ('move_run', 'extra_run') then
    select run_date into v_target from app.run where id = v_run and area_id = b.area_id and status = 'planned' and run_date > (now() at time zone 'America/Toronto')::date;
    if v_target is null then raise exception 'Pick one of the open run dates in your area.' using errcode = 'P0001'; end if;
  end if;
  if v_kind = 'move_run' then
    if b.status in ('printed', 'delivered') or v_rs in ('out', 'done') then raise exception 'This slot is printed or out for delivery, so its run date cannot change. Ask for an extra run instead.' using errcode = 'P0001'; end if;
    if v_run = b.run_id then raise exception 'That is the run your slot is on already.' using errcode = 'P0001'; end if;
    perform app.run_check(v_run, b.industry_id, b.id);
  elsif v_kind = 'extra_run' then
    if b.paid_at is null then raise exception 'An extra run can be added once this slot is paid. Until then, ask us to change the quote.' using errcode = 'P0001'; end if;
    if exists (select 1 from app.slot_booking o where o.advertiser_id = b.advertiser_id and o.run_id = v_run and o.status <> 'cancelled') then raise exception 'You are already on that run.' using errcode = 'P0001'; end if;
    perform app.run_check(v_run, b.industry_id);
  elsif v_kind = 'cancel' then
    if b.status in ('printed', 'delivered') or v_rs in ('out', 'done') then raise exception 'Your slot is printed or out for delivery, so it can no longer be cancelled.' using errcode = 'P0001'; end if;
    if v_paid = 0 then
      -- nothing paid: cancelled at once, no refund to work out
      perform app.notify('advertiser_cancellation_confirmed', b.id, jsonb_build_object('refund_cents', 0), false, 'advertiser', 'cancel:' || b.id);
      update app.slot_booking set status = 'cancelled' where id = b.id;
      update app.payment_request set status = 'canceled' where reference = b.number and status = 'open';
      perform app.todo_close('slot_request_reply', b.id);
      insert into app.activity (kind, summary, url) values ('slot_booking', 'The advertiser cancelled ' || b.number, '/staff/bookings/' || b.id);
      perform app.live_bump(array['bookings', 'activity']);
      return jsonb_build_object('ok', true, 'cancelled', true);
    end if;
  elsif v_note is null or length(v_note) < 3 then
    raise exception 'Write what you would like changed.' using errcode = 'P0001';
  end if;
  insert into app.change_ask (booking_id, kind, run_id, note, refund_cents) values (b.id, v_kind, case when v_kind in ('move_run', 'extra_run') then v_run end, v_note,
    case when v_kind = 'cancel' then app.cancel_refund_cents(b.id) end) returning * into a;
  perform app.todo_open('change_ask', a.id, app.change_words(v_kind) || ': ' || b.number, 'sales', '/staff/bookings/' || b.id, null, 1);
  perform app.alert_raise('change_asked', app.change_words(v_kind) || ': ' || b.number, v_note, '/staff/bookings/' || b.id);
  perform app.notify('advertiser_change_request_received', b.id, jsonb_build_object('what', app.change_words(v_kind), 'new_run_date', v_target, 'refund_cents', a.refund_cents), false, 'advertiser', 'ask:' || a.id);
  perform app.notify(case when v_kind = 'cancel' then 'staff_cancellation_received' else 'staff_change_request_received' end, b.id,
    jsonb_build_object('what', app.change_words(v_kind), 'new_run_date', v_target, 'note', v_note, 'refund_cents', a.refund_cents), false, 'staff', 'staffask:' || a.id);
  insert into app.activity (kind, summary, url) values ('slot_booking', app.change_words(v_kind) || ' asked for ' || b.number, '/staff/bookings/' || b.id);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'id', a.id);
end $$;

-- Staff answer (Sales, Operations, Admin). Approving a move changes the run; an extra run becomes a new slot in the
-- campaign with its own quote and pay link; a cancellation cancels the slot and asks Finance for the refund by tier.
create function app.change_ask_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare a app.change_ask; b app.slot_booking; v_staff uuid := nullif(current_setting('app.staff_id', true), '')::uuid; v_ok boolean := coalesce((p ->> 'approve')::boolean, false);
  v_answer text := nullif(btrim(left(p ->> 'answer', 1000)), ''); v_new uuid; v_number text; v_cmp uuid; v_price integer; v_refund bigint; v_date date;
begin
  select * into a from app.change_ask where id = (p ->> 'id')::uuid for update;
  if a.id is null or a.status <> 'waiting' then raise exception 'That request is not waiting for an answer.' using errcode = 'P0001'; end if;
  select * into b from app.slot_booking where id = a.booking_id for update;
  select run_date into v_date from app.run where id = a.run_id;
  if not v_ok then
    if v_answer is null or length(v_answer) < 3 then raise exception 'Write the reason for the advertiser.' using errcode = 'P0001'; end if;
    update app.change_ask set status = 'declined', answer = v_answer, decided_by = v_staff, decided_at = now() where id = a.id;
    perform app.notify('advertiser_change_request_declined', b.id, jsonb_build_object('what', app.change_words(a.kind), 'answer', v_answer, 'new_run_date', v_date), false, 'advertiser', 'askno:' || a.id);
  else
    if a.kind = 'move_run' then
      perform app.run_check(a.run_id, b.industry_id, b.id);
      update app.slot_booking set run_id = a.run_id, artwork_reminded_at = null where id = b.id;
      perform app.quote_reprice(b.id);
      perform app.notify('advertiser_change_request_approved', b.id, jsonb_build_object('what', app.change_words(a.kind), 'answer', v_answer, 'new_run_date', v_date), false, 'advertiser', 'askok:' || a.id);
    elsif a.kind = 'extra_run' then
      perform app.run_check(a.run_id, b.industry_id);
      begin v_price := round((nullif(btrim(p ->> 'amount'), ''))::numeric * 100); exception when others then v_price := null; end;
      v_price := coalesce(v_price, b.base_cents, b.quote_cents);
      if v_price is null or v_price <= 0 then raise exception 'Enter the price of the extra run, before HST.' using errcode = 'P0001'; end if;
      v_cmp := b.campaign_id;
      if v_cmp is null then insert into app.campaign (advertiser_id) values (b.advertiser_id) returning id into v_cmp; update app.slot_booking set campaign_id = v_cmp where id = b.id; end if;
      insert into app.slot_booking (advertiser_id, lead_id, area_id, run_id, slot_type_id, industry_id, service, quantity, config, landing_page, message, campaign_id, copied_from,
        artwork_status, artwork_note)
      values (b.advertiser_id, b.lead_id, b.area_id, a.run_id, b.slot_type_id, b.industry_id, b.service, b.quantity, b.config, b.landing_page, 'Extra run of ' || b.number, v_cmp, b.id,
        case when b.artwork_status = 'missing' then 'missing' else 'received' end, 'Same artwork as ' || b.number)
      returning id, number into v_new, v_number;
      update app.slot_booking set base_cents = v_price, quote_cents = v_price, tax_cents = 0, estimate_cents = v_price, quote_note = v_answer, quote_sent_at = now(),
        quote_expires_at = now() + make_interval(days => app.setting_int('quote_valid_days', 14)), status = 'quoted' where id = v_new;
      perform app.quote_reprice(v_new);
      update app.change_ask set new_booking_id = v_new where id = a.id;
      perform app.notify('advertiser_extension_approved', v_new, jsonb_build_object('what', app.change_words(a.kind), 'original', b.number, 'answer', v_answer), false, 'advertiser', 'askok:' || a.id);
    elsif a.kind = 'cancel' then
      if b.status in ('printed', 'delivered', 'cancelled') then raise exception 'This slot can no longer be cancelled.' using errcode = 'P0001'; end if;
      v_refund := least(greatest(0, coalesce(round((nullif(btrim(p ->> 'refund'), ''))::numeric * 100)::bigint, app.cancel_refund_cents(b.id))), app.booking_paid_cents(b.number));
      perform app.notify('advertiser_cancellation_confirmed', b.id, jsonb_build_object('refund_cents', v_refund, 'answer', v_answer), false, 'advertiser', 'cancel:' || b.id);
      update app.slot_booking set status = 'cancelled' where id = b.id;
      update app.change_ask set refund_cents = v_refund where id = a.id;
      if v_refund > 0 then
        perform app.todo_open('cancel_refund', a.id, 'Refund ' || to_char(v_refund / 100.0, 'FM$999999990.00') || ' for cancelled ' || b.number, 'finance', '/staff/bookings/' || b.id, null, 1);
      end if;
    else
      perform app.notify('advertiser_change_request_approved', b.id, jsonb_build_object('what', app.change_words(a.kind), 'answer', v_answer), false, 'advertiser', 'askok:' || a.id);
    end if;
    update app.change_ask set status = 'approved', answer = v_answer, decided_by = v_staff, decided_at = now() where id = a.id;
  end if;
  perform app.todo_close('change_ask', a.id);
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', app.change_words(a.kind) || case when v_ok then ' approved for ' else ' declined for ' end || b.number,
    '/staff/bookings/' || b.id, v_staff::text);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'new_booking_id', v_new, 'number', v_number);
end $$;

-- A refund for a cancellation closes its Finance To-do when it is asked for.
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$  if a.status = 'waiting' then$o$,
  $n$  perform app.todo_close('cancel_refund', c.id) from app.change_ask c where c.booking_id = b.id and c.kind = 'cancel' and c.status = 'approved';
  if a.status = 'waiting' then$n$);

create function app.booking_changes(p_booking uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'what', app.change_words(c.kind), 'run_date', r.run_date, 'note', c.note, 'status', c.status, 'answer', c.answer,
    'refund_cents', c.refund_cents, 'new_number', nb.number, 'new_token', nb.public_token, 'created_at', c.created_at) order by c.created_at desc), '[]')
  from app.change_ask c left join app.run r on r.id = c.run_id left join app.slot_booking nb on nb.id = c.new_booking_id where c.booking_id = p_booking $$;

create function app.staff_changes() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'booking_id', b.id, 'number', b.number, 'business_name', ad.business_name, 'what', app.change_words(c.kind), 'kind', c.kind,
    'run_date', r.run_date, 'note', c.note, 'refund_cents', c.refund_cents, 'created_at', c.created_at) order by c.created_at), '[]')
  from app.change_ask c join app.slot_booking b on b.id = c.booking_id join app.advertiser ad on ad.id = b.advertiser_id left join app.run r on r.id = c.run_id where c.status = 'waiting' $$;

-- ------------------------------------------------------------------ reads (patches of 0026)
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$'notices', app.notices_for(b.advertiser_id, b.id))$o$,
  $n$'notices', app.notices_for(b.advertiser_id, b.id), 'base_cents', b.base_cents, 'bundle_cents', b.bundle_cents, 'late_cents', b.late_cents, 'promo_cents', b.promo_cents,
    'promo_code', (select code from app.promo_code where id = b.promo_id), 'promo_problem', case when b.promo_id is not null and b.paid_at is null then app.promo_problem(b.promo_id, b.id) end,
    'paid_cents', app.booking_paid_cents(b.number), 'balance_cents', app.booking_balance(b.id), 'campaign', app.campaign_of(b.id), 'changes', app.booking_changes(b.id),
    'cancel_refund_cents', case when b.paid_at is not null or app.booking_paid_cents(b.number) > 0 then app.cancel_refund_cents(b.id) end,
    'terms_signed', exists (select 1 from app.sign_request q where q.id = b.terms_sign_id and q.status = 'signed'),
    'saved_card', (select jsonb_build_object('brand', y.card_brand, 'last4', y.card_last4) from app.payment_customer y join app.advertiser k on k.id = y.party_id
                   where y.party_id = b.advertiser_id and k.keep_card and y.method_id is not null),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', r2.id, 'run_date', r2.run_date) order by r2.run_date), '[]') from app.run r2
             where r2.area_id = b.area_id and r2.status = 'planned' and r2.run_date > (now() at time zone 'America/Toronto')::date and r2.id is distinct from b.run_id and app.run_open_slots(r2.id) > 0))$n$);
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $o$'refund_limit_cents', app.setting_int('refund_finance_limit_cents', 50000),$o$,
  $n$'refund_limit_cents', app.setting_int('refund_finance_limit_cents', 50000), 'base_cents', b.base_cents, 'bundle_cents', b.bundle_cents, 'late_cents', b.late_cents, 'promo_cents', b.promo_cents,
    'promo_code', (select code from app.promo_code where id = b.promo_id), 'paid_cents', app.booking_paid_cents(b.number), 'balance_cents', app.booking_balance(b.id),
    'terms_sign_id', b.terms_sign_id, 'terms_document_id', (select q.document_id from app.sign_request q where q.id = b.terms_sign_id),
    'campaign', app.campaign_of(b.id), 'changes', app.booking_changes(b.id), 'cancel_refund_cents', app.cancel_refund_cents(b.id),$n$);
select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $o$'phone', ad.phone, 'notices', app.notices_for(ad.id),$o$,
  $n$'phone', ad.phone, 'notices', app.notices_for(ad.id),
    'saved_card', (select jsonb_build_object('brand', y.card_brand, 'last4', y.card_last4) from app.payment_customer y where y.party_id = ad.id and ad.keep_card and y.method_id is not null),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'subject', d.subject, 'created_at', d.created_at) order by d.created_at desc), '[]') from app.document d where d.party_id = ad.id),
    'promos', (select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'ends_at', c.ends_at) order by c.ends_at), '[]') from app.promo_code c
               where c.advertiser_id = ad.id and c.active and (c.ends_at is null or c.ends_at > now()) and not exists (select 1 from app.promo_redemption r where r.promo_id = c.id)),$n$);
select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $o$'paid_at', b.paid_at, 'proof_status', b.proof_status,$o$,
  $n$'paid_at', b.paid_at, 'proof_status', b.proof_status, 'campaign', (select c.number from app.campaign c where c.id = b.campaign_id), 'balance_cents', app.booking_balance(b.id),$n$);

-- ------------------------------------------------------------------ delete my account
-- The advertiser deletes their own account. Refused while a paid run is not delivered yet. Open requests are
-- cancelled, the contact details and the saved card are erased, and the bookings and payments stay for the tax
-- records without a name on them. Returns the address once, for the goodbye email.
create function app.account_delete(p_auth uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare ad app.advertiser; v_open text;
begin
  select * into ad from app.advertiser where auth_user_id = p_auth for update;
  if ad.id is null then raise exception 'Sign in again.' using errcode = 'P0001'; end if;
  if upper(btrim(coalesce(p ->> 'confirm', ''))) <> 'DELETE' then raise exception 'Type DELETE to confirm.' using errcode = 'P0001'; end if;
  select string_agg(b.number, ', ' order by b.number) into v_open from app.slot_booking b
   where b.advertiser_id = ad.id and (b.status in ('booked', 'artwork_ok', 'printed') or (b.status in ('requested', 'quoted') and app.booking_paid_cents(b.number) > 0));
  if v_open is not null then
    raise exception 'You have a paid run that is not delivered yet (%). We can delete your account once it is delivered, or ask to cancel it from its request page first.', v_open using errcode = 'P0001';
  end if;
  update app.change_ask set status = 'declined', answer = 'The account was deleted.', decided_at = now()
   where status = 'waiting' and booking_id in (select id from app.slot_booking where advertiser_id = ad.id);
  update app.slot_booking set status = 'cancelled' where advertiser_id = ad.id and status in ('requested', 'quoted');
  update app.payment_request set status = 'canceled' where party_id = ad.id and status = 'open';
  delete from app.notice where advertiser_id = ad.id and state = 'queued';
  if ad.email is not null then
    insert into app.contact_consent (email, brand_id, channel, status, basis) values (ad.email, 'adrunners', 'email', 'withdrawn', 'express');
  end if;
  update app.lead set name = 'Deleted account', email = null, phone = null, business_name = null, message = null, form_data = '{}'::jsonb where advertiser_id = ad.id;
  update app.game_play set email = null, phone = null where advertiser_id = ad.id;
  update app.promo_code set active = false where advertiser_id = ad.id;
  delete from app.payment_customer where party_id = ad.id;
  update app.advertiser set contact_name = 'Deleted account', business_name = null, email = null, phone = null, auth_user_id = null, blocked = true, keep_card = false,
    deleted_at = now(), updated_at = now() where id = ad.id;
  insert into app.audit_log (actor, action, subject) values ('advertiser', 'account.delete', ad.id::text);
  perform app.live_bump(array['bookings', 'leads']);
  return jsonb_build_object('ok', true, 'email', ad.email, 'name', ad.contact_name);
end $$;

-- ------------------------------------------------------------------ discount game
-- A visitor plays once (per email and per device, within the replay days): the prize is drawn here, becomes a code
-- for their first run that ends after the set days, and the visitor becomes a lead for Sales. The server runs the bot
-- check and the rate limit first. Playing again inside the window shows the same code.
create function app.game_claim(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_email text := nullif(lower(btrim(left(p ->> 'email', 254))), ''); v_phone text := nullif(btrim(left(p ->> 'phone', 32)), ''); v_name text := nullif(btrim(left(p ->> 'name', 120)), '');
  v_visitor text := nullif(left(p ->> 'visitor', 80), ''); g app.game_play; c app.promo_code; v_adv uuid; v_lead uuid; t jsonb; v_total numeric := 0; v_pick numeric; v_prize jsonb; v_code text;
begin
  if not app.setting_bool('game_on', true) then raise exception 'The game is closed right now.' using errcode = 'P0001'; end if;
  if v_email is null or v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'Add your email address so we can send your code.' using errcode = 'P0001'; end if;
  select * into g from app.game_play where (email = v_email or (v_visitor is not null and visitor = v_visitor))
    and created_at > now() - make_interval(days => app.setting_int('game_replay_days', 30)) order by created_at desc limit 1;
  if g.id is not null then
    select * into c from app.promo_code where id = g.promo_id;
    return jsonb_build_object('code', c.code, 'prize', g.prize, 'ends_at', c.ends_at, 'repeat', true);
  end if;
  for t in select * from jsonb_array_elements(coalesce((select value from app.setting where key = 'game_prizes'), '[]')) loop v_total := v_total + greatest(0, (t ->> 'weight')::numeric); end loop;
  if v_total <= 0 then raise exception 'The game is closed right now.' using errcode = 'P0001'; end if;
  v_pick := random() * v_total;
  for t in select * from jsonb_array_elements((select value from app.setting where key = 'game_prizes')) loop
    v_pick := v_pick - greatest(0, (t ->> 'weight')::numeric);
    if v_pick < 0 then v_prize := t; exit; end if;
  end loop;
  v_prize := coalesce(v_prize, (select value -> 0 from app.setting where key = 'game_prizes'));
  insert into app.advertiser (contact_name, email, phone) values (v_name, v_email, v_phone)
  on conflict (email) where email is not null do update set phone = coalesce(app.advertiser.phone, excluded.phone), contact_name = coalesce(app.advertiser.contact_name, excluded.contact_name), updated_at = now()
  returning id into v_adv;
  loop
    v_code := 'WIN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from app.promo_code where code = v_code);
  end loop;
  insert into app.promo_code (code, label, percent_bp, amount_cents, ends_at, max_uses, first_run_only, advertiser_id, source, remind)
  values (v_code, v_prize ->> 'label', (v_prize ->> 'percent_bp')::integer, (v_prize ->> 'amount_cents')::integer, now() + make_interval(days => app.setting_int('game_code_days', 14)),
          1, true, v_adv, 'game', coalesce((p ->> 'remind')::boolean, true))
  returning * into c;
  insert into app.lead (name, email, phone, source, path, visitor, brand_id, kind, advertiser_id, form_data)
  values (coalesce(v_name, 'Game player'), v_email, v_phone, 'discount_game', case when p ->> 'path' ~ '^/[^ ]*$' then left(p ->> 'path', 500) end, v_visitor, 'adrunners', 'game', v_adv,
          jsonb_build_object('prize', v_prize ->> 'label', 'code', v_code))
  returning id into v_lead;
  insert into app.contact_consent (email, phone, brand_id, channel, status, basis)
  values (v_email, v_phone, 'adrunners', 'email', 'granted', case when coalesce((p ->> 'consent_marketing')::boolean, false) then 'express' else 'implied' end);
  insert into app.game_play (email, phone, visitor, advertiser_id, promo_id, prize, path) values (v_email, v_phone, v_visitor, v_adv, c.id, v_prize ->> 'label', left(p ->> 'path', 500))
    returning * into g;
  insert into app.notice (audience, advertiser_id, code, vars, dedupe) values ('advertiser', v_adv, 'advertiser_game_code', jsonb_build_object('code', v_code, 'prize', g.prize, 'ends_at', c.ends_at), 'game:' || g.id);
  perform app.todo_open('game_lead', v_lead, 'Call ' || coalesce(v_name, v_email) || ': won ' || g.prize, 'sales', '/staff/leads', null, 2);
  perform app.alert_raise('game_lead', 'Discount game: ' || g.prize, coalesce(v_name, v_email), '/staff/leads');
  insert into app.activity (kind, summary, url) values ('lead', 'A visitor won ' || g.prize || ' in the discount game', '/staff/leads');
  perform app.live_bump(array['leads', 'activity']);
  return jsonb_build_object('code', v_code, 'prize', g.prize, 'ends_at', c.ends_at, 'repeat', false);
end $$;

-- Daily: codes won in the game and not used yet get a reminder 3 days and 1 day before they end (when the player
-- asked for it), and a balance still owed after the pay-by date is chased (urgent: email and text) once a week.
create function app.job_promo_balance() returns jsonb language plpgsql security definer set search_path = app as $$
declare c app.promo_code; b app.slot_booking; n3 integer := 0; n1 integer := 0; nb integer := 0;
begin
  for c in select * from app.promo_code where active and advertiser_id is not null and remind and ends_at > now() and ends_at <= now() + interval '1 day 2 hours'
             and reminded_1d_at is null and not exists (select 1 from app.promo_redemption r where r.promo_id = promo_code.id) for update skip locked loop
    insert into app.notice (audience, advertiser_id, code, vars, dedupe) values ('advertiser', c.advertiser_id, 'advertiser_promo_last_day', jsonb_build_object('code', c.code, 'prize', c.label, 'ends_at', c.ends_at), 'promo1:' || c.id)
      on conflict (dedupe) do nothing;
    update app.promo_code set reminded_1d_at = now(), reminded_3d_at = coalesce(reminded_3d_at, now()) where id = c.id;
    n1 := n1 + 1;
  end loop;
  for c in select * from app.promo_code where active and advertiser_id is not null and remind and ends_at > now() + interval '1 day 2 hours' and ends_at <= now() + interval '3 days 2 hours'
             and reminded_3d_at is null and not exists (select 1 from app.promo_redemption r where r.promo_id = promo_code.id) for update skip locked loop
    insert into app.notice (audience, advertiser_id, code, vars, dedupe) values ('advertiser', c.advertiser_id, 'advertiser_game_code_reminder', jsonb_build_object('code', c.code, 'prize', c.label, 'ends_at', c.ends_at), 'promo3:' || c.id)
      on conflict (dedupe) do nothing;
    update app.promo_code set reminded_3d_at = now() where id = c.id;
    n3 := n3 + 1;
  end loop;
  for b in select * from app.slot_booking where status = 'quoted' and paid_at is null and quote_expires_at <= now() and app.booking_paid_cents(number) > 0
             and (balance_chased_at is null or balance_chased_at <= now() - make_interval(days => app.setting_int('balance_chase_days', 7))) for update skip locked loop
    perform app.notify('advertiser_balance_overdue', b.id, jsonb_build_object('balance_cents', app.booking_balance(b.id), 'paid_cents', app.booking_paid_cents(b.number)), true, 'advertiser',
      'balance:' || b.id || ':' || floor(extract(epoch from now()) / 86400));
    update app.slot_booking set balance_chased_at = now() where id = b.id;
    perform app.todo_open('balance_overdue', b.id, 'Balance owed on ' || b.number, 'finance', '/staff/bookings/' || b.id, null, 2);
    nb := nb + 1;
  end loop;
  return jsonb_build_object('reminders_3d', n3, 'reminders_1d', n1, 'balances', nb);
end $$;

-- ------------------------------------------------------------------ promo codes for staff
create function app.staff_promos() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'label', c.label, 'percent_bp', c.percent_bp, 'amount_cents', c.amount_cents, 'starts_at', c.starts_at,
    'ends_at', c.ends_at, 'max_uses', c.max_uses, 'uses', (select count(*) from app.promo_redemption r where r.promo_id = c.id), 'first_run_only', c.first_run_only, 'active', c.active,
    'source', c.source, 'for', ad.email, 'created_at', c.created_at) order by c.created_at desc), '[]')
  from (select * from app.promo_code order by created_at desc limit 300) c left join app.advertiser ad on ad.id = c.advertiser_id $$;

-- Admins make a code (a percent or an amount off, dates, a cap on uses) or switch one off.
create function app.promo_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_code text := upper(btrim(coalesce(p ->> 'code', ''))); v_pct numeric; v_amt numeric; v_ends date; v_max integer; v_id uuid;
begin
  if nullif(p ->> 'id', '') is not null then
    update app.promo_code set active = coalesce((p ->> 'active')::boolean, active) where id = (p ->> 'id')::uuid returning id into v_id;
    if v_id is null then raise exception 'That code was not found.' using errcode = 'P0001'; end if;
    perform app.live_bump(array['settings']);
    return jsonb_build_object('ok', true);
  end if;
  if v_code !~ '^[A-Z0-9][A-Z0-9-]{2,23}$' then raise exception 'A code is 3 to 24 letters, numbers or dashes.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.promo_code where code = v_code) then raise exception 'That code exists already.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'label', ''))) < 3 then raise exception 'Write what the code gives, for example: 10 percent off a first run.' using errcode = 'P0001'; end if;
  begin v_pct := nullif(btrim(p ->> 'percent'), '')::numeric; v_amt := nullif(btrim(p ->> 'amount'), '')::numeric; v_ends := nullif(p ->> 'ends', '')::date; v_max := nullif(p ->> 'max_uses', '')::integer;
  exception when others then raise exception 'One of the values is not a number or a date.' using errcode = 'P0001'; end;
  if (v_pct is null) = (v_amt is null) then raise exception 'Give a percent off or an amount off, not both.' using errcode = 'P0001'; end if;
  if v_pct is not null and (v_pct <= 0 or v_pct > 50) then raise exception 'A percent off is between 1 and 50.' using errcode = 'P0001'; end if;
  if v_amt is not null and (v_amt <= 0 or v_amt > 10000) then raise exception 'An amount off is between $1 and $10,000.' using errcode = 'P0001'; end if;
  if v_ends is not null and v_ends < (now() at time zone 'America/Toronto')::date then raise exception 'The end date has passed.' using errcode = 'P0001'; end if;
  if v_max is not null and v_max <= 0 then raise exception 'The most uses is 1 or more, or blank for no limit.' using errcode = 'P0001'; end if;
  insert into app.promo_code (code, label, percent_bp, amount_cents, ends_at, max_uses, first_run_only, created_by)
  values (v_code, btrim(left(p ->> 'label', 120)), round(v_pct * 100), round(v_amt * 100), case when v_ends is not null then ((v_ends + 1)::timestamp at time zone 'America/Toronto') end,
          v_max, coalesce((p ->> 'first_run_only')::boolean, false), nullif(current_setting('app.staff_id', true), '')::uuid)
  returning id into v_id;
  perform app.live_bump(array['settings']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ------------------------------------------------------------------ staff digests
-- What waits for each role this morning, as lines with a count and the page to open. Empty lines are left out.
create function app.digest_lines(p_role text) returns jsonb language sql stable security definer set search_path = app as $$
  with c as (
    select 'New slot requests in the last day' as label, (select count(*) from app.slot_booking where created_at > now() - interval '1 day') as n, '/staff/bookings' as url, array['admin', 'sales'] as roles
    union all select 'Requests with no quote yet', (select count(*) from app.slot_booking where status = 'requested'), '/staff/bookings', array['admin', 'sales']
    union all select 'Quotes waiting for payment', (select count(*) from app.slot_booking where status = 'quoted' and paid_at is null), '/staff/bookings', array['admin', 'sales', 'finance']
    union all select 'Quotes ending in the next 3 days', (select count(*) from app.slot_booking where status = 'quoted' and paid_at is null and quote_expires_at <= now() + interval '3 days'), '/staff/bookings', array['admin', 'sales']
    union all select 'Changes, extra runs and cancellations to answer', (select count(*) from app.change_ask where status = 'waiting'), '/staff/approvals', array['admin', 'sales', 'ops']
    union all select 'Booked slots still missing artwork', (select count(*) from app.slot_booking where status = 'booked' and artwork_status = 'missing'), '/staff/bookings', array['admin', 'sales', 'ops']
    union all select 'Proofs waiting for the advertiser', (select count(*) from app.slot_booking where proof_status = 'sent' and status not in ('cancelled', 'delivered')), '/staff/bookings', array['admin', 'sales', 'ops']
    union all select 'Proof changes to make', (select count(*) from app.slot_booking where proof_status = 'changes' and status not in ('cancelled', 'delivered')), '/staff/bookings', array['admin', 'sales', 'ops']
    union all select 'Runs in the next 7 days', (select count(*) from app.run where status in ('planned', 'printing') and run_date between (now() at time zone 'America/Toronto')::date and (now() at time zone 'America/Toronto')::date + 7), '/staff/runs', array['admin', 'ops']
    union all select 'Refunds waiting for an Admin', (select count(*) from app.refund_ask where status = 'waiting'), '/staff/approvals', array['admin', 'finance']
    union all select 'Refunds to send for cancellations', (select count(*) from app.todo where kind = 'cancel_refund' and done_at is null), '/staff/todos', array['admin', 'finance']
    union all select 'Balances owed past the pay-by date', (select count(*) from app.slot_booking where status = 'quoted' and quote_expires_at <= now() and app.booking_paid_cents(number) > 0), '/staff/bookings', array['admin', 'finance']
    union all select 'Card payments that did not go through yesterday', (select count(*) from app.payment where kind = 'charge' and status = 'failed' and created_at > now() - interval '1 day'), '/staff/bookings', array['admin', 'finance', 'sales']
    union all select 'Discount game players to call', (select count(*) from app.todo where kind = 'game_lead' and done_at is null), '/staff/leads', array['admin', 'sales']
    union all select 'Open To-dos for your role', (select count(*) from app.todo where done_at is null and (role = p_role or (p_role = 'admin'))), '/staff/todos', array['admin', 'sales', 'ops', 'finance'])
  select coalesce(jsonb_agg(jsonb_build_object('label', label, 'count', n, 'url', url)), '[]') from c where p_role = any (roles) and n > 0 $$;

create function app.day_summary() returns jsonb language sql stable security definer set search_path = app as $$
  with d as (select ((now() at time zone 'America/Toronto')::date::timestamp at time zone 'America/Toronto') as since), c as (
    select 'Slot requests today' as label, (select count(*) from app.slot_booking, d where created_at >= d.since)::text as v
    union all select 'Slots paid today', (select count(*) from app.slot_booking, d where paid_at >= d.since)::text
    union all select 'Money taken today', to_char(coalesce((select sum(captured_cents) from app.payment, d where kind in ('charge', 'manual') and status = 'succeeded' and created_at >= d.since), 0) / 100.0, 'FM$999,999,990.00')
    union all select 'Refunded today', to_char(coalesce((select sum(amount_cents) from app.refund_ask, d where status = 'done' and created_at >= d.since), 0) / 100.0, 'FM$999,999,990.00')
    union all select 'Slots delivered today', (select count(*) from app.status_history h, d where h.entity = 'slot_booking' and h.to_status = 'delivered' and h.at >= d.since)::text
    union all select 'Discount game codes won today', (select count(*) from app.game_play, d where created_at >= d.since)::text
    union all select 'Changes still to answer', (select count(*) from app.change_ask where status = 'waiting')::text)
  select jsonb_agg(jsonb_build_object('label', label, 'count', v, 'url', '/staff')) from c $$;

-- Who gets a digest now: every active staff member with an email, with their lines (none: no email that day).
create function app.digest_due(p_kind text) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('staff_id', s.id, 'email', s.email, 'name', s.name, 'role', s.role,
      'lines', case when p_kind = 'eod' then app.day_summary() else app.digest_lines(case when s.owner then 'admin' else s.role end) end) x
    from app.staff s where s.active and s.email is not null and app.setting_bool('digests_on', true) and (p_kind = 'morning' or s.owner or s.role = 'admin')) q $$;

-- ------------------------------------------------------------------ the door and the agreement
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$'money', app.booking_money_staff(b.id),$o$, $n$'money', app.booking_money_staff(b.id), 'areas', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by x.sort, x.name) from app.area x where x.active),$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_read:industries'$o$, $n$when 'staff_do:payment_manual' then return app.slot_manual_payment(p);
    when 'staff_do:change_decide' then return app.change_ask_decide(p);
    when 'staff_do:booking_copy' then return app.booking_copy(p);
    when 'staff_read:changes' then return app.staff_changes();
    when 'staff_read:promos' then return app.staff_promos();
    when 'admin_do:promo_save' then return app.promo_save(p);
    when 'staff_read:industries'$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$p_name not in ('todo_close', 'alert_read', 'thread_read', 'bug_report', 'refund_ask')$o$,
  $n$p_name not in ('todo_close', 'alert_read', 'thread_read', 'bug_report', 'refund_ask', 'payment_manual')$n$);

-- The advertising terms advertisers sign when they pay (the same words as /terms#advertising). A new version is
-- published by an Admin with app.agreement_publish; a signed version never changes.
insert into app.agreement_version (kind, version, title, body, body_sha256) select 'advertising_terms', 1, 'AdRunners advertising terms', t, app.sha256_hex(t) from (select $terms$# AdRunners advertising terms

## Quotes and payment
- We send one quote for each slot: the price, the HST and the date it can be paid by. A quote holds no slot until it is paid.
- Your slot is booked when the quote is paid in full, online or by a payment we record for you.
- Card payments go straight to our payment provider. We never see or keep your card number. If you choose to keep your card for your next campaign, you can remove it from your account at any time.

## Bundles, promo codes and late booking
- Several slots in one campaign (more months, more areas, or flyers with door hangers) lower the price of each slot by the bundle saving shown on your quote.
- A promo code lowers the price of the slot before HST. One code per slot. A code has an end date and may be for a first run only.
- A run that is close to its date costs more, because printing and routes are rushed. The extra is shown on the quote.
- The bundle saving and a promo code together never take more than the set share off a slot.

## Artwork and proofs
- You are responsible for what your artwork says and for having the right to use everything in it. We may decline artwork that is unlawful, misleading or offensive.
- We send you a proof before anything is printed. We print what you approve.

## Changes, extra runs and cancellations
- You can ask to move your slot to another run date in your area until it is printed, or ask for an extra run. We answer every request; an extra run comes with its own quote.
- Before you approve your proof, a cancellation is refunded in full. After you approve the proof, printing has started, so we refund the distribution part only. Once the run is out for delivery, the slot cannot be refunded.
- If we cancel or move a run and you cannot take the new date, we refund you in full.

## Signing
- You sign these terms electronically when you pay. Your electronic signature has the same effect as a signature on paper. A copy of the signed terms is kept in your account.$terms$ as t) x;

revoke all on function app.booking_paid_cents(text), app.booking_balance(uuid), app.promo_problem(uuid, uuid), app.quote_reprice(uuid), app.campaign_follow(), app.promo_redeem(),
  app.promo_apply(text, jsonb), app.card_forget(uuid), app.slot_manual_payment(jsonb), app.terms_signed_notice(), app.document_for(uuid, uuid, uuid), app.request_extras(uuid, jsonb),
  app.booking_copy(jsonb), app.campaign_of(uuid), app.change_words(text), app.cancel_refund_cents(uuid), app.change_ask_create(text, jsonb), app.change_ask_decide(jsonb),
  app.booking_changes(uuid), app.staff_changes(), app.account_delete(uuid, jsonb), app.game_claim(jsonb), app.job_promo_balance(), app.staff_promos(), app.promo_save(jsonb),
  app.digest_lines(text), app.digest_due(text), app.day_summary() from public, anon, authenticated;
grant execute on function app.promo_apply(text, jsonb), app.card_forget(uuid), app.document_for(uuid, uuid, uuid), app.change_ask_create(text, jsonb), app.account_delete(uuid, jsonb),
  app.game_claim(jsonb), app.job_promo_balance(), app.digest_due(text) to service_role;

update app.schema_marker set version = 29, applied_at = now();
