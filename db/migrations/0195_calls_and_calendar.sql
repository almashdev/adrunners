-- 0195 calls people book themselves, and calendar invites (almash REQ-150). See docs/changes/0195_calls_and_calendar.md.
--   1. An advertiser lead or somebody who wants to deliver picks the time of a call from set weekly hours, and changes or cancels it
--      by the same private link. One call at a time on the line: the table itself refuses a second one.
--   2. A booked call, a confirmed run day and a route day reach calendars as invites, with their changes and cancellations.
-- Nothing goes to old rows: no email, notice or alert is made here.
-- locks-ok: columns without a rewrite; email_queue is replaced by itself with one more argument that has a default.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_calls_and_calendar.sql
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

-- 1. Calls -----------------------------------------------------------------------------------------------------------------------------
-- The weekly hours, by ISO weekday, in Toronto time. An empty list of days switches booking off. Edited on Staff > Texts and calls.
insert into app.setting (key, value, label, section, is_public) values
  ('call_hours', '{"days": {"1": ["10:00", "16:00"], "2": ["10:00", "16:00"], "3": ["10:00", "16:00"], "4": ["10:00", "16:00"], "5": ["10:00", "16:00"]}, "off": [], "minutes": 15, "notice_hours": 2, "ahead_days": 14}',
   'Weekly hours when people can book a call', 'leads', false);
-- it has its own form, so the plain list of settings leaves it out
select pg_temp.patch_fn('app.admin_settings()'::regprocedure, $o$order by section, key) from app.setting),$o$, $n$order by section, key) from app.setting where key <> 'call_hours'),$n$);

alter table app.lead add column call_token text unique check (call_token ~ '^[0-9a-f]{64}$');

create table app.call_booking (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('advertiser', 'distributor')),
  lead_id     uuid references app.lead(id) on delete cascade,
  booking_id  uuid references app.slot_booking(id) on delete cascade,
  name        text,
  email       text,
  phone       text,
  about       text check (length(about) <= 500),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  status      text not null default 'booked' check (status in ('booked', 'cancelled', 'done', 'missed')),
  cancelled_by text check (cancelled_by in ('them', 'us')),
  reason      text check (length(reason) <= 300),
  picked_at   timestamptz not null default now(),
  reminded_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_at > starts_at),
  check (lead_id is not null or booking_id is not null),
  constraint call_booking_one_line exclude using gist (tstzrange(starts_at, ends_at) with &&) where (status = 'booked')
);
create index call_booking_lead on app.call_booking (lead_id);
create index call_booking_slot on app.call_booking (booking_id);
create index call_booking_when on app.call_booking (starts_at);
alter table app.call_booking enable row level security;

insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('call_booked', 'An advertiser booked, moved or cancelled a call', 'leads', '{admin,sales}', 'normal', 'leads', 'Call them at that time from the shared line. A lead with an owner alerts that person only.'),
  ('call_deliver', 'Somebody who wants to deliver booked, moved or cancelled a call', 'runs', '{admin,ops}', 'normal', 'runs', 'Call them at that time from the shared line.');
insert into app.todo_rule (src, role) values ('call_booked', 'sales'), ('call_deliver', 'ops');
insert into app.email_life (code, hours) values ('call_reminder', 20);

create function app.call_when(p timestamptz) returns text language sql immutable set search_path = app, pg_temp as $$
  select to_char(t, 'FMMonth FMDD') || ' at ' || to_char(t, 'FMHH12:MI') || case when extract(hour from t) < 12 then ' a.m.' else ' p.m.' end from (select p at time zone 'America/Toronto' as t) x $$;

/** Who a private link is for: the link of a slot request, or the call link of a lead. A merged lead leads to the one that stayed. */
create function app._call_who(p_token text) returns table (kind text, lead_id uuid, booking_id uuid, name text, email text, phone text, owner_id uuid, number text, open boolean)
language sql stable security definer set search_path = app, pg_temp as $$
  select 'advertiser', b.lead_id, b.id, coalesce(ad.contact_name, ad.business_name), ad.email, ad.phone, coalesce(b.assignee_staff_id, l.owner_id), b.number, b.status <> 'cancelled' and not ad.blocked
    from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id left join app.lead l on l.id = b.lead_id
   where b.public_token = p_token and length(p_token) = 64
  union all
  select case when l.wants = 'deliver' then 'distributor' else 'advertiser' end, l.id, null, coalesce(l.name, l.business_name), l.email, l.phone, l.owner_id, null, l.status not in ('spam', 'merged') and not coalesce(ad.blocked, false)
    from app.lead t join app.lead l on l.id = case when t.status = 'merged' then coalesce(t.repeat_of, t.id) else t.id end left join app.advertiser ad on ad.id = l.advertiser_id
   where t.call_token = p_token and length(p_token) = 64
  limit 1 $$;

/** The times that are still free, inside the weekly hours. A call that is being moved does not stand in its own way. */
create function app.call_slots(p_except uuid default null) returns setof timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select s.at from (select value as v from app.setting where key = 'call_hours') h
    cross join lateral generate_series(0, (h.v ->> 'ahead_days')::integer) n
    cross join lateral (select app.today() + n as d) x
    cross join lateral (select h.v -> 'days' -> extract(isodow from x.d)::integer::text as t) w
    cross join lateral generate_series(x.d + (w.t ->> 0)::time, x.d + (w.t ->> 1)::time - make_interval(mins => (h.v ->> 'minutes')::integer), make_interval(mins => (h.v ->> 'minutes')::integer)) g
    cross join lateral (select g at time zone 'America/Toronto' as at) s
   where w.t is not null and not h.v -> 'off' ? x.d::text and s.at >= now() + make_interval(hours => (h.v ->> 'notice_hours')::integer)
     and not exists (select 1 from app.call_booking c where c.status = 'booked' and c.id is distinct from p_except
                     and tstzrange(c.starts_at, c.ends_at) && tstzrange(s.at, s.at + make_interval(mins => (h.v ->> 'minutes')::integer)))
   order by s.at $$;

/** The call link of a lead, made the first time it is asked for; nothing while no hours are set. */
create function app.call_link(p_lead uuid) returns text language plpgsql security definer set search_path = app, pg_temp as $$
declare v text;
begin
  if (select value -> 'days' from app.setting where key = 'call_hours') = '{}'::jsonb then return null; end if;
  update app.lead set call_token = coalesce(call_token, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) where id = p_lead and status not in ('spam', 'merged') returning call_token into v;
  return v;
end $$;

/** The private page: the free times and the call that is booked. Only the end of the phone number is shown. */
create function app.call_page(p_token text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare w record; c app.call_booking;
begin
  select * into w from app._call_who(p_token);
  if not found then return null; end if;
  select * into c from app.call_booking x where x.status = 'booked' and x.starts_at > now() and (x.lead_id = w.lead_id or x.booking_id = w.booking_id) order by x.starts_at limit 1;
  return jsonb_build_object('kind', w.kind, 'name', split_part(coalesce(w.name, ''), ' ', 1), 'number', w.number, 'open', w.open,
    'phone_end', right(regexp_replace(coalesce(c.phone, w.phone, ''), '\D', '', 'g'), 2), 'minutes', (select (value ->> 'minutes')::integer from app.setting where key = 'call_hours'),
    'call', case when c.id is not null then jsonb_build_object('id', c.id, 'starts_at', c.starts_at, 'ends_at', c.ends_at, 'about', c.about) end,
    'slots', case when w.open then (select coalesce(jsonb_agg(s), '[]') from app.call_slots(c.id) s) else '[]'::jsonb end);
end $$;

/** The emails of one call: to the person, and to the staff member who calls, each with its calendar entry (src/server/calendar.ts). */
create function app._call_mails(c app.call_booking, p_what text, p_path text, p_owner uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(m), '[]') from (
    select jsonb_build_object('code', case p_what when 'booked' then 'call_booked' when 'reminder' then 'call_reminder' else 'call_cancelled' end, 'to', c.email, 'dedupe', 'call:' || p_what || ':' || c.id || ':' || extract(epoch from c.starts_at)::bigint || ':' || extract(epoch from c.picked_at)::bigint,
      'vars', jsonb_build_object('name', c.name, 'path', p_path, 'starts_at', c.starts_at, 'phone_end', right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 2), 'reason', c.reason, 'by_us', case when c.cancelled_by = 'us' then 'yes' end, 'deliver', case when c.kind = 'distributor' then 'yes' end),
      'event', case when p_what <> 'reminder' then jsonb_build_object('key', 'call:' || c.id, 'starts', c.starts_at, 'ends', c.ends_at, 'title', 'Call with AdRunners', 'about', 'We call you. Change or cancel it on your page:', 'off', p_what = 'cancelled') end) as m
    where c.email is not null
    union all
    select jsonb_build_object('code', case p_what when 'booked' then 'staff_call_booked' else 'staff_call_cancelled' end, 'to', t.email, 'dedupe', 'staffcall:' || p_what || ':' || c.id || ':' || extract(epoch from c.starts_at)::bigint || ':' || extract(epoch from c.picked_at)::bigint,
      'vars', jsonb_build_object('path', '/staff/phone?call=' || c.id, 'starts_at', c.starts_at, 'who', split_part(coalesce(c.name, 'Somebody'), ' ', 1), 'deliver', case when c.kind = 'distributor' then 'yes' end),
      'event', jsonb_build_object('key', 'call:' || c.id, 'starts', c.starts_at, 'ends', c.ends_at, 'title', 'Call ' || split_part(coalesce(c.name, 'somebody'), ' ', 1) || case when c.kind = 'distributor' then ' about delivering' else ' about a slot' end, 'about', 'Call from the shared line. The number is on the page:', 'off', p_what = 'cancelled'))
    from (select coalesce((select s.email from app.staff s where s.id = p_owner and s.active and c.kind = 'advertiser'), nullif(app.setting_text('staff_alert_email'), '')) as email) t
    where p_what <> 'reminder' and t.email is not null) q $$;

/** The team hears of it: the owner of the lead alone, or everybody in the role. */
create function app._call_alert(c app.call_booking, p_owner uuid, p_title text, p_body text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.alert_rule; v_code text := case c.kind when 'distributor' then 'call_deliver' else 'call_booked' end; v_url text := '/staff/phone?call=' || c.id;
begin
  if c.kind = 'advertiser' and exists (select 1 from app.staff where id = p_owner and active) then
    select * into r from app.alert_rule where rule = v_code and enabled;
    if r.rule is not null then
      insert into app.alert (staff_id, code, tier, title, body, url, grp) values (p_owner, v_code, r.tier, p_title, p_body, v_url, r.grp);
      perform app.live_bump(array['alerts']);
    end if;
  else perform app.alert_raise(v_code, p_title, p_body, v_url); end if;
end $$;

/** Books the call of a private link, or moves the one it has. */
create function app.call_book(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare w record; c app.call_booking; v_at timestamptz; v_phone text; v_moved boolean; v_kind text; v_title text; v_len interval;
begin
  select * into w from app._call_who(p_token);
  if not found then raise exception 'This link does not work. Ask us for a new one.' using errcode = 'P0001'; end if;
  if not w.open then raise exception 'This request is closed. Send us a new one and we call you about it.' using errcode = 'P0001'; end if;
  begin v_at := (p ->> 'at')::timestamptz; exception when others then v_at := null; end;
  if v_at is null then raise exception 'Pick a time first.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('call_book', 0));
  select * into c from app.call_booking x where x.status = 'booked' and x.starts_at > now() and (x.lead_id = w.lead_id or x.booking_id = w.booking_id) order by x.starts_at limit 1 for update;
  v_moved := c.id is not null;
  v_phone := coalesce(nullif(btrim(coalesce(p ->> 'phone', '')), ''), c.phone, w.phone);
  if app.phone_e164(v_phone) is null then raise exception 'Add a phone number with its area code, so we can call you.' using errcode = 'P0001'; end if;
  if v_moved and c.starts_at = v_at and c.phone = v_phone then return jsonb_build_object('ok', true, 'starts_at', c.starts_at, 'again', true); end if;
  if not exists (select 1 from app.call_slots(c.id) s where s = v_at) then raise exception 'That time is taken or over. Pick another one.' using errcode = 'P0001'; end if;
  if not app.rate_check('call_book:' || coalesce(w.lead_id, w.booking_id), 10, '1 day') then raise exception 'That is a lot of changes for one day. Call or email us and we set the time together.' using errcode = 'P0001'; end if;
  v_len := make_interval(mins => (select (value ->> 'minutes')::integer from app.setting where key = 'call_hours'));
  begin
    if v_moved then
      update app.call_booking set starts_at = v_at, ends_at = v_at + v_len, phone = v_phone, about = coalesce(nullif(left(btrim(coalesce(p ->> 'about', '')), 500), ''), about), picked_at = clock_timestamp(), reminded_at = null, updated_at = now() where id = c.id returning * into c;
    else
      insert into app.call_booking (kind, lead_id, booking_id, name, email, phone, about, starts_at, ends_at)
      values (w.kind, w.lead_id, w.booking_id, w.name, w.email, v_phone, nullif(left(btrim(coalesce(p ->> 'about', '')), 500), ''), v_at, v_at + v_len) returning * into c;
    end if;
  exception when exclusion_violation then raise exception 'That time was just taken. Pick another one.' using errcode = 'P0001'; end;
  v_kind := case c.kind when 'distributor' then 'call_deliver' else 'call_booked' end;
  v_title := 'Call ' || coalesce(c.name, 'somebody') || ' on ' || app.call_when(c.starts_at);
  perform app.todo_open(v_kind, c.id, v_title, case c.kind when 'distributor' then 'ops' else 'sales' end, '/staff/phone?call=' || c.id, (c.starts_at at time zone 'America/Toronto')::date, 1);
  update app.todo set title = v_title, due = (c.starts_at at time zone 'America/Toronto')::date, assignee_staff_id = case when c.kind = 'advertiser' then (select s.id from app.staff s where s.id = w.owner_id and s.active) end where kind = v_kind and subject_id = c.id and done_at is null;
  perform app._call_alert(c, w.owner_id, coalesce(c.name, 'Somebody') || case when v_moved then ' moved a call to ' else ' booked a call on ' end || app.call_when(c.starts_at), c.about);
  insert into app.activity (kind, summary, url) values ('call', case when v_moved then 'A call was moved to ' else 'A call was booked for ' end || app.call_when(c.starts_at), '/staff/phone?call=' || c.id);
  perform app.live_bump(array['calls', 'leads']);
  return jsonb_build_object('ok', true, 'starts_at', c.starts_at, 'moved', v_moved, 'mail', app._call_mails(c, 'booked', '/call/' || p_token, w.owner_id));
end $$;

/** Calls off one call, by the person or by staff. */
create function app._call_off(p_id uuid, p_by text, p_reason text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.call_booking; v_owner uuid; v_token text;
begin
  update app.call_booking set status = 'cancelled', cancelled_by = p_by, reason = nullif(left(btrim(coalesce(p_reason, '')), 300), ''), updated_at = now() where id = p_id and status = 'booked' returning * into c;
  if c.id is null then return '[]'::jsonb; end if;
  select coalesce(b.assignee_staff_id, l.owner_id), coalesce(b.public_token, app.call_link(c.lead_id)) into v_owner, v_token from (select 1) o left join app.slot_booking b on b.id = c.booking_id left join app.lead l on l.id = c.lead_id;
  perform app.todo_close('call_booked', c.id); perform app.todo_close('call_deliver', c.id);
  if p_by = 'them' then perform app._call_alert(c, v_owner, coalesce(c.name, 'Somebody') || ' cancelled the call on ' || app.call_when(c.starts_at), null); end if;
  perform app.live_bump(array['calls', 'leads']);
  return app._call_mails(c, 'cancelled', coalesce('/call/' || v_token, '/'), v_owner);
end $$;

create function app.call_cancel(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare w record; v uuid;
begin
  select * into w from app._call_who(p_token);
  if not found then raise exception 'This link does not work. Ask us for a new one.' using errcode = 'P0001'; end if;
  select x.id into v from app.call_booking x where x.status = 'booked' and x.starts_at > now() and (x.lead_id = w.lead_id or x.booking_id = w.booking_id) order by x.starts_at limit 1 for update;
  if v is null then return jsonb_build_object('ok', true); end if;
  return jsonb_build_object('ok', true, 'mail', app._call_off(v, 'them', null));
end $$;

/** One reminder, a day before; none when the call was picked less than a day before it. */
create function app.job_call_reminders(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.call_booking; v jsonb := '[]'; v_token text;
begin
  for c in update app.call_booking set reminded_at = p_now where status = 'booked' and reminded_at is null and starts_at > p_now + interval '1 hour' and starts_at <= p_now + interval '24 hours' and picked_at < starts_at - interval '24 hours'
      and not exists (select 1 from app.lead l where l.id = call_booking.lead_id and l.status = 'spam')
      and not exists (select 1 from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id where b.id = call_booking.booking_id and (b.status = 'cancelled' or ad.blocked))
    returning * loop
    v_token := coalesce((select public_token from app.slot_booking where id = c.booking_id), app.call_link(c.lead_id));
    v := v || app._call_mails(c, 'reminder', coalesce('/call/' || v_token, '/'), null);
  end loop;
  return jsonb_build_object('mail', v);
end $$;

-- Staff: Sales see the calls of advertisers (their own and nobody's leads), Operations those of people who want to deliver, an Admin both.
create function app._call_staff_sees(c app.call_booking) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select case current_setting('app.staff_role', true) when 'sales' then c.kind = 'advertiser' and app.lead_seen(coalesce((select assignee_staff_id from app.slot_booking where id = c.booking_id), (select owner_id from app.lead where id = c.lead_id)))
    when 'ops' then c.kind = 'distributor' when 'admin' then true else false end $$;
create function app.call_staff() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('hours', (select value from app.setting where key = 'call_hours'), 'can_set', current_setting('app.staff_role', true) in ('admin', 'sales'),
    'calls', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'name', c.name, 'phone', c.phone, 'about', c.about, 'starts_at', c.starts_at, 'over', c.ends_at < now(), 'status', c.status, 'cancelled_by', c.cancelled_by,
        'number', b.number, 'url', case when c.booking_id is not null then '/staff/bookings/' || c.booking_id else '/staff/leads?lead=' || c.lead_id end) order by c.status <> 'booked', case when c.status = 'booked' then c.starts_at end, c.starts_at desc), '[]')
      from app.call_booking c left join app.slot_booking b on b.id = c.booking_id where (c.status = 'booked' or c.updated_at > now() - interval '7 days') and app._call_staff_sees(c))) $$;
create function app.call_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.call_booking; w text := p ->> 'what'; v jsonb := '[]';
begin
  select * into c from app.call_booking where id = (p ->> 'id')::uuid for update;
  if c.id is null or not app._call_staff_sees(c) then raise exception 'That call was not found.' using errcode = 'P0001'; end if;
  if c.status <> 'booked' then raise exception 'That call is settled already.' using errcode = 'P0001'; end if;
  if w = 'cancel' then
    if c.starts_at <= now() then raise exception 'Its time has passed. Say if you spoke or if nobody answered.' using errcode = 'P0001'; end if;
    if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then raise exception 'Write why, in a few words. They read it in the email.' using errcode = 'P0001'; end if;
    v := app._call_off(c.id, 'us', p ->> 'reason');
  elsif w in ('done', 'missed') then
    if c.starts_at > now() then raise exception 'This call is still to come.' using errcode = 'P0001'; end if;
    update app.call_booking set status = w, updated_at = now() where id = c.id;
    if w = 'done' then update app.lead set last_contact_at = now() where id = c.lead_id; end if;
    perform app.todo_close('call_booked', c.id); perform app.todo_close('call_deliver', c.id);
    perform app.live_bump(array['calls', 'leads']);
  else raise exception 'That choice is not available.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'mail', v);
end $$;
/** Sends a lead its link to pick a time. */
create function app.call_link_send(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v text; v_role text := current_setting('app.staff_role', true);
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id);
  if l.id is null then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if v_role = 'ops' and l.wants is distinct from 'deliver' or v_role = 'sales' and l.wants = 'deliver' then raise exception '%', case v_role when 'ops' then 'Sales send this to advertisers.' else 'Operations send this to people who want to deliver.' end using errcode = '42501'; end if;
  if l.status in ('spam', 'merged') then raise exception 'This lead is closed.' using errcode = 'P0001'; end if;
  if nullif(btrim(l.email), '') is null then raise exception 'This lead left no email address.' using errcode = 'P0001'; end if;
  if not app.email_may_send(l.email, 'transactional') then raise exception 'Email to this address does not arrive. Reach them another way.' using errcode = 'P0001'; end if;
  v := app.call_link(l.id);
  if v is null then raise exception 'Set the hours for calls first, on Texts and calls.' using errcode = 'P0001'; end if;
  if not app.rate_check('call_link:' || l.id, 1, '12 hours') then raise exception 'The link went out today already.' using errcode = 'P0001'; end if;
  perform app.note_add('lead', l.id, 'Sent the link to pick a time for a call.', p_staff);
  return jsonb_build_object('ok', true, 'mail', jsonb_build_array(jsonb_build_object('code', 'call_link', 'to', l.email, 'dedupe', 'calllink:' || l.id || ':' || extract(epoch from now())::bigint,
    'vars', jsonb_build_object('name', l.name, 'path', '/call/' || v, 'deliver', case when l.wants = 'deliver' then 'yes' end))));
end $$;
/** The weekly hours from the form: d1_from, d1_to ... d7_to, the days off one on each line, and the length of a call. */
create function app.call_hours_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_days jsonb := '{}'; v_off jsonb := '[]'; f text; t text; n integer; x text; v_min integer;
  v_name text[] := array['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
begin
  v_min := case when p ->> 'minutes' in ('15', '20', '30') then (p ->> 'minutes')::integer end;
  if v_min is null then raise exception 'Pick how long a call is.' using errcode = 'P0001'; end if;
  for n in 1..7 loop
    f := nullif(btrim(coalesce(p ->> ('d' || n || '_from'), '')), ''); t := nullif(btrim(coalesce(p ->> ('d' || n || '_to'), '')), '');
    continue when f is null and t is null;
    if f is null or t is null then raise exception '% needs both a start and an end, or neither.', v_name[n] using errcode = 'P0001'; end if;
    if f !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or t !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Write the times of % as 10:00 or 16:30.', v_name[n] using errcode = 'P0001'; end if;
    if t::time - f::time < make_interval(mins => v_min) then raise exception '% ends before one call fits.', v_name[n] using errcode = 'P0001'; end if;
    v_days := v_days || jsonb_build_object(n::text, jsonb_build_array(f, t));
  end loop;
  foreach x in array regexp_split_to_array(btrim(coalesce(p ->> 'off', '')), '[\s,]+') loop
    continue when x = '';
    begin
      if x !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'no'; end if;
      if x::date >= app.today() then v_off := v_off || to_jsonb(x::date::text); end if;
    exception when others then raise exception 'Write each day off as 2027-02-15, one on each line.' using errcode = 'P0001'; end;
  end loop;
  if jsonb_array_length(v_off) > 100 then raise exception 'Keep it to 100 days off.' using errcode = 'P0001'; end if;
  update app.setting set value = value || jsonb_build_object('days', v_days, 'off', v_off, 'minutes', v_min), updated_at = now(), updated_by = current_setting('app.staff_id', true) where key = 'call_hours';
  perform app.live_bump(array['settings', 'calls']);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_read:threads' then$o$, $n$    when 'staff_read:call_bookings' then
      if v_owner then perform set_config('app.staff_role', 'admin', true); end if;
      return app.call_staff();
    when 'staff_do:call_hours_set', 'staff_do:call_act', 'staff_do:call_link_send' then
      if v_owner then perform set_config('app.staff_role', 'admin', true); end if;
      if p_name = 'call_hours_set' and v_role not in ('admin', 'sales') and not v_owner then raise exception 'This is for Sales and administrators.' using errcode = '42501'; end if;
      return case p_name when 'call_hours_set' then app.call_hours_set(p) when 'call_act' then app.call_act(p, p_staff) else app.call_link_send(p, p_staff) end;
    when 'staff_read:threads' then$n$);
-- the Call button of a booked call rings the number they gave for it
select pg_temp.patch_fn('app.call_target(jsonb)'::regprocedure, $o$  elsif p ->> 'kind' = 'booking' then$o$, $n$  elsif p ->> 'kind' = 'call' then
    select jsonb_build_object('phone', c.phone, 'name', c.name, 'about', case when c.booking_id is not null then jsonb_build_object('kind', 'booking', 'id', c.booking_id) else jsonb_build_object('kind', 'lead', 'id', c.lead_id) end) into v
      from app.call_booking c where c.id = (p ->> 'id')::uuid and app._call_staff_sees(c);
  elsif p ->> 'kind' = 'booking' then$n$);
-- the request page shows the call, or the way to book one
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$    'info_ask', case$o$, $n$    'call_at', (select min(c.starts_at) from app.call_booking c where (c.booking_id = b.id or c.lead_id = b.lead_id) and c.status = 'booked' and c.starts_at > now()),
    'can_call', b.status <> 'cancelled' and (select value -> 'days' <> '{}'::jsonb from app.setting where key = 'call_hours'),
    'info_ask', case$n$);

-- 2. Calendar --------------------------------------------------------------------------------------------------------------------------
-- What the calendar of one address shows for one thing, so a change is an update of the same entry and a cancellation finds it.
create table app.calendar_invite (
  key        text not null check (key ~ '^(call|run|route):[0-9a-f-]{36}$'),
  email      text not null check (email = lower(email)),
  sequence   integer not null default 0,
  starts     text not null,
  ends       text not null,
  title      text not null,
  live       boolean not null default true,
  carried_by text not null,
  updated_at timestamptz not null default now(),
  primary key (key, email)
);
alter table app.calendar_invite enable row level security;
/** What the calendar file of an email says: an invite, its update, a cancellation, or nothing when the calendar is right already.
 *  The same email asked again gets the same answer. update_only: nobody was invited before, so this email is no invite. */
create function app.calendar_next(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.calendar_invite; v_off boolean := coalesce((p ->> 'off')::boolean, false); v_by text := p ->> 'by'; v_mail text := lower(p ->> 'email');
begin
  insert into app.calendar_invite (key, email, starts, ends, title, carried_by) select p ->> 'key', v_mail, p ->> 'starts', p ->> 'ends', p ->> 'title', v_by
   where not v_off and not coalesce((p ->> 'update_only')::boolean, false) on conflict (key, email) do nothing returning * into c;
  if c.key is null then
    select * into c from app.calendar_invite where key = p ->> 'key' and email = v_mail for update;
    if c.key is null then return null; end if;
    if c.carried_by <> v_by then
      if v_off then
        if not c.live then return null; end if;
        update app.calendar_invite set live = false, sequence = sequence + 1, carried_by = v_by, updated_at = now() where key = c.key and email = c.email returning * into c;
      else
        if c.live and (c.starts, c.ends, c.title) = (p ->> 'starts', p ->> 'ends', p ->> 'title') then return null; end if;
        if not c.live and coalesce((p ->> 'update_only')::boolean, false) then return null; end if;
        update app.calendar_invite set live = true, sequence = sequence + 1, starts = p ->> 'starts', ends = p ->> 'ends', title = p ->> 'title', carried_by = v_by, updated_at = now() where key = c.key and email = c.email returning * into c;
      end if;
    end if;
  end if;
  return jsonb_build_object('off', not c.live, 'sequence', c.sequence, 'starts', c.starts, 'ends', c.ends, 'title', c.title);
end $$;
-- a route day: the offer and its changes carry it, and "it is no longer yours" takes it away
select pg_temp.patch_fn('app.distributor_mail(app.distributor,text,jsonb,text)'::regprocedure, $o$    'vars', jsonb_build_object('name', d.name) || coalesce(p_vars, '{}'::jsonb))) end$o$, $n$    'vars', jsonb_build_object('name', d.name) || coalesce(p_vars, '{}'::jsonb) - 'event', 'event', p_vars -> 'event')) end$n$);
select pg_temp.patch_fn('app.route_tell(uuid,uuid,text,text,text)'::regprocedure, $o$'reason', p_what), p_dedupe);$o$, $n$'reason', p_what,
    'event', case when p_code in ('distributor_route_offered', 'distributor_route_changed') then jsonb_build_object('key', 'route:' || p_route, 'starts', r.due_from, 'ends', r.due_to, 'title', 'Deliver ' || r.name || ', ' || r.hood, 'about', r.doors_planned || ' doors in ' || r.area || '. Your routes:', 'off', p_what is not null) end), p_dedupe);$n$);
-- a distributor who gives a route back gets it out of the calendar too
select pg_temp.patch_fn('app.route_do(text,jsonb)'::regprocedure, $o$      perform app.alert_raise('route_declined', d.name || ' declined ' || r.name, v_reason, '/staff/routes/' || r.id);$o$, $n$      perform app.alert_raise('route_declined', d.name || ' declined ' || r.name, v_reason, '/staff/routes/' || r.id);
      perform app.live_bump(array['runs']);
      return jsonb_build_object('ok', true, 'mail', app.route_tell(r.id, d.id, 'distributor_route_changed', 'You gave it back, so it is no longer yours. You do not need to do anything.', 'rback:' || r.id || ':' || extract(epoch from clock_timestamp())::bigint));$n$);

-- the outbox carries the file
alter table app.notification_outbox add column files jsonb;
drop function app.email_queue(text, text, text, text, text, text, text, text);
create function app.email_queue(p_to text, p_code text, p_subject text, p_html text, p_text text, p_category text, p_unsubscribe text default null, p_dedupe text default null, p_files jsonb default null) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  insert into app.notification_outbox (to_address, code, template, subject, html, body_text, category, unsubscribe_url, dedupe_key, files)
  values (lower(p_to), p_code, p_code, p_subject, p_html, p_text, p_category, p_unsubscribe, p_dedupe, p_files)
  on conflict (dedupe_key) where dedupe_key is not null do nothing returning id into v;
  return v;
end $$;
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$'unsubscribeUrl', o.unsubscribe_url) x$o$, $n$'unsubscribeUrl', o.unsubscribe_url, 'files', o.files) x$n$);

-- 3. A person's own data: in the copy they ask for, and gone when they delete their account --------------------------------------------
select pg_temp.patch_fn('app.advertiser_export(uuid)'::regprocedure, $o$    'promo_codes', ($o$, $n$    'calls', (select coalesce(jsonb_agg(jsonb_build_object('at', c.starts_at, 'phone', c.phone, 'about', c.about, 'status', c.status) order by c.starts_at), '[]'::jsonb) from app.call_booking c
      where c.booking_id in (select id from app.slot_booking where advertiser_id = a.id) or c.lead_id in (select id from app.lead where advertiser_id = a.id)),
    'promo_codes', ($n$);
select pg_temp.patch_fn('app.account_delete(uuid,jsonb)'::regprocedure, $o$  delete from app.notice where advertiser_id = ad.id and state = 'queued';$o$, $n$  perform app.todo_close('call_booked', c.id), app.todo_close('call_deliver', c.id) from app.call_booking c where c.status = 'booked' and (c.booking_id in (select id from app.slot_booking where advertiser_id = ad.id) or c.lead_id in (select id from app.lead where advertiser_id = ad.id));
  update app.call_booking set name = 'Deleted account', email = null, phone = null, about = null, reason = null, status = case when status = 'booked' then 'cancelled' else status end, updated_at = now()
   where booking_id in (select id from app.slot_booking where advertiser_id = ad.id) or lead_id in (select id from app.lead where advertiser_id = ad.id);
  update app.lead set call_token = null where advertiser_id = ad.id and call_token is not null;
  delete from app.calendar_invite where email = lower(ad.email);
  delete from app.notice where advertiser_id = ad.id and state = 'queued';$n$);

revoke all on function app.call_when(timestamptz), app._call_who(text), app.call_slots(uuid), app.call_link(uuid), app.call_page(text), app._call_mails(app.call_booking, text, text, uuid), app._call_alert(app.call_booking, uuid, text, text),
  app.call_book(text, jsonb), app._call_off(uuid, text, text), app.call_cancel(text), app.job_call_reminders(timestamptz), app._call_staff_sees(app.call_booking), app.call_staff(), app.call_act(jsonb, uuid), app.call_link_send(jsonb, uuid),
  app.call_hours_set(jsonb), app.calendar_next(jsonb), app.email_queue(text, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function app.call_link(uuid), app.call_page(text), app.call_book(text, jsonb), app.call_cancel(text), app.job_call_reminders(timestamptz), app.calendar_next(jsonb),
  app.email_queue(text, text, text, text, text, text, text, text, jsonb) to service_role;

update app.schema_marker set version = 195, applied_at = now();
