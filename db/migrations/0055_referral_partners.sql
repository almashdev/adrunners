-- from CarmaCars 0164_referral_partners (with 2361 and 5014).
-- 0055 Referral partners (REQ-068 parity): a business that
-- sends us advertisers (a print shop, a marketing agency, a business association, another local business) signs up on
-- /partners or is added by staff, and an Admin approves it. Each partner has a short code (adrunners.ca/r/<CODE>, a QR
-- code on a printable flyer, or typed in the slot request form). A slot request with the code is tied to the partner
-- (slot_booking.referral_partner_id). The fee is earned when the slot is delivered and paid in full, on the price before
-- HST after every discount and refund, at the partner's rate (a flat amount per slot, or a share). Admin or Finance
-- approves each fee, Finance or Admin prepares a payout, which opens an Admin To-do; an Admin sends the money by hand and
-- records it. Nothing is ever paid automatically. A fee paid and later not due (a refund, a cancellation) is taken back
-- from the next payout. The partner has no sign-in: a link only they hold (a random token; only its hash is stored)
-- shows their referrals (business first word and month only) and their fees.
-- Changed for AdRunners: nouns (customer to advertiser, booking to slot), partner kinds, no owner split, fees post to the
-- books when paid (5120 against the bank, 0056 posts them), the door instead of the source's admin_read/admin_do.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ settings
insert into app.setting (key, value, label, section, is_public) values
  ('referral_flat_cents', '2500', 'Referral partner fee per delivered and paid slot, in cents (new partners start with it)', 'partners', true),
  ('referral_percent_bp', '1000', 'Referral partner share when an Admin picks a percentage, in hundredths of a percent (1000 = 10%)', 'partners', false),
  ('referral_cookie_days', '60', 'Days a partner link is remembered in the visitor''s browser', 'partners', true)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ tables
create table app.referral_partner (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  kind          text not null check (kind in ('print_shop', 'agency', 'association', 'business', 'other')),
  status        text not null default 'pending' check (status in ('pending', 'active', 'paused', 'ended', 'declined')),
  business_name text not null check (length(btrim(business_name)) between 2 and 120),
  contact_name  text check (contact_name is null or length(contact_name) <= 120),
  email         text check (email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone         text check (phone is null or length(phone) <= 40),
  city          text check (city is null or length(city) <= 80),
  payout_method text not null default 'etransfer' check (payout_method in ('etransfer', 'cheque', 'bank', 'other')),
  payout_email  text check (payout_email is null or payout_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  rate_kind     text not null default 'flat' check (rate_kind in ('flat', 'percent')),
  flat_cents    bigint not null default 2500 check (flat_cents between 0 and 100000),
  rate_bp       integer not null default 1000 check (rate_bp between 0 and 5000),
  code          text not null unique check (code ~ '^[A-Z0-9]{4,12}$'),
  link_hash     text unique,
  source        text not null default 'staff' check (source in ('staff', 'signup')),
  signup_note   text check (signup_note is null or length(signup_note) <= 1000),
  staff_note    text check (staff_note is null or length(staff_note) <= 2000),
  decided_at    timestamptz,
  decided_by    uuid references app.staff (id) on delete set null,
  created_by    uuid references app.staff (id) on delete set null
);
create index referral_partner_status on app.referral_partner (status, created_at desc);
create index referral_partner_decided_by on app.referral_partner (decided_by);
create index referral_partner_created_by on app.referral_partner (created_by);
comment on table app.referral_partner is 'A business that sends us advertisers and earns a fee per delivered and paid slot (0055). The code is the link (/r/<CODE>) and the code field. Only the hash of the private page link is kept';

alter table app.slot_booking add column referral_partner_id uuid references app.referral_partner (id);
create index slot_booking_referral_partner on app.slot_booking (referral_partner_id) where referral_partner_id is not null;
comment on column app.slot_booking.referral_partner_id is 'The referral partner whose code is on the slot request (0055): earns its fee once the slot is delivered and paid in full';

create table app.referral_payout (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  partner_id   uuid not null references app.referral_partner (id),
  status       text not null default 'prepared' check (status in ('prepared', 'paid', 'cancelled')),
  amount_cents bigint not null check (amount_cents > 0),
  method       text check (method is null or method in ('etransfer', 'cheque', 'bank', 'other')),
  reference    text check (reference is null or length(reference) <= 120),
  paid_on      date,
  note         text check (note is null or length(note) <= 1000),
  prepared_by  uuid references app.staff (id) on delete set null,
  paid_by      uuid references app.staff (id) on delete set null,
  paid_at      timestamptz,
  cancelled_at timestamptz,
  check ((status = 'paid') = (paid_on is not null and method is not null))
);
create index referral_payout_partner on app.referral_payout (partner_id, created_at desc);
create unique index referral_payout_one_open on app.referral_payout (partner_id) where status = 'prepared';
create index referral_payout_prepared_by on app.referral_payout (prepared_by);
create index referral_payout_paid_by on app.referral_payout (paid_by);
comment on table app.referral_payout is 'A payment of approved referral fees (0055): prepared by Finance or an Admin as an Admin To-do, sent by hand by an Admin and recorded here. Never sent by the platform';

create table app.referral_earning (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  booking_id   uuid not null references app.slot_booking (id),
  partner_id   uuid not null references app.referral_partner (id),
  kind         text not null default 'earning' check (kind in ('earning', 'clawback')),
  clawback_of  uuid references app.referral_earning (id),
  rate_kind    text not null check (rate_kind in ('flat', 'percent')),
  flat_cents   bigint not null default 0,
  rate_bp      integer not null default 0,
  base_cents   bigint not null default 0,
  amount_cents bigint not null default 0,
  status       text not null check (status in ('accruing', 'pending_approval', 'approved', 'paid', 'reversed', 'void')),
  reason       text,
  earned_at    timestamptz,
  approved_at  timestamptz,
  approved_by  uuid references app.staff (id) on delete set null,
  payout_id    uuid references app.referral_payout (id),
  paid_at      timestamptz,
  taken_back   boolean not null default false,
  admin_hold   boolean not null default false,
  check (kind = 'earning' or clawback_of is not null),
  check ((kind = 'clawback') = (amount_cents < 0) or (kind = 'earning' and amount_cents >= 0)),
  check ((status = 'paid') = (paid_at is not null))
);
create unique index referral_earning_one on app.referral_earning (booking_id, partner_id) where kind = 'earning';
-- a paid fee can be taken back in parts (a part refund, then a cancellation); referral_close and referral_sync lock the fee row first
create index referral_earning_clawback_of on app.referral_earning (clawback_of);
create index referral_earning_partner on app.referral_earning (partner_id, status);
create index referral_earning_booking on app.referral_earning (booking_id);
create index referral_earning_payout on app.referral_earning (payout_id);
create index referral_earning_approved_by on app.referral_earning (approved_by);
comment on table app.referral_earning is 'Referral fees (0055): one per referred slot and partner, accruing until the slot is delivered and paid in full, then waiting for approval, approved, paid; reversed or void when not due. A clawback (negative, approved) takes a paid fee back from the next payout';

do $$
declare t text;
begin
  foreach t in array array['referral_partner', 'referral_payout', 'referral_earning'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('referral_signup', 'A business signed up as a referral partner', 'leads', array['admin', 'sales'], 'normal', 'leads', false, 'Check the business and approve or decline it.'),
  ('referral_fee_due', 'A referral fee is waiting for approval', 'money', array['admin', 'finance'], 'normal', 'money', false, 'Approve it on the partner''s page.')
on conflict (rule) do nothing;

-- ------------------------------------------------------------------ codes, links and attribution
create function app.referral_code_new() returns text
language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare v_chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v text; i integer;
begin
  loop
    v := '';
    for i in 1 .. 6 loop v := v || substr(v_chars, 1 + floor(random() * length(v_chars))::integer, 1); end loop;
    exit when not exists (select 1 from app.referral_partner where code = v) and not exists (select 1 from app.promo_code where code = v);
  end loop;
  return v;
end $$;

-- A new private page link: a random token returned once (for the email), only its hash kept. The old link stops.
create function app.referral_link_new(p_partner uuid) returns text
language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update app.referral_partner set link_hash = encode(sha256(convert_to(v, 'UTF8')), 'hex'), updated_at = now() where id = p_partner;
  return v;
end $$;

create function app.referral_partner_by_code(p_code text) returns uuid
language sql stable security definer set search_path = app, pg_temp as $$
  select id from app.referral_partner where code = upper(btrim(coalesce(p_code, ''))) and status = 'active' $$;

-- Ties a new slot request to the active partner holding the code. A request already tied is never tied to two.
create function app.referral_attach(p_booking uuid, p_code text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.referral_partner_by_code(p_code);
begin
  if v is null then return; end if;
  update app.slot_booking set referral_partner_id = v where id = p_booking and referral_partner_id is null;
end $$;

-- ------------------------------------------------------------------ the fee: earned, approved, paid
create function app.referral_amount(p_kind text, p_flat bigint, p_bp integer, p_base bigint) returns bigint
language sql immutable set search_path = pg_catalog as $$
  select greatest(least(case when p_kind = 'flat' then coalesce(p_flat, 0) else round(coalesce(p_base, 0) * coalesce(p_bp, 0) / 10000.0) end, coalesce(p_base, 0)), 0)::bigint $$;

-- The price before HST the advertiser keeps: the quote less the refunded part, in proportion (refunds include HST).
create function app.referral_base(p_booking uuid) returns bigint
language sql stable security definer set search_path = app, pg_temp as $$
  select case when coalesce(b.quote_cents, 0) <= 0 then 0
    else greatest(0, least(b.quote_cents, round(b.quote_cents * (b.quote_cents + coalesce(b.tax_cents, 0) - n.refunded)::numeric / (b.quote_cents + coalesce(b.tax_cents, 0)))))::bigint end
  from app.slot_booking b,
    lateral (select coalesce(sum(p.refunded_cents), 0) refunded from app.payment p where p.reference = b.number and p.kind in ('charge', 'manual') and p.status = 'succeeded') n
  where b.id = p_booking $$;

-- A fee that stops being due: not paid yet, it is void or reversed; paid, a clawback is taken off the next payout.
create function app.referral_close(p_id uuid, p_reason text, p_by uuid default null) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.referral_earning; v_left bigint;
begin
  select * into c from app.referral_earning where id = p_id for update;
  if c.id is null or c.kind <> 'earning' or c.status in ('void', 'reversed') or c.taken_back then return; end if;
  if c.status = 'accruing' then
    update app.referral_earning set status = 'void', reason = p_reason, updated_at = now() where id = c.id;
  elsif c.status in ('pending_approval', 'approved') then
    -- in a prepared payout: the payout is cancelled first (its To-do closes), the fee leaves it
    if c.payout_id is not null then perform app.referral_payout_cancel_(c.payout_id, 'A fee in it stopped being due'); end if;
    update app.referral_earning set status = 'reversed', reason = p_reason, payout_id = null, updated_at = now() where id = c.id;
  else
    update app.referral_earning set taken_back = true, reason = p_reason, updated_at = now() where id = c.id;
    -- what is still with the partner after any part already taken back; a $0 fee needs no take-back
    v_left := c.amount_cents + (select coalesce(sum(amount_cents), 0) from app.referral_earning where clawback_of = c.id and status <> 'void');
    if v_left > 0 then
      insert into app.referral_earning (booking_id, partner_id, kind, clawback_of, rate_kind, flat_cents, rate_bp, base_cents, amount_cents, status, reason, approved_at, approved_by)
      values (c.booking_id, c.partner_id, 'clawback', c.id, c.rate_kind, c.flat_cents, c.rate_bp, c.base_cents, -v_left, 'approved', 'Taken back after payment: ' || p_reason, now(), p_by);
    end if;
  end if;
end $$;

-- Brings a slot's fee in step with the slot: due or not, its base and amount, earned or not.
create function app.referral_sync(p_booking uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; c app.referral_earning; pr app.referral_partner; v_reason text; v_base bigint; v_earned boolean; v_amount bigint; v_left bigint;
begin
  -- the booking row is locked so a payment and a status change at the same moment take turns here
  select * into b from app.slot_booking where id = p_booking for update;
  if b.id is null then return; end if;
  -- credit moved to another partner (or removed): the earlier fee stops
  for c in select * from app.referral_earning x where x.booking_id = b.id and x.kind = 'earning' and x.partner_id is distinct from b.referral_partner_id and x.status not in ('void', 'reversed') and not x.taken_back loop
    perform app.referral_close(c.id, 'The slot is credited to another partner now');
  end loop;
  if b.referral_partner_id is null then return; end if;
  select * into pr from app.referral_partner where id = b.referral_partner_id;
  v_base := app.referral_base(b.id);
  v_reason := case when b.status = 'cancelled' then 'Cancelled slot'
                   when b.status = 'delivered' and coalesce(b.quote_cents, 0) > 0 and v_base <= 0 then 'Refunded' end;
  v_earned := v_reason is null and b.status = 'delivered' and coalesce(b.quote_cents, 0) > 0 and app.booking_balance(b.id) = 0;
  select * into c from app.referral_earning where booking_id = b.id and partner_id = b.referral_partner_id and kind = 'earning' for update;
  if c.id is null then
    if v_reason is null then
      insert into app.referral_earning (booking_id, partner_id, rate_kind, flat_cents, rate_bp, base_cents, amount_cents, status, earned_at)
      values (b.id, pr.id, pr.rate_kind, pr.flat_cents, pr.rate_bp, v_base, app.referral_amount(pr.rate_kind, pr.flat_cents, pr.rate_bp, v_base),
              case when v_earned then 'pending_approval' else 'accruing' end, case when v_earned then now() end);
      if v_earned then perform app.alert_raise('referral_fee_due', 'Referral fee to approve: ' || b.number, pr.business_name, '/staff/referral-partners/' || pr.id); end if;
    end if;
    return;
  end if;
  if c.admin_hold then return; end if;
  if v_reason is not null then perform app.referral_close(c.id, v_reason); return; end if;
  v_amount := app.referral_amount(c.rate_kind, c.flat_cents, c.rate_bp, v_base);
  if c.status in ('void', 'reversed') then
    -- due again (a cancellation undone)
    update app.referral_earning set status = case when v_earned then 'pending_approval' else 'accruing' end, reason = null, base_cents = v_base, amount_cents = v_amount,
      earned_at = case when v_earned then now() end, approved_at = null, approved_by = null, updated_at = now() where id = c.id;
  elsif c.status = 'paid' then
    -- paid and taken back, now due again: a clawback not yet paid out is voided; one already paid out is for an Admin
    if c.taken_back then
      update app.referral_earning set status = 'void', reason = 'Due again before it was taken back', updated_at = now() where clawback_of = c.id and status = 'approved' and payout_id is null;
      if found then update app.referral_earning set taken_back = false, reason = null, updated_at = now() where id = c.id; end if;
    else
      -- part refunded after the fee was paid: the part of the fee no longer due is taken off the next payout
      v_left := c.amount_cents + (select coalesce(sum(amount_cents), 0) from app.referral_earning where clawback_of = c.id and status <> 'void');
      if v_left > v_amount then
        insert into app.referral_earning (booking_id, partner_id, kind, clawback_of, rate_kind, flat_cents, rate_bp, base_cents, amount_cents, status, reason, approved_at)
        values (c.booking_id, c.partner_id, 'clawback', c.id, c.rate_kind, c.flat_cents, c.rate_bp, v_base, v_amount - v_left, 'approved', 'Part refunded after payment', now());
      end if;
    end if;
  elsif c.status = 'accruing' and v_earned then
    update app.referral_earning set status = 'pending_approval', earned_at = now(), base_cents = v_base, amount_cents = v_amount, updated_at = now() where id = c.id;
    perform app.alert_raise('referral_fee_due', 'Referral fee to approve: ' || b.number, pr.business_name, '/staff/referral-partners/' || pr.id);
  elsif c.status in ('pending_approval', 'approved') and not v_earned then
    if c.payout_id is not null then perform app.referral_payout_cancel_(c.payout_id, 'A fee in it is not earned any more'); end if;
    update app.referral_earning set status = 'accruing', earned_at = null, approved_at = null, approved_by = null, payout_id = null, base_cents = v_base, amount_cents = v_amount, updated_at = now() where id = c.id;
  elsif c.amount_cents <> v_amount or c.base_cents <> v_base then
    -- the amount changed: an approved fee is approved again
    if c.payout_id is not null then perform app.referral_payout_cancel_(c.payout_id, 'A fee in it changed'); end if;
    update app.referral_earning set base_cents = v_base, amount_cents = v_amount, payout_id = null,
      status = case when status = 'approved' then 'pending_approval' else status end, approved_at = null, approved_by = null, updated_at = now() where id = c.id;
  end if;
end $$;

create function app.referral_sync_trigger() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  if tg_table_name = 'slot_booking' then v := new.id;
  else select id into v from app.slot_booking where number = new.reference; end if;
  if v is not null and (exists (select 1 from app.slot_booking x where x.id = v and x.referral_partner_id is not null) or exists (select 1 from app.referral_earning e where e.booking_id = v)) then
    perform app.referral_sync(v);
  end if;
  return null;
end $$;
create trigger slot_booking_referral_ins after insert on app.slot_booking for each row when (new.referral_partner_id is not null) execute function app.referral_sync_trigger();
create trigger slot_booking_referral_upd after update of status, quote_cents, tax_cents, referral_partner_id on app.slot_booking
  for each row when (new.referral_partner_id is not null or old.referral_partner_id is not null) execute function app.referral_sync_trigger();
create trigger payment_referral after insert or update of status, captured_cents, refunded_cents on app.payment
  for each row when (new.kind in ('charge', 'manual')) execute function app.referral_sync_trigger();

-- ------------------------------------------------------------------ payouts
-- Cancels a prepared payout (internal): its fees go back to approved, its To-do closes.
create function app.referral_payout_cancel_(p_payout uuid, p_reason text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.referral_payout set status = 'cancelled', cancelled_at = now(), note = left(coalesce(note || ' ', '') || p_reason, 1000) where id = p_payout and status = 'prepared';
  if not found then return; end if;
  update app.referral_earning set payout_id = null, updated_at = now() where payout_id = p_payout and status = 'approved';
  perform app.todo_close('referral_payout', p_payout);
end $$;

-- ------------------------------------------------------------------ reads
create function app.referral_rate_text(p_kind text, p_flat bigint, p_bp integer) returns text
language sql immutable set search_path = pg_catalog as $$
  select case when p_kind = 'flat' then '$' || to_char(p_flat / 100.0, 'FM999,990.00') || ' per slot'
    else trim(trailing '.' from trim(trailing '0' from to_char(p_bp / 100.0, 'FM990.00'))) || '% of the slot price' end $$;

create function app.referral_partners_list() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'pending', (select count(*) from app.referral_partner where status = 'pending'),
    'to_approve_cents', (select coalesce(sum(amount_cents), 0) from app.referral_earning where status = 'pending_approval'),
    'owed_cents', (select coalesce(sum(amount_cents), 0) from app.referral_earning where status = 'approved'),
    'defaults', jsonb_build_object('flat_cents', app.setting_int('referral_flat_cents', 2500), 'rate_bp', app.setting_int('referral_percent_bp', 1000)),
    'rows', coalesce((select jsonb_agg(x order by (x ->> 'status') = 'pending' desc, x ->> 'created_at' desc) from (
      select jsonb_build_object('id', p.id, 'created_at', p.created_at, 'kind', p.kind, 'status', p.status, 'business_name', p.business_name, 'contact_name', p.contact_name,
        'city', p.city, 'code', p.code, 'source', p.source, 'rate_text', app.referral_rate_text(p.rate_kind, p.flat_cents, p.rate_bp),
        'slots', (select count(*) from app.slot_booking b where b.referral_partner_id = p.id),
        'to_approve_cents', (select coalesce(sum(amount_cents), 0) from app.referral_earning e where e.partner_id = p.id and e.status = 'pending_approval'),
        'owed_cents', (select coalesce(sum(amount_cents), 0) from app.referral_earning e where e.partner_id = p.id and e.status = 'approved'),
        'paid_cents', (select coalesce(sum(amount_cents), 0) from app.referral_payout o where o.partner_id = p.id and o.status = 'paid')) x
      from app.referral_partner p order by p.created_at desc limit 500) q), '[]'::jsonb)) $$;

create function app.referral_partner_view(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare r app.referral_partner;
begin
  select * into r from app.referral_partner where id = (p ->> 'id')::uuid;
  if r.id is null then raise exception 'That partner was not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'partner', to_jsonb(r) - 'link_hash' || jsonb_build_object('rate_text', app.referral_rate_text(r.rate_kind, r.flat_cents, r.rate_bp), 'has_link', r.link_hash is not null,
      'decided_by_name', (select name from app.staff where id = r.decided_by)),
    'earnings', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'status', e.status, 'base_cents', e.base_cents, 'amount_cents', e.amount_cents, 'reason', e.reason,
        'earned_at', e.earned_at, 'approved_at', e.approved_at, 'payout_id', e.payout_id, 'taken_back', e.taken_back, 'admin_hold', e.admin_hold, 'created_at', e.created_at,
        'booking_id', b.id, 'number', b.number, 'booking_status', b.status, 'advertiser', coalesce(a.business_name, a.contact_name)) order by e.created_at desc)
      from app.referral_earning e join app.slot_booking b on b.id = e.booking_id join app.advertiser a on a.id = b.advertiser_id where e.partner_id = r.id), '[]'::jsonb),
    'slots_no_fee', coalesce((select jsonb_agg(jsonb_build_object('booking_id', b.id, 'number', b.number, 'status', b.status, 'created_at', b.created_at) order by b.created_at desc)
      from app.slot_booking b where b.referral_partner_id = r.id and not exists (select 1 from app.referral_earning e where e.booking_id = b.id and e.partner_id = r.id)), '[]'::jsonb),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'status', o.status, 'amount_cents', o.amount_cents, 'method', o.method, 'reference', o.reference, 'paid_on', o.paid_on,
        'created_at', o.created_at, 'note', o.note, 'fees', (select count(*) from app.referral_earning e where e.payout_id = o.id)) order by o.created_at desc)
      from app.referral_payout o where o.partner_id = r.id), '[]'::jsonb));
end $$;

-- The partner's own page (by the token in their link): referrals by the advertiser's first word and month, never more.
create function app.referral_portal(p_token text) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare r app.referral_partner;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into r from app.referral_partner where link_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and status in ('active', 'paused');
  if r.id is null then return null; end if;
  return jsonb_build_object('business_name', r.business_name, 'status', r.status, 'code', r.code, 'rate_text', app.referral_rate_text(r.rate_kind, r.flat_cents, r.rate_bp),
    'waiting_cents', (select coalesce(sum(amount_cents), 0) from app.referral_earning where partner_id = r.id and status in ('pending_approval')),
    'approved_cents', (select coalesce(sum(amount_cents), 0) from app.referral_earning where partner_id = r.id and status = 'approved'),
    'paid_cents', (select coalesce(sum(amount_cents), 0) from app.referral_payout where partner_id = r.id and status = 'paid'),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('who', split_part(btrim(coalesce(a.business_name, a.contact_name, 'Advertiser')), ' ', 1), 'month', to_char(b.created_at at time zone 'America/Toronto', 'FMMonth YYYY'),
        'status', coalesce(case when e.kind = 'clawback' then 'taken_back' else e.status end, 'requested'), 'amount_cents', e.amount_cents) order by b.created_at desc, e.created_at)
      from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id left join app.referral_earning e on e.booking_id = b.id and e.partner_id = r.id
      where b.referral_partner_id = r.id or e.id is not null), '[]'::jsonb),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('paid_on', o.paid_on, 'amount_cents', o.amount_cents, 'method', o.method) order by o.paid_on desc)
      from app.referral_payout o where o.partner_id = r.id and o.status = 'paid'), '[]'::jsonb));
end $$;

-- ------------------------------------------------------------------ writes (each returns the email to send, if any)
create function app.referral_mail(r app.referral_partner, p_code text, p_vars jsonb, p_dedupe text) returns jsonb
language sql stable set search_path = app, pg_temp as $$
  select case when r.email is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('code', p_code, 'to', r.email, 'dedupe', p_dedupe,
    'vars', jsonb_build_object('name', coalesce(r.contact_name, r.business_name), 'business', r.business_name, 'code', r.code, 'rate', app.referral_rate_text(r.rate_kind, r.flat_cents, r.rate_bp)) || coalesce(p_vars, '{}'::jsonb))) end $$;

-- Sign-up from /partners (the web server checked the bot test, the rate limit and the address first).
create function app.referral_partner_signup(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v app.referral_partner; v_email text := lower(nullif(btrim(p ->> 'email'), ''));
begin
  if coalesce(p ->> 'kind', '') not in ('print_shop', 'agency', 'association', 'business', 'other') then raise exception 'Pick what kind of business you are.' using errcode = 'P0001'; end if;
  if coalesce(length(btrim(p ->> 'business_name')), 0) < 2 then raise exception 'Add your business name.' using errcode = 'P0001'; end if;
  if v_email is null then raise exception 'Add your email.' using errcode = 'P0001'; end if;
  -- one pending sign-up per address: a repeat changes nothing and answers the same
  if exists (select 1 from app.referral_partner where lower(email) = v_email and status in ('pending', 'active', 'paused')) then return jsonb_build_object('ok', true, 'repeat', true); end if;
  insert into app.referral_partner (kind, status, business_name, contact_name, email, phone, city, signup_note, source, code, flat_cents, rate_bp, payout_email)
  values (p ->> 'kind', 'pending', left(btrim(p ->> 'business_name'), 120), nullif(left(btrim(p ->> 'contact_name'), 120), ''), v_email, nullif(left(btrim(p ->> 'phone'), 40), ''),
          nullif(left(btrim(p ->> 'city'), 80), ''), nullif(left(btrim(p ->> 'note'), 1000), ''), 'signup', app.referral_code_new(),
          app.setting_int('referral_flat_cents', 2500), app.setting_int('referral_percent_bp', 1000), v_email)
  returning * into v;
  perform app.todo_open('referral_signup', v.id, 'Check the referral partner sign-up from ' || v.business_name, 'sales', '/staff/referral-partners/' || v.id, null, 2);
  perform app.alert_raise('referral_signup', 'Referral partner sign-up: ' || v.business_name, v.city, '/staff/referral-partners/' || v.id);
  insert into app.activity (kind, summary, url) values ('referral', 'Referral partner sign-up from ' || v.business_name, '/staff/referral-partners/' || v.id);
  perform app.live_bump(array['leads', 'activity']);
  return jsonb_build_object('ok', true, 'repeat', false, 'id', v.id);
end $$;

create function app.referral_partner_save(p jsonb, p_staff uuid, p_role text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v app.referral_partner; v_admin boolean := p_role = 'admin' or exists (select 1 from app.staff where id = p_staff and owner);
  v_rate boolean := p ? 'rate_kind' or p ? 'flat' or p ? 'percent';
  v_flat bigint; v_bp integer;
begin
  if p_role not in ('admin', 'sales') and not v_admin then raise exception 'This is for Sales and administrators.' using errcode = '42501'; end if;
  if v_rate and not v_admin then raise exception 'Only an administrator sets a partner''s rate.' using errcode = '42501'; end if;
  if p ? 'flat' and nullif(p ->> 'flat', '') is not null then
    if (p ->> 'flat') !~ '^[0-9]{1,4}(\.[0-9]{1,2})?$' then raise exception 'Write the flat fee in dollars, for example 25 or 25.50.' using errcode = 'P0001'; end if;
    v_flat := round((p ->> 'flat')::numeric * 100);
  end if;
  if p ? 'percent' and nullif(p ->> 'percent', '') is not null then
    if (p ->> 'percent') !~ '^[0-9]{1,2}(\.[0-9]{1,2})?$' or (p ->> 'percent')::numeric > 50 then raise exception 'Write the share as a percent from 0 to 50.' using errcode = 'P0001'; end if;
    v_bp := round((p ->> 'percent')::numeric * 100);
  end if;
  if nullif(p ->> 'id', '') is null then
    if coalesce(length(btrim(p ->> 'business_name')), 0) < 2 then raise exception 'Add the business name.' using errcode = 'P0001'; end if;
    insert into app.referral_partner (kind, status, business_name, contact_name, email, phone, city, payout_method, payout_email, rate_kind, flat_cents, rate_bp, code, source, staff_note, created_by, decided_at, decided_by)
    values (coalesce(nullif(p ->> 'kind', ''), 'business'), case when v_admin then 'active' else 'pending' end, left(btrim(p ->> 'business_name'), 120),
      nullif(left(btrim(p ->> 'contact_name'), 120), ''), lower(nullif(btrim(p ->> 'email'), '')), nullif(left(btrim(p ->> 'phone'), 40), ''), nullif(left(btrim(p ->> 'city'), 80), ''),
      coalesce(nullif(p ->> 'payout_method', ''), 'etransfer'), lower(coalesce(nullif(btrim(p ->> 'payout_email'), ''), nullif(btrim(p ->> 'email'), ''))),
      coalesce(nullif(p ->> 'rate_kind', ''), 'flat'), coalesce(v_flat, app.setting_int('referral_flat_cents', 2500)), coalesce(v_bp, app.setting_int('referral_percent_bp', 1000)),
      app.referral_code_new(), 'staff', nullif(left(btrim(p ->> 'staff_note'), 2000), ''), p_staff, case when v_admin then now() end, case when v_admin then p_staff end)
    returning * into v;
    if v.status = 'pending' then perform app.todo_open('referral_signup', v.id, 'Approve the referral partner ' || v.business_name, 'admin', '/staff/referral-partners/' || v.id, null, 2); end if;
    perform app.live_bump(array['leads']);
    return jsonb_build_object('ok', true, 'id', v.id, 'mail', case when v.status = 'active' then app.referral_mail(v, 'partner_approved', jsonb_build_object('token', app.referral_link_new(v.id)), 'refok:' || v.id) else '[]'::jsonb end);
  end if;
  -- where the money goes changes only by an Admin
  if not v_admin and exists (select 1 from app.referral_partner x where x.id = (p ->> 'id')::uuid
      and ((nullif(p ->> 'payout_method', '') is not null and p ->> 'payout_method' <> x.payout_method)
        or (p ? 'payout_email' and lower(nullif(btrim(p ->> 'payout_email'), '')) is distinct from x.payout_email))) then
    raise exception 'Only an administrator changes where a partner is paid.' using errcode = '42501';
  end if;
  update app.referral_partner set
    kind = coalesce(nullif(p ->> 'kind', ''), kind), business_name = coalesce(nullif(left(btrim(p ->> 'business_name'), 120), ''), business_name),
    contact_name = case when p ? 'contact_name' then nullif(left(btrim(p ->> 'contact_name'), 120), '') else contact_name end,
    email = case when p ? 'email' then lower(nullif(btrim(p ->> 'email'), '')) else email end,
    phone = case when p ? 'phone' then nullif(left(btrim(p ->> 'phone'), 40), '') else phone end,
    city = case when p ? 'city' then nullif(left(btrim(p ->> 'city'), 80), '') else city end,
    payout_method = coalesce(nullif(p ->> 'payout_method', ''), payout_method),
    payout_email = case when p ? 'payout_email' then lower(nullif(btrim(p ->> 'payout_email'), '')) else payout_email end,
    rate_kind = coalesce(nullif(p ->> 'rate_kind', ''), rate_kind), flat_cents = coalesce(v_flat, flat_cents), rate_bp = coalesce(v_bp, rate_bp),
    staff_note = case when p ? 'staff_note' then nullif(left(btrim(p ->> 'staff_note'), 2000), '') else staff_note end, updated_at = now()
  where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That partner was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'id', p ->> 'id');
end $$;

-- Approve, decline, pause, resume or end a partner (Admin). Approving sends the welcome email with the private link.
create function app.referral_partner_decide(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v app.referral_partner; v_to text := case p ->> 'to' when 'approve' then 'active' when 'resume' then 'active' when 'decline' then 'declined' when 'pause' then 'paused' when 'end' then 'ended' end;
  v_from text[] := case p ->> 'to' when 'approve' then array['pending'] when 'decline' then array['pending'] when 'resume' then array['paused'] when 'pause' then array['active'] when 'end' then array['active', 'paused'] end;
  v_mail jsonb := '[]';
begin
  if v_to is null then raise exception 'That choice is not available.' using errcode = 'P0001'; end if;
  update app.referral_partner set status = v_to, decided_at = now(), decided_by = p_staff, updated_at = now() where id = (p ->> 'id')::uuid and status = any (v_from) returning * into v;
  if v.id is null then raise exception 'The partner is not in a state that allows this. Refresh the page.' using errcode = 'P0001'; end if;
  perform app.todo_close('referral_signup', v.id);
  if p ->> 'to' = 'approve' then
    if v.email is null then raise exception 'Add the partner''s email first, so they get their link.' using errcode = 'P0001'; end if;
    v_mail := app.referral_mail(v, 'partner_approved', jsonb_build_object('token', app.referral_link_new(v.id)), 'refok:' || v.id);
  elsif p ->> 'to' = 'decline' and v.email is not null then
    v_mail := app.referral_mail(v, 'partner_declined', jsonb_build_object('reason', nullif(left(btrim(p ->> 'reason'), 500), '')), 'refno:' || v.id);
  end if;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'mail', v_mail);
end $$;

create function app.referral_partner_link(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v app.referral_partner;
begin
  select * into v from app.referral_partner where id = (p ->> 'id')::uuid and status in ('active', 'paused');
  if v.id is null then raise exception 'Only an active or paused partner has a private page.' using errcode = 'P0001'; end if;
  if v.email is null then raise exception 'Add the partner''s email first.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'mail', app.referral_mail(v, 'partner_link', jsonb_build_object('token', app.referral_link_new(v.id)), 'reflink:' || v.id || ':' || extract(epoch from now())::bigint));
end $$;

-- Credit a slot to a partner by code, or take the credit off (empty code). Never on a cancelled slot.
create function app.referral_booking_credit(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v uuid;
begin
  select * into b from app.slot_booking where number = upper(btrim(coalesce(p ->> 'number', ''))) or id::text = coalesce(p ->> 'id', '') for update;
  if b.id is null then raise exception 'No request has that number.' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'A cancelled slot cannot be credited.' using errcode = 'P0001'; end if;
  if nullif(btrim(p ->> 'code'), '') is not null then
    v := app.referral_partner_by_code(p ->> 'code');
    if v is null then raise exception 'No active partner has that code.' using errcode = 'P0001'; end if;
  end if;
  if exists (select 1 from app.referral_earning e where e.booking_id = b.id and e.kind = 'earning' and e.status = 'paid' and not e.taken_back) and v is distinct from b.referral_partner_id then
    raise exception 'The fee on this slot is already paid. Reverse it first.' using errcode = 'P0001';
  end if;
  update app.slot_booking set referral_partner_id = v where id = b.id;
  perform app.note_add('slot_booking', b.id, case when v is null then 'Referral credit taken off' else 'Credited to referral partner ' || (select business_name from app.referral_partner where id = v) end, app.me());
  perform app.live_bump(array['bookings', 'leads']);
  return jsonb_build_object('ok', true);
end $$;

create function app.referral_earning_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.referral_earning;
begin
  select * into c from app.referral_earning where id = (p ->> 'id')::uuid for update;
  if c.id is null then raise exception 'That fee was not found.' using errcode = 'P0001'; end if;
  if p ->> 'what' = 'approve' then
    if c.status <> 'pending_approval' then raise exception 'Only a fee waiting for approval can be approved.' using errcode = 'P0001'; end if;
    update app.referral_earning set status = 'approved', approved_at = now(), approved_by = p_staff, updated_at = now() where id = c.id;
  elsif p ->> 'what' = 'reverse' then
    if coalesce(length(btrim(p ->> 'reason')), 0) < 3 then raise exception 'Say why the fee is not due.' using errcode = 'P0001'; end if;
    if c.kind <> 'earning' then raise exception 'A take-back cannot be reversed.' using errcode = 'P0001'; end if;
    perform app.referral_close(c.id, left(btrim(p ->> 'reason'), 300), p_staff);
    update app.referral_earning set admin_hold = true where id = c.id;
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;

-- Prepare a payout of every approved fee (net of take-backs) not yet in one: an Admin To-do to send the money by hand.
create function app.referral_payout_prepare(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.referral_partner; v_sum bigint; v uuid; v_ids uuid[];
begin
  select * into r from app.referral_partner where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'That partner was not found.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.referral_payout where partner_id = r.id and status = 'prepared') then raise exception 'A payout is already prepared. Record it as paid or cancel it first.' using errcode = 'P0001'; end if;
  -- the fees are locked and listed once; the payout holds exactly those, so one approved meanwhile waits for the next payout
  select coalesce(array_agg(id), '{}'), coalesce(sum(amount_cents), 0) into v_ids, v_sum
    from (select id, amount_cents from app.referral_earning where partner_id = r.id and status = 'approved' and payout_id is null for update) q;
  if v_sum <= 0 then raise exception 'There is nothing approved to pay.' using errcode = 'P0001'; end if;
  insert into app.referral_payout (partner_id, amount_cents, method, prepared_by, note) values (r.id, v_sum, null, p_staff, nullif(left(btrim(p ->> 'note'), 1000), '')) returning id into v;
  update app.referral_earning set payout_id = v, updated_at = now() where id = any(v_ids);
  perform app.todo_open('referral_payout', v, 'Send ' || to_char(v_sum / 100.0, 'FM$999,990.00') || ' to referral partner ' || r.business_name || ' by ' ||
    case r.payout_method when 'etransfer' then 'e-Transfer to ' || coalesce(r.payout_email, r.email, 'the email on file') when 'cheque' then 'cheque' when 'bank' then 'bank transfer' else 'the agreed way' end, 'admin', '/staff/referral-partners/' || r.id, current_date + 7, 1);
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'id', v);
end $$;

-- An Admin records the money sent by hand: the fees are paid and the partner gets an email.
create function app.referral_payout_paid(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.referral_payout; r app.referral_partner; v_on date;
begin
  if coalesce(p ->> 'method', '') not in ('etransfer', 'cheque', 'bank', 'other') then raise exception 'Pick how the money was sent.' using errcode = 'P0001'; end if;
  if p ->> 'method' = 'other' and coalesce(length(btrim(p ->> 'reference')), 0) < 3 then raise exception 'Say how it was paid in the reference.' using errcode = 'P0001'; end if;
  begin v_on := coalesce(nullif(p ->> 'paid_on', '')::date, (now() at time zone 'America/Toronto')::date);
  exception when others then raise exception 'Enter the date as YYYY-MM-DD.' using errcode = 'P0001'; end;
  if v_on > (now() at time zone 'America/Toronto')::date then raise exception 'The date paid cannot be in the future.' using errcode = 'P0001'; end if;
  update app.referral_payout set status = 'paid', method = p ->> 'method', reference = nullif(left(btrim(p ->> 'reference'), 120), ''), paid_on = v_on, paid_by = p_staff, paid_at = now()
   where id = (p ->> 'id')::uuid and status = 'prepared' returning * into o;
  if o.id is null then raise exception 'Only a prepared payout can be recorded as paid.' using errcode = 'P0001'; end if;
  if o.amount_cents <> (select coalesce(sum(amount_cents), 0) from app.referral_earning where payout_id = o.id) then raise exception 'The fees in this payout changed. Cancel it and prepare it again.' using errcode = 'P0001'; end if;
  update app.referral_earning set status = 'paid', paid_at = now(), updated_at = now() where payout_id = o.id;
  perform app.todo_close('referral_payout', o.id);
  select * into r from app.referral_partner where id = o.partner_id;
  insert into app.activity (kind, summary, url) values ('payout', 'Referral payout recorded for ' || r.business_name, '/staff/referral-partners/' || r.id);
  perform app.live_bump(array['money', 'activity']);
  return jsonb_build_object('ok', true, 'mail', app.referral_mail(r, 'partner_payout_sent', jsonb_build_object('amount_cents', o.amount_cents, 'paid_on', o.paid_on, 'method', o.method), 'refpay:' || o.id));
end $$;

create function app.referral_payout_cancel(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.referral_payout where id = (p ->> 'id')::uuid and status = 'prepared') then raise exception 'Only a prepared payout can be cancelled.' using errcode = 'P0001'; end if;
  perform app.referral_payout_cancel_((p ->> 'id')::uuid, coalesce(nullif(left(btrim(p ->> 'note'), 300), ''), 'Cancelled by staff'));
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function app.referral_code_new(), app.referral_link_new(uuid), app.referral_partner_by_code(text), app.referral_attach(uuid, text), app.referral_amount(text, bigint, integer, bigint),
  app.referral_base(uuid), app.referral_close(uuid, text, uuid), app.referral_sync(uuid), app.referral_sync_trigger(), app.referral_payout_cancel_(uuid, text), app.referral_rate_text(text, bigint, integer),
  app.referral_partners_list(), app.referral_partner_view(jsonb), app.referral_portal(text), app.referral_mail(app.referral_partner, text, jsonb, text), app.referral_partner_signup(jsonb),
  app.referral_partner_save(jsonb, uuid, text), app.referral_partner_decide(jsonb, uuid), app.referral_partner_link(jsonb), app.referral_booking_credit(jsonb),
  app.referral_earning_act(jsonb, uuid), app.referral_payout_prepare(jsonb, uuid), app.referral_payout_paid(jsonb, uuid), app.referral_payout_cancel(jsonb) from public, anon, authenticated;
grant execute on function app.referral_portal(text), app.referral_partner_signup(jsonb) to service_role;

-- ------------------------------------------------------------------ wiring
-- the slot request form's code (typed, or from the partner link's cookie)
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure,
  $o$perform app.request_extras(v_booking, p);$o$,
  $n$perform app.request_extras(v_booking, p);
    perform app.referral_attach(v_booking, p ->> 'referral');$n$);

-- the slot request page shows the partner the slot is credited to, and its fee
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure,
  $o$select jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status,$o$,
  $n$select jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status,
    'referral', (select jsonb_build_object('id', rp.id, 'business_name', rp.business_name, 'code', rp.code,
      'fee', (select jsonb_build_object('status', e.status, 'amount_cents', e.amount_cents) from app.referral_earning e where e.booking_id = b.id and e.partner_id = rp.id and e.kind = 'earning'))
      from app.referral_partner rp where rp.id = b.referral_partner_id),$n$);

-- the door: Admin, Sales and Finance read; Sales adds partners and credits slots; Admin decides and records payouts;
-- Admin and Finance approve fees and prepare payouts
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$'ledger_entry', 'ledger_period')$o$,
  $n$'ledger_entry', 'ledger_period', 'referral_earning_act', 'referral_payout_prepare', 'referral_payout_cancel')$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$when 'staff_read:todos' then return app.staff_todos();$o$,
  $n$when 'staff_read:todos' then return app.staff_todos();
    when 'staff_read:referral_partners', 'staff_read:referral_partner' then
      if v_role not in ('admin', 'sales', 'finance') and not v_owner then raise exception 'This is for Sales, Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'referral_partners' then app.referral_partners_list() else app.referral_partner_view(p) end;
    when 'staff_do:referral_partner_save' then return app.referral_partner_save(p, p_staff, case when v_owner then 'admin' else v_role end);
    when 'staff_do:referral_booking_credit' then
      if v_role not in ('admin', 'sales') and not v_owner then raise exception 'This is for Sales and administrators.' using errcode = '42501'; end if;
      return app.referral_booking_credit(p);
    when 'admin_do:referral_partner_decide' then return app.referral_partner_decide(p, p_staff);
    when 'admin_do:referral_partner_link' then return app.referral_partner_link(p);
    when 'staff_do:referral_earning_act' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      if p ->> 'what' = 'reverse' and v_role <> 'admin' and not v_owner then raise exception 'Only an administrator reverses a fee.' using errcode = '42501'; end if;
      return app.referral_earning_act(p, p_staff);
    when 'staff_do:referral_payout_prepare', 'staff_do:referral_payout_cancel' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'referral_payout_prepare' then app.referral_payout_prepare(p, p_staff) else app.referral_payout_cancel(p) end;
    when 'admin_do:referral_payout_paid' then return app.referral_payout_paid(p, p_staff);$n$);

update app.schema_marker set version = 55, applied_at = now();
