-- 0088 A public page and a plan for every sales staff member (REQ-115), from @almash/kit 0.52.0 (plans, personal-page).
--   1. Plans: Free and Pro in one settings row, one charge per month, renewals from the card on file.
--   2. Personal pages: /p/<handle>, or the person's own domain on Pro.
--   3. This brand's parts: who has a page (active staff with the sales role), what a page may show (areas and open runs), whose
--      lead and whose booking it is, the money in the books, the door entries for the staff portal and the app.
-- The salesperson of a booking is slot_booking.assignee_staff_id, as before: a visit through a page fills it in. No new money rule.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ================================================================ 1. plans (kit sql/plans.sql.tmpl)
-- Free and paid plans for white-label owners and sales staff (Almash REQ-041, REQ-115; kit/plans). After platform.sql.tmpl,
-- alerts.sql.tmpl and payments.sql.tmpl. Grown from Ajar 0036 (monthly plans renewed from the card on file).
--
-- Who has a plan is a `subject` (the store, the company site, the owner, the staff member: the business's own uuid). Who pays is a
-- `party_id` of app.payment_customer. No row means the free plan. Every price, limit, grace day and retry is in ONE settings row,
-- app.plan_setting; a subject may hold one live plan per `family` (most brands use the one family `site`).
--
-- One period is never charged twice:
--   app.plan_charge holds one row per subscription and period (unique), with the amount fixed when it is made.
--   The provider's idempotency key is the charge row and its attempt. The attempt moves on ONLY after a refusal the payment ledger
--   (app.payment) shows or the bank names; an answer nobody saw (a crash, a time-out) is asked again with the SAME key.
--   A tick claims a subscription under a row lock with a 10 minute lease; before it charges, the ledger is read: money already
--   taken for that period settles it. A pay link open for the period is closed first.
--   A claim older than the lease holds nobody up: the owner can still stop the plan, and money that comes in after that goes back.
--   Money that arrives for a period that is already paid, or for a plan that ended, opens one staff To do to refund it.
--
-- Placeholders: app.staff, s.active, (s.role = 'admin' or s.owner) (as admin-email-quiet.sql.tmpl), America/Toronto.
-- Hooks a brand replaces with the same signature: app.plan_config() (settings kept elsewhere), app.plan_tell(jsonb) (its own emails).

create table app.plan_setting (
  one        boolean primary key default true check (one),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into app.plan_setting (value) values ($j${
  "on": true, "currency": "cad", "grace_days": 7, "retry_hours": [24, 72, 120], "warn_days": 2,
  "plans": [
    {"key": "free", "family": "site", "name": "Free", "blurb": "Your page on the AdRunners address.", "price_cents": 0, "period": "month", "active": true,
     "features": [], "limits": {"items": 10}},
    {"key": "pro", "family": "site", "name": "Pro", "blurb": "Your page on your own web address.", "price_cents": 1500, "period": "month", "active": true,
     "features": ["own_domain", "no_badge"], "limits": {"items": null}}
  ],
  "page": {"on": true, "ref_days": 30, "reserved": ["adrunners", "ad-runners", "almash", "run", "runs", "area", "areas", "distributor", "distributors", "advertiser", "advertisers", "printer", "printers"], "blocked_words": ["almash"]}
}$j$);

create sequence app.plan_charge_number start 1001;
revoke all on sequence app.plan_charge_number from public, anon, authenticated;

create table app.plan_subscription (
  id          uuid primary key default gen_random_uuid(),
  subject     uuid not null,
  family      text not null check (family ~ '^[a-z][a-z0-9_]{1,30}$'),
  plan        text not null check (plan ~ '^[a-z][a-z0-9_]{1,30}$'),
  source      text not null check (source in ('card', 'granted')),
  -- pending: the first payment is not in. active, past_due (a renewal failed, inside the grace). ended: back on free.
  status      text not null check (status in ('pending', 'active', 'past_due', 'ended')),
  party_id    uuid,
  email       text,
  name        text,
  price_cents bigint not null check (price_cents >= 0),
  currency    text not null default 'cad' check (currency ~ '^[a-z]{3}$'),
  period      text not null default 'month' check (period in ('month', 'year')),
  -- a period ends at anchor + (its number - anchor_no) months, so the 31st stays the 31st
  anchor      timestamptz,
  anchor_no   integer not null default 0,
  periods     integer not null default 0 check (periods >= 0),
  period_end  timestamptz,
  cancel_at_period_end boolean not null default false,
  failed_at   timestamptz,
  grace_until timestamptz,
  next_try_at timestamptz,
  claimed_at  timestamptz,
  granted_by  uuid,
  note        text check (length(note) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  ended_at    timestamptz,
  end_reason  text check (end_reason in ('cancelled', 'unpaid', 'replaced', 'abandoned', 'grant_over', 'grant_removed', 'closed')),
  check (source <> 'card' or (party_id is not null and price_cents > 0)),
  check (status not in ('active', 'past_due') or source = 'granted' or (anchor is not null and period_end is not null)),
  check ((status = 'ended') = (ended_at is not null))
);
create unique index plan_subscription_live on app.plan_subscription (subject, family) where status in ('active', 'past_due');
create unique index plan_subscription_pending on app.plan_subscription (subject, family) where status = 'pending';
create index plan_subscription_due on app.plan_subscription (period_end) where status in ('active', 'past_due');
create index plan_subscription_subject on app.plan_subscription (subject, created_at desc);

create table app.plan_charge (
  id              uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references app.plan_subscription (id) on delete cascade,
  period_no       integer not null check (period_no >= 1),
  -- the receipt number, and the `reference` of the payment ledger
  number          text not null unique default 'PLAN-' || nextval('app.plan_charge_number'),
  amount_cents    bigint not null check (amount_cents > 0),
  status          text not null default 'open' check (status in ('open', 'paid', 'void')),
  attempt         integer not null default 1 check (attempt >= 1),
  period_start    timestamptz,
  period_end      timestamptz,
  payment_id      uuid unique references app.payment (id),
  paid_at         timestamptz,
  link_until      timestamptz,
  doubt_since     timestamptz,
  last_error      text,
  created_at      timestamptz not null default now(),
  unique (subscription_id, period_no),
  check ((status = 'paid') = (payment_id is not null))
);

-- What happened, once each (the dedupe key): the receipts, notices and staff To dos are sent from here in the same transaction.
create table app.plan_event (
  id              bigint generated always as identity primary key,
  at              timestamptz not null default now(),
  subscription_id uuid not null references app.plan_subscription (id) on delete cascade,
  kind            text not null,
  dedupe          text not null unique,
  data            jsonb not null default '{}'::jsonb
);
create index plan_event_subscription on app.plan_event (subscription_id, at desc);

-- ---------------------------------------------------------------- the settings row
create function app.plan_config() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select value from app.plan_setting where one $$;
create function app.plan_row(p_key text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select x from jsonb_array_elements(app.plan_config() -> 'plans') x where x ->> 'key' = p_key $$;
create function app.plan_free(p_family text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select x from jsonb_array_elements(app.plan_config() -> 'plans') x where x ->> 'family' = p_family and (x ->> 'price_cents')::bigint = 0 limit 1 $$;

-- Refuses a settings row the rules below could not run on, in plain words.
create function app.plan_config_check(v jsonb) returns void language plpgsql stable set search_path = app, pg_temp as $$
declare x jsonb; f text; keys text[]; n integer;
begin
  if jsonb_typeof(v -> 'on') is distinct from 'boolean' or coalesce(v ->> 'currency', '') <> 'cad' then raise exception 'Say if plans are on. The currency is cad: the card charge knows no other yet.' using errcode = '22023'; end if;
  if coalesce(v ->> 'grace_days', '') !~ '^[0-9]{1,2}$' or coalesce(v ->> 'warn_days', '') !~ '^[0-9]{1,2}$' then raise exception 'The grace days and the reminder days are whole numbers from 0 to 99.' using errcode = '22023'; end if;
  if jsonb_typeof(v -> 'retry_hours') is distinct from 'array' or jsonb_array_length(v -> 'retry_hours') > 10
     or exists (select 1 from jsonb_array_elements_text(v -> 'retry_hours') h where h !~ '^[1-9][0-9]{0,2}$') then raise exception 'The retry hours are a list of whole hours, like 24, 72, 120.' using errcode = '22023'; end if;
  if jsonb_typeof(v -> 'plans') is distinct from 'array' then raise exception 'Add at least one free plan.' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(v -> 'plans') loop
    if coalesce(x ->> 'key', '') !~ '^[a-z][a-z0-9_]{1,30}$' or coalesce(x ->> 'family', '') !~ '^[a-z][a-z0-9_]{1,30}$' then raise exception 'A plan needs a key and a family in small letters.' using errcode = '22023'; end if;
    if length(coalesce(x ->> 'name', '')) not between 1 and 40 or length(coalesce(x ->> 'blurb', '')) > 200 then raise exception 'A plan name is 1 to 40 letters and its line at most 200.' using errcode = '22023'; end if;
    if coalesce(x ->> 'price_cents', '') !~ '^[0-9]{1,8}$' or coalesce(x ->> 'period', '') not in ('month', 'year') then raise exception '%: the price is whole cents, for a month or a year.', x ->> 'name' using errcode = '22023'; end if;
    if jsonb_typeof(x -> 'active') is distinct from 'boolean' or jsonb_typeof(x -> 'features') is distinct from 'array' or jsonb_typeof(x -> 'limits') is distinct from 'object' then
      raise exception '%: say if it is on sale, its features and its limits.', x ->> 'name' using errcode = '22023'; end if;
    if exists (select 1 from jsonb_each_text(x -> 'limits') l where l.value is not null and l.value !~ '^[0-9]{1,7}$') then raise exception '%: a limit is a whole number, or empty for no limit.', x ->> 'name' using errcode = '22023'; end if;
  end loop;
  if (select count(distinct y ->> 'key') from jsonb_array_elements(v -> 'plans') y) <> jsonb_array_length(v -> 'plans') then raise exception 'Two plans have the same key.' using errcode = '22023'; end if;
  if jsonb_array_length(v -> 'plans') = 0 then raise exception 'Add at least one free plan.' using errcode = '22023'; end if;
  for f in select distinct y ->> 'family' from jsonb_array_elements(v -> 'plans') y loop
    select count(*) into n from jsonb_array_elements(v -> 'plans') y where y ->> 'family' = f and (y ->> 'price_cents')::bigint = 0;
    if n <> 1 then raise exception 'Each family of plans has exactly one free plan (%).', f using errcode = '22023'; end if;
    -- a limit left out of one plan would read as "no limit" by accident
    select array_agg(distinct k) into keys from jsonb_array_elements(v -> 'plans') y, jsonb_object_keys(y -> 'limits') k where y ->> 'family' = f;
    if exists (select 1 from jsonb_array_elements(v -> 'plans') y where y ->> 'family' = f and not (y -> 'limits') ?& coalesce(keys, '{}')) then
      raise exception 'Every plan of a family names the same limits (empty for no limit).' using errcode = '22023'; end if;
  end loop;
end $$;

create function app.plan_need_admin(p_staff uuid) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff s where s.id = p_staff and s.active and coalesce((s.role = 'admin' or s.owner), false)) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
end $$;

-- Admin saves the settings row. A new price is for new subscriptions; a running one keeps the price it was bought at.
create function app.plan_settings_set(p_staff uuid, p_value jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_gone text;
begin
  perform app.plan_need_admin(p_staff);
  perform app.plan_config_check(p_value);
  select string_agg(distinct s.plan, ', ') into v_gone from app.plan_subscription s where s.status <> 'ended'
    and not exists (select 1 from jsonb_array_elements(p_value -> 'plans') y where y ->> 'key' = s.plan and y ->> 'family' = s.family and (y ->> 'price_cents')::bigint > 0);
  if v_gone is not null then raise exception 'People are on this plan (%). Take it off sale instead of removing it.', v_gone using errcode = '22023'; end if;
  update app.plan_setting set value = p_value, updated_at = now(), updated_by = p_staff where one;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plans.settings', 'plans', p_value);
  perform app.live_bump(array['plans']);
  return p_value;
end $$;

-- ---------------------------------------------------------------- what a subject has now
-- A renewal the tick has not reached yet keeps the plan on, but never longer than the grace days.
create function app.plan_is_live(s app.plan_subscription) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(case s.status
    when 'active' then s.period_end is null or s.period_end > now()
      or (s.source = 'card' and not s.cancel_at_period_end and s.period_end > now() - make_interval(days => (app.plan_config() ->> 'grace_days')::integer))
    when 'past_due' then s.grace_until > now() end, false) $$;
create function app.plan_of(p_subject uuid, p_family text default 'site') returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select app.plan_row(s.plan) from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due') and app.plan_is_live(s)), app.plan_free(p_family)) $$;

-- Does this subject's plan include the feature? A feature no plan names is a typing mistake, so it raises and never answers.
create function app.plan_allows(p_subject uuid, p_feature text) returns boolean language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'features' ? p_feature) then raise exception 'No plan has the feature %.', p_feature using errcode = '22023'; end if;
  return exists (select 1 from (select distinct x ->> 'family' as f from jsonb_array_elements(app.plan_config() -> 'plans') x) fam where app.plan_of(p_subject, fam.f) -> 'features' ? p_feature);
end $$;
-- The number this subject's plan allows; null means no limit.
create function app.plan_limit(p_subject uuid, p_key text) returns integer language plpgsql stable security definer set search_path = app, pg_temp as $$
declare f text;
begin
  select x ->> 'family' into f from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'limits' ? p_key order by 1 limit 1;
  if f is null then raise exception 'No plan has the limit %.', p_key using errcode = '22023'; end if;
  return (app.plan_of(p_subject, f) -> 'limits' ->> p_key)::integer;
end $$;

-- ---------------------------------------------------------------- receipts and notices
-- Hook. Default: plain mail to the payer through the outbox, and a To do for staff kinds. A brand replaces it with its own templates.
-- p: kind, subscription_id, subject, plan, plan_name, email, name, amount_cents, currency, period_end, and what the kind adds
-- (number, period_start, resumed, error, grace_until, reason, payment_id).
create function app.plan_tell(p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_money text := '$' || to_char(coalesce((p ->> 'amount_cents')::bigint, 0) / 100.0, 'FM999999990.00') || ' ' || upper(coalesce(p ->> 'currency', 'cad'));
  v_end text := to_char((p ->> 'period_end')::timestamptz at time zone 'America/Toronto', 'FMMonth FMDD, YYYY');
  v_grace text := to_char((p ->> 'grace_until')::timestamptz at time zone 'America/Toronto', 'FMMonth FMDD, YYYY');
  v_plan text := coalesce(p ->> 'plan_name', 'Your plan'); s text; b text;
begin
  if p ->> 'kind' in ('refund_due', 'in_doubt') then
    insert into app.todo (title, due, priority, source)
    values (case when p ->> 'kind' = 'refund_due' then format('Refund %s: %s was paid for a plan period that needed no payment', v_money, p ->> 'number')
                 else format('Check payment %s (%s) with the card provider: no answer for a day', p ->> 'number', v_money) end, current_date, 1, 'plan:' || (p ->> 'dedupe'));
    return;
  end if;
  if nullif(p ->> 'email', '') is null then return; end if;
  case p ->> 'kind'
    when 'started' then s := v_plan || ' plan is on. Receipt ' || (p ->> 'number'); b := format('We received %s for your %s plan. It is paid until %s and renews on that day from the same card. You can stop it at any time in your account.', v_money, v_plan, v_end);
    when 'renewed' then s := v_plan || ' plan renewed. Receipt ' || (p ->> 'number'); b := format('We received %s for your %s plan. It is paid until %s.', v_money, v_plan, v_end);
    when 'payment_failed' then s := 'Your ' || v_plan || ' plan payment did not go through'; b := format('The payment of %s was refused: %s Your plan stays on until %s. Pay with another card in your account before then.', v_money, coalesce(p ->> 'error', 'the card was declined.'), v_grace);
    when 'last_days' then s := 'Your ' || v_plan || ' plan ends on ' || v_grace; b := format('We still could not take %s. Pay with another card in your account by %s to keep your plan.', v_money, v_grace);
    when 'canceling' then s := 'Your ' || v_plan || ' plan ends on ' || v_end; b := format('You stopped your %s plan. It stays on until %s and nothing more is charged.', v_plan, v_end);
    when 'resumed' then s := 'Your ' || v_plan || ' plan stays on'; b := format('Your %s plan renews on %s as before.', v_plan, v_end);
    when 'granted' then s := 'Your ' || v_plan || ' plan is on'; b := format('Your %s plan is included at no charge%s.', v_plan, coalesce(' until ' || v_end, ''));
    when 'ended' then s := 'You are on the free plan'; b := format('Your %s plan ended. Your page stays up on its free address.', v_plan);
    else return;
  end case;
  b := 'Hello ' || coalesce(nullif(split_part(p ->> 'name', ' ', 1), ''), 'there') || E',\n\n' || b;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, template)
  values (lower(p ->> 'email'), s, '<p>' || replace(replace(replace(replace(b, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), E'\n\n', '</p><p>') || '</p>', b, 'payment', 'plan_' || (p ->> 'kind'));
end $$;

create function app.plan_log(s app.plan_subscription, p_kind text, p_dedupe text, p_data jsonb default '{}'::jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  v := jsonb_build_object('kind', p_kind, 'dedupe', p_dedupe, 'subscription_id', s.id, 'subject', s.subject, 'plan', s.plan, 'plan_name', coalesce(app.plan_row(s.plan) ->> 'name', s.plan), 'email', s.email, 'name', s.name,
    'amount_cents', s.price_cents, 'currency', s.currency, 'period_end', s.period_end, 'grace_until', s.grace_until) || p_data;
  insert into app.plan_event (subscription_id, kind, dedupe, data) values (s.id, p_kind, p_dedupe, v) on conflict (dedupe) do nothing;
  if found then perform app.plan_tell(v); end if;
  perform app.live_bump(array['plans']);
end $$;

-- ---------------------------------------------------------------- the money
create function app.plan_end(p_id uuid, p_reason text) returns app.plan_subscription language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; v_open app.plan_charge;
begin
  select * into s from app.plan_subscription where id = p_id;
  -- a charge whose answer nobody saw: staff look it up with the provider, because no tick asks again
  for v_open in select * from app.plan_charge where subscription_id = p_id and status = 'open' and (doubt_since is not null or s.claimed_at is not null) loop
    perform app.plan_log(s, 'in_doubt', 'doubt:' || v_open.id, jsonb_build_object('number', v_open.number));
  end loop;
  update app.payment_request r set status = 'canceled' from app.plan_charge c where c.subscription_id = p_id and c.status = 'open' and r.reference = c.number and r.status = 'open';
  update app.plan_charge set status = 'void' where subscription_id = p_id and status = 'open';
  update app.plan_subscription set status = 'ended', ended_at = now(), end_reason = p_reason, claimed_at = null, next_try_at = null, updated_at = now() where id = p_id and status <> 'ended' returning * into s;
  return s;
end $$;

-- Settle a charge from the payment ledger: the one place that turns money into a paid period. Safe to call again.
-- Returns {paid, repeat, refund}. Lock order everywhere: the subscription, then its charge.
create function app.plan_settle(p_number text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; y app.payment; o app.plan_subscription; x app.payment; v_first boolean; v_step interval;
begin
  select u.* into s from app.plan_subscription u join app.plan_charge k on k.subscription_id = u.id where k.number = p_number;
  if not found then return jsonb_build_object('paid', false, 'reason', 'unknown'); end if;
  -- a first payment can end another plan of the same owner: one at a time per owner, as in plan_start
  if s.periods = 0 then perform pg_advisory_xact_lock(hashtextextended('plan:' || s.subject || ':' || s.family, 0)); end if;
  select * into s from app.plan_subscription where id = s.id for update;
  select * into c from app.plan_charge where number = p_number for update;
  -- every payment beyond the one that paid the period goes back
  for x in select * from app.payment where reference = p_number and kind = 'charge' and status = 'succeeded' and refunded_cents = 0 and c.status = 'paid' and id <> c.payment_id loop
    perform app.plan_log(s, 'refund_due', 'refund:' || x.id, jsonb_build_object('number', c.number, 'payment_id', x.id, 'amount_cents', x.captured_cents));
  end loop;
  if c.status = 'paid' then return jsonb_build_object('paid', true, 'repeat', true); end if;
  select * into y from app.payment where reference = p_number and kind = 'charge' and status = 'succeeded' and refunded_cents = 0 and captured_cents >= c.amount_cents and currency = s.currency order by created_at limit 1;
  if y.id is null then return jsonb_build_object('paid', false, 'reason', 'not_paid'); end if;
  v_first := s.periods = 0;
  select * into o from app.plan_subscription where subject = s.subject and family = s.family and status in ('active', 'past_due') and id <> s.id for update;
  if s.status = 'ended' and (not v_first or o.id is not null or s.end_reason = 'closed') then
    -- the plan was over, or another one had taken its place, when this money came in
    perform app.plan_log(s, 'refund_due', 'refund:' || y.id, jsonb_build_object('number', c.number, 'payment_id', y.id, 'amount_cents', y.captured_cents));
    return jsonb_build_object('paid', false, 'reason', 'over', 'refund', true);
  end if;
  v_step := case s.period when 'year' then interval '1 year' else interval '1 month' end;
  if v_first then
    if o.id is not null then perform app.plan_end(o.id, 'replaced'); end if;
    update app.plan_subscription set status = 'active', ended_at = null, end_reason = null, anchor = now(), anchor_no = 0, periods = 1, period_end = now() + v_step, updated_at = now() where id = s.id returning * into s;
    update app.plan_charge set status = 'paid', payment_id = y.id, paid_at = now(), period_start = s.anchor, period_end = s.period_end, link_until = null where id = c.id returning * into c;
    perform app.plan_log(s, 'started', 'paid:' || c.id, jsonb_build_object('number', c.number, 'amount_cents', c.amount_cents, 'period_start', c.period_start));
  else
    -- a late payment pays the period that fell due: the days of grace were days of service
    update app.plan_charge set status = 'paid', payment_id = y.id, paid_at = now(), link_until = null, doubt_since = null where id = c.id returning * into c;
    update app.plan_subscription set status = 'active', periods = c.period_no, period_end = c.period_end, failed_at = null, grace_until = null, next_try_at = null, claimed_at = null, updated_at = now() where id = s.id returning * into s;
    perform app.plan_log(s, 'renewed', 'paid:' || c.id, jsonb_build_object('number', c.number, 'amount_cents', c.amount_cents, 'period_start', c.period_start, 'resumed', c.attempt > 1));
  end if;
  update app.payment_request set status = 'canceled' where reference = c.number and status = 'open';
  return jsonb_build_object('paid', true, 'plan', s.plan, 'period_end', s.period_end);
end $$;

-- Start a paid plan, or pay an overdue month with another card. p: subject, plan, party_id, email, name, token_sha256 (a pay link's).
-- The caller has checked that this person may buy for the subject. Answers what the pay link needs (kit/plans startPlanPurchase).
create function app.plan_start(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_plan jsonb := app.plan_row(p ->> 'plan'); v_subject uuid := (p ->> 'subject')::uuid; v_party uuid := (p ->> 'party_id')::uuid; v_email text := lower(nullif(btrim(p ->> 'email'), ''));
  s app.plan_subscription; n app.plan_subscription; c app.plan_charge; v_req uuid; v_until timestamptz := now() + interval '30 minutes';
begin
  if v_subject is null or v_party is null or coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'A plan needs its owner, its payer and a pay link.' using errcode = '22023'; end if;
  if v_plan is null or (v_plan ->> 'price_cents')::bigint = 0 then raise exception 'Choose a paid plan.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan:' || v_subject || ':' || (v_plan ->> 'family'), 0));
  select * into s from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status in ('active', 'past_due') for update;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for your plan is being taken right now. Try again in a few minutes.' using errcode = 'P0001'; end if;
  if s.status = 'past_due' and s.plan = v_plan ->> 'key' then
    select * into c from app.plan_charge where subscription_id = s.id and status = 'open' for update;
    update app.plan_subscription set party_id = v_party, email = coalesce(v_email, email), name = coalesce(nullif(btrim(p ->> 'name'), ''), name), updated_at = now() where id = s.id;
  else
    if s.plan = v_plan ->> 'key' and (s.source = 'card' or app.plan_is_live(s)) then raise exception 'You are on this plan already.' using errcode = 'P0001'; end if;
    if not (app.plan_config() ->> 'on')::boolean or not (v_plan ->> 'active')::boolean then raise exception 'This plan is not on sale right now.' using errcode = 'P0001'; end if;
    select * into n from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status = 'pending' for update;
    if n.id is not null then
      select * into c from app.plan_charge where subscription_id = n.id;
      -- paid a moment ago, and only the answer was lost
      if (app.plan_settle(c.number) ->> 'paid')::boolean then return jsonb_build_object('paid', true); end if;
      if n.plan <> v_plan ->> 'key' or n.price_cents <> (v_plan ->> 'price_cents')::bigint or n.party_id <> v_party then perform app.plan_end(n.id, 'abandoned'); n := null; end if;
    end if;
    if n.id is null then
      insert into app.plan_subscription (subject, family, plan, source, status, party_id, email, name, price_cents, currency, period)
      values (v_subject, v_plan ->> 'family', v_plan ->> 'key', 'card', 'pending', v_party, v_email, nullif(btrim(p ->> 'name'), ''), (v_plan ->> 'price_cents')::bigint, app.plan_config() ->> 'currency', v_plan ->> 'period') returning * into n;
      insert into app.plan_charge (subscription_id, period_no, amount_cents) values (n.id, 1, n.price_cents) returning * into c;
    end if;
    s := n;
  end if;
  update app.payment_request set status = 'canceled' where reference = c.number and status = 'open';
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at)
  values (p ->> 'token_sha256', c.number, v_party, 'charge', c.amount_cents, (v_plan ->> 'name') || ' plan, one ' || s.period, v_until) returning id into v_req;
  update app.plan_charge set link_until = v_until where id = c.id;
  return jsonb_build_object('paid', false, 'payreq_id', v_req, 'reference', c.number, 'amount_cents', c.amount_cents, 'currency', s.currency, 'title', (v_plan ->> 'name') || ' plan, one ' || s.period,
    'party', jsonb_build_object('id', v_party, 'email', v_email, 'name', p ->> 'name'), 'customer_id', (select customer_id from app.payment_customer where party_id = v_party));
end $$;

-- A refused renewal: past due inside the grace days, tried again on the schedule, told once.
create function app.plan_refused(p_charge uuid, p_error text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; v_hours text;
begin
  update app.plan_charge set attempt = attempt + 1, doubt_since = null, last_error = left(p_error, 300) where id = p_charge and status = 'open' returning * into c;
  if c.id is null then return; end if;
  v_hours := app.plan_config() -> 'retry_hours' ->> (c.attempt - 2);
  update app.plan_subscription set status = 'past_due', failed_at = coalesce(failed_at, now()), claimed_at = null, updated_at = now(),
      grace_until = coalesce(grace_until, now() + make_interval(days => (app.plan_config() ->> 'grace_days')::integer)),
      next_try_at = case when v_hours is null then 'infinity'::timestamptz else coalesce(failed_at, now()) + make_interval(hours => v_hours::integer) end
    where id = c.subscription_id returning * into s;
  perform app.plan_log(s, 'payment_failed', 'failed:' || c.id, jsonb_build_object('number', c.number, 'amount_cents', c.amount_cents, 'error', left(p_error, 200)));
end $$;

-- The renewals to charge now, claimed for this caller (10 minutes). Two ticks at once never get the same one.
create function app.plan_renew_claim(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; k app.payment_customer; v jsonb := '[]'::jsonb;
begin
  -- one row at a time until enough are claimed: a row that settles or is refused here moves on and never ends the run for the ones behind it
  while jsonb_array_length(v) < greatest(1, least(coalesce(p_limit, 50), 500)) loop
    select * into s from app.plan_subscription u where status in ('active', 'past_due') and source = 'card' and not cancel_at_period_end and period_end <= now()
             and (next_try_at is null or next_try_at <= now()) and (claimed_at is null or claimed_at < now() - interval '10 minutes')
             -- not while the person is paying this period on a link
             and not exists (select 1 from app.plan_charge pc where pc.subscription_id = u.id and pc.status = 'open' and pc.link_until > now())
           order by period_end limit 1 for update skip locked;
    exit when not found;
    -- the tick was away for longer than the grace days, so the plan was off: the new period starts today, missed months are never charged
    if s.status = 'active' and not app.plan_is_live(s) and not exists (select 1 from app.plan_charge where subscription_id = s.id and period_no = s.periods + 1) then
      update app.plan_subscription set anchor = now(), anchor_no = periods, period_end = now() where id = s.id returning * into s;
    end if;
    insert into app.plan_charge (subscription_id, period_no, amount_cents, period_start, period_end)
    values (s.id, s.periods + 1, s.price_cents, s.period_end, s.anchor + (s.periods + 1 - s.anchor_no) * case s.period when 'year' then interval '1 year' else interval '1 month' end)
    on conflict (subscription_id, period_no) do nothing;
    select * into c from app.plan_charge where subscription_id = s.id and period_no = s.periods + 1 for update;
    continue when (app.plan_settle(c.number) ->> 'paid')::boolean;
    update app.payment_request set status = 'canceled' where reference = c.number and status = 'open';
    select * into k from app.payment_customer where party_id = s.party_id and method_id is not null;
    if k.party_id is null then perform app.plan_refused(c.id, 'There is no card on file.'); continue; end if;
    update app.plan_subscription set claimed_at = now(), updated_at = now() where id = s.id;
    v := v || jsonb_build_object('charge_id', c.id, 'attempt', c.attempt, 'charge_key', 'plan:' || c.id || ':' || c.attempt, 'reference', c.number, 'amount_cents', c.amount_cents, 'currency', s.currency, 'party_id', s.party_id,
      'customer_id', k.customer_id, 'method_id', k.method_id, 'title', coalesce(app.plan_row(s.plan) ->> 'name', s.plan) || ' plan, one ' || s.period);
  end loop;
  return v;
end $$;

-- What the charge came to. p: charge_id, attempt, reason, error. The ledger decides, not the caller: money there pays the period;
-- a refusal the ledger shows (or a reason only a bank gives) is a refusal; anything else is unknown and is asked again with the same key.
create function app.plan_renew_result(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; v jsonb;
begin
  select u.* into s from app.plan_subscription u join app.plan_charge k on k.subscription_id = u.id where k.id = (p ->> 'charge_id')::uuid for update of u;
  select * into c from app.plan_charge where id = (p ->> 'charge_id')::uuid for update;
  if c.id is null then raise exception 'There is no such plan payment.' using errcode = 'P0002'; end if;
  v := app.plan_settle(c.number);
  if (v ->> 'paid')::boolean or (v ->> 'refund')::boolean then return v || jsonb_build_object('result', case when (v ->> 'paid')::boolean then 'paid' else 'refund' end); end if;
  if c.status <> 'open' or c.attempt <> (p ->> 'attempt')::integer or s.claimed_at is null then return jsonb_build_object('result', 'stale'); end if;
  if coalesce(p ->> 'reason', '') in ('authentication_required', 'card_declined', 'expired_card', 'insufficient_funds', 'incorrect_cvc', 'no_saved_card')
     or exists (select 1 from app.payment y where y.reference = c.number and y.status in ('failed', 'canceled') and y.updated_at >= s.claimed_at) then
    perform app.plan_refused(c.id, coalesce(nullif(p ->> 'error', ''), 'The card was declined.'));
    return jsonb_build_object('result', 'refused');
  end if;
  update app.plan_charge set doubt_since = coalesce(doubt_since, now()), last_error = left(p ->> 'error', 300) where id = c.id;
  return jsonb_build_object('result', 'unknown');
end $$;

-- The tick, before the renewals: first payments whose answer was lost, plans that end, reminders, money to give back.
create function app.plan_sweep() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; r record; v_ended integer := 0; v_settled integer := 0;
begin
  for r in select distinct c.number from app.plan_charge c join app.payment y on y.reference = c.number and y.kind = 'charge' and y.status = 'succeeded' and y.refunded_cents = 0
            where c.created_at > now() - interval '90 days' and y.id is distinct from c.payment_id and not exists (select 1 from app.plan_event e where e.dedupe = 'refund:' || y.id) order by c.number loop
    if (app.plan_settle(r.number) ->> 'paid')::boolean then v_settled := v_settled + 1; end if;
  end loop;
  for s in select * from app.plan_subscription where status = 'past_due' and (claimed_at is null or claimed_at < now() - interval '10 minutes') and grace_until > now() and grace_until <= now() + make_interval(days => (app.plan_config() ->> 'warn_days')::integer) for update skip locked loop
    perform app.plan_log(s, 'last_days', 'last:' || s.id || ':' || s.periods);
  end loop;
  for s in select * from app.plan_subscription u where (claimed_at is null or claimed_at < now() - interval '10 minutes')
             and ((status = 'active' and period_end <= now() and (cancel_at_period_end or source = 'granted')) or (status = 'past_due' and grace_until <= now())
               -- the provider never answered about this charge in all the grace days: it is not asked again
               or (status = 'active' and source = 'card' and not app.plan_is_live(u) and exists (select 1 from app.plan_charge pc where pc.subscription_id = u.id and pc.status = 'open' and pc.doubt_since < now() - interval '1 day'))) for update skip locked loop
    -- somebody is on the pay page for the overdue month: they get an hour, however often the page is opened
    continue when s.grace_until > now() - interval '1 hour' and exists (select 1 from app.plan_charge where subscription_id = s.id and status = 'open' and link_until > now());
    s := app.plan_end(s.id, case when s.source = 'granted' then 'grant_over' when s.status = 'past_due' or not s.cancel_at_period_end then 'unpaid' else 'cancelled' end);
    perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
    v_ended := v_ended + 1;
  end loop;
  for s in select * from app.plan_subscription where status = 'pending' and updated_at < now() - interval '3 days' for update skip locked loop perform app.plan_end(s.id, 'abandoned'); end loop;
  for r in select u as sub, c.number, c.id from app.plan_charge c join app.plan_subscription u on u.id = c.subscription_id where c.status = 'open' and c.doubt_since < now() - interval '1 day' loop
    perform app.plan_log(r.sub, 'in_doubt', 'doubt:' || r.id, jsonb_build_object('number', r.number));
  end loop;
  return jsonb_build_object('ended', v_ended, 'settled', v_settled);
end $$;

-- ---------------------------------------------------------------- the owner of the plan
-- Stop at the end of the paid period; an overdue plan, or p_now (the account closes), stops at once.
create function app.plan_cancel(p_subject uuid, p_family text default 'site', p_now boolean default false) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  perform pg_advisory_xact_lock(hashtextextended('plan:' || p_subject || ':' || p_family, 0));
  if p_now then perform app.plan_end(u.id, 'closed') from app.plan_subscription u where u.subject = p_subject and u.family = p_family and u.status = 'pending'; end if;
  select * into s from app.plan_subscription where subject = p_subject and family = p_family and status in ('active', 'past_due') for update;
  if s.id is null and p_now then return jsonb_build_object('ok', true, 'status', 'ended'); end if;
  if s.id is null then raise exception 'There is no paid plan to stop.' using errcode = 'P0001'; end if;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for your plan is being taken right now. Try again in a few minutes.' using errcode = 'P0001'; end if;
  if s.source = 'granted' and not p_now then raise exception 'This plan was included for you, so there is nothing to stop.' using errcode = 'P0001'; end if;
  if s.status = 'past_due' or p_now then
    s := app.plan_end(s.id, case when p_now then 'closed' else 'cancelled' end);
    perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
  elsif not s.cancel_at_period_end then
    update app.plan_subscription set cancel_at_period_end = true, updated_at = now() where id = s.id returning * into s;
    perform app.plan_log(s, 'canceling', 'canceling:' || s.id || ':' || extract(epoch from now()));
  end if;
  return jsonb_build_object('ok', true, 'status', s.status, 'period_end', s.period_end);
end $$;
create function app.plan_resume(p_subject uuid, p_family text default 'site') returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  update app.plan_subscription set cancel_at_period_end = false, updated_at = now()
   where subject = p_subject and family = p_family and status = 'active' and source = 'card' and cancel_at_period_end and period_end > now() returning * into s;
  if s.id is null then raise exception 'That plan is over. Choose it again to turn it back on.' using errcode = 'P0001'; end if;
  perform app.plan_log(s, 'resumed', 'resumed:' || s.id || ':' || extract(epoch from now()));
  return jsonb_build_object('ok', true, 'period_end', s.period_end);
end $$;

-- ---------------------------------------------------------------- Admin: include a plan at no charge, or take it back
-- p: subject, plan, until (a date, empty: no end), email, name, note
create function app.plan_grant(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_plan jsonb := app.plan_row(p ->> 'plan'); v_subject uuid := (p ->> 'subject')::uuid; v_until timestamptz; s app.plan_subscription; n app.plan_subscription;
begin
  perform app.plan_need_admin(p_staff);
  if v_subject is null or v_plan is null or (v_plan ->> 'price_cents')::bigint = 0 then raise exception 'Choose who gets it and a paid plan.' using errcode = '22023'; end if;
  if nullif(p ->> 'until', '') is not null then v_until := ((p ->> 'until')::date + 1)::timestamp at time zone 'America/Toronto'; end if;
  if v_until <= now() then raise exception 'Choose an end date from today on, or leave it empty.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan:' || v_subject || ':' || (v_plan ->> 'family'), 0));
  select * into s from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status in ('active', 'past_due') for update;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for this plan is being taken right now. Try again in a few minutes.' using errcode = '22023'; end if;
  -- a pay link still open for this owner closes: paid after all, the money goes back
  perform app.plan_end(u.id, 'replaced') from app.plan_subscription u where u.subject = v_subject and u.family = v_plan ->> 'family' and u.status = 'pending';
  if s.id is not null then perform app.plan_end(s.id, 'replaced'); end if;
  insert into app.plan_subscription (subject, family, plan, source, status, email, name, price_cents, currency, period, anchor, period_end, granted_by, note)
  values (v_subject, v_plan ->> 'family', v_plan ->> 'key', 'granted', 'active', coalesce(lower(nullif(btrim(p ->> 'email'), '')), s.email), coalesce(nullif(btrim(p ->> 'name'), ''), s.name), 0, app.plan_config() ->> 'currency', v_plan ->> 'period',
    now(), v_until, p_staff, left(p ->> 'note', 300)) returning * into n;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plan.grant', v_subject::text, jsonb_build_object('plan', n.plan, 'until', v_until, 'replaced', s.id));
  perform app.plan_log(n, 'granted', 'granted:' || n.id);
  return jsonb_build_object('ok', true, 'id', n.id, 'until', v_until);
end $$;
create function app.plan_grant_end(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  perform app.plan_need_admin(p_staff);
  select * into s from app.plan_subscription where subject = (p ->> 'subject')::uuid and family = coalesce(nullif(p ->> 'family', ''), 'site') and status = 'active' and source = 'granted' for update;
  if s.id is null then raise exception 'No included plan was found.' using errcode = '22023'; end if;
  s := app.plan_end(s.id, 'grant_removed');
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plan.grant_end', s.subject::text, jsonb_build_object('plan', s.plan));
  perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- what the screens read
create function app.plan_view(p_subject uuid, p_family text default 'site') returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', (app.plan_config() ->> 'on')::boolean, 'currency', app.plan_config() ->> 'currency', 'grace_days', (app.plan_config() ->> 'grace_days')::integer,
    'plans', (select coalesce(jsonb_agg(x order by (x ->> 'price_cents')::bigint), '[]'::jsonb) from jsonb_array_elements(app.plan_config() -> 'plans') x
               where x ->> 'family' = p_family and ((x ->> 'active')::boolean or x ->> 'key' = (select s.plan from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due')))),
    'current', app.plan_of(p_subject, p_family) ->> 'key',
    'subscription', (select jsonb_build_object('plan', plan, 'status', status, 'source', source, 'price_cents', price_cents, 'period', period, 'period_end', period_end, 'cancel_at_period_end', cancel_at_period_end,
        'grace_until', grace_until, 'paying', coalesce(claimed_at > now() - interval '10 minutes', false), 'live', app.plan_is_live(s)) from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due')),
    'card', (select jsonb_build_object('brand', k.card_brand, 'last4', k.card_last4) from app.plan_subscription s join app.payment_customer k on k.party_id = s.party_id
              where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due') and k.method_id is not null),
    'receipts', (select coalesce(jsonb_agg(jsonb_build_object('number', q.number, 'amount_cents', q.amount_cents, 'paid_at', q.paid_at, 'period_start', q.period_start, 'period_end', q.period_end) order by q.paid_at desc), '[]'::jsonb)
                   from (select c.* from app.plan_charge c join app.plan_subscription u on u.id = c.subscription_id where u.subject = p_subject and u.family = p_family and c.status = 'paid' order by c.paid_at desc limit 24) q)) $$;
-- Staff: everyone on a paid or included plan, newest first, and the monthly income.
create function app.plan_list(p jsonb default '{}'::jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('settings', app.plan_config(),
    'mrr_cents', (select coalesce(sum(case period when 'year' then price_cents / 12 else price_cents end), 0) from app.plan_subscription where status = 'active' and source = 'card' and not cancel_at_period_end),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'subject', q.subject, 'family', q.family, 'plan', q.plan, 'status', q.status, 'source', q.source, 'name', q.name, 'email', q.email, 'price_cents', q.price_cents, 'period', q.period,
        'period_end', q.period_end, 'cancel_at_period_end', q.cancel_at_period_end, 'grace_until', q.grace_until, 'note', q.note, 'created_at', q.created_at) order by q.created_at desc), '[]'::jsonb)
      from (select * from app.plan_subscription where status in ('active', 'past_due') order by created_at desc limit 500) q)) $$;

-- ---------------------------------------------------------------- grants
do $$
declare t text; f regprocedure;
begin
  foreach t in array array['plan_setting', 'plan_subscription', 'plan_charge', 'plan_event'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on app.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.proname = any (array['plan_config', 'plan_row', 'plan_free', 'plan_config_check', 'plan_need_admin', 'plan_settings_set', 'plan_is_live', 'plan_of', 'plan_allows', 'plan_limit', 'plan_tell', 'plan_log',
              'plan_end', 'plan_settle', 'plan_start', 'plan_refused', 'plan_renew_claim', 'plan_renew_result', 'plan_sweep', 'plan_cancel', 'plan_resume', 'plan_grant', 'plan_grant_end', 'plan_view', 'plan_list']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ================================================================ 2. personal pages (kit sql/personal-page.sql.tmpl)
-- A personal page: one public page for a sales staff member or a self-managed owner, on the brand's site at /p/<handle>
-- (Almash REQ-041, REQ-115; kit/personal-page). After plans.sql.tmpl and signals.sql.tmpl.
--
-- Free plan: the page on the brand's address, the "Powered by" line, and as many items as the plan's `items` limit.
-- Paid plan: the page also on the person's own domain (proven by a DNS record), no such line, no item limit.
-- The page's subject is the plan's subject. Plain text only: no HTML is stored or shown. A staff page is off as soon as the person is
-- suspended. Admin can take a page down with a reason; its owner cannot publish it again until Admin lifts that.
-- Page rules an Admin may change are in app.plan_setting.value -> 'page': on, ref_days, reserved (more handles nobody gets),
-- blocked_words (names a page may not use, for instance the platform's own).
--
-- Placeholders: app.staff, s.active and s.role = 'sales' (as admin-email-quiet.sql.tmpl).
-- Hooks a brand replaces with the same signature: app.page_owner_ok(uuid) (is this owner allowed a page; the default says no),
-- app.page_photo_ok(uuid, text) (is this stored photo the person's own), app.page_items_ok(uuid, text[])
-- (are these the owner's own live listings, or services the brand sells), app.page_lead_new(app.personal_page, jsonb) (its own lead table).

create table app.personal_page (
  id          uuid primary key default gen_random_uuid(),
  subject     uuid not null unique,
  kind        text not null check (kind in ('staff', 'owner')),
  handle      text not null unique check (handle ~ '^[a-z0-9](-?[a-z0-9]){2,29}$'),
  name        text not null check (length(name) between 2 and 60),
  headline    text check (length(headline) <= 100),
  bio         text check (length(bio) <= 800),
  photo_key   text check (photo_key ~ '^[a-z0-9][a-z0-9/_-]{0,180}\.(jpg|jpeg|png|webp)$' and photo_key !~ '//'),
  items       text[] not null default '{}' check (cardinality(items) <= 200),
  status      text not null default 'draft' check (status in ('draft', 'live')),
  taken_down_at     timestamptz,
  taken_down_reason text check (length(taken_down_reason) <= 300),
  custom_domain     text unique check (custom_domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$'),
  domain_token      text check (domain_token ~ '^[0-9a-f]{32}$'),
  domain_verified_at timestamptz,
  domain_checked_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((custom_domain is null) = (domain_token is null))
);

-- ---------------------------------------------------------------- hooks
-- No owner has a page until the brand says which ones may: replace it where owners have pages.
create function app.page_owner_ok(p_subject uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select false $$;
-- The stored photo a person may show: one the server put in their own folder, pages/<subject>/.
create function app.page_photo_ok(p_subject uuid, p_key text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select starts_with(p_key, 'pages/' || p_subject || '/') $$;
create function app.page_items_ok(p_subject uuid, p_items text[]) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select true $$;
-- Default: the lead lands in app.lead, given to the staff member at once; an owner's lead is for the brand to pass on.
create function app.page_lead_new(g app.personal_page, p jsonb) returns uuid language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  insert into app.lead (name, email, phone, message, source, path, visitor, owner_id)
  values (p ->> 'name', p ->> 'email', p ->> 'phone', p ->> 'message', 'page:' || g.handle, '/p/' || g.handle, p ->> 'visitor', case when g.kind = 'staff' then g.subject end) returning id into v;
  return v;
end $$;

-- ---------------------------------------------------------------- rules
-- What the plan gives a page. A brand whose plans do not name a page feature gives it to nobody, and has no item limit of its own.
create function app.page_allows(p_subject uuid, p_feature text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select 1 from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'features' ? p_feature) then app.plan_allows(p_subject, p_feature) else false end $$;
create function app.page_item_limit(p_subject uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select 1 from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'limits' ? 'items') then app.plan_limit(p_subject, 'items') end $$;
create function app.page_subject_ok(p_kind text, p_subject uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select case p_kind when 'staff' then exists (select 1 from app.staff s where s.id = p_subject and s.active and s.role = 'sales')
    else app.page_owner_ok(p_subject) and not exists (select 1 from app.staff s where s.id = p_subject) end $$;   -- a staff member's page is a staff page: it goes when they do
create function app.page_handle_reserved(p_handle text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select p_handle = any (array['about', 'account', 'accounts', 'admin', 'administrator', 'api', 'app', 'apps', 'assets', 'auth', 'billing', 'blog', 'book', 'booking', 'bookings', 'careers', 'cdn', 'checkout', 'contact', 'dashboard',
      'dev', 'edit', 'email', 'faq', 'finance', 'ftp', 'guide', 'guides', 'help', 'home', 'hub', 'info', 'internal', 'invoice', 'legal', 'login', 'logout', 'mail', 'me', 'my', 'new', 'news', 'null', 'official', 'owner', 'owners', 'page', 'pages',
      'partner', 'partners', 'pay', 'payment', 'payments', 'portal', 'press', 'privacy', 'root', 'sales', 'search', 'secure', 'security', 'settings', 'shop', 'sign-in', 'sign-up', 'signin', 'signup', 'site', 'smtp', 'sso', 'staff', 'staging',
      'static', 'status', 'store', 'stores', 'support', 'system', 'team', 'terms', 'test', 'undefined', 'webmaster', 'www'])
    or coalesce(app.plan_config() #> '{page,reserved}' ? p_handle, false) $$;
-- Plain text: trimmed, control characters out, runs of blank lines closed; anything that looks like markup is refused.
create function app.page_text(p text, p_label text, p_max integer) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := nullif(btrim(regexp_replace(regexp_replace(replace(coalesce(p, ''), E'\r', ''), '[\x01-\x09\x0B-\x1F\x7F]', ' ', 'g'), E'\n{3,}', E'\n\n', 'g')), ''); w text;
begin
  if v ~ '[<>]' then raise exception '%: write plain text, without < or >.', p_label using errcode = 'P0001'; end if;
  if length(v) > p_max then raise exception '%: at most % letters. You have %.', p_label, p_max, length(v) using errcode = 'P0001'; end if;
  for w in select jsonb_array_elements_text(coalesce(app.plan_config() #> '{page,blocked_words}', '[]'::jsonb)) loop
    if w <> '' and position(regexp_replace(lower(w), '[^a-z0-9]', '', 'g') in regexp_replace(lower(coalesce(v, '')), '[^a-z0-9]', '', 'g')) > 0 then raise exception '%: the name % cannot be used here.', p_label, w using errcode = 'P0001'; end if;
  end loop;
  return v;
end $$;
create function app.page_is_live(g app.personal_page) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(g.status = 'live' and g.taken_down_at is null and coalesce((app.plan_config() #>> '{page,on}')::boolean, true) and app.page_subject_ok(g.kind, g.subject), false) $$;
create function app.page_domain_live(g app.personal_page) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(g.custom_domain is not null and g.domain_verified_at is not null and app.page_is_live(g) and app.page_allows(g.subject, 'own_domain'), false) $$;

-- ---------------------------------------------------------------- the editor
create function app.page_get(p_subject uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', coalesce((app.plan_config() #>> '{page,on}')::boolean, true), 'item_limit', app.page_item_limit(p_subject), 'own_domain', app.page_allows(p_subject, 'own_domain'),
    'badge', not app.page_allows(p_subject, 'no_badge'),
    'page', (select jsonb_build_object('handle', g.handle, 'name', g.name, 'headline', g.headline, 'bio', g.bio, 'photo_key', g.photo_key, 'items', to_jsonb(g.items), 'status', g.status, 'live', app.page_is_live(g),
        'taken_down', g.taken_down_at is not null, 'taken_down_reason', g.taken_down_reason, 'domain', case when g.custom_domain is not null then jsonb_build_object('name', g.custom_domain, 'token', g.domain_token,
          'verified', g.domain_verified_at is not null, 'checked_at', g.domain_checked_at, 'live', app.page_domain_live(g)) end) from app.personal_page g where g.subject = p_subject)) $$;

-- p: kind (first save only, from the portal the person is signed in to, never from the form), handle, name, headline, bio, items, and
-- photo_key only when a new photo was stored (null takes the photo away). The caller has checked that the session is this subject.
create function app.page_save(p_subject uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.personal_page; v_handle text := lower(btrim(coalesce(p ->> 'handle', ''))); v_name text; v_items text[]; v_limit integer := app.page_item_limit(p_subject);
begin
  if not coalesce((app.plan_config() #>> '{page,on}')::boolean, true) then raise exception 'Personal pages are switched off right now.' using errcode = 'P0001'; end if;
  select * into g from app.personal_page where subject = p_subject for update;
  if not app.page_subject_ok(coalesce(g.kind, p ->> 'kind', ''), p_subject) then raise exception 'You cannot have a page right now.' using errcode = '42501'; end if;
  if v_handle !~ '^[a-z0-9](-?[a-z0-9]){2,29}$' then raise exception 'Choose an address of 3 to 30 small letters, numbers and single dashes, like jordan-lee.' using errcode = 'P0001'; end if;
  if v_handle is distinct from g.handle then
    if app.page_handle_reserved(v_handle) or exists (select 1 from app.personal_page where handle = v_handle) then raise exception 'That address is taken. Choose another.' using errcode = 'P0001'; end if;
    if g.status = 'live' then raise exception 'Unpublish the page before you change its address: people use the old one.' using errcode = 'P0001'; end if;
    perform app.page_text(replace(v_handle, '-', ' '), 'Address', 60);
  end if;
  v_name := app.page_text(p ->> 'name', 'Name', 60);
  if length(coalesce(v_name, '')) < 2 then raise exception 'Write the name people know you by.' using errcode = 'P0001'; end if;
  select coalesce(array_agg(i order by n), '{}') into v_items from (select i, min(n) as n from jsonb_array_elements_text(coalesce(p -> 'items', '[]'::jsonb)) with ordinality as t(i, n) where btrim(i) <> '' group by i) q;
  if cardinality(v_items) > coalesce(v_limit, 200) then raise exception 'Your plan shows % on your page. Choose fewer, or upgrade.', coalesce(v_limit, 200) using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(v_items) i where length(i) > 120) or not app.page_items_ok(p_subject, v_items) then raise exception 'Choose from your own list.' using errcode = 'P0001'; end if;
  if not app.page_photo_ok(p_subject, p ->> 'photo_key') then raise exception 'Upload the photo again as a JPG, PNG or WebP.' using errcode = 'P0001'; end if;
  insert into app.personal_page as t (subject, kind, handle, name, headline, bio, photo_key, items)
  values (p_subject, p ->> 'kind', v_handle, v_name, app.page_text(p ->> 'headline', 'Headline', 100), app.page_text(p ->> 'bio', 'About', 800), case when p ? 'photo_key' then p ->> 'photo_key' else g.photo_key end, v_items)
  on conflict (subject) do update set handle = excluded.handle, name = excluded.name, headline = excluded.headline, bio = excluded.bio, photo_key = excluded.photo_key, items = excluded.items, updated_at = now();
  perform app.live_bump(array['pages']);
  return app.page_get(p_subject);
exception
  when unique_violation then raise exception 'That address is taken. Choose another.' using errcode = 'P0001';
  when check_violation then raise exception 'Upload the photo again as a JPG, PNG or WebP.' using errcode = 'P0001';
end $$;
create function app.page_publish(p_subject uuid, p_live boolean) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.personal_page;
begin
  select * into g from app.personal_page where subject = p_subject for update;
  if g.id is null then raise exception 'Save your page first.' using errcode = 'P0001'; end if;
  if p_live and g.taken_down_at is not null then raise exception 'Your page was taken down: %', coalesce(g.taken_down_reason, 'write to us and we will look at it.') using errcode = 'P0001'; end if;
  if p_live and not app.page_subject_ok(g.kind, p_subject) then raise exception 'You cannot have a page right now.' using errcode = '42501'; end if;
  update app.personal_page set status = case when p_live then 'live' else 'draft' end, updated_at = now() where id = g.id;
  perform app.live_bump(array['pages']);
  return app.page_get(p_subject);
end $$;

-- ---------------------------------------------------------------- Admin
-- p: handle or subject, on (true takes it down, false lifts it), reason
create function app.page_takedown(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_on boolean := coalesce((p ->> 'on')::boolean, true); g app.personal_page;
begin
  perform app.plan_need_admin(p_staff);
  if v_on and length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write the reason: the person sees it.' using errcode = '22023'; end if;
  update app.personal_page set taken_down_at = case when v_on then now() end, taken_down_reason = case when v_on then left(btrim(p ->> 'reason'), 300) end, status = 'draft', updated_at = now() where handle = p ->> 'handle' or subject = (p ->> 'subject')::uuid returning * into g;
  if g.id is null then raise exception 'That page was not found.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, case when v_on then 'page.takedown' else 'page.lift' end, g.subject::text, jsonb_build_object('handle', g.handle, 'reason', g.taken_down_reason));
  perform app.live_bump(array['pages']);
  return jsonb_build_object('ok', true);
end $$;
create function app.page_list() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('handle', q.handle, 'name', q.name, 'kind', q.kind, 'live', app.page_is_live(q), 'taken_down', q.taken_down_at is not null, 'reason', q.taken_down_reason, 'domain', q.custom_domain,
      'domain_live', app.page_domain_live(q), 'plan', app.plan_of(q.subject) ->> 'key', 'created_at', q.created_at) order by q.created_at desc), '[]'::jsonb)
    from (select * from app.personal_page order by created_at desc limit 500) q $$;

-- ---------------------------------------------------------------- the public page
-- The live page of a handle, or of a host that is somebody's own domain. Null: answer 404.
create function app.page_public(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('handle', g.handle, 'kind', g.kind, 'name', g.name, 'headline', g.headline, 'bio', g.bio, 'photo_key', g.photo_key, 'items', to_jsonb(g.items[1:coalesce(app.page_item_limit(g.subject), 200)]),
      'badge', not app.page_allows(g.subject, 'no_badge'), 'domain', case when app.page_domain_live(g) then g.custom_domain end, 'updated_at', g.updated_at)
    from app.personal_page g
   where app.page_is_live(g) and (g.handle = lower(p ->> 'handle') or (g.custom_domain = lower(p ->> 'host') and app.page_domain_live(g))) limit 1 $$;
-- Caddy's question before it gets a certificate or passes a visitor on (the brand's /internal/tls-allowed).
create function app.page_host_allowed(p_host text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.personal_page g where g.custom_domain = lower(p_host) and app.page_domain_live(g)) $$;
-- Whose page sent this visitor (the page's cookie): the subject, or null once the page is off.
create function app.page_ref(p_handle text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('subject', g.subject, 'kind', g.kind, 'handle', g.handle) from app.personal_page g where g.handle = lower(p_handle) and app.page_is_live(g) $$;

-- The page's form. p: handle, name, email, phone, message, visitor, rate_key (the server's salted address key).
create function app.page_lead(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.personal_page; v_email text := lower(nullif(btrim(p ->> 'email'), '')); v_phone text := nullif(btrim(p ->> 'phone'), ''); v_name text := nullif(btrim(p ->> 'name'), ''); v_message text := nullif(btrim(p ->> 'message'), '');
begin
  select * into g from app.personal_page where handle = lower(p ->> 'handle');
  if g.id is null or not app.page_is_live(g) then raise exception 'This page is not taking messages right now.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'rate_key', '') is null then raise exception 'A message needs its rate key.' using errcode = '22023'; end if;
  if not app.rate_limit('page_lead:' || (p ->> 'rate_key'), 5, interval '1 hour') or not app.rate_limit('page_lead_all:' || g.id, 100, interval '1 hour') then
    raise exception 'That is a lot of messages in a short time. Try again in an hour.' using errcode = 'P0001'; end if;
  if length(coalesce(v_name, '')) not between 2 and 120 then raise exception 'Write your name.' using errcode = 'P0001'; end if;
  if v_email is null and v_phone is null then raise exception 'Add an email address or a phone number so we can reach you.' using errcode = 'P0001'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' or length(v_email) > 254 then raise exception 'That email address does not look right. Check it and try again.' using errcode = 'P0001'; end if;
  if v_phone !~ '^\+?[0-9 ().-]{7,24}$' then raise exception 'That phone number does not look right. Include the area code.' using errcode = 'P0001'; end if;
  if length(v_message) > 2000 then raise exception 'Keep the message under 2,000 letters.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'lead_id', app.page_lead_new(g, jsonb_build_object('name', v_name, 'email', v_email, 'phone', v_phone, 'message', v_message, 'visitor', left(p ->> 'visitor', 100))));
end $$;

-- ---------------------------------------------------------------- the own domain (paid): written, proven by a TXT record, served while the plan has it
create function app.page_domain_set(p_subject uuid, p_domain text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.personal_page; v text := nullif(regexp_replace(regexp_replace(lower(btrim(coalesce(p_domain, ''))), '^https?://', ''), '[/:?#].*$', ''), '');
begin
  select * into g from app.personal_page where subject = p_subject for update;
  if g.id is null then raise exception 'Save your page first.' using errcode = 'P0001'; end if;
  if v is not null and not app.page_allows(p_subject, 'own_domain') then raise exception 'Your own web address comes with the paid plan.' using errcode = 'P0001'; end if;
  if v is not null and v !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' then raise exception 'Write your domain like www.example.com.' using errcode = 'P0001'; end if;
  if v is not null then perform app.page_text(v, 'Domain', 253); end if;
  if v is distinct from g.custom_domain then
    -- a name nobody has proven holds nobody up: whoever can add the DNS record gets it
    update app.personal_page set custom_domain = null, domain_token = null where custom_domain = v and domain_verified_at is null and id <> g.id;
    update app.personal_page set custom_domain = v, domain_token = case when v is not null then replace(gen_random_uuid()::text, '-', '') end, domain_verified_at = null, domain_checked_at = null, updated_at = now() where id = g.id;
    perform app.live_bump(array['pages']);
  end if;
  return app.page_get(p_subject);
exception when unique_violation then raise exception 'That domain is used by another page.' using errcode = 'P0001';
end $$;
-- The tick: domains to look up. TXT _page-verify.<domain> holds the token. A proven domain is looked at again each day: a lapsed one stops.
create function app.page_domains_due() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'domain', q.custom_domain, 'token', q.domain_token)), '[]'::jsonb)
    from (select * from app.personal_page where custom_domain is not null and (domain_checked_at is null or domain_checked_at < now() - case when domain_verified_at is null then interval '5 minutes' else interval '1 day' end)
          order by domain_checked_at nulls first limit 20) q $$;
-- p: id, domain, found (true, false; null: the lookup itself failed, nothing changes but the time)
create function app.page_domain_result(p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.personal_page set domain_checked_at = now(), domain_verified_at = case (p ->> 'found')::boolean when true then coalesce(domain_verified_at, now()) when false then null else domain_verified_at end
   where id = (p ->> 'id')::uuid and custom_domain = p ->> 'domain';
  perform app.live_bump(array['pages']);
end $$;

-- ---------------------------------------------------------------- grants
alter table app.personal_page enable row level security;
revoke all on app.personal_page from public, anon, authenticated, service_role;
grant select on app.personal_page to service_role;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.proname = any (array['page_owner_ok', 'page_photo_ok', 'page_allows', 'page_item_limit', 'page_items_ok', 'page_lead_new', 'page_subject_ok', 'page_handle_reserved', 'page_text', 'page_is_live', 'page_domain_live', 'page_get', 'page_save', 'page_publish',
              'page_takedown', 'page_list', 'page_public', 'page_host_allowed', 'page_ref', 'page_lead', 'page_domain_set', 'page_domains_due', 'page_domain_result']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ================================================================ 3. this brand
-- ---------------------------------------------------------------- what a page may show: active areas, and planned runs with an open slot
create or replace function app.page_items_ok(p_subject uuid, p_items text[]) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select not exists (select 1 from unnest(p_items) i where not case
    when i ~ '^area:[a-z0-9-]{1,80}$' then exists (select 1 from app.area a where a.active and a.slug = substr(i, 6))
    when i ~ '^run:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then exists (select 1 from app.run r join app.area a on a.id = r.area_id and a.active
      where r.id = substr(i, 5)::uuid and r.status = 'planned' and r.run_date > (now() at time zone 'America/Toronto')::date and app.run_open_slots(r.id) > 0)
    else false end) $$;

-- ---------------------------------------------------------------- whose lead, whose booking
alter table app.slot_booking add column via_page text check (via_page ~ '^[a-z0-9](-?[a-z0-9]){2,29}$');
comment on column app.slot_booking.via_page is 'The staff page (/p/<handle>) the advertiser came through; the person is assignee_staff_id.';

-- A second message with other words, or to another person's page, within ten minutes is a message of its own.
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$where l.kind = v_kind and l.created_at > now() - interval '10 minutes'$o$, $n$where l.kind = v_kind and l.created_at > now() - interval '10 minutes'
    and (v_kind <> 'contact' or (coalesce(l.message, '') = coalesce(v_message, '') and l.source = coalesce(nullif(left(p ->> 'source', 60), ''), 'website')))$n$);

-- A form sent after a visit to a live page: the lead and the booking (every month of a campaign) go to that person, unless somebody
-- has them already. The To-do is theirs, and the alert reaches them and the administrators, not the rest of Sales.
create function app.page_credit(p_lead uuid, p_booking uuid, p_handle text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb := app.page_ref(p_handle); v_who uuid := (v ->> 'subject')::uuid;
begin
  if v_who is null or v ->> 'kind' <> 'staff' then return; end if;
  update app.lead set owner_id = coalesce(owner_id, v_who) where id = p_lead;
  update app.slot_booking set assignee_staff_id = coalesce(assignee_staff_id, v_who), via_page = v ->> 'handle' where lead_id = p_lead;
  update app.todo set assignee_staff_id = v_who where done_at is null and kind in ('lead_reply', 'slot_request_reply') and subject_id = coalesce(p_booking, p_lead);
  delete from app.alert a using app.staff s where s.id = a.staff_id and a.created_at = now() and a.url in ('/staff/leads?lead=' || p_lead, '/staff/bookings/' || p_booking)
    and s.role = 'sales' and not s.owner and s.id <> v_who;
end $$;
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$  perform app.live_bump(array['leads', 'activity']);
  return jsonb_build_object('lead_id', v_lead$o$, $n$  perform app.page_credit(v_lead, v_booking, p ->> 'page_ref');
  perform app.live_bump(array['leads', 'activity']);
  return jsonb_build_object('lead_id', v_lead$n$);

-- The page's own form runs through the one lead rule of the site (consent, To-do, alert, the same form twice in ten minutes).
create or replace function app.page_lead_new(g app.personal_page, p jsonb) returns uuid language sql security definer set search_path = app, pg_temp as $$
  select (app.capture(jsonb_build_object('kind', 'contact', 'name', p ->> 'name', 'email', p ->> 'email', 'phone', p ->> 'phone', 'message', p ->> 'message', 'source', 'page:' || g.handle,
    'path', '/p/' || g.handle, 'visitor', p ->> 'visitor', 'page_ref', g.handle)) ->> 'lead_id')::uuid $$;

select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$'created_at', b.created_at, 'updated_at', b.updated_at,$o$, $n$'created_at', b.created_at, 'updated_at', b.updated_at, 'via_page', b.via_page,$n$);

-- ---------------------------------------------------------------- the money in the books: a plan is revenue, with its HST inside the price
insert into app.ledger_account (code, name, type, cra_line, note) values ('4020', 'Staff page plans', 'revenue', '101', 'Pro plans of the pages of sales staff') on conflict (code) do nothing;
create function app.plan_tax(p_cents bigint) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select round(p_cents * t::numeric / (10000 + t))::bigint from (select greatest(app.setting_int('tax_rate_bp', 1300), 0) t) x $$;
create function app.plan_ledger_parts(p_ref text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_array(jsonb_build_object('a', '4020', 'cents', c.amount_cents - app.plan_tax(c.amount_cents)), jsonb_build_object('a', '2100', 'cents', app.plan_tax(c.amount_cents)))
    from app.plan_charge c where c.number = p_ref $$;
select pg_temp.patch_fn('app.ledger_parts(text, text)'::regprocedure, $o$ or coalesce(b.quote_cents, 0) <= 0 then null else$o$, $n$ or coalesce(b.quote_cents, 0) <= 0 then app.plan_ledger_parts(p_ref) else$n$);
select pg_temp.patch_fn('app.recon_view()'::regprocedure, $o$and p.status = 'succeeded' and not exists (select 1 from app.slot_booking b$o$, $n$and p.status = 'succeeded' and not exists (select 1 from app.plan_charge pc where pc.number = p.reference) and not exists (select 1 from app.slot_booking b$n$);

-- the pay page of a plan's link (the slot's own view answers null for it)
create function app.plan_pay_view(p_token_sha256 text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('plan', true, 'number', c.number, 'reference', c.number, 'token', '', 'status', s.status, 'area', null, 'run_date', null, 'title', f.reason,
      'tax_cents', app.plan_tax(c.amount_cents), 'total_cents', f.amount_cents, 'held', c.status = 'void')
    from app.payment_request f join app.plan_charge c on c.number = f.reference join app.plan_subscription s on s.id = c.subscription_id where f.token_sha256 = p_token_sha256 $$;

-- ---------------------------------------------------------------- telling people
-- The emails are built by the site in the AdRunners look (src/emails/catalogue.ts plan_*): the tick reads the events not sent yet.
alter table app.plan_event add column mailed_at timestamptz;
create index plan_event_mail on app.plan_event (id) where mailed_at is null;
create or replace function app.plan_tell(p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_money text := '$' || to_char(coalesce((p ->> 'amount_cents')::bigint, 0) / 100.0, 'FM999999990.00');
begin
  if p ->> 'kind' = 'refund_due' then
    perform app.todo_open('plan_refund', (p ->> 'payment_id')::uuid, format('Refund %s for %s in Airwallex: this plan month needed no payment', v_money, p ->> 'number'), 'finance', '/staff/reconciliation', current_date, 1);
  elsif p ->> 'kind' = 'in_doubt' then
    perform app.todo_open('plan_doubt', (select c.id from app.plan_charge c where c.number = p ->> 'number'), format('Look up %s (%s) in Airwallex: no answer for a day', p ->> 'number', v_money), 'finance', '/staff/reconciliation', current_date, 1);
  end if;
end $$;
create function app.plan_mails_due(p_limit integer default 20) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(q.data || jsonb_build_object('id', q.id, 'tax_cents', app.plan_tax((q.data ->> 'amount_cents')::bigint)) order by q.id), '[]'::jsonb)
    from (select e.id, e.data from app.plan_event e where e.mailed_at is null and e.at > now() - interval '3 days' and e.kind not in ('refund_due', 'in_doubt') and nullif(e.data ->> 'email', '') is not null order by e.id limit p_limit) q $$;
create function app.plan_mails_sent(p_ids bigint[]) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.plan_event set mailed_at = now() where id = any (p_ids) and mailed_at is null $$;

-- An address a page once had stays with its person: old links and printed cards never lead to somebody else.
alter table app.personal_page add column past_handles text[] not null default '{}';
create function app.page_handle_keep() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if exists (select 1 from app.personal_page g where g.subject <> new.subject and new.handle = any (g.past_handles)) then raise exception 'That address is taken. Choose another.' using errcode = 'P0001'; end if;
  if tg_op = 'UPDATE' and new.handle <> old.handle and old.handle <> all (old.past_handles) then new.past_handles := old.past_handles || old.handle; end if;
  return new;
end $$;
create trigger page_handle_keep before insert or update of handle on app.personal_page for each row execute function app.page_handle_keep();

-- Pro is sold and renewed only while its page can be shown: pages on, the person in Sales, and the page not taken down.
create function app.page_plan_ok(p_subject uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select app.page_subject_ok('staff', p_subject) and coalesce((app.plan_config() #>> '{page,on}')::boolean, true)
    and not exists (select 1 from app.personal_page g where g.subject = p_subject and g.taken_down_at is not null) $$;
select pg_temp.patch_fn('app.plan_start(jsonb)'::regprocedure, $o$  perform pg_advisory_xact_lock(hashtextextended('plan:' || v_subject$o$, $n$  if not app.page_plan_ok(v_subject) then raise exception 'Your page is off right now, so there is nothing to pay for. Write to an Admin first.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan:' || v_subject$n$);

-- The tick, before the renewals: nobody is charged again for a page that cannot be shown (suspended, no longer in Sales, taken down,
-- pages off). The month they paid stays paid, and the page comes back with them. An open pay link closes, a month given back in full
-- ends the plan, and a plan that ran out while cards were down for longer than the grace days ends: nobody is charged months later
-- without a word. The To-dos close when their question is answered.
create function app.page_plans_check() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; s app.plan_subscription; n integer := 0;
begin
  for r in select subject, family from app.plan_subscription where source = 'card' and status in ('active', 'past_due') and not cancel_at_period_end and not app.page_plan_ok(subject) loop
    begin perform app.plan_cancel(r.subject, r.family); n := n + 1;
    exception when sqlstate 'P0001' then null; end;  -- a payment is being taken right now: the next run
  end loop;
  perform app.plan_end(u.id, 'closed') from app.plan_subscription u where u.status = 'pending' and not app.page_plan_ok(u.subject);
  for r in select u.subject, u.family from app.plan_subscription u join app.plan_charge c on c.subscription_id = u.id and c.period_no = u.periods and c.status = 'paid' join app.payment y on y.id = c.payment_id
            where u.source = 'card' and u.status in ('active', 'past_due') and y.refunded_cents >= y.captured_cents loop
    begin perform app.plan_cancel(r.subject, r.family, true); n := n + 1;
    exception when sqlstate 'P0001' then null; end;
  end loop;
  for s in select * from app.plan_subscription u where u.source = 'card' and u.status = 'active' and not u.cancel_at_period_end and not app.plan_is_live(u)
             and not exists (select 1 from app.plan_charge c where c.subscription_id = u.id and c.status = 'open') for update skip locked loop
    s := app.plan_end(s.id, 'unpaid');
    perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
  end loop;
  perform app.todo_close('plan_doubt', c.id) from app.todo t join app.plan_charge c on c.id = t.subject_id where t.kind = 'plan_doubt' and t.done_at is null
    and (c.status = 'paid' or (c.status = 'open' and c.doubt_since is null) or exists (select 1 from app.payment y where y.reference = c.number and y.status in ('succeeded', 'failed', 'canceled') and y.updated_at >= coalesce(c.doubt_since, t.created_at)));
  perform app.todo_close('plan_refund', y.id) from app.todo t join app.payment y on y.id = t.subject_id where t.kind = 'plan_refund' and t.done_at is null and y.refunded_cents >= y.captured_cents;
  return n;
end $$;

-- ---------------------------------------------------------------- what the site asks
-- The proxy: whose page a host shows (null: none), and how long a visit counts.
create function app.page_route(p_host text default null, p_via text default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('handle', (select g.handle from app.personal_page g where g.custom_domain = lower(p_host) and app.page_domain_live(g)),
    'via', app.page_ref(p_via) ->> 'handle',   -- a visit counts only for a page that is live
    'ref_days', least(greatest(coalesce((app.plan_config() #>> '{page,ref_days}')::integer, 30), 1), 365)) $$;
-- The Contact page lists every live page. The sitemap leaves out the ones with a `domain`: their canonical is there.
create function app.page_live_paths() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('handle', g.handle, 'name', g.name, 'headline', g.headline, 'updated_at', g.updated_at, 'domain', case when app.page_domain_live(g) then g.custom_domain end) order by g.name, g.handle), '[]'::jsonb) from app.personal_page g where app.page_is_live(g) $$;

-- Who gets the email of a message sent through a page.
create function app.page_lead_to(p_lead uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('email', s.email) from app.lead l join app.staff s on s.id = l.owner_id and s.active where l.id = p_lead and l.source like 'page:%' $$;

-- ---------------------------------------------------------------- the portal and the app
-- A sales staff member's own page and plan. The session is the subject: no call names another person.
create function app.my_page_do(p_staff uuid, p_name text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_old text; v_new text; v_base text; v_dom text; v jsonb;
begin
  if not app.page_subject_ok('staff', p_staff) then raise exception 'A page comes with the Sales role.' using errcode = '42501'; end if;
  select photo_key into v_old from app.personal_page where subject = p_staff;
  case p_name
    when 'my_page' then null;
    when 'page_save' then perform app.page_save(p_staff, (p - 'kind') || '{"kind": "staff"}'::jsonb);
    when 'page_publish' then perform app.page_publish(p_staff, coalesce((p ->> 'live')::boolean, false));
    when 'page_domain' then
      -- never the brand's own address, a name under it, or a look-alike
      v_dom := regexp_replace(regexp_replace(lower(btrim(coalesce(p ->> 'domain', ''))), '^https?://', ''), '[/:?#].*$', '');
      v_base := regexp_replace(regexp_replace(lower(app.setting_text('site_origin')), '^https?://(www\.)?', ''), '[/:].*$', '');
      if v_dom = v_base or v_dom like '%.' || v_base or position(split_part(v_base, '.', 1) in replace(v_dom, '-', '')) > 0 then raise exception 'That address belongs to AdRunners. Use a domain you own.' using errcode = 'P0001'; end if;
      perform app.page_domain_set(p_staff, p ->> 'domain');
    when 'page_plan' then
      case p ->> 'do' when 'cancel' then perform app.plan_cancel(p_staff); when 'resume' then perform app.plan_resume(p_staff);
        else raise exception 'That action is not available.' using errcode = 'P0001'; end case;
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
  select photo_key into v_new from app.personal_page where subject = p_staff;
  v := jsonb_build_object('mine', app.page_get(p_staff), 'plan', app.plan_view(p_staff), 'name', (select name from app.staff where id = p_staff), 'email', (select email from app.staff where id = p_staff));
  return case when v_old is distinct from v_new then v || jsonb_build_object('replaced', v_old) else v end;
end $$;

-- Admin: every sales person with their page and plan, take down, include Pro, and the settings.
create function app.staff_pages_list() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('settings', app.plan_config(), 'mrr_cents', app.plan_list() -> 'mrr_cents', 'rows', coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'active', s.active, 'sales', s.role = 'sales', 'handle', g.handle, 'live', app.page_is_live(g), 'taken_down', g.taken_down_at is not null, 'reason', g.taken_down_reason,
      'domain', g.custom_domain, 'domain_live', app.page_domain_live(g), 'plan', app.plan_of(s.id) ->> 'key', 'source', u.source, 'status', u.status, 'period_end', u.period_end, 'ending', coalesce(u.cancel_at_period_end, false), 'note', u.note)
      order by g.created_at desc nulls last, s.name), '[]'::jsonb))
    from app.staff s left join app.personal_page g on g.subject = s.id left join app.plan_subscription u on u.subject = s.id and u.family = 'site' and u.status in ('active', 'past_due')
   where (s.active and s.role = 'sales') or g.id is not null or u.id is not null $$;
create function app.staff_pages_do(p_staff uuid, p_name text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.staff; v jsonb := app.plan_config(); v_price integer;
begin
  if p_name <> 'staff_pages' and p_name <> 'page_settings' then
    select * into s from app.staff where id = (p ->> 'id')::uuid;
    if s.id is null then raise exception 'That person was not found.' using errcode = 'P0001'; end if;
  end if;
  case p_name
    when 'staff_pages' then null;
    when 'page_takedown' then perform app.page_takedown(p_staff, jsonb_build_object('subject', s.id, 'on', coalesce((p ->> 'on')::boolean, true), 'reason', p ->> 'reason'));
    when 'plan_grant' then
      if not app.page_subject_ok('staff', s.id) then raise exception 'A plan is for active staff with the Sales role.' using errcode = 'P0001'; end if;
      perform app.plan_grant(p_staff, jsonb_build_object('subject', s.id, 'plan', 'pro', 'until', p ->> 'until', 'email', s.email, 'name', s.name, 'note', p ->> 'note'));
    when 'plan_grant_end' then perform app.plan_grant_end(p_staff, jsonb_build_object('subject', s.id));
    when 'page_settings' then
      if coalesce(p ->> 'price', '') !~ '^[0-9]{1,4}(\.[0-9]{1,2})?$' or (p ->> 'price')::numeric < 1 then raise exception 'Write the Pro price in dollars, like 15.' using errcode = 'P0001'; end if;
      if coalesce(p ->> 'items', '') !~ '^[0-9]{1,3}$' or (p ->> 'items')::integer not between 1 and 200 then raise exception 'The free page shows 1 to 200 items.' using errcode = 'P0001'; end if;
      if coalesce(p ->> 'ref_days', '') !~ '^[0-9]{1,3}$' or (p ->> 'ref_days')::integer not between 1 and 365 then raise exception 'A visit counts for 1 to 365 days.' using errcode = 'P0001'; end if;
      v_price := round((p ->> 'price')::numeric * 100);
      v := v || jsonb_build_object('on', coalesce((p ->> 'plans_on')::boolean, false), 'plans', (select jsonb_agg(case x ->> 'key' when 'pro' then jsonb_set(x, '{price_cents}', to_jsonb(v_price)) when 'free' then jsonb_set(x, '{limits,items}', to_jsonb((p ->> 'items')::integer)) else x end order by n)
          from jsonb_array_elements(v -> 'plans') with ordinality t(x, n)),
        'page', (v -> 'page') || jsonb_build_object('on', coalesce((p ->> 'pages_on')::boolean, false), 'ref_days', (p ->> 'ref_days')::integer,
          'reserved', (select coalesce(jsonb_agg(distinct w), '[]'::jsonb) from regexp_split_to_table(lower(left(p ->> 'reserved', 2000)), '[^a-z0-9-]+') w where w <> ''),
          'blocked_words', (select coalesce(jsonb_agg(distinct btrim(w)), '[]'::jsonb) from regexp_split_to_table(lower(left(p ->> 'blocked_words', 2000)), '[,\n\r]+') w where length(regexp_replace(w, '[^a-z0-9]', '', 'g')) >= 3)));
      perform app.plan_settings_set(p_staff, v);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
  return app.staff_pages_list();
exception when sqlstate '22023' then raise exception '%', sqlerrm using errcode = 'P0001';  -- the shared rules' own words, shown as they are
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:booking_note' then$o$,
  $n$    when 'staff_read:my_page', 'staff_do:page_save', 'staff_do:page_publish', 'staff_do:page_domain', 'staff_do:page_plan' then return app.my_page_do(p_staff, p_name, p);
    when 'admin_read:staff_pages', 'admin_do:page_takedown', 'admin_do:plan_grant', 'admin_do:plan_grant_end', 'admin_do:page_settings' then return app.staff_pages_do(p_staff, p_name, p);
    when 'staff_do:booking_note' then$n$);

-- ---------------------------------------------------------------- grants
-- The web server calls only the functions pinned in db/tests/02_security.sql. The rest run inside the door or inside these.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and (p.proname like 'plan\_%' or p.proname like 'page\_%' or p.proname in ('my_page_do', 'staff_pages_list', 'staff_pages_do')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.plan_start(jsonb), app.plan_settle(text), app.plan_sweep(), app.plan_renew_claim(integer), app.plan_renew_result(jsonb), app.plan_pay_view(text), app.plan_mails_due(integer), app.plan_mails_sent(bigint[]),
  app.page_plans_check(), app.page_public(jsonb), app.page_host_allowed(text), app.page_route(text, text), app.page_live_paths(), app.page_lead(jsonb), app.page_lead_to(uuid), app.page_domains_due(), app.page_domain_result(jsonb) to service_role;

update app.schema_marker set version = 88, applied_at = now();
