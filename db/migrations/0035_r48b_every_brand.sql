-- Release R48b: the every-brand list that applies to AdRunners (owner port list 2026-11-20), ported from the Zillions
-- migration 0053 and the Ajar migration 0074 and adapted to advertisers, slot bookings and runs.
--   1. Notification choices for advertisers and staff: topic by channel, quiet hours, at once or a daily or weekly
--      digest. Security, agreements, money and booking confirmations cannot be switched off.
--   2. "We have updated our terms": one click, per kind of person, logged.
--   3. Data checks on advertisers (missing name or phone, postal code outside the regions we serve, name that does not
--      match the signed terms), blocking or warning, fixed in place.
--   4. Evidence for every fee (the late-booking fee and the part kept on a cancellation), attached by itself where it
--      can be, else a Finance To-do; Admin override with a reason; the card dispute kit and its deadline To-dos.
--   5. Lead sources and repeat leads merged in one step.
--   6. The monthly social content calendar with a staff approval queue (nothing is marked posted before approval).
--   7. Rewards: the birthday credit as a promo code the advertiser redeems with one button.
--   8. The rest of R2: view as an advertiser (read only), account merge, data exports, receipts and invoices as PDF.
-- Not ported, on purpose: tips and staff rewards (no AdRunners staff member delivers in person yet; they arrive with
-- R3, distributors and runs), merch kits (AdRunners has no merch), web push (needs the push keys).

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
create temp table before_fns on commit drop as select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app';

-- ================================================================ 1. notification choices
create table app.notify_topic (
  audience text not null check (audience in ('advertiser', 'staff')),
  topic    text not null check (topic ~ '^[a-z_]{3,20}$'),
  label    text not null check (length(label) between 3 and 80),
  hint     text not null check (length(hint) between 3 and 200),
  locked   boolean not null default false,
  channels text[] not null default '{email}',
  sort     integer not null default 0,
  primary key (audience, topic)
);
insert into app.notify_topic (audience, topic, label, hint, locked, channels, sort) values
  ('advertiser', 'security', 'Sign-in and security', 'Sign-in links, new sign-ins and changes to your account.', true, '{email,push,text}', 1),
  ('advertiser', 'money', 'Payments, receipts and refunds', 'Payments, receipts, fees, refunds and balances.', true, '{email,push,text}', 2),
  ('advertiser', 'legal', 'Terms and agreements', 'Changes to the terms and anything you signed.', true, '{email}', 3),
  ('advertiser', 'booking', 'Booking confirmations', 'Your slot is booked, or we had to cancel it.', true, '{email,push,text}', 4),
  ('advertiser', 'quotes', 'Quotes', 'A quote is ready, ends soon or has ended.', false, '{email,push,text}', 5),
  ('advertiser', 'proofs', 'Proofs and artwork', 'A proof is ready to approve, and reminders for your artwork.', false, '{email,push,text}', 6),
  ('advertiser', 'runs', 'Your run', 'Your run starts and is finished.', false, '{email,push}', 7),
  ('advertiser', 'changes', 'Changes you asked for', 'Answers to changes, extra runs and cancellations.', false, '{email,push}', 8),
  ('advertiser', 'rewards', 'Offers and rewards', 'Discount codes, game prizes and your birthday credit.', false, '{email,push}', 9),
  ('staff', 'system', 'Access and site health', 'Your access, site problems and failed jobs.', true, '{email}', 1),
  ('staff', 'money', 'Money', 'Payments, refunds, card disputes and evidence for fees.', true, '{email}', 2),
  ('staff', 'work', 'Requests and work', 'New requests, approvals, proofs and the daily digests.', false, '{email}', 3),
  ('staff', 'team', 'Team', 'Academy reminders and the monthly content plan.', false, '{email}', 4);

create table app.notify_pref (
  who        text not null check (who ~ '^[a-z]+:.+$' and length(who) <= 340),
  topic      text not null,
  channel    text not null check (channel in ('email', 'push', 'text')),
  enabled    boolean not null,
  updated_at timestamptz not null default now(),
  primary key (who, topic, channel)
);
create table app.notify_profile (
  who            text primary key check (who ~ '^[a-z]+:.+$' and length(who) <= 340),
  cadence        text not null default 'instant' check (cadence in ('instant', 'daily', 'weekly')),
  quiet_on       boolean not null default true,
  quiet_from     integer not null default 1260 check (quiet_from between 0 and 1439),
  quiet_until    integer not null default 480 check (quiet_until between 0 and 1439),
  digest_sent_at timestamptz,
  updated_at     timestamptz not null default now()
);
create table app.notify_token (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  who          text not null unique,
  created_at   timestamptz not null default now()
);
-- one secret of this database: the link to a person's choices is made from it, so the link never carries an address
create table app.notify_secret (id boolean primary key default true check (id), secret bytea not null);
insert into app.notify_secret (secret) values (sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')));
alter table app.notice add column held_for text;
create index notice_held on app.notice (held_for) where held_for is not null and state = 'queued';

create function app.nwho(p_audience text, p_email text) returns text language sql immutable set search_path = '' as $$
  select p_audience || ':' || lower(btrim(p_email)) $$;

-- Which kind of person a notice or email is for and which topic it belongs to. A code nobody classed has no topic, so
-- it always goes (db/tests/24_r48b.sql checks every code of the catalogue that the server sends as a notice).
create function app.notify_class(p_code text, out audience text, out topic text, out locked boolean) language plpgsql stable set search_path = '' as $$
begin
  audience := case when p_code like 'staff\_%' then 'staff' when p_code like 'advertiser\_%' or p_code like 'account\_%' then 'advertiser' end;
  topic := case audience
    when 'advertiser' then case
      when p_code like 'account\_%' then 'security'
      when p_code in ('advertiser_payment_received', 'advertiser_payment_failed', 'advertiser_refund_issued', 'advertiser_balance_overdue', 'advertiser_cancellation_confirmed', 'advertiser_fee_charged') then 'money'
      when p_code = 'advertiser_terms_signed' or p_code = 'advertiser_terms_updated' then 'legal'
      when p_code in ('advertiser_booking_confirmed', 'advertiser_booking_cancelled_by_us') then 'booking'
      when p_code like 'advertiser\_quote\_%' then 'quotes'
      when p_code in ('advertiser_proof_ready', 'advertiser_artwork_reminder') then 'proofs'
      when p_code in ('advertiser_run_started', 'advertiser_run_done') then 'runs'
      when p_code like 'advertiser\_change\_%' or p_code = 'advertiser_extension_approved' then 'changes'
      when p_code in ('advertiser_game_code', 'advertiser_game_code_reminder', 'advertiser_promo_last_day', 'advertiser_birthday_credit') then 'rewards'
    end
    when 'staff' then case
      when p_code in ('staff_site_alert', 'staff_site_recovered', 'staff_job_failed') then 'system'
      when p_code in ('staff_quote_paid', 'staff_payment_failed', 'staff_ledger_statement', 'staff_dispute_due', 'staff_fee_evidence_needed') then 'money'
      when p_code in ('staff_social_plan_ready') then 'team'
      else 'work' end
  end;
  select n.locked into locked from app.notify_topic n where n.audience = notify_class.audience and n.topic = notify_class.topic;
  if locked is null then topic := null; locked := true; end if;
end $$;

create function app.notify_allows(p_audience text, p_code text, p_to text, p_channel text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare c record; v boolean;
begin
  select * into c from app.notify_class(p_code);
  if c.topic is null or c.locked or p_to is null or c.audience is distinct from p_audience then return true; end if;
  select enabled into v from app.notify_pref where who = app.nwho(c.audience, p_to) and topic = c.topic and channel = p_channel;
  return coalesce(v, true);
end $$;

-- When a person's quiet hours end (Toronto time), or null when it is not quiet for them now.
create function app.quiet_end(p_who text, p_at timestamptz default now()) returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare pr app.notify_profile; v_local timestamp := p_at at time zone 'America/Toronto'; m integer; v_day date;
begin
  select * into pr from app.notify_profile where who = p_who;
  if pr.who is null then pr.quiet_on := true; pr.quiet_from := 1260; pr.quiet_until := 480; end if;
  if not pr.quiet_on or pr.quiet_from = pr.quiet_until then return null; end if;
  m := extract(hour from v_local)::integer * 60 + extract(minute from v_local)::integer;
  v_day := v_local::date;
  if pr.quiet_from > pr.quiet_until then
    if m >= pr.quiet_from then v_day := v_day + 1; elsif m >= pr.quiet_until then return null; end if;
  elsif m < pr.quiet_from or m >= pr.quiet_until then return null;
  end if;
  return (v_day + make_interval(mins => pr.quiet_until)) at time zone 'America/Toronto';
end $$;

-- The gate in front of the notice emails (the tick calls it before it reads what is due). A notice for a topic the
-- advertiser switched off by email is closed without an email (it still shows on their request page and account), and
-- one for a person on a digest is held for the next digest. Urgent and locked notices always go at once.
create function app.notice_gate() returns integer language plpgsql security definer set search_path = '' as $$
declare r record; c record; v_who text; v_cad text; v_n integer := 0;
begin
  update app.notice set held_for = null where held_for is not null and state = 'queued'
     and coalesce((select p.cadence from app.notify_profile p where p.who = held_for), 'instant') = 'instant';
  for r in select n.id, n.code, n.urgent, ad.email from app.notice n join app.advertiser ad on ad.id = n.advertiser_id
            where n.state = 'queued' and n.audience = 'advertiser' and n.held_for is null and ad.email is not null loop
    select * into c from app.notify_class(r.code);
    continue when c.topic is null or c.locked or c.audience <> 'advertiser';
    v_who := app.nwho('advertiser', r.email);
    if not app.notify_allows('advertiser', r.code, r.email, 'email') then
      update app.notice set state = 'done', sent_at = now() where id = r.id;
      v_n := v_n + 1;
      continue;
    end if;
    v_cad := coalesce((select cadence from app.notify_profile where who = v_who), 'instant');
    if v_cad <> 'instant' and not r.urgent then update app.notice set held_for = v_who where id = r.id; v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;
select pg_temp.patch_fn('app.notices_due(integer)'::regprocedure, $o$where n.state = 'queued' order by n.created_at limit$o$, $n$where n.state = 'queued' and n.held_for is null order by n.created_at limit$n$);
select pg_temp.patch_fn('app.notices_due(integer)'::regprocedure, $o$'phone', case when n.audience = 'advertiser' and n.urgent and$o$, $n$'phone', case when n.audience = 'advertiser' and n.urgent and app.notify_allows('advertiser', n.code, ad.email, 'text') and$n$);

-- The digest: once a day (from 8 in the morning, Toronto) each advertiser on a digest gets one email naming what was
-- held; weekly people get theirs on Monday. The held notices are closed and the codes returned for the server to write.
create function app.notify_digest_take(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_local timestamp := p_now at time zone 'America/Toronto'; v_cad text; v_sent timestamptz; v_out jsonb := '[]'::jsonb; v_items jsonb; v_ids uuid[];
begin
  for r in select n.held_for as who, min(ad.email) as email, min(n.created_at) as oldest from app.notice n join app.advertiser ad on ad.id = n.advertiser_id
            where n.held_for is not null and n.state = 'queued' group by n.held_for loop
    select cadence, digest_sent_at into v_cad, v_sent from app.notify_profile where who = r.who;
    continue when coalesce(v_cad, 'instant') = 'instant' or extract(hour from v_local) < 8;
    continue when v_sent is not null and (v_sent at time zone 'America/Toronto')::date = v_local::date;
    continue when v_cad = 'weekly' and extract(isodow from v_local) <> 1 and r.oldest > p_now - interval '7 days';
    select coalesce(jsonb_agg(jsonb_build_object('code', n.code, 'number', b.number, 'at', n.created_at) order by n.created_at), '[]'::jsonb), array_agg(n.id) into v_items, v_ids
      from (select * from app.notice where held_for = r.who and state = 'queued' order by created_at limit 30) n left join app.slot_booking b on b.id = n.booking_id;
    update app.notice set state = 'done', sent_at = p_now where id = any (v_ids);
    update app.notify_profile set digest_sent_at = p_now where who = r.who;
    v_out := v_out || jsonb_build_object('who', r.who, 'to', r.email, 'cadence', v_cad, 'items', v_items, 'day', v_local::date);
  end loop;
  return v_out;
end $$;

-- The link to a person's choices. The token is made from the database's secret, so the same person always gets the
-- same link, and only its hash is kept.
create function app.notify_token(p_audience text, p_email text) returns text language plpgsql security definer set search_path = '' as $$
declare v_who text := app.nwho(p_audience, p_email); v text;
begin
  if p_audience not in ('advertiser', 'staff') or p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return null; end if;
  v := encode(sha256((select secret from app.notify_secret) || convert_to(v_who, 'UTF8')), 'hex');
  insert into app.notify_token (token_sha256, who) values (encode(sha256(convert_to(v, 'UTF8')), 'hex'), v_who) on conflict do nothing;
  return v;
end $$;

create function app.notify_view_who(p_who text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('audience', split_part(p_who, ':', 1),
    'profile', coalesce((select jsonb_build_object('cadence', cadence, 'quiet_on', quiet_on, 'quiet_from', quiet_from, 'quiet_until', quiet_until) from app.notify_profile where who = p_who),
                        jsonb_build_object('cadence', 'instant', 'quiet_on', true, 'quiet_from', 1260, 'quiet_until', 480)),
    'topics', (select coalesce(jsonb_agg(jsonb_build_object('topic', t.topic, 'label', t.label, 'hint', t.hint, 'locked', t.locked, 'channels', to_jsonb(t.channels),
        'on', (select coalesce(jsonb_object_agg(ch, coalesce((select enabled from app.notify_pref p where p.who = p_who and p.topic = t.topic and p.channel = ch), true)), '{}'::jsonb) from unnest(t.channels) ch)) order by t.sort), '[]'::jsonb)
      from app.notify_topic t where t.audience = split_part(p_who, ':', 1))) $$;

create function app.notify_save_who(p_who text, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare t app.notify_topic; ch text; v_on boolean; v_from integer; v_until integer; v_cad text := coalesce(nullif(p ->> 'cadence', ''), 'instant');
begin
  if v_cad not in ('instant', 'daily', 'weekly') then raise exception 'Choose at once, daily or weekly.' using errcode = 'P0001'; end if;
  v_from := split_part(coalesce(nullif(p ->> 'quiet_from', ''), '21:00'), ':', 1)::integer * 60 + split_part(coalesce(nullif(p ->> 'quiet_from', ''), '21:00'), ':', 2)::integer;
  v_until := split_part(coalesce(nullif(p ->> 'quiet_until', ''), '08:00'), ':', 1)::integer * 60 + split_part(coalesce(nullif(p ->> 'quiet_until', ''), '08:00'), ':', 2)::integer;
  if v_from not between 0 and 1439 or v_until not between 0 and 1439 then raise exception 'Give the quiet hours as times, like 21:00 and 08:00.' using errcode = 'P0001'; end if;
  insert into app.notify_profile (who, cadence, quiet_on, quiet_from, quiet_until) values (p_who, v_cad, coalesce(p ->> 'quiet_on', '') in ('on', 'true', '1'), v_from, v_until)
  on conflict (who) do update set cadence = excluded.cadence, quiet_on = excluded.quiet_on, quiet_from = excluded.quiet_from, quiet_until = excluded.quiet_until, updated_at = now();
  for t in select * from app.notify_topic where audience = split_part(p_who, ':', 1) and not locked loop
    foreach ch in array t.channels loop
      v_on := coalesce(p ->> ('t_' || t.topic || '_' || ch), '') in ('on', 'true', '1');
      insert into app.notify_pref (who, topic, channel, enabled) values (p_who, t.topic, ch, v_on)
      on conflict (who, topic, channel) do update set enabled = excluded.enabled, updated_at = now() where app.notify_pref.enabled is distinct from excluded.enabled;
    end loop;
  end loop;
  insert into app.audit_log (actor, action, subject, detail) values (split_part(p_who, ':', 1), 'notify_save', encode(sha256(convert_to(p_who, 'UTF8')), 'hex'), jsonb_build_object('cadence', v_cad));
  return jsonb_build_object('ok', true);
exception when invalid_text_representation or datetime_field_overflow then
  raise exception 'Give the quiet hours as times, like 21:00 and 08:00.' using errcode = 'P0001';
end $$;

create function app.notify_by_token(p_token text, p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_who text;
begin
  select who into v_who from app.notify_token where token_sha256 = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if v_who is null then return null; end if;
  if p is not null then perform app.notify_save_who(v_who, p); end if;
  return app.notify_view_who(v_who);
end $$;
-- the signed-in advertiser (by the auth id of their account)
create function app.advertiser_notify(p_auth uuid, p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text; v_who text;
begin
  select email into v_email from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null;
  if v_email is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  v_who := app.nwho('advertiser', v_email);
  if p is not null then perform app.notify_save_who(v_who, p); end if;
  return app.notify_view_who(v_who) || jsonb_build_object('token', app.notify_token('advertiser', v_email));
end $$;
create function app.staff_notify(p_staff uuid, p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_who text := (select app.nwho('staff', email) from app.staff where id = p_staff and active);
begin
  if v_who is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if p is not null then perform app.notify_save_who(v_who, p); end if;
  return app.notify_view_who(v_who);
end $$;

-- ================================================================ 2. terms updated
create table app.terms_version (
  audience     text not null check (audience in ('advertiser', 'staff')),
  version      integer not null check (version >= 1),
  summary      text not null check (length(summary) between 10 and 600),
  url          text not null check (url ~ '^/[a-z0-9/_#-]*$'),
  published_at timestamptz not null default now(),
  published_by uuid references app.staff (id) on delete set null,
  primary key (audience, version)
);
create index terms_version_by on app.terms_version (published_by);
create table app.terms_accept (
  who       text not null,
  audience  text not null,
  version   integer not null,
  at        timestamptz not null default now(),
  via       text not null default 'popup' check (via in ('popup', 'signup')),
  primary key (who, audience, version),
  foreign key (audience, version) references app.terms_version (audience, version)
);
create index terms_accept_version on app.terms_accept (audience, version);
insert into app.terms_version (audience, version, summary, url) values
  ('advertiser', 1, 'The terms in force when the new site opened.', '/terms'), ('staff', 1, 'The staff rules in force when the new site opened.', '/terms');

-- The newest terms this person has not agreed to yet, or null. Version 1 is the starting point and asks nothing, and a
-- person who joined after a version was published agreed to it when they joined.
create function app.terms_pending(p_audience text, p_email text, p_since timestamptz default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('audience', v.audience, 'version', v.version, 'summary', v.summary, 'url', v.url, 'published', to_char(v.published_at at time zone 'America/Toronto', 'FMMonth FMDD, YYYY'))
    from app.terms_version v
   where v.audience = p_audience and v.version > 1 and p_email is not null
     and v.version = (select max(version) from app.terms_version where audience = p_audience)
     and (p_since is null or p_since < v.published_at)
     and not exists (select 1 from app.terms_accept a where a.who = app.nwho(p_audience, p_email) and a.audience = v.audience and a.version = v.version) $$;
create function app.terms_accept(p_audience text, p_email text, p_version integer) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if p_email is null or not exists (select 1 from app.terms_version where audience = p_audience and version = p_version) then raise exception 'Those terms were not found.' using errcode = 'P0001'; end if;
  insert into app.terms_accept (who, audience, version) values (app.nwho(p_audience, p_email), p_audience, p_version) on conflict do nothing;
  if found then
    insert into app.audit_log (actor, action, subject, detail) values (p_audience, 'terms_accept', encode(sha256(convert_to(app.nwho(p_audience, p_email), 'UTF8')), 'hex'), jsonb_build_object('audience', p_audience, 'version', p_version));
  end if;
  return jsonb_build_object('ok', true);
end $$;
-- Admin publishes new terms for one kind of person. The addresses to email come back for the server to write to (each
-- gets one email); everyone of that kind sees the pop-up.
create function app.terms_publish(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_aud text := p ->> 'audience'; v_sum text := btrim(coalesce(p ->> 'summary', '')); v_ver integer; v_mail jsonb;
begin
  if v_aud not in ('advertiser', 'staff') then raise exception 'Choose who the terms are for.' using errcode = 'P0001'; end if;
  if length(v_sum) < 10 then raise exception 'Say in a sentence or two what changed.' using errcode = 'P0001'; end if;
  select coalesce(max(version), 0) + 1 into v_ver from app.terms_version where audience = v_aud;
  insert into app.terms_version (audience, version, summary, url, published_by) values (v_aud, v_ver, left(v_sum, 600), coalesce(nullif(p ->> 'url', ''), '/terms'), p_staff);
  select coalesce(jsonb_agg(e), '[]'::jsonb) into v_mail from (
    select email as e from app.advertiser where v_aud = 'advertiser' and email is not null and not blocked and deleted_at is null
    union select email from app.staff where v_aud = 'staff' and active) x;
  return jsonb_build_object('ok', true, 'version', v_ver, 'audience', v_aud, 'summary', left(v_sum, 600), 'emails', v_mail);
end $$;
create function app.terms_admin() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('audience', v.audience, 'version', v.version, 'summary', v.summary, 'published_at', v.published_at,
      'accepted', (select count(*) from app.terms_accept a where a.audience = v.audience and a.version = v.version)) order by v.published_at desc, v.audience), '[]'::jsonb) from app.terms_version v $$;
create function app.advertiser_terms(p_auth uuid, p_accept jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.advertiser;
begin
  select * into a from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null;
  if a.id is null then return null; end if;
  if p_accept is not null then perform app.terms_accept('advertiser', a.email, (p_accept ->> 'version')::integer); end if;
  return app.terms_pending('advertiser', a.email, a.created_at);
end $$;
create function app.staff_terms(p_staff uuid, p_accept jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.staff;
begin
  select * into s from app.staff where id = p_staff and active;
  if s.id is null then return null; end if;
  if p_accept is not null then perform app.terms_accept('staff', s.email, (p_accept ->> 'version')::integer); end if;
  return app.terms_pending('staff', s.email, s.created_at);
end $$;

-- ================================================================ 3. data checks
alter table app.advertiser add column postal_code text check (postal_code is null or postal_code ~ '^[A-Z][0-9][A-Z] ?[0-9][A-Z][0-9]$'),
  add column birth_month smallint check (birth_month between 1 and 12), add column birth_day smallint check (birth_day between 1 and 31);
create table app.data_check_seen (
  who         text not null,
  code        text not null,
  fingerprint text not null,
  until       timestamptz not null,
  primary key (who, code)
);
create function app.postal_province(p_postal text) returns text language sql immutable set search_path = '' as $$
  select case upper(left(btrim(coalesce(p_postal, '')), 1)) when 'A' then 'NL' when 'B' then 'NS' when 'C' then 'PE' when 'E' then 'NB' when 'G' then 'QC' when 'H' then 'QC' when 'J' then 'QC'
    when 'K' then 'ON' when 'L' then 'ON' when 'M' then 'ON' when 'N' then 'ON' when 'P' then 'ON' when 'R' then 'MB' when 'S' then 'SK' when 'T' then 'AB' when 'V' then 'BC' when 'Y' then 'YT' when 'X' then 'NT' end $$;

-- Every open issue on one advertiser: blocking (the work cannot go on until it is fixed) or a warning (can be set aside for 30 days).
create function app.advertiser_checks(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := '[]'::jsonb; a app.advertiser; v_signed text; v_active boolean;
begin
  select * into a from app.advertiser where id = p_id and not blocked and deleted_at is null;
  if a.id is null then return v; end if;
  v_active := exists (select 1 from app.slot_booking where advertiser_id = a.id and status in ('quoted', 'booked', 'artwork_ok'));
  if nullif(btrim(coalesce(a.contact_name, '')), '') is null then
    v := v || jsonb_build_object('code', 'advertiser_name', 'level', case when v_active then 'blocking' else 'warning' end, 'title', 'Add your name',
      'text', 'Your name goes on your quote, your receipt and the agreement you sign.', 'field', 'name', 'label', 'Full name', 'value', '');
  end if;
  if a.phone is null or app.phone_e164(a.phone) is null then
    v := v || jsonb_build_object('code', 'advertiser_phone', 'level', 'warning', 'title', case when a.phone is null then 'Add a phone number' else 'Check your phone number' end,
      'text', 'We call or text only about your run: a proof to approve, or a change to the delivery day.', 'field', 'phone', 'label', 'Mobile number', 'value', coalesce(a.phone, ''));
  end if;
  if a.postal_code is not null and (app.postal_province(a.postal_code) is distinct from 'ON' or not exists (select 1 from app.area_fsa f where f.fsa = left(upper(a.postal_code), 3))) then
    v := v || jsonb_build_object('code', 'advertiser_postal', 'level', 'warning', 'title', 'Check your postal code',
      'text', case when app.postal_province(a.postal_code) is distinct from 'ON' then 'That postal code is not in Ontario. We deliver in the Greater Toronto Area.' else 'We do not deliver to that postal code yet. Check it, or ask us about your area.' end,
      'field', 'postal_code', 'label', 'Business postal code', 'value', a.postal_code);
  end if;
  select s.signed_name into v_signed from app.signature s join app.sign_request q on q.id = s.sign_request_id where q.party_id = a.id order by s.signed_at desc limit 1;
  if v_signed is not null and nullif(btrim(coalesce(a.contact_name, '')), '') is not null
     and not exists (select 1 from regexp_split_to_table(lower(a.contact_name), '\s+') w where length(w) >= 2 and lower(v_signed) like '%' || w || '%') then
    v := v || jsonb_build_object('code', 'advertiser_name_mismatch', 'level', 'warning', 'title', 'Your name does not match your signed terms',
      'text', 'You signed as "' || v_signed || '" and your account says "' || a.contact_name || '". Update the name on your account if it is wrong.', 'field', 'name', 'label', 'Full name', 'value', a.contact_name);
  end if;
  return v;
end $$;
-- The signed-in advertiser's own pop-up: their checks without the warnings they set aside.
create function app.advertiser_data_checks(p_auth uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select id, email from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null)
  select coalesce(jsonb_agg(e), '[]'::jsonb) from me, jsonb_array_elements(app.advertiser_checks(me.id)) e
   where not exists (select 1 from app.data_check_seen d where d.who = app.nwho('advertiser', me.email) and d.code = e ->> 'code' and d.until > now() and d.fingerprint = coalesce(e ->> 'value', '')) $$;
create function app.advertiser_data_fix(p_auth uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.advertiser; v_code text := p ->> 'code'; v_val text := btrim(coalesce(p ->> 'value', '')); v_phone text;
begin
  select * into a from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null;
  if a.id is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  if p ->> 'what' = 'later' then
    if not exists (select 1 from jsonb_array_elements(app.advertiser_data_checks(p_auth)) e where e ->> 'code' = v_code and e ->> 'level' = 'warning') then raise exception 'This one cannot be set aside.' using errcode = 'P0001'; end if;
    insert into app.data_check_seen (who, code, fingerprint, until) values (app.nwho('advertiser', a.email), v_code, v_val, now() + interval '30 days')
    on conflict (who, code) do update set fingerprint = excluded.fingerprint, until = excluded.until;
    return jsonb_build_object('ok', true);
  end if;
  if v_code = 'advertiser_phone' then
    v_phone := app.phone_e164(v_val);
    if v_phone is null then raise exception 'Give a phone number with its area code.' using errcode = 'P0001'; end if;
    update app.advertiser set phone = v_phone, updated_at = now() where id = a.id;
  elsif v_code in ('advertiser_name', 'advertiser_name_mismatch') then
    if length(v_val) < 2 then raise exception 'Give your name.' using errcode = 'P0001'; end if;
    update app.advertiser set contact_name = left(v_val, 120), updated_at = now() where id = a.id;
  elsif v_code = 'advertiser_postal' then
    if upper(v_val) !~ '^[A-Z][0-9][A-Z] ?[0-9][A-Z][0-9]$' then raise exception 'Give the postal code like M5V 2T6.' using errcode = 'P0001'; end if;
    update app.advertiser set postal_code = upper(v_val), updated_at = now() where id = a.id;
  else raise exception 'This one is fixed on its own page.' using errcode = 'P0001';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values ('advertiser', 'data_fix', a.id::text, jsonb_build_object('code', v_code));
  return jsonb_build_object('ok', true);
end $$;
-- Staff: every advertiser with an open issue.
create function app.data_checks_view() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('advertisers', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', coalesce(a.business_name, a.contact_name, a.email), 'email', a.email, 'checks', app.advertiser_checks(a.id)) order by a.created_at desc), '[]'::jsonb)
    from app.advertiser a where a.blocked = false and a.deleted_at is null and app.advertiser_checks(a.id) <> '[]'::jsonb)) $$;
-- One reminder a day at most, naming what to fix; the server writes the email.
create function app.data_check_remind(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.advertiser; v jsonb;
begin
  select * into a from app.advertiser where id = (p ->> 'id')::uuid and email is not null;
  if a.id is null then raise exception 'That advertiser was not found.' using errcode = 'P0001'; end if;
  v := app.advertiser_checks(a.id);
  if v = '[]'::jsonb then raise exception 'Nothing is open for this advertiser.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'to', a.email, 'name', coalesce(a.contact_name, a.business_name, ''), 'items', (select jsonb_agg(e ->> 'title') from jsonb_array_elements(v) e), 'day', current_date);
end $$;
create function app.account_extras(p_auth uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_postal text := nullif(upper(btrim(coalesce(p ->> 'postal_code', ''))), ''); v_m smallint; v_d smallint; a app.advertiser;
begin
  select * into a from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null;
  if a.id is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  if v_postal is not null and v_postal !~ '^[A-Z][0-9][A-Z] ?[0-9][A-Z][0-9]$' then raise exception 'Give the postal code like M5V 2T6.' using errcode = 'P0001'; end if;
  v_m := nullif(p ->> 'birth_month', '')::smallint; v_d := nullif(p ->> 'birth_day', '')::smallint;
  if (v_m is null) <> (v_d is null) then raise exception 'Give both the month and the day of your birthday, or leave both empty.' using errcode = 'P0001'; end if;
  if v_m is not null and v_d > extract(day from (make_date(2024, v_m, 1) + interval '1 month - 1 day')) then raise exception 'That day is not in that month.' using errcode = 'P0001'; end if;
  update app.advertiser set postal_code = v_postal, birth_month = v_m, birth_day = v_d, updated_at = now() where id = a.id;
  return jsonb_build_object('ok', true);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'Check the month and the day.' using errcode = 'P0001';
end $$;

-- ================================================================ 4. evidence for every fee, and the card dispute kit
insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('fee_evidence', 'A fee has no evidence', 'money', array['admin', 'finance'], 'normal', 'money', false, 'Add the evidence, or an Admin lets it through with a reason.'),
  ('dispute_due', 'A card dispute needs an answer', 'money', array['admin', 'finance'], 'urgent', 'money', true, 'Print the dispute kit and send it to the card provider.'),
  ('social_plan', 'The next content plan is ready', 'marketing', array['admin', 'sales'], 'digest', 'team', false, null)
on conflict (rule) do nothing;
create table app.booking_fee (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid not null references app.slot_booking (id) on delete cascade,
  kind           text not null check (kind in ('late_booking', 'cancellation')),
  amount_cents   integer not null check (amount_cents >= 0),
  change_ask_id  uuid references app.change_ask (id) on delete set null,
  evidence_state text not null default 'blocked' check (evidence_state in ('ok', 'blocked', 'override')),
  override_reason text,
  override_by    uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (booking_id, kind)
);
create index booking_fee_change on app.booking_fee (change_ask_id);
create index booking_fee_override_by on app.booking_fee (override_by);
create table app.fee_evidence (
  id        uuid primary key default gen_random_uuid(),
  fee_id    uuid not null references app.booking_fee (id) on delete cascade,
  kind      text not null check (kind in ('terms', 'quote', 'request', 'payment', 'proof', 'artwork', 'note')),
  ref       text not null,
  note      text check (note is null or length(note) between 10 and 1000),
  auto      boolean not null default false,
  added_by  uuid references app.staff (id) on delete set null,
  at        timestamptz not null default now(),
  unique (fee_id, kind, ref)
);
create index fee_evidence_added_by on app.fee_evidence (added_by);

-- Gather what proves a fee: the signed terms (or the recorded agreement), the quote showing the fee or the request
-- that ended the booking, the payment, the approved proof and the artwork. A fee with no signed terms or no quote or
-- request is blocked: Finance gets a To-do, and an Admin may let it through with a reason.
create function app.fee_evidence_refresh(p_fee uuid) returns text language plpgsql security definer set search_path = '' as $$
declare f app.booking_fee; b app.slot_booking; v_state text; v_has_terms boolean; v_has_basis boolean;
begin
  select * into f from app.booking_fee where id = p_fee for update;
  if f.id is null then return null; end if;
  select * into b from app.slot_booking where id = f.booking_id;
  insert into app.fee_evidence (fee_id, kind, ref, auto) select f.id, 'terms', q.id::text, true from app.sign_request q where q.subject = b.number and q.status = 'signed' on conflict do nothing;
  if b.terms_accepted_at is not null then insert into app.fee_evidence (fee_id, kind, ref, auto) values (f.id, 'terms', 'accepted:' || b.id, true) on conflict do nothing; end if;
  if f.kind = 'late_booking' and b.quote_cents is not null then insert into app.fee_evidence (fee_id, kind, ref, auto) values (f.id, 'quote', b.id::text, true) on conflict do nothing; end if;
  if f.kind = 'cancellation' and f.change_ask_id is not null then insert into app.fee_evidence (fee_id, kind, ref, auto) values (f.id, 'request', f.change_ask_id::text, true) on conflict do nothing; end if;
  insert into app.fee_evidence (fee_id, kind, ref, auto) select f.id, 'payment', p.id::text, true from app.payment p where p.reference = b.number and p.kind in ('charge', 'manual') and p.status = 'succeeded' on conflict do nothing;
  if b.proof_status = 'approved' then insert into app.fee_evidence (fee_id, kind, ref, auto) values (f.id, 'proof', b.id::text, true) on conflict do nothing; end if;
  insert into app.fee_evidence (fee_id, kind, ref, auto) select f.id, 'artwork', a.id::text, true from app.artwork_file a where a.booking_id = b.id on conflict do nothing;
  v_has_terms := exists (select 1 from app.fee_evidence where fee_id = f.id and kind = 'terms');
  v_has_basis := exists (select 1 from app.fee_evidence where fee_id = f.id and kind in ('quote', 'request', 'note'));
  v_state := case when f.evidence_state = 'override' then 'override' when v_has_terms and v_has_basis then 'ok' else 'blocked' end;
  update app.booking_fee set evidence_state = v_state where id = f.id and evidence_state <> v_state;
  if v_state = 'blocked' and f.amount_cents > 0 then
    if not exists (select 1 from app.todo where kind = 'fee_evidence' and subject_id = f.id and done_at is null) then
      perform app.todo_open('fee_evidence', f.id, 'Add evidence for the ' || case f.kind when 'late_booking' then 'late-booking fee' else 'cancellation fee' end || ' on ' || b.number, 'finance', '/staff/evidence', current_date + 2, 2);
      perform app.alert_raise('fee_evidence', 'A fee on ' || b.number || ' has no evidence', 'The fee of ' || to_char(f.amount_cents / 100.0, 'FM$999999990.00') || ' needs the signed terms and a quote or request.', '/staff/evidence');
    end if;
  else
    perform app.todo_close('fee_evidence', f.id);
  end if;
  return v_state;
end $$;
create function app.booking_fee_sync() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if new.late_cents > 0 then
    insert into app.booking_fee (booking_id, kind, amount_cents) values (new.id, 'late_booking', new.late_cents)
    on conflict (booking_id, kind) do update set amount_cents = excluded.amount_cents returning id into v_id;
  else
    update app.booking_fee set amount_cents = 0 where booking_id = new.id and kind = 'late_booking' returning id into v_id;
  end if;
  if v_id is not null then perform app.fee_evidence_refresh(v_id); end if;
  return new;
end $$;
create trigger slot_booking_fee_new after insert on app.slot_booking for each row when (new.late_cents > 0) execute function app.booking_fee_sync();
create trigger slot_booking_fee_upd after update of late_cents on app.slot_booking for each row when (new.late_cents is distinct from old.late_cents) execute function app.booking_fee_sync();
create function app.change_ask_fee() returns trigger language plpgsql security definer set search_path = '' as $$
declare b app.slot_booking; v_kept bigint; v_id uuid;
begin
  if new.kind <> 'cancel' or new.status <> 'approved' then return new; end if;
  select * into b from app.slot_booking where id = new.booking_id;
  v_kept := greatest(0, app.booking_paid_cents(b.number) - coalesce(new.refund_cents, 0));
  if v_kept > 0 then
    insert into app.booking_fee (booking_id, kind, amount_cents, change_ask_id) values (b.id, 'cancellation', v_kept, new.id)
    on conflict (booking_id, kind) do update set amount_cents = excluded.amount_cents, change_ask_id = excluded.change_ask_id returning id into v_id;
    perform app.fee_evidence_refresh(v_id);
  end if;
  return new;
end $$;
create trigger change_ask_fee after update of status, refund_cents on app.change_ask for each row execute function app.change_ask_fee();
-- fees from before this release are checked once
do $$ declare r record; begin
  for r in select id, late_cents from app.slot_booking where late_cents > 0 loop
    insert into app.booking_fee (booking_id, kind, amount_cents) values (r.id, 'late_booking', r.late_cents) on conflict do nothing;
  end loop;
  for r in select id from app.booking_fee loop perform app.fee_evidence_refresh(r.id); end loop;
end $$;

create function app.fee_evidence_view() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'number', b.number, 'booking_id', b.id, 'business', coalesce(ad.business_name, ad.contact_name), 'kind', f.kind, 'amount_cents', f.amount_cents,
      'evidence_state', f.evidence_state, 'override_reason', f.override_reason, 'created_at', f.created_at,
      'evidence', (select coalesce(jsonb_agg(jsonb_build_object('kind', e.kind, 'auto', e.auto, 'note', e.note, 'at', e.at, 'by', (select name from app.staff x where x.id = e.added_by)) order by e.at), '[]'::jsonb) from app.fee_evidence e where e.fee_id = f.id))
      order by (f.evidence_state = 'blocked') desc, f.created_at desc), '[]'::jsonb)
    from (select * from app.booking_fee where amount_cents > 0 order by created_at desc limit 200) f join app.slot_booking b on b.id = f.booking_id join app.advertiser ad on ad.id = b.advertiser_id)) $$;
create function app.fee_evidence_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare f app.booking_fee; v_what text := p ->> 'what'; v_text text := btrim(coalesce(p ->> 'note', ''));
begin
  select * into f from app.booking_fee where id = (p ->> 'id')::uuid for update;
  if f.id is null then raise exception 'That fee was not found.' using errcode = 'P0001'; end if;
  if v_what = 'check' then return jsonb_build_object('ok', true, 'state', app.fee_evidence_refresh(f.id));
  elsif v_what = 'note' then
    if length(v_text) < 10 then raise exception 'Write what the evidence is, in a sentence.' using errcode = 'P0001'; end if;
    insert into app.fee_evidence (fee_id, kind, ref, note, added_by) values (f.id, 'note', gen_random_uuid()::text, left(v_text, 1000), p_staff);
    perform app.fee_evidence_refresh(f.id);
  elsif v_what = 'override' then
    if coalesce(current_setting('app.staff_role', true), '') <> 'admin' and not exists (select 1 from app.staff where id = p_staff and owner) then raise exception 'Only an Admin can let a fee through without evidence.' using errcode = '42501'; end if;
    if length(v_text) < 10 then raise exception 'Give the reason.' using errcode = 'P0001'; end if;
    update app.booking_fee set evidence_state = 'override', override_reason = left(v_text, 300), override_by = p_staff where id = f.id;
    perform app.todo_close('fee_evidence', f.id);
  else raise exception 'That action is not available.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- The card dispute kit: everything about the slot booking that answers a chargeback, in one read (the server prints it as a PDF).
create function app.dispute_booking(d app.payment_dispute) returns uuid language sql stable security definer set search_path = '' as $$
  select b.id from app.payment pm join app.slot_booking b on b.number = pm.reference where pm.id = d.payment_id
  union all select b.id from app.payment pm join app.slot_booking b on b.number = pm.reference where d.payment_id is null and d.intent_id is not null and pm.intent_id = d.intent_id limit 1 $$;
create function app.disputes_view() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', d.dispute_id, 'status', d.status, 'amount_cents', d.amount_cents, 'reason', d.reason, 'evidence_due_at', d.evidence_due_at,
      'updated_at', d.updated_at, 'number', (select number from app.slot_booking where id = app.dispute_booking(d)), 'booking_id', app.dispute_booking(d)) order by d.updated_at desc), '[]'::jsonb) from app.payment_dispute d)) $$;
create function app.dispute_kit(p_id text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d app.payment_dispute; b app.slot_booking; ad app.advertiser; v_sign app.sign_request;
begin
  select * into d from app.payment_dispute where dispute_id = p_id;
  if d.dispute_id is null then raise exception 'That dispute was not found.' using errcode = 'P0001'; end if;
  select * into b from app.slot_booking where id = app.dispute_booking(d);
  select * into ad from app.advertiser where id = b.advertiser_id;
  select * into v_sign from app.sign_request q where q.id = b.terms_sign_id;
  return jsonb_build_object(
    'dispute', jsonb_build_object('id', d.dispute_id, 'status', d.status, 'amount_cents', d.amount_cents, 'reason', d.reason, 'evidence_due_at', d.evidence_due_at),
    'business', jsonb_build_object('name', app.setting_text('brand_name'), 'origin', app.setting_text('site_origin'), 'support_email', app.setting_text('support_email')),
    'booking', case when b.id is null then null else jsonb_build_object('number', b.number, 'placed_at', b.created_at, 'status', b.status, 'paid_at', b.paid_at, 'quote_cents', b.quote_cents, 'tax_cents', b.tax_cents,
      'base_cents', b.base_cents, 'bundle_cents', b.bundle_cents, 'late_cents', b.late_cents, 'promo_cents', b.promo_cents, 'paid_cents', app.booking_paid_cents(b.number), 'quantity', b.quantity,
      'area', (select name from app.area where id = b.area_id), 'run_date', (select run_date from app.run where id = b.run_id), 'slot_type', (select name from app.slot_type where id = b.slot_type_id),
      'terms_version', b.terms_version, 'terms_accepted_at', b.terms_accepted_at, 'proof_status', b.proof_status, 'artwork_status', b.artwork_status,
      'advertiser_name', coalesce(ad.contact_name, ad.business_name), 'advertiser_email', ad.email, 'advertiser_phone', ad.phone, 'business_name', ad.business_name) end,
    'signature', case when v_sign.id is null then null else (select jsonb_build_object('signer_name', s.signed_name, 'signed_at', s.signed_at, 'method', s.method, 'ip', s.ip, 'content_sha256', s.content_sha256, 'evidence_sha256', s.evidence_sha256, 'document_id', v_sign.document_id)
      from app.signature s where s.sign_request_id = v_sign.id) end,
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object('at', h.at, 'from', h.from_status, 'to', h.to_status) order by h.at), '[]'::jsonb) from app.status_history h where h.entity = 'slot_booking' and h.entity_id = b.id),
    'artwork', (select coalesce(jsonb_agg(jsonb_build_object('label', f.label, 'content_type', f.content_type, 'bytes', f.bytes, 'sha256', f.sha256, 'at', f.created_at, 'by', case when f.by_advertiser is not null then 'advertiser' else 'staff' end) order by f.created_at), '[]'::jsonb) from app.artwork_file f where f.booking_id = b.id),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('code', n.code, 'at', n.created_at, 'sent_at', n.sent_at, 'texted', n.texted) order by n.created_at), '[]'::jsonb) from app.notice n where n.booking_id = b.id and n.audience = 'advertiser'),
    'changes', (select coalesce(jsonb_agg(jsonb_build_object('kind', c.kind, 'status', c.status, 'refund_cents', c.refund_cents, 'at', c.created_at, 'decided_at', c.decided_at) order by c.created_at), '[]'::jsonb) from app.change_ask c where c.booking_id = b.id),
    'fees', (select coalesce(jsonb_agg(jsonb_build_object('kind', f.kind, 'amount_cents', f.amount_cents, 'evidence_state', f.evidence_state, 'override_reason', f.override_reason,
        'evidence', (select coalesce(jsonb_agg(jsonb_build_object('kind', e.kind, 'note', e.note, 'at', e.at)), '[]'::jsonb) from app.fee_evidence e where e.fee_id = f.id)) order by f.created_at), '[]'::jsonb) from app.booking_fee f where f.booking_id = b.id and f.amount_cents > 0),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', pm.kind, 'method', pm.method, 'status', pm.status, 'amount_cents', pm.amount_cents, 'captured_cents', pm.captured_cents, 'refunded_cents', pm.refunded_cents, 'at', pm.created_at) order by pm.created_at), '[]'::jsonb) from app.payment pm where pm.reference = b.number));
end $$;
-- Deadline To-dos while a dispute needs an answer: 7, 3 and 1 day before the answer is due, once each.
create function app.disputes_tick() returns jsonb language plpgsql security definer set search_path = '' as $$
declare d app.payment_dispute; v_days integer; v_n integer := 0; v_num text; v_key uuid;
begin
  for d in select * from app.payment_dispute where status in ('needs_response', 'warning_needs_response') and evidence_due_at is not null and evidence_due_at > now() loop
    v_days := ceil(extract(epoch from d.evidence_due_at - now()) / 86400)::integer;
    v_days := case when v_days <= 1 then 1 when v_days <= 3 then 3 when v_days <= 7 then 7 else null end;
    continue when v_days is null;
    v_key := md5('dispute:' || d.dispute_id || ':' || v_days)::uuid;
    continue when exists (select 1 from app.todo where kind = 'dispute' and subject_id = v_key);
    select number into v_num from app.slot_booking where id = app.dispute_booking(d);
    perform app.todo_open('dispute', v_key, 'Answer the card dispute' || coalesce(' on ' || v_num, '') || ', due ' || to_char(d.evidence_due_at at time zone 'America/Toronto', 'FMMonth FMDD'), 'finance', '/staff/disputes', (d.evidence_due_at at time zone 'America/Toronto')::date - 1, case when v_days <= 3 then 1 else 2 end);
    perform app.alert_raise('dispute_due', 'Card dispute due in ' || v_days || case when v_days = 1 then ' day' else ' days' end, coalesce(v_num, d.dispute_id) || ': print the dispute kit and send it to the card provider.', '/staff/disputes');
    v_n := v_n + 1;
  end loop;
  update app.todo t set done_at = now() where t.kind = 'dispute' and t.done_at is null
     and not exists (select 1 from app.payment_dispute x where x.status in ('needs_response', 'warning_needs_response'));
  return jsonb_build_object('alerts', v_n);
end $$;

-- ================================================================ 5. lead sources and repeats
alter table app.lead drop constraint lead_status_check;
alter table app.lead add constraint lead_status_check check (status in ('new', 'contacted', 'won', 'lost', 'spam', 'merged'));
alter table app.lead add column source_label text, add column source_detail jsonb not null default '{}'::jsonb, add column repeat_of uuid references app.lead (id) on delete set null;
create index lead_repeat_of on app.lead (repeat_of);
create index lead_email_open on app.lead (lower(email)) where status in ('new', 'contacted');
insert into app.status_flow (entity, from_status, to_status)
  select 'lead', s, 'merged' from unnest(array['new', 'contacted']) s where not exists (select 1 from app.status_flow where entity = 'lead' and from_status = s and to_status = 'merged');

create function app.source_label(p_utm jsonb, p_referrer text) returns text language sql immutable set search_path = '' as $$
  select case
    when nullif(coalesce(p_utm ->> 'source', p_utm ->> 'utm_source'), '') is not null then initcap(left(regexp_replace(coalesce(p_utm ->> 'source', p_utm ->> 'utm_source'), '[^A-Za-z0-9 ._-]', '', 'g'), 40))
      || case when coalesce(p_utm ->> 'medium', p_utm ->> 'utm_medium') in ('cpc', 'paid', 'ppc') then ' ads' else '' end
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*google\.' then 'Google search'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*bing\.' then 'Bing search'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*duckduckgo\.' then 'DuckDuckGo search'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*(facebook|fb)\.' then 'Facebook'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*instagram\.' then 'Instagram'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*tiktok\.' then 'TikTok'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*linkedin\.' then 'LinkedIn'
    when p_referrer ~* '^https?://([a-z0-9-]+\.)*(chatgpt|openai|perplexity|claude)\.' then 'AI assistant'
    when p_referrer ~ '^https?://[^/]+' then 'Link from ' || left(substring(p_referrer from '^https?://(?:www\.)?([^/:?#]+)'), 60)
    else 'Direct' end $$;
create function app.lead_source_fill() returns trigger language plpgsql security definer set search_path = '' as $$
declare f app.visitor_signal; v_utm jsonb;
begin
  if new.visitor is not null then
    select * into f from app.visitor_signal where visitor = new.visitor and at > now() - interval '30 days' order by (utm <> '{}'::jsonb) desc, at limit 1;
  end if;
  v_utm := coalesce(f.utm, '{}'::jsonb);
  if jsonb_typeof(v_utm) <> 'object' then v_utm := '{}'::jsonb; end if;
  new.source_label := coalesce(new.source_label, app.source_label(v_utm, f.referrer));
  new.source_detail := jsonb_strip_nulls(jsonb_build_object('source', coalesce(v_utm ->> 'source', v_utm ->> 'utm_source'), 'medium', coalesce(v_utm ->> 'medium', v_utm ->> 'utm_medium'),
    'campaign', left(coalesce(v_utm ->> 'campaign', v_utm ->> 'utm_campaign'), 80), 'term', left(coalesce(v_utm ->> 'term', v_utm ->> 'utm_term'), 120),
    'referrer', left(substring(f.referrer from '^https?://([^/?#]+)'), 120), 'landing', left(f.path, 200)));
  if new.repeat_of is null and new.kind <> 'game' then
    select id into new.repeat_of from app.lead l
     where l.status in ('new', 'contacted') and l.id <> new.id and ((new.email is not null and lower(l.email) = lower(new.email)) or (new.phone is not null and l.phone = new.phone))
     order by l.created_at limit 1;
  end if;
  return new;
end $$;
create trigger lead_source_fill before insert on app.lead for each row execute function app.lead_source_fill();

-- Merge a repeat into the lead it repeats: everything that points at it moves over, missing details are filled.
create function app.lead_merge(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.lead; b app.lead; fk record;
begin
  select * into a from app.lead where id = (p ->> 'id')::uuid for update;
  if a.id is null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  select * into b from app.lead where id = coalesce(nullif(p ->> 'into', '')::uuid, a.repeat_of) for update;
  if b.id is null or b.id = a.id then raise exception 'Choose the lead to merge into.' using errcode = 'P0001'; end if;
  if b.status = 'merged' then raise exception 'That lead was merged already.' using errcode = 'P0001'; end if;
  if not (app.lead_seen(a.owner_id) and app.lead_seen(b.owner_id)) then raise exception 'You can merge only leads you can open.' using errcode = '42501'; end if;
  for fk in select c.conrelid::regclass as tbl, att.attname as col from pg_catalog.pg_constraint c join pg_catalog.pg_attribute att on att.attrelid = c.conrelid and att.attnum = c.conkey[1]
             where c.contype = 'f' and c.confrelid = 'app.lead'::regclass and cardinality(c.conkey) = 1 and c.conrelid <> 'app.lead'::regclass loop
    execute format('update %s set %I = $1 where %I = $2', fk.tbl, fk.col, fk.col) using b.id, a.id;
  end loop;
  update app.lead set name = coalesce(name, a.name), phone = coalesce(phone, a.phone), email = coalesce(email, a.email), business_name = coalesce(business_name, a.business_name),
    form_data = a.form_data || form_data,
    message = case when a.message is not null and a.message is distinct from message then left(coalesce(message || E'\n\n', '') || a.message, 4000) else message end, last_contact_at = greatest(last_contact_at, a.last_contact_at) where id = b.id;
  update app.lead set status = 'merged', repeat_of = b.id where id = a.id;
  update app.lead set repeat_of = b.id where repeat_of = a.id and id <> b.id;
  perform app.note_add('lead', b.id, 'Merged a repeat request from ' || to_char(a.created_at at time zone 'America/Toronto', 'FMMonth FMDD') || coalesce(' (' || a.source_label || ')', '') || '.', p_staff);
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'into', b.id);
end $$;
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$'booking_id', (select b.id from app.slot_booking b where b.lead_id = l.id limit 1),$o$,
  $n$'booking_id', (select b.id from app.slot_booking b where b.lead_id = l.id limit 1), 'source_label', l.source_label, 'source_detail', l.source_detail, 'repeat_of', l.repeat_of,
      'repeat_of_name', (select coalesce(r.name, r.email) from app.lead r where r.id = l.repeat_of),
      'repeats', (select count(*) from app.lead r where r.repeat_of = l.id and r.status <> 'merged'),$n$);
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$f.entity = 'lead' and f.from_status = l.status)$o$, $n$f.entity = 'lead' and f.from_status = l.status and f.to_status <> 'merged')$n$);

-- ================================================================ 6. the social content calendar
create table app.social_post (
  id         uuid primary key default gen_random_uuid(),
  month      date not null check (extract(day from month) = 1),
  channel    text not null check (channel in ('instagram', 'tiktok', 'facebook', 'linkedin')),
  day        date not null,
  pillar     text not null check (length(pillar) between 3 and 40),
  caption    text not null check (length(caption) between 10 and 2200),
  status     text not null default 'draft' check (status in ('draft', 'approved', 'rejected', 'posted')),
  note       text,
  decided_by uuid references app.staff (id) on delete set null,
  decided_at timestamptz,
  posted_at  timestamptz,
  created_at timestamptz not null default now(),
  unique (month, channel, day),
  check (status <> 'posted' or decided_at is not null)
);
create index social_post_decided_by on app.social_post (decided_by);
insert into app.setting (key, value, label, section, is_public) values
  ('social', '{"enabled": true, "per_week": {"instagram": 3, "tiktok": 2, "facebook": 2, "linkedin": 1}, "plan_day": 20}'::jsonb,
   'Content calendar: posts a week per channel in the monthly plan, and the day of the month on which next month''s plan is written. Every post waits for a staff approval', 'marketing', false);

-- The monthly plan: per channel, the set number of posts a week on spread days, each from a pillar and a real area or
-- slot type. Every post starts as a draft; a post can be marked posted only once approved.
create function app.social_plan_make(p_month date) returns integer language plpgsql security definer set search_path = '' as $$
declare cfg jsonb := coalesce((select value from app.setting where key = 'social'), '{}'::jsonb); v_m date := date_trunc('month', p_month)::date; ch text; v_per integer; d date; v_i integer := 0; v_n integer := 0;
  v_slots integer[]; v_areas text[]; v_pillars text[] := array['Area spotlight', 'How a run works', 'Advertiser story', 'Tip', 'Behind the scenes', 'Offer']; v_pillar text; v_a text; v_cap text;
  v_origin text := app.setting_text('site_origin');
begin
  select coalesce(array_agg(name order by name), array['the GTA']) into v_areas from (select name from app.area where active order by name limit 40) x;
  foreach ch in array array['instagram', 'tiktok', 'facebook', 'linkedin'] loop
    v_per := least(greatest(coalesce((cfg #>> array['per_week', ch])::integer, 2), 0), 7);
    continue when v_per = 0;
    v_slots := case v_per when 1 then array[3] when 2 then array[2, 4] when 3 then array[1, 3, 5] when 4 then array[1, 2, 4, 5] when 5 then array[1, 2, 3, 4, 5] when 6 then array[1, 2, 3, 4, 5, 6] else array[1, 2, 3, 4, 5, 6, 7] end;
    for d in select g::date from generate_series(v_m, (v_m + interval '1 month - 1 day')::date, interval '1 day') g loop
      continue when not (extract(isodow from d)::integer = any (v_slots));
      v_i := v_i + 1;
      v_pillar := v_pillars[1 + (v_i % array_length(v_pillars, 1))];
      v_a := v_areas[1 + (v_i % array_length(v_areas, 1))];
      v_cap := case v_pillar
        when 'Area spotlight' then 'Door hangers in ' || v_a || ': your ad in front of the households around your shop. One business per industry on each shared run: ' || v_origin || '/areas'
        when 'How a run works' then 'From artwork to doorstep: we print, we deliver, and you approve a proof before anything is printed. See how it works: ' || v_origin || '/how-it-works'
        when 'Advertiser story' then 'A recent run in ' || v_a || '. (Staff: add the photo and the business name only with their permission.)'
        when 'Tip' then 'Tip: a clear offer and one phone number or web address get more calls from a door hanger than a crowded design. Send us your artwork and we check it for free.'
        when 'Behind the scenes' then 'Behind the scenes: door hangers counted, bundled and ready for the run in ' || v_a || '.'
        else 'Book two or more slots in one campaign and save. Get a price in minutes: ' || v_origin || '/request' end;
      insert into app.social_post (month, channel, day, pillar, caption) values (v_m, ch, d, v_pillar, v_cap) on conflict (month, channel, day) do nothing;
      if found then v_n := v_n + 1; end if;
    end loop;
  end loop;
  return v_n;
end $$;
create function app.social_job(p_today date default (now() at time zone 'America/Toronto')::date) returns jsonb language plpgsql security definer set search_path = '' as $$
declare cfg jsonb := coalesce((select value from app.setting where key = 'social'), '{}'::jsonb); v_next date := (date_trunc('month', p_today) + interval '1 month')::date; v_n integer;
begin
  if coalesce((cfg ->> 'enabled')::boolean, true) is false or extract(day from p_today) < coalesce((cfg ->> 'plan_day')::integer, 20) then return jsonb_build_object('made', 0); end if;
  if exists (select 1 from app.social_post where month = v_next) then return jsonb_build_object('made', 0); end if;
  v_n := app.social_plan_make(v_next);
  if v_n > 0 then
    perform app.alert_raise('social_plan', 'The ' || to_char(v_next, 'FMMonth') || ' content plan is ready', v_n || ' posts wait for approval.', '/staff/social');
  end if;
  return jsonb_build_object('made', v_n);
end $$;
create function app.social_view(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with m as (select coalesce(nullif(p ->> 'month', '')::date, (select max(month) from app.social_post), date_trunc('month', now())::date) as month)
  select jsonb_build_object('month', (select month from m), 'months', (select coalesce(jsonb_agg(distinct month), '[]'::jsonb) from app.social_post),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'channel', s.channel, 'day', s.day, 'pillar', s.pillar, 'caption', s.caption, 'status', s.status, 'note', s.note,
        'by', (select name from app.staff x where x.id = s.decided_by)) order by s.day, s.channel), '[]'::jsonb) from app.social_post s where s.month = (select month from m))) $$;
create function app.social_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s app.social_post; v_what text := p ->> 'what';
begin
  if v_what = 'plan' then return jsonb_build_object('ok', true, 'made', app.social_plan_make(coalesce(nullif(p ->> 'month', '')::date, (date_trunc('month', now()) + interval '1 month')::date))); end if;
  select * into s from app.social_post where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That post was not found.' using errcode = 'P0001'; end if;
  if v_what = 'approve' then
    if s.status = 'posted' then raise exception 'This post went out already.' using errcode = 'P0001'; end if;
    update app.social_post set status = 'approved', caption = coalesce(nullif(btrim(p ->> 'caption'), ''), caption), decided_by = p_staff, decided_at = now(), note = null where id = s.id;
  elsif v_what = 'reject' then
    if s.status = 'posted' then raise exception 'This post went out already.' using errcode = 'P0001'; end if;
    if length(btrim(coalesce(p ->> 'note', ''))) < 3 then raise exception 'Say why, so the next plan is better.' using errcode = 'P0001'; end if;
    update app.social_post set status = 'rejected', decided_by = p_staff, decided_at = now(), note = left(btrim(p ->> 'note'), 300) where id = s.id;
  elsif v_what = 'posted' then
    if s.status <> 'approved' then raise exception 'Only an approved post can go out. Approve it first.' using errcode = 'P0001'; end if;
    update app.social_post set status = 'posted', posted_at = now() where id = s.id;
  else raise exception 'That action is not available.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ 7. rewards: the birthday credit
insert into app.setting (key, value, label, section, is_public) values
  ('rewards_on', 'true', 'Rewards: the birthday credit for advertisers who gave their birthday', 'rewards', false),
  ('birthday_credit_cents', '2500', 'Rewards: the birthday credit, in cents (0 for none)', 'rewards', false),
  ('birthday_credit_days', '30', 'Rewards: days the birthday credit can be used', 'rewards', false),
  ('hst_number', '""', 'The HST registration number printed on receipts and invoices (blank prints none)', 'payments', false)
on conflict (key) do nothing;
alter table app.promo_code drop constraint promo_code_source_check;
alter table app.promo_code add constraint promo_code_source_check check (source in ('staff', 'game', 'birthday'));
-- once a day: the credit goes to each advertiser whose birthday is today, once a year, as a one-use code for their account
create function app.rewards_job(p_today date default (now() at time zone 'America/Toronto')::date) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v_credit integer := app.setting_int('birthday_credit_cents', 2500); v_days integer := app.setting_int('birthday_credit_days', 30); v_code text; v_n integer := 0;
begin
  if not app.setting_bool('rewards_on', true) or v_credit <= 0 then return jsonb_build_object('credits', 0); end if;
  for r in select * from app.advertiser a where a.birth_month = extract(month from p_today) and a.birth_day = extract(day from p_today) and a.email is not null and not a.blocked and a.deleted_at is null
              and not exists (select 1 from app.promo_code c where c.source = 'birthday' and c.advertiser_id = a.id and c.created_at > now() - interval '300 days') loop
    v_code := 'BDAY-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    insert into app.promo_code (code, label, amount_cents, ends_at, max_uses, advertiser_id, source)
    values (v_code, 'Birthday credit', v_credit, now() + make_interval(days => v_days), 1, r.id, 'birthday');
    insert into app.notice (audience, advertiser_id, code, vars, urgent, dedupe)
    values ('advertiser', r.id, 'advertiser_birthday_credit', jsonb_build_object('code', v_code, 'ends_at', now() + make_interval(days => v_days), 'name', coalesce(r.contact_name, ''), 'credit_cents', v_credit), false, 'birthday:' || r.id || ':' || extract(year from p_today))
    on conflict (dedupe) do nothing;
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('credits', v_n);
end $$;
-- what the advertiser sees under Rewards: their credits that can still be used
create function app.advertiser_rewards(p_auth uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('on', app.setting_bool('rewards_on', true), 'birthday_cents', app.setting_int('birthday_credit_cents', 2500),
    'credits', (select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'cents', c.amount_cents, 'ends_at', c.ends_at, 'used', (select count(*) from app.promo_redemption r where r.promo_id = c.id) > 0) order by c.created_at desc), '[]'::jsonb)
      from app.promo_code c join app.advertiser a on a.id = c.advertiser_id where a.auth_user_id = p_auth and c.source = 'birthday' and c.active and (c.ends_at is null or c.ends_at > now() - interval '30 days')),
    'birthday', (select case when birth_month is not null then jsonb_build_object('month', birth_month, 'day', birth_day) end from app.advertiser where auth_user_id = p_auth),
    'postal_code', (select postal_code from app.advertiser where auth_user_id = p_auth)) $$;

-- ================================================================ 8. the rest of R2
-- View as an advertiser: staff read what the advertiser sees, never change it. Every view is written to the audit log.
create function app.staff_advertisers(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', a.id, 'business_name', a.business_name, 'contact_name', a.contact_name, 'email', a.email, 'phone', a.phone, 'created_at', a.created_at, 'has_account', a.auth_user_id is not null,
      'blocked', a.blocked or a.deleted_at is not null, 'bookings', (select count(*) from app.slot_booking b where b.advertiser_id = a.id)) x
    from app.advertiser a
    where nullif(btrim(coalesce(p ->> 'q', '')), '') is null or a.business_name ilike '%' || btrim(p ->> 'q') || '%' or a.contact_name ilike '%' || btrim(p ->> 'q') || '%' or a.email ilike '%' || lower(btrim(p ->> 'q')) || '%'
    order by a.created_at desc limit 100) q $$;
create function app.staff_advertiser(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.advertiser;
begin
  select * into a from app.advertiser where id = (p ->> 'id')::uuid;
  if a.id is null then raise exception 'That advertiser was not found.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(current_setting('app.staff_id', true), 'staff'), 'view_as_advertiser', a.id::text, '{}'::jsonb);
  return jsonb_build_object('id', a.id, 'email', a.email, 'name', a.contact_name, 'business_name', a.business_name, 'phone', a.phone, 'postal_code', a.postal_code, 'has_account', a.auth_user_id is not null,
    'blocked', a.blocked or a.deleted_at is not null, 'created_at', a.created_at,
    'bookings', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status, 'created_at', b.created_at, 'area', ar.name, 'run_date', r.run_date, 'slot_type', st.name, 'quantity', b.quantity,
        'artwork_status', b.artwork_status, 'proof_status', b.proof_status, 'quote_cents', b.quote_cents, 'tax_cents', b.tax_cents, 'paid_cents', app.booking_paid_cents(b.number), 'campaign', app.campaign_of(b.id)) order by b.created_at desc), '[]'::jsonb)
      from app.slot_booking b join app.slot_type st on st.id = b.slot_type_id left join app.area ar on ar.id = b.area_id left join app.run r on r.id = b.run_id where b.advertiser_id = a.id),
    'notices', app.notices_for(a.id, null),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'subject', d.subject, 'created_at', d.created_at) order by d.created_at desc), '[]'::jsonb) from app.document d where d.party_id = a.id),
    'promos', (select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'ends_at', c.ends_at)), '[]'::jsonb) from app.promo_code c where c.advertiser_id = a.id and c.active and (c.ends_at is null or c.ends_at > now())),
    'checks', app.advertiser_checks(a.id),
    'terms', (select coalesce(jsonb_agg(jsonb_build_object('version', t.version, 'at', t.at) order by t.at desc), '[]'::jsonb) from app.terms_accept t where t.who = app.nwho('advertiser', a.email)));
end $$;
-- Account merge (Admin): two records of the same business become one. Everything that points at the duplicate moves
-- over; the duplicate is closed and its address freed.
create function app.advertiser_merge(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.advertiser; b app.advertiser; fk record;
begin
  select * into a from app.advertiser where id = (p ->> 'from')::uuid for update;
  select * into b from app.advertiser where id = (p ->> 'into')::uuid for update;
  if a.id is null or b.id is null or a.id = b.id then raise exception 'Choose two different advertisers.' using errcode = 'P0001'; end if;
  if b.blocked or b.deleted_at is not null then raise exception 'Merge into an open account.' using errcode = 'P0001'; end if;
  if a.deleted_at is not null then raise exception 'That account was closed already.' using errcode = 'P0001'; end if;
  for fk in select c.conrelid::regclass as tbl, att.attname as col from pg_catalog.pg_constraint c join pg_catalog.pg_attribute att on att.attrelid = c.conrelid and att.attnum = c.conkey[1]
             where c.contype = 'f' and c.confrelid = 'app.advertiser'::regclass and cardinality(c.conkey) = 1 loop
    execute format('update %s set %I = $1 where %I = $2', fk.tbl, fk.col, fk.col) using b.id, a.id;
  end loop;
  update app.payment set party_id = b.id where party_id = a.id;
  update app.document set party_id = b.id where party_id = a.id;
  update app.sign_request set party_id = b.id where party_id = a.id;
  update app.advertiser set auth_user_id = null, email = null, phone = null, blocked = true, deleted_at = now(), updated_at = now() where id = a.id;
  update app.advertiser set contact_name = coalesce(contact_name, a.contact_name), business_name = coalesce(business_name, a.business_name), phone = coalesce(phone, a.phone), industry_id = coalesce(industry_id, a.industry_id),
    postal_code = coalesce(postal_code, a.postal_code), birth_month = coalesce(birth_month, a.birth_month), birth_day = coalesce(birth_day, a.birth_day),
    auth_user_id = coalesce(auth_user_id, a.auth_user_id), updated_at = now() where id = b.id;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'advertiser_merge', b.id::text, jsonb_build_object('from', a.id));
  return jsonb_build_object('ok', true, 'into', b.id);
end $$;
-- Data export for the person (everything we hold that is theirs) and for staff (CSV rows by kind).
create function app.advertiser_export(p_auth uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a app.advertiser;
begin
  select * into a from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null;
  if a.id is null then return null; end if;
  return jsonb_build_object('exported_at', now(), 'account', jsonb_build_object('email', a.email, 'name', a.contact_name, 'business_name', a.business_name, 'phone', a.phone, 'postal_code', a.postal_code, 'created_at', a.created_at),
    'slot_bookings', (select coalesce(jsonb_agg(jsonb_build_object('number', b.number, 'status', b.status, 'created_at', b.created_at, 'quantity', b.quantity, 'quote_cents', b.quote_cents, 'tax_cents', b.tax_cents,
        'paid_cents', app.booking_paid_cents(b.number), 'area', (select name from app.area where id = b.area_id), 'run_date', (select run_date from app.run where id = b.run_id), 'slot_type', (select name from app.slot_type where id = b.slot_type_id)) order by b.created_at), '[]'::jsonb)
      from app.slot_booking b where b.advertiser_id = a.id),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'subject', d.subject, 'created_at', d.created_at)), '[]'::jsonb) from app.document d where d.party_id = a.id),
    'promo_codes', (select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'label', c.label, 'ends_at', c.ends_at)), '[]'::jsonb) from app.promo_code c where c.advertiser_id = a.id),
    'terms_agreed', (select coalesce(jsonb_agg(jsonb_build_object('version', t.version, 'at', t.at)), '[]'::jsonb) from app.terms_accept t where t.who = app.nwho('advertiser', a.email)),
    'notification_choices', app.notify_view_who(app.nwho('advertiser', a.email)));
end $$;
create function app.export_rows(p_kind text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_role text := coalesce(current_setting('app.staff_role', true), '');
begin
  if p_kind = 'leads' then
    if v_role not in ('admin', 'sales') then raise exception 'Leads are exported by Sales and Admin.' using errcode = '42501'; end if;
    return jsonb_build_object('columns', jsonb_build_array('created', 'status', 'kind', 'name', 'business', 'email', 'phone', 'source'),
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(l.created_at, l.status, l.kind, l.name, l.business_name, l.email, l.phone, l.source_label) order by l.created_at desc), '[]'::jsonb) from app.lead l where app.lead_seen(l.owner_id)));
  elsif p_kind = 'advertisers' then
    return jsonb_build_object('columns', jsonb_build_array('created', 'business', 'contact', 'email', 'phone', 'postal code', 'slot requests'),
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(a.created_at, a.business_name, a.contact_name, a.email, a.phone, a.postal_code, (select count(*) from app.slot_booking b where b.advertiser_id = a.id)) order by a.created_at desc), '[]'::jsonb) from app.advertiser a where a.deleted_at is null));
  elsif p_kind = 'bookings' then
    return jsonb_build_object('columns', jsonb_build_array('number', 'created', 'status', 'business', 'area', 'run date', 'slot', 'quantity', 'quote cents', 'tax cents', 'paid cents'),
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(b.number, b.created_at, b.status, ad.business_name, ar.name, r.run_date, st.name, b.quantity, b.quote_cents, b.tax_cents, app.booking_paid_cents(b.number)) order by b.created_at desc), '[]'::jsonb)
        from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id join app.slot_type st on st.id = b.slot_type_id left join app.area ar on ar.id = b.area_id left join app.run r on r.id = b.run_id));
  elsif p_kind in ('fees', 'payments') then
    if v_role not in ('admin', 'finance') then raise exception 'Money is exported by Finance and Admin.' using errcode = '42501'; end if;
    if p_kind = 'fees' then
      return jsonb_build_object('columns', jsonb_build_array('created', 'booking', 'fee', 'amount cents', 'evidence'),
        'rows', (select coalesce(jsonb_agg(jsonb_build_array(f.created_at, b.number, f.kind, f.amount_cents, f.evidence_state) order by f.created_at desc), '[]'::jsonb) from app.booking_fee f join app.slot_booking b on b.id = f.booking_id where f.amount_cents > 0));
    end if;
    return jsonb_build_object('columns', jsonb_build_array('created', 'reference', 'kind', 'method', 'status', 'amount cents', 'captured cents', 'refunded cents'),
      'rows', (select coalesce(jsonb_agg(jsonb_build_array(p.created_at, p.reference, p.kind, p.method, p.status, p.amount_cents, p.captured_cents, p.refunded_cents) order by p.created_at desc), '[]'::jsonb) from app.payment p));
  end if;
  raise exception 'That export is not available.' using errcode = 'P0001';
end $$;
-- Receipts and invoices: one read of what a PDF prints. By the account, or by the long link of the request.
create function app.receipt_for(p_auth uuid, p_token text, p_number text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare b app.slot_booking; ad app.advertiser; v_total bigint; v_paid bigint;
begin
  select b2.* into b from app.slot_booking b2 where (p_token is not null and b2.public_token = p_token)
     or (p_auth is not null and b2.number = p_number and b2.advertiser_id = (select id from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null)) limit 1;
  if b.id is null or b.quote_cents is null then return null; end if;
  select * into ad from app.advertiser where id = b.advertiser_id;
  v_total := b.quote_cents + coalesce(b.tax_cents, 0);
  v_paid := app.booking_paid_cents(b.number);
  return jsonb_build_object('business', jsonb_build_object('name', app.setting_text('brand_name'), 'origin', app.setting_text('site_origin'), 'support_email', app.setting_text('support_email'), 'hst_number', nullif(app.setting_text('hst_number'), '')),
    'number', b.number, 'issued', now(), 'status', case when v_paid >= v_total then 'paid' else 'due' end,
    'to', jsonb_build_object('business', ad.business_name, 'name', ad.contact_name, 'email', ad.email),
    'area', (select name from app.area where id = b.area_id), 'run_date', (select run_date from app.run where id = b.run_id), 'slot_type', (select name from app.slot_type where id = b.slot_type_id), 'quantity', b.quantity,
    'base_cents', b.base_cents, 'bundle_cents', b.bundle_cents, 'late_cents', b.late_cents, 'promo_cents', b.promo_cents, 'quote_cents', b.quote_cents, 'tax_cents', coalesce(b.tax_cents, 0), 'total_cents', v_total, 'paid_cents', v_paid, 'balance_cents', greatest(0, v_total - v_paid),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('at', p.created_at, 'method', p.method, 'cents', p.captured_cents) order by p.created_at), '[]'::jsonb) from app.payment p where p.reference = b.number and p.kind in ('charge', 'manual') and p.status = 'succeeded'),
    'refunded_cents', (select coalesce(sum(p.refunded_cents), 0) from app.payment p where p.reference = b.number));
end $$;

-- ================================================================ the door, row security, grants
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_read:industries'$o$,
  $n$when 'staff_read:notify' then return app.staff_notify(p_staff);
    when 'staff_do:notify_save' then return app.staff_notify(p_staff, p);
    when 'staff_read:terms_pending' then return app.staff_terms(p_staff);
    when 'staff_do:terms_accept' then return app.staff_terms(p_staff, p);
    when 'staff_read:social' then
      if not (v_owner or v_role in ('admin', 'sales')) then raise exception 'This is for Sales and Admin.' using errcode = '42501'; end if;
      return app.social_view(p);
    when 'staff_do:social_act' then
      if not (v_owner or v_role in ('admin', 'sales')) then raise exception 'This is for Sales and Admin.' using errcode = '42501'; end if;
      return app.social_act(p, p_staff);
    when 'staff_do:lead_merge' then return app.lead_merge(p, p_staff);
    when 'staff_read:evidence', 'staff_do:fee_evidence_act', 'staff_read:disputes', 'staff_read:dispute_kit' then
      if not (v_owner or v_role in ('admin', 'finance')) then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
      return case p_name when 'evidence' then app.fee_evidence_view() when 'fee_evidence_act' then app.fee_evidence_act(p, p_staff) when 'disputes' then app.disputes_view() else app.dispute_kit(p ->> 'id') end;
    when 'staff_read:data_checks' then return app.data_checks_view();
    when 'staff_do:data_check_remind' then return app.data_check_remind(p, p_staff);
    when 'admin_read:terms' then return app.terms_admin();
    when 'admin_do:terms_publish' then return app.terms_publish(p, p_staff);
    when 'staff_read:advertisers' then return app.staff_advertisers(p);
    when 'staff_read:advertiser' then return app.staff_advertiser(p);
    when 'admin_do:advertiser_merge' then return app.advertiser_merge(p, p_staff);
    when 'staff_read:export' then return app.export_rows(p ->> 'kind');
    when 'staff_read:industries'$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:lead_status' then
$o$, $n$    when 'staff_do:lead_status' then
      if p ->> 'to' = 'merged' then raise exception 'Merge a repeat with the Merge button, so its details move over.' using errcode = 'P0001'; end if;
$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$p_name not in ('todo_close', 'alert_read',$o$, $n$p_name not in ('todo_close', 'alert_read', 'notify_save', 'terms_accept', 'fee_evidence_act',$n$);

do $$
declare t text; f record;
begin
  foreach t in array array['notify_topic', 'notify_pref', 'notify_profile', 'notify_token', 'notify_secret', 'terms_version', 'terms_accept', 'data_check_seen', 'booking_fee', 'fee_evidence', 'social_post'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prokind = 'f' and p.oid not in (select oid from before_fns) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname not in ('lead_source_fill', 'booking_fee_sync', 'change_ask_fee', 'fee_evidence_refresh', 'nwho', 'notify_class', 'quiet_end', 'notify_view_who', 'notify_save_who',
        'terms_pending', 'terms_accept', 'advertiser_checks', 'postal_province', 'source_label', 'dispute_booking', 'social_plan_make', 'lead_merge', 'staff_notify', 'staff_terms', 'terms_publish', 'terms_admin',
        'data_checks_view', 'data_check_remind', 'fee_evidence_view', 'fee_evidence_act', 'disputes_view', 'dispute_kit', 'social_view', 'social_act', 'staff_advertisers', 'staff_advertiser', 'advertiser_merge', 'export_rows') then
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
end $$;

update app.schema_marker set version = 35, applied_at = now();
