-- from CarmaCars 3053 (tips). Tips after a delivered run (owner, Nov 15).
-- The advertiser may leave a tip from the request page or the delivered email: 10, 15 or 20 percent of the slot price before
-- HST, or an amount they type; by card, or by e-Transfer when cards are off. What differs here: a tip follows its payments (a
-- reference of its own, AR-10001-TIP1, so it never touches the balance of the slot); the distributor's half is shared between
-- the distributors of the run by the doors they delivered, and joins their next payout and statement; AdRunners never keeps
-- any of it. With no salesperson on the booking the distributors get all of it.
-- The rules that make it add up: the shares of a tip are a list that is only ever added to. app.tip_sync works out who is due
-- what from what is held now (paid less refunded) and adds the difference, so a refund, a second drop or a voided one all end
-- in the same place, to the cent, even after a share was paid.
-- The books: a tip is not income and carries no HST (a voluntary gratuity). It comes in against 2050 Tips to pass on; a share
-- moves from there to the person (2000 for a distributor, 2050 by name for staff); paying it empties the account.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('tips_on',            'true',              'Advertisers can leave a tip after their run is delivered',                                   'payments', false),
  ('tip_percents_bp',    '[1000, 1500, 2000]', 'Tip choices, in hundredths of a percent of the slot price before HST (1000 is 10 percent)', 'payments', false),
  ('tip_sales_share_bp', '5000',              'Share of a tip for the salesperson, in hundredths of a percent; the distributors get the rest', 'payments', false),
  ('tip_min_cents',      '200',               'Smallest tip, in cents',                                                                     'payments', false),
  ('tip_max_cents',      '100000',            'Largest tip, in cents',                                                                      'payments', false)
on conflict (key) do nothing;
insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('tip_received', 'An advertiser left a tip', 'bookings', array['admin', 'sales', 'finance'], 'normal', 'bookings', false, null)
on conflict (rule) do nothing;
insert into app.ledger_account (code, name, type, cra_line, note) values
  ('2050', 'Tips to pass on', 'liability', null, 'Tips received and not yet passed on, with each staff member''s share by name. Never income, no HST')
on conflict (code) do nothing;

create table app.tip (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  booking_id     uuid not null references app.slot_booking (id),
  reference      text not null unique,
  status         text not null default 'pending' check (status in ('pending', 'paid')),
  amount_cents   bigint not null check (amount_cents > 0),
  refunded_cents bigint not null default 0 check (refunded_cents >= 0 and refunded_cents <= amount_cents),
  percent_bp     integer check (percent_bp between 1 and 10000),
  sales_staff_id uuid references app.staff (id) on delete set null,
  sales_share_bp integer not null check (sales_share_bp between 0 and 10000),
  no_distributor boolean not null default false,
  paid_at        timestamptz,
  check ((status = 'paid') = (paid_at is not null))
);
create index tip_booking on app.tip (booking_id, created_at desc);
create index tip_sales_staff on app.tip (sales_staff_id);
create unique index tip_one_pending on app.tip (booking_id) where status = 'pending';
comment on table app.tip is 'A tip on a delivered slot (0098). Its amount and refunds follow the payments with its reference; never part of the price of the slot';

create table app.tip_payout (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  staff_id     uuid not null references app.staff (id),
  amount_cents bigint not null check (amount_cents > 0),
  method       text not null check (method in ('payroll', 'etransfer', 'cheque', 'bank', 'cash', 'other')),
  reference    text check (length(reference) <= 120),
  paid_on      date not null,
  paid_by      uuid references app.staff (id) on delete set null
);
create index tip_payout_staff on app.tip_payout (staff_id, created_at desc);
create index tip_payout_paid_by on app.tip_payout (paid_by);
comment on table app.tip_payout is 'Tips an Admin sent to a staff member by hand and recorded (0098). Never sent by the platform';

create table app.tip_share (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  tip_id         uuid not null references app.tip (id),
  staff_id       uuid references app.staff (id),
  distributor_id uuid references app.distributor (id),
  amount_cents   bigint not null check (amount_cents <> 0),
  status         text not null default 'owed' check (status in ('owed', 'paid')),
  payout_id      uuid references app.distributor_payout (id),
  tip_payout_id  uuid references app.tip_payout (id),
  check ((staff_id is null) <> (distributor_id is null)),
  check (payout_id is null or distributor_id is not null),
  check (tip_payout_id is null or staff_id is not null)
);
create index tip_share_tip on app.tip_share (tip_id);
create index tip_share_staff on app.tip_share (staff_id, status);
create index tip_share_distributor on app.tip_share (distributor_id, status);
create index tip_share_payout on app.tip_share (payout_id);
create index tip_share_tip_payout on app.tip_share (tip_payout_id);
comment on table app.tip_share is 'Who a tip goes to (0098): only ever added to. A negative amount takes back a refund or a change in who delivered';
do $$
declare t text;
begin
  foreach t in array array['tip', 'tip_payout', 'tip_share'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ who is due what
create function app.tip_sync(p_tip uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare t app.tip; b app.slot_booking; v_paid bigint; v_back bigint; v_first boolean; v_net bigint; v_dist bigint; v_doors bigint; v_ready boolean; r record;
begin
  select * into t from app.tip where id = p_tip for update;
  if t.id is null then return; end if;
  -- a payment lost to the bank in a dispute is money that is gone, as a refund is
  select coalesce(sum(captured_cents), 0), coalesce(sum(case when exists (select 1 from app.payment_dispute x where x.payment_id = app.payment.id and x.status = 'lost') then captured_cents else refunded_cents end), 0) into v_paid, v_back from app.payment where reference = t.reference and kind in ('charge', 'manual') and status = 'succeeded';
  if v_paid = 0 then return; end if;
  select * into b from app.slot_booking where id = t.booking_id;
  v_first := t.status = 'pending';
  update app.tip set status = 'paid', paid_at = coalesce(paid_at, now()), amount_cents = v_paid, refunded_cents = v_back,
    sales_staff_id = case when v_first then b.assignee_staff_id else sales_staff_id end where id = t.id returning * into t;
  v_net := v_paid - v_back;
  v_dist := case when t.no_distributor and t.sales_staff_id is not null then 0 when t.sales_staff_id is null then v_net else v_net * (10000 - t.sales_share_bp) / 10000 end;  -- an odd cent goes to the salesperson
  select coalesce(sum(doors) filter (where status in ('confirmed', 'paid')), 0), count(*) filter (where status = 'recorded') = 0 or exists (select 1 from app.tip_share where tip_id = t.id and distributor_id is not null)
    into v_doors, v_ready from app.distributor_drop where run_id = b.run_id;
  for r in
    with target as (
      select t.sales_staff_id staff_id, null::uuid distributor_id, v_net - v_dist cents where t.sales_staff_id is not null
      union all
      -- by doors delivered, the cents left over to the largest fractions, so the parts always add up
      select null, d.distributor_id, d.base + case when row_number() over (order by d.rest desc, d.distributor_id) <= v_dist - sum(d.base) over () then 1 else 0 end
      from (select x.distributor_id, floor(v_dist * sum(x.doors)::numeric / v_doors)::bigint base, mod(v_dist * sum(x.doors)::numeric, v_doors) rest
            from app.distributor_drop x where x.run_id = b.run_id and x.status in ('confirmed', 'paid') group by x.distributor_id) d where v_doors > 0 and v_ready)
    select g.staff_id, g.distributor_id, sum(g.cents)::bigint cents
      from (select * from target union all select x.staff_id, x.distributor_id, -x.amount_cents from app.tip_share x where x.tip_id = t.id) g group by 1, 2
  loop
    if r.cents <> 0 then
      insert into app.tip_share (tip_id, staff_id, distributor_id, amount_cents) values (t.id, r.staff_id, r.distributor_id, r.cents);
      if r.staff_id is not null and r.cents > 0 then
        perform app.todo_open('tip_staff', r.staff_id, 'Pay ' || (select name from app.staff where id = r.staff_id) || ' the tips they are owed', 'admin', '/staff/tips', null, 2);
      end if;
    end if;
  end loop;
  -- the distributors' part waits until Operations has recorded and confirmed who delivered
  if v_dist > 0 and (v_doors = 0 or not v_ready) then
    perform app.todo_open('tip_waits', t.id, 'Say who delivered the run of ' || b.number || ': a tip waits for them', 'ops', '/staff/distributors', (now() at time zone 'America/Toronto')::date + 2, 1);
  else perform app.todo_close('tip_waits', t.id);
  end if;
  if v_first then
    perform app.notify('advertiser_tip_received', b.id, jsonb_build_object('paid_cents', v_paid), false, 'advertiser', 'tip:' || t.id);
    perform app.alert_raise('tip_received', 'Tip of ' || app.money_text(v_paid) || ' on ' || b.number, null, '/staff/bookings/' || b.id);
    insert into app.activity (kind, summary, url) values ('payment', 'Tip received on ' || b.number, '/staff/bookings/' || b.id);
  end if;
  perform app.live_bump(array['money', 'bookings', 'activity']);
end $$;

-- a tip follows its payments
create function app.tip_payment() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare t app.tip;
begin
  select * into t from app.tip where reference = new.reference;
  if t.id is null then return null; end if;
  if tg_op = 'UPDATE' and new.refunded_cents > old.refunded_cents then
    perform app.notify('advertiser_refund_issued', t.booking_id, jsonb_build_object('refund_cents', new.refunded_cents - old.refunded_cents, 'card_last4', new.card_last4, 'tip', true), false, 'advertiser', 'refund:' || new.id || ':' || new.refunded_cents);
  end if;
  perform app.tip_sync(t.id);
  return null;
end $$;
create trigger payment_tip after insert or update of status, captured_cents, refunded_cents, disputed on app.payment for each row when (new.kind in ('charge', 'manual') and new.reference like '%-TIP%') execute function app.tip_payment();

-- and the drops of its run
create function app.tip_drop() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.tip_sync(t.id) from app.tip t join app.slot_booking b on b.id = t.booking_id where t.status = 'paid' and b.run_id in (new.run_id, case when tg_op = 'UPDATE' then old.run_id end);
  return null;
end $$;
create trigger distributor_drop_tip after insert or update of status, run_id on app.distributor_drop for each row execute function app.tip_drop();

-- ------------------------------------------------------------------ the advertiser
-- What the request page and the app show: null when a tip cannot be left (off, not delivered yet, nobody to give it to).
create function app.tip_options(p_booking uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('min_cents', app.setting_int('tip_min_cents', 200), 'max_cents', app.setting_int('tip_max_cents', 100000),
    'to_sales', b.assignee_staff_id is not null, 'to_distributor', exists (select 1 from app.distributor_drop d where d.run_id = b.run_id and d.status <> 'void'),
    'options', (select coalesce(jsonb_agg(jsonb_build_object('percent_bp', bp, 'cents', cents) order by o), '[]'::jsonb) from (
        select (x #>> '{}')::integer bp, round(b.quote_cents * (x #>> '{}')::integer / 10000.0)::bigint cents, o from jsonb_array_elements((select value from app.setting where key = 'tip_percents_bp')) with ordinality q(x, o)) z
      where cents between app.setting_int('tip_min_cents', 200) and app.setting_int('tip_max_cents', 100000)),
    'left_cents', (select coalesce(sum(t.amount_cents - t.refunded_cents), 0) from app.tip t where t.booking_id = b.id and t.status = 'paid'))
  from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id
  where b.id = p_booking and b.status = 'delivered' and b.paid_at is not null and not ad.blocked and app.setting_bool('tips_on', true)
    and (b.assignee_staff_id is not null or exists (select 1 from app.distributor_drop d where d.run_id = b.run_id and d.status <> 'void')) $$;

create function app.my_tip(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.tip_options(b.id) from app.slot_booking b where b.public_token = p_token and length(p_token) = 64 $$;

create function app.tip_open(p_booking app.slot_booking, p_cents bigint, p_bp integer) returns app.tip language plpgsql security definer set search_path = app, pg_temp as $$
declare t app.tip;
begin
  select * into t from app.tip where booking_id = p_booking.id and status = 'pending' for update;
  if t.id is null then
    insert into app.tip (booking_id, reference, amount_cents, percent_bp, sales_share_bp)
    values (p_booking.id, p_booking.number || '-TIP' || (select count(*) + 1 from app.tip where booking_id = p_booking.id), p_cents, p_bp, least(greatest(app.setting_int('tip_sales_share_bp', 5000), 0), 10000)) returning * into t;
  else
    update app.tip set amount_cents = p_cents, percent_bp = p_bp, sales_share_bp = least(greatest(app.setting_int('tip_sales_share_bp', 5000), 0), 10000) where id = t.id returning * into t;
  end if;
  return t;
end $$;

-- p: token (the request link), amount_cents, percent_bp, token_sha256 (of the new pay link). One open tip link at a time.
create function app.tip_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; ad app.advertiser; o jsonb; t app.tip; v_id uuid; v_cents bigint;
begin
  select * into b from app.slot_booking where public_token = p ->> 'token' and length(p ->> 'token') = 64 for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  o := app.tip_options(b.id);
  if o is null then raise exception 'A tip can be left once your run is delivered.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'amount_cents', '') !~ '^[0-9]{1,9}$' then raise exception 'Enter the tip in dollars.' using errcode = 'P0001'; end if;
  v_cents := (p ->> 'amount_cents')::bigint;
  if v_cents < (o ->> 'min_cents')::bigint then raise exception 'The smallest tip is %.', app.money_text((o ->> 'min_cents')::bigint) using errcode = 'P0001'; end if;
  if v_cents > (o ->> 'max_cents')::bigint then raise exception 'The largest tip is %. Check the amount.', app.money_text((o ->> 'max_cents')::bigint) using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  select * into ad from app.advertiser where id = b.advertiser_id;
  t := app.tip_open(b, v_cents, case when coalesce(p ->> 'percent_bp', '') ~ '^[0-9]{1,5}$' and exists (select 1 from jsonb_array_elements(o -> 'options') x where x ->> 'percent_bp' = p ->> 'percent_bp' and (x ->> 'cents')::bigint = v_cents) then (p ->> 'percent_bp')::integer end);
  update app.payment_request set status = 'canceled' where reference = t.reference and status = 'open';
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at)
    values (p ->> 'token_sha256', t.reference, ad.id, 'charge', v_cents, 'Tip on ' || b.number, now() + interval '2 hours') returning id into v_id;
  return jsonb_build_object('payreq_id', v_id, 'reference', t.reference, 'amount_cents', v_cents, 'currency', 'cad',
    'party', jsonb_build_object('id', ad.id, 'email', ad.email, 'name', coalesce(ad.contact_name, ad.business_name, '')),
    'customer_id', (select customer_id from app.payment_customer where party_id = ad.id));
end $$;

-- the pay page of a tip link: the same link table, another view
alter function app.pay_view(text) rename to pay_view_slot;
create function app.pay_view(p_token_sha256 text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(app.pay_view_slot(p_token_sha256), (
    select jsonb_build_object('tip', true, 'number', b.number, 'reference', f.reference, 'token', b.public_token, 'status', b.status, 'area', a.name, 'run_date', r.run_date, 'total_cents', f.amount_cents, 'held', false)
    from app.payment_request f join app.tip t on t.reference = f.reference join app.slot_booking b on b.id = t.booking_id left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id
    where f.token_sha256 = p_token_sha256)) $$;
revoke all on function app.pay_view_slot(text) from public, anon, authenticated, service_role;

-- money on a closed tip link is still the tip it was meant to be: it is recorded as one (no slot to protect)
select pg_temp.patch_fn('app.payreq_settle(uuid, jsonb)'::regprocedure, $o$and r.kind = 'charge' and v_status = 'succeeded' then$o$, $n$and r.kind = 'charge' and v_status = 'succeeded' and exists (select 1 from app.tip where reference = r.reference) then
    r.intent_id := coalesce(r.intent_id, p_intent ->> 'id');
  elsif r.status in ('canceled', 'expired') and r.kind = 'charge' and v_status = 'succeeded' then$n$);

-- the delivered email carries a line about it when a tip can be left
select pg_temp.patch_fn('app.notices_due(integer)'::regprocedure, $o$'number', b.number, 'token', b.public_token,$o$, $n$'number', b.number, 'token', b.public_token, 'can_tip', n.code = 'advertiser_run_done' and app.tip_options(b.id) is not null,$n$);
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$'advertiser_payment_received',$o$, $n$'advertiser_payment_received', 'advertiser_payment_review', 'advertiser_tip_received',$n$);

-- ------------------------------------------------------------------ staff
create function app.tip_shares(p_tip uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'cents', cents) order by name), '[]'::jsonb) from (
    select coalesce(s.name, d.name) as name, sum(x.amount_cents)::bigint cents from app.tip_share x left join app.staff s on s.id = x.staff_id left join app.distributor d on d.id = x.distributor_id
    where x.tip_id = p_tip group by 1, x.staff_id, x.distributor_id having sum(x.amount_cents) <> 0) z $$;
create function app.booking_tips(p_booking uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('can', app.tip_options(p_booking) is not null, 'rows', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'reference', t.reference, 'status', t.status, 'amount_cents', t.amount_cents,
      'refunded_cents', t.refunded_cents, 'paid_at', t.paid_at, 'waits', exists (select 1 from app.todo where kind = 'tip_waits' and subject_id = t.id and done_at is null), 'sales', t.sales_staff_id is not null,
      'payment', (select jsonb_build_object('id', y.id, 'left_cents', y.captured_cents - y.refunded_cents) from app.payment y where y.reference = t.reference and y.kind in ('charge', 'manual') and y.status = 'succeeded' and y.captured_cents > y.refunded_cents order by y.created_at limit 1),
      'shares', case when current_setting('app.staff_role', true) in ('admin', 'finance') then app.tip_shares(t.id) else '[]'::jsonb end) order by t.created_at desc)
    from app.tip t where t.booking_id = p_booking), '[]'::jsonb)) $$;
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $o$'held', app.held_payments(b.number),$o$, $n$'held', app.held_payments(b.number), 'tips', app.booking_tips(b.id),$n$);

-- Finance or an Admin records a tip that came by e-Transfer, cheque or cash (within what their role may record).
create function app.tip_manual(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; t app.tip; v_cents bigint;
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  begin v_cents := round((nullif(btrim(p ->> 'amount'), ''))::numeric * 100); exception when others then v_cents := null; end;
  if v_cents is null or v_cents <= 0 then raise exception 'Enter the amount received, in dollars.' using errcode = 'P0001'; end if;
  if v_cents > app.setting_int('tip_max_cents', 100000) then raise exception 'The largest tip is %.', app.money_text(app.setting_int('tip_max_cents', 100000)) using errcode = 'P0001'; end if;
  if exists (select 1 from app.payment y join app.tip x on x.reference = y.reference where x.booking_id = b.id and y.kind = 'manual' and y.amount_cents = v_cents and y.created_at > now() - interval '10 minutes') then
    raise exception 'The same tip was recorded a moment ago. Check the list before you add another.' using errcode = 'P0001';
  end if;
  if app.tip_options(b.id) is null and not exists (select 1 from app.tip where booking_id = b.id and status = 'pending') then
    raise exception 'A tip goes with a delivered slot that has a salesperson or a distributor.' using errcode = 'P0001';
  end if;
  t := app.tip_open(b, v_cents, null);
  update app.payment_request set status = 'canceled' where reference = t.reference and status = 'open';
  begin
    perform app.manual_payment_record(p_staff, jsonb_build_object('reference', t.reference, 'party_id', b.advertiser_id, 'amount_cents', v_cents, 'method', p ->> 'method', 'note', nullif(btrim(left(p ->> 'note', 500)), '')));
  exception when sqlstate '42501' or sqlstate '22023' then raise exception '%', sqlerrm using errcode = 'P0001';
  end;
  return jsonb_build_object('ok', true);
end $$;

-- Nobody was paid per door on this run: the salesperson gets all of it.
create function app.tip_no_distributor(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare t app.tip;
begin
  select * into t from app.tip where id = (p ->> 'id')::uuid and status = 'paid' for update;
  if t.id is null then raise exception 'That tip was not found.' using errcode = 'P0001'; end if;
  if t.sales_staff_id is null then raise exception 'There is no salesperson on this booking. Record who delivered the run instead.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.distributor_drop d join app.slot_booking b on b.run_id = d.run_id where b.id = t.booking_id and d.status <> 'void') then raise exception 'A distributor delivered on this run, so they share the tip.' using errcode = 'P0001'; end if;
  update app.tip set no_distributor = true where id = t.id;
  perform app.tip_sync(t.id);
  return jsonb_build_object('ok', true);
end $$;

-- What each staff member is owed in tips, and what was paid.
create function app.tips_view() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('tips_on', true), 'sales_share_bp', app.setting_int('tip_sales_share_bp', 5000),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'owed_cents', q.cents, 'tips', q.n) order by s.name) from (
      select staff_id, sum(amount_cents)::bigint cents, count(distinct tip_id) n from app.tip_share where staff_id is not null and status = 'owed' group by staff_id having sum(amount_cents) <> 0) q join app.staff s on s.id = q.staff_id), '[]'::jsonb),
    'distributors_cents', (select coalesce(sum(amount_cents), 0) from app.tip_share where distributor_id is not null and status = 'owed'),
    'waiting_cents', (select coalesce(sum(t.amount_cents - t.refunded_cents - coalesce((select sum(x.amount_cents) from app.tip_share x where x.tip_id = t.id), 0)), 0) from app.tip t where t.status = 'paid'),
    'tips', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'booking_id', b.id, 'number', b.number, 'business_name', ad.business_name, 'paid_at', t.paid_at, 'amount_cents', t.amount_cents, 'refunded_cents', t.refunded_cents,
        'shares', app.tip_shares(t.id)) order by t.paid_at desc)
      from (select * from app.tip where status = 'paid' order by paid_at desc limit 100) t join app.slot_booking b on b.id = t.booking_id join app.advertiser ad on ad.id = b.advertiser_id), '[]'::jsonb),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', s.name, 'amount_cents', o.amount_cents, 'method', o.method, 'reference', o.reference, 'paid_on', o.paid_on) order by o.paid_on desc, o.created_at desc)
      from (select * from app.tip_payout order by created_at desc limit 50) o join app.staff s on s.id = o.staff_id), '[]'::jsonb)) $$;

-- An Admin records that a staff member's tips were sent (with pay, or by e-Transfer). It pays everything owed to them now.
create function app.tip_staff_paid(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who uuid := (p ->> 'id')::uuid; v_ids uuid[]; v_sum bigint; v_on date; v_id uuid;
begin
  if coalesce(p ->> 'method', '') not in ('payroll', 'etransfer', 'cheque', 'bank', 'cash', 'other') then raise exception 'Pick how the money was sent.' using errcode = 'P0001'; end if;
  begin v_on := coalesce(nullif(p ->> 'paid_on', '')::date, (now() at time zone 'America/Toronto')::date); exception when others then raise exception 'Enter the date as YYYY-MM-DD.' using errcode = 'P0001'; end;
  if v_on > (now() at time zone 'America/Toronto')::date then raise exception 'The date paid cannot be in the future.' using errcode = 'P0001'; end if;
  select array_agg(id), coalesce(sum(amount_cents), 0) into v_ids, v_sum from (select id, amount_cents from app.tip_share where staff_id = v_who and status = 'owed' for update) q;
  if v_sum <= 0 then raise exception 'There are no tips to pay to this person.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'amount_cents', '') is not null and (p ->> 'amount_cents')::bigint <> v_sum then raise exception 'The amount owed changed to %. Check it and record it again.', app.money_text(v_sum) using errcode = 'P0001'; end if;
  insert into app.tip_payout (staff_id, amount_cents, method, reference, paid_on, paid_by) values (v_who, v_sum, p ->> 'method', nullif(left(btrim(p ->> 'reference'), 120), ''), v_on, p_staff) returning id into v_id;
  update app.tip_share set status = 'paid', tip_payout_id = v_id where id = any(v_ids);
  perform app.todo_close('tip_staff', v_who);
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- a refund of a tip goes the way of every refund (Finance limit, Admin approval)
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$from app.payment where reference = b.number and kind in ('charge', 'manual')$o$, $n$from app.payment where reference = coalesce((select t.reference from app.tip t where t.booking_id = b.id and t.id = nullif(p ->> 'tip_id', '')::uuid), b.number) and kind in ('charge', 'manual')$n$);

-- ------------------------------------------------------------------ the distributor's payout and statement
select pg_temp.patch_fn('app.distributor_payout_prepare(jsonb, uuid)'::regprocedure, 'v_ids uuid[];', 'v_ids uuid[]; v_tips uuid[];');
-- the shares are locked and listed once, like the drops
select pg_temp.patch_fn('app.distributor_payout_prepare(jsonb, uuid)'::regprocedure, $o$  if v_sum <= 0 then raise exception 'There is no confirmed drop to pay.'$o$, $n$  select coalesce(array_agg(id), '{}'), v_sum + coalesce(sum(amount_cents), 0), least(v_first, min(on_day)), greatest(v_last, max(on_day)) into v_tips, v_sum, v_first, v_last
    from (select id, amount_cents, (created_at at time zone 'America/Toronto')::date on_day from app.tip_share where distributor_id = d.id and status = 'owed' and payout_id is null for update) q;
  if v_sum <= 0 then raise exception 'There is no confirmed drop to pay.'$n$);
select pg_temp.patch_fn('app.distributor_payout_prepare(jsonb, uuid)'::regprocedure, 'update app.distributor_drop set payout_id = v where id = any(v_ids);', 'update app.distributor_drop set payout_id = v where id = any(v_ids);
  update app.tip_share set payout_id = v where id = any(v_tips);');

-- what a prepared payout holds: its drops and its tips
create function app.distributor_payout_holds(p_payout uuid) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select sum(amount_cents) from app.distributor_drop where payout_id = p_payout and status = 'confirmed'), 0) + coalesce((select sum(amount_cents) from app.tip_share where payout_id = p_payout and status = 'owed'), 0) $$;
select pg_temp.patch_fn('app.distributor_payout_paid(jsonb, uuid)'::regprocedure, $o$(select coalesce(sum(amount_cents), 0) from app.distributor_drop where payout_id = o.id and status = 'confirmed')$o$, 'app.distributor_payout_holds(o.id)');
select pg_temp.patch_fn('app.distributor_payout_approve(jsonb, uuid)'::regprocedure, $o$(select coalesce(sum(amount_cents), 0) from app.distributor_drop where payout_id = o.id and status = 'confirmed')$o$, 'app.distributor_payout_holds(o.id)');
select pg_temp.patch_fn('app.distributor_payout_paid(jsonb, uuid)'::regprocedure, $o$update app.distributor_drop set status = 'paid' where payout_id = o.id;$o$, $n$update app.distributor_drop set status = 'paid' where payout_id = o.id;
  update app.tip_share set status = 'paid' where payout_id = o.id;$n$);
select pg_temp.patch_fn('app.distributor_payout_paid(jsonb, uuid)'::regprocedure, $o$'first_drop_on', o.first_drop_on,$o$, $n$'tips_cents', (select coalesce(sum(amount_cents), 0) from app.tip_share where payout_id = o.id), 'first_drop_on', o.first_drop_on,$n$);
select pg_temp.patch_fn('app.distributor_payout_cancel_(uuid, text)'::regprocedure, $o$update app.distributor_drop set payout_id = null where payout_id = p_payout and status = 'confirmed';$o$, $n$update app.distributor_drop set payout_id = null where payout_id = p_payout and status = 'confirmed';
  update app.tip_share set payout_id = null where payout_id = p_payout and status = 'owed';$n$);

create function app.distributor_tips(p_distributor uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('on', (x.created_at at time zone 'America/Toronto')::date, 'area', a.name, 'run_date', r.run_date, 'amount_cents', x.amount_cents, 'status', x.status) order by x.created_at desc), '[]'::jsonb)
  from app.tip_share x join app.tip t on t.id = x.tip_id join app.slot_booking b on b.id = t.booking_id left join app.run r on r.id = b.run_id left join app.area a on a.id = b.area_id where x.distributor_id = p_distributor $$;
create function app.distributor_tips_owed(p_distributor uuid default null) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(amount_cents), 0)::bigint from app.tip_share where distributor_id is not null and (p_distributor is null or distributor_id = p_distributor) and status = 'owed' $$;

-- the statement, the staff page and the list: wrapped, so what they show today stays as it is with the tips added
alter function app.distributor_portal(text) rename to distributor_portal_drops;
create function app.distributor_portal(p_token text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v jsonb := app.distributor_portal_drops(p_token); v_id uuid;
begin
  if v is null then return null; end if;
  v_id := (app.distributor_by_token(p_token)).id;   -- the statement link and the key in a route email both open it (0086)
  if v_id is null then return v || jsonb_build_object('tips', '[]'::jsonb); end if;   -- no id means everyone to distributor_tips_owed
  return v || jsonb_build_object('owed_cents', (v ->> 'owed_cents')::bigint + app.distributor_tips_owed(v_id), 'tips', app.distributor_tips(v_id));
end $$;
select pg_temp.patch_fn('app.distributor_view(jsonb)'::regprocedure, $o$        'drops', (select count(*)$o$, $n$        'tips_cents', (select coalesce(sum(amount_cents), 0) from app.tip_share x where x.payout_id = o.id), 'drops', (select count(*)$n$);
alter function app.distributor_view(jsonb) rename to distributor_view_drops;
create function app.distributor_view(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.distributor_view_drops(p) || jsonb_build_object('tips', app.distributor_tips((p ->> 'id')::uuid), 'tips_owed_cents', app.distributor_tips_owed((p ->> 'id')::uuid)) $$;
alter function app.distributors_list() rename to distributors_list_drops;
create function app.distributors_list() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select v || jsonb_build_object('owed_cents', (v ->> 'owed_cents')::bigint + app.distributor_tips_owed(),
    'rows', coalesce((select jsonb_agg(x || jsonb_build_object('owed_cents', (x ->> 'owed_cents')::bigint + app.distributor_tips_owed((x ->> 'id')::uuid)) order by o) from jsonb_array_elements(v -> 'rows') with ordinality q(x, o)), '[]'::jsonb))
  from (select app.distributors_list_drops() v) s $$;

-- ------------------------------------------------------------------ the books
select pg_temp.patch_fn('app.ledger_parts(text, text)'::regprocedure, $o$  select case when b.id is null$o$, $n$  select case when exists (select 1 from app.tip where reference = p_ref) then jsonb_build_array(jsonb_build_object('a', '2050', 'cents', 1)) when b.id is null$n$);
select pg_temp.patch_fn('app.ledger_extra_due(integer)'::regprocedure, $o$    union all select 'dpay:'$o$, $n$    union all select 'tip_share:' || x.id, 45, x.id::text from app.tip_share x where not exists (select 1 from app.journal j where j.source_key = 'tip_share:' || x.id)
    union all select 'tip_paid:' || o.id, 67, o.id::text from app.tip_payout o where not exists (select 1 from app.journal j where j.source_key = 'tip_paid:' || o.id)
    union all select 'dpay:'$n$);
-- a payout sent through Airwallex is already in the books as payout:<id>; it was posted a second time as dpay:<id>
select pg_temp.patch_fn('app.ledger_extra_due(integer)'::regprocedure, $o$where o.status = 'paid' and not exists (select 1 from app.journal j where j.source_key = 'dpay:' || o.id)$o$,
  $n$where o.status = 'paid' and not exists (select 1 from app.payout y where y.id = o.payout_id and y.status in ('sent', 'reversed')) and not exists (select 1 from app.journal j where j.source_key = 'dpay:' || o.id)$n$);
-- a transfer that failed after it was sent: its entry is taken back, and the next try (awx_gen is higher) has an entry of its own
select pg_temp.patch_fn('app.api_ledger_sweep(jsonb)'::regprocedure, $o$select 'payout:' || o.id, 60, o.id::text from app.payout o where o.status in ('sent', 'reversed') and not exists (select 1 from app.journal j where j.source_key = 'payout:' || o.id)$o$,
  $n$select app.payout_key(o), 60, o.id::text from app.payout o where o.status in ('sent', 'reversed') and not exists (select 1 from app.journal j where j.source_key = app.payout_key(o))$n$);
create function app.payout_key(o app.payout) returns text language sql immutable set search_path = '' as $$ select 'payout:' || o.id || case when o.awx_gen > 0 then ':' || o.awx_gen else '' end $$;
revoke all on function app.payout_key(app.payout) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.ledger_extra_due(integer)'::regprocedure, $o$    union all select 'dpay:'$o$, $n$    union all select 'payout_back:' || substr(j.source_key, 8), 64, j.id::text from app.journal j join app.payout o on o.id::text = split_part(j.source_key, ':', 2)
      where j.source_key like 'payout:%' and j.source_key <> app.payout_key(o) and not exists (select 1 from app.journal k where k.source_key = 'payout_back:' || substr(j.source_key, 8))
    union all select 'dpay:'$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text, integer, text)'::regprocedure, $o$  elsif p_o = 65 then$o$, $n$  elsif p_o = 64 then
    perform app.ledger_post(p_key, 'payout_reversal', (now() at time zone 'America/Toronto')::date, j.ref, 'Transfer failed: ' || j.memo,
      (select jsonb_agg(jsonb_build_object('a', l.account_code, 'party', l.party_id, 'cents', l.credit_cents - l.debit_cents)) from app.journal_line l where l.journal_id = j.id)) from app.journal j where j.id = p_i::bigint;
  elsif p_o = 65 then$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text, integer, text)'::regprocedure, $o$  elsif p_o = 65 then$o$, $n$  elsif p_o = 45 then
    -- from the tips held to the person it is for; a negative share goes the other way
    perform app.ledger_post(p_key, 'tip_share', (x.created_at at time zone 'America/Toronto')::date, t.reference, 'Tip share for ' || coalesce(s.name, dd.name),
      jsonb_build_array(jsonb_build_object('a', '2050', 'cents', x.amount_cents), jsonb_build_object('a', case when x.staff_id is null then '2000' else '2050' end, 'cents', -x.amount_cents, 'party', coalesce(x.staff_id, x.distributor_id))))
      from app.tip_share x join app.tip t on t.id = x.tip_id left join app.staff s on s.id = x.staff_id left join app.distributor dd on dd.id = x.distributor_id where x.id = p_i::uuid;
  elsif p_o = 67 then
    perform app.ledger_post(p_key, 'tip_payout', tp.paid_on, coalesce(tp.reference, 'Tips'), 'Tips paid to ' || s.name,
      jsonb_build_array(jsonb_build_object('a', '2050', 'cents', tp.amount_cents, 'party', tp.staff_id), jsonb_build_object('a', '1010', 'cents', -tp.amount_cents)))
      from app.tip_payout tp join app.staff s on s.id = tp.staff_id where tp.id = p_i::uuid;
  elsif p_o = 65 then$n$);

-- ------------------------------------------------------------------ the bank desk
alter table app.bank_line drop constraint bank_line_match_kind_check, drop constraint bank_line_check1;
alter table app.bank_line add constraint bank_line_match_kind_check check (match_kind in ('payment', 'refund', 'distributor_payout', 'referral_payout', 'tip_payout', 'card_deposit', 'other')),
  add constraint bank_line_check1 check (match_kind not in ('payment', 'refund', 'distributor_payout', 'referral_payout', 'tip_payout') or match_id is not null);
select pg_temp.patch_fn('app.recon_candidates(uuid)'::regprocedure, $o$    union all
    select jsonb_build_object('kind', 'referral_payout'$o$, $n$    union all
    select jsonb_build_object('kind', 'tip_payout', 'id', o.id, 'label', 'Tips paid to ' || s.name, 'on', o.paid_on, 'days', o.paid_on - l.line_on)
    from app.bank_line l join app.tip_payout o on o.amount_cents = -l.amount_cents and o.method <> 'payroll' join app.staff s on s.id = o.staff_id
    where l.id = p_line and l.amount_cents < 0 and abs(o.paid_on - l.line_on) <= 10 and not exists (select 1 from app.bank_line x where x.match_kind = 'tip_payout' and x.match_id = o.id)
    union all
    select jsonb_build_object('kind', 'referral_payout'$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$          when 'card_deposit' then$o$, $n$          when 'tip_payout' then (select 'Tips to ' || s.name from app.tip_payout o join app.staff s on s.id = o.staff_id where o.id = l.match_id)
          when 'card_deposit' then$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$where b.number = p.reference)), '[]'::jsonb),$o$, $n$where b.number = p.reference) and not exists (select 1 from app.tip t where t.reference = p.reference)), '[]'::jsonb),$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$(select coalesce(sum(amount_cents), 0) from app.distributor_drop where status = 'confirmed'),
      'books_cents'$o$, $n$(select coalesce(sum(amount_cents), 0) from app.distributor_drop where status = 'confirmed') + app.distributor_tips_owed(),
      'books_cents'$n$);

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_do:refund_ask'$o$, $n$when 'staff_read:tips', 'staff_do:tip_manual', 'staff_do:tip_no_distributor' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'tips' then app.tips_view() when 'tip_manual' then app.tip_manual(p, p_staff) else app.tip_no_distributor(p) end;
    when 'admin_do:tip_staff_paid' then return app.tip_staff_paid(p, p_staff);
    when 'staff_do:refund_ask'$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$'refund_ask', 'refund_retry', 'held_payment_book',$o$, $n$'refund_ask', 'refund_retry', 'held_payment_book', 'tip_manual', 'tip_no_distributor',$n$);

do $g$ declare r record; begin
  for r in select p.oid::regprocedure f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.proname in ('tip_sync', 'tip_payment', 'tip_drop', 'tip_options', 'my_tip', 'tip_open', 'tip_begin', 'pay_view', 'tip_shares', 'booking_tips', 'tip_manual', 'tip_no_distributor', 'tips_view', 'tip_staff_paid',
      'distributor_payout_holds', 'distributor_tips', 'distributor_tips_owed', 'distributor_portal', 'distributor_portal_drops', 'distributor_view', 'distributor_view_drops', 'distributors_list', 'distributors_list_drops') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', r.f);
  end loop;
end $g$;
-- what the web server calls: the request page, the pay page and the statement
grant execute on function app.my_tip(text), app.tip_begin(jsonb), app.pay_view(text), app.distributor_portal(text) to service_role;
update app.schema_marker set version = 98, applied_at = now();
