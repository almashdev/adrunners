-- Advertisers, slot bookings and the capture of every public form.
-- Pattern from CarmaCars 0090_contact_capture, 0011_status_flows, 0235 (To-dos close themselves); AdRunners nouns.
-- Rules held here: a full run cannot be requested; one advertiser per industry per run; a slot booked without
-- artwork opens a To-do that closes itself when the artwork arrives.

create table app.advertiser (
  id            uuid primary key default gen_random_uuid(),
  business_name text,
  contact_name  text,
  email         text check (email = lower(email)),
  phone         text,
  industry_id   text references app.industry (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index advertiser_email on app.advertiser (email) where email is not null;
create index advertiser_phone on app.advertiser (phone) where phone is not null;
create index advertiser_industry on app.advertiser (industry_id);

alter table app.lead
  add column business_name text,
  add column kind text not null default 'contact',
  add column advertiser_id uuid references app.advertiser (id) on delete set null,
  add column form_data jsonb not null default '{}'::jsonb,
  add column last_contact_at timestamptz;
create index lead_advertiser on app.lead (advertiser_id);
create index lead_owner on app.lead (owner_id);

create sequence app.slot_booking_number start 10001;

create table app.slot_booking (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique default 'AR-' || nextval('app.slot_booking_number'),
  public_token   text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  advertiser_id  uuid not null references app.advertiser (id),
  lead_id        uuid references app.lead (id) on delete set null,
  area_id        uuid references app.area (id),
  run_id         uuid references app.run (id),
  slot_type_id   text not null references app.slot_type (id),
  industry_id    text references app.industry (id),
  status         text not null default 'requested' check (status in ('requested', 'quoted', 'booked', 'artwork_ok', 'printed', 'delivered', 'cancelled')),
  service        text,
  quantity       integer check (quantity between 1 and 1000000),
  config         jsonb not null default '{}'::jsonb,
  estimate_cents integer check (estimate_cents >= 0),
  artwork_status text not null default 'missing' check (artwork_status in ('missing', 'received', 'approved')),
  artwork_note   text,
  landing_page   boolean not null default false,
  message        text,
  assignee_staff_id uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index slot_booking_status on app.slot_booking (status, created_at desc);
create index slot_booking_advertiser on app.slot_booking (advertiser_id);
create index slot_booking_lead on app.slot_booking (lead_id);
create index slot_booking_area on app.slot_booking (area_id);
create index slot_booking_run on app.slot_booking (run_id);
create index slot_booking_slot_type on app.slot_booking (slot_type_id);
create index slot_booking_industry on app.slot_booking (industry_id);
create index slot_booking_assignee on app.slot_booking (assignee_staff_id);
-- Industry exclusivity, held by the database: one booked advertiser per industry per run.
create unique index slot_booking_exclusive on app.slot_booking (run_id, industry_id)
  where run_id is not null and industry_id is not null and industry_id <> 'other' and status in ('booked', 'artwork_ok', 'printed', 'delivered');

-- Slots still free on a run (booked or later counts; a request does not hold a slot).
create function app.run_open_slots(p_run uuid) returns integer language sql stable security definer set search_path = app as $$
  select greatest(0, r.capacity - (select count(*)::integer from app.slot_booking b where b.run_id = r.id and b.status in ('booked', 'artwork_ok', 'printed', 'delivered')))
  from app.run r where r.id = p_run $$;

-- May this run take this industry? Raises the refusal in plain words. Used by the form and by the booking guard.
create function app.run_check(p_run uuid, p_industry text, p_except uuid default null) returns void
language plpgsql stable security definer set search_path = app as $$
declare r app.run;
begin
  select * into r from app.run where id = p_run;
  if r.id is null then raise exception 'That run date is not available. Pick another run date.' using errcode = 'P0001'; end if;
  if r.status <> 'planned' or r.run_date <= (now() at time zone 'America/Toronto')::date then
    raise exception 'That run is closed. Pick a later run date.' using errcode = 'P0001';
  end if;
  if (select count(*) from app.slot_booking b where b.run_id = p_run and b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and b.id is distinct from p_except) >= r.capacity then
    raise exception 'This run is full. Pick another run date.' using errcode = 'P0001';
  end if;
  if p_industry is not null and p_industry <> 'other' and exists (select 1 from app.slot_booking b where b.run_id = p_run and b.industry_id = p_industry
      and b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and b.id is distinct from p_except) then
    raise exception 'Another business in your industry already holds this run. Pick another run date.' using errcode = 'P0001';
  end if;
end $$;

create function app.slot_booking_guard() returns trigger language plpgsql security definer set search_path = app as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    if new.status = 'booked' then
      if new.run_id is null then raise exception 'Pick a run before booking the slot.' using errcode = 'P0001'; end if;
      perform app.run_check(new.run_id, new.industry_id, new.id);
    end if;
    if new.status = 'artwork_ok' then
      if new.artwork_status = 'missing' then raise exception 'Add the artwork before approving it.' using errcode = 'P0001'; end if;
      new.artwork_status := 'approved';
    end if;
  end if;
  if new.run_id is distinct from old.run_id and new.run_id is not null and new.status in ('booked', 'artwork_ok') then
    perform app.run_check(new.run_id, new.industry_id, new.id);
  end if;
  return new;
end $$;
create trigger slot_booking_a_guard before update on app.slot_booking for each row execute function app.slot_booking_guard();
create trigger slot_booking_b_flow before update of status on app.slot_booking for each row execute function app.flow_guard('slot_booking');

-- To-dos open and close themselves from the state of the booking.
create function app.slot_booking_todos() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.status = 'booked' and new.artwork_status = 'missing' then
    perform app.todo_open('artwork_missing', new.id, 'Artwork missing for ' || new.number, 'sales', '/staff/bookings/' || new.id, null, 1);
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      perform app.alert_raise('artwork_missing', 'Slot booked without artwork: ' || new.number, null, '/staff/bookings/' || new.id);
    end if;
  else
    perform app.todo_close('artwork_missing', new.id);
  end if;
  if new.status <> 'requested' then perform app.todo_close('slot_request_reply', new.id); end if;
  perform app.live_bump(array['bookings']);
  return null;
end $$;
create trigger slot_booking_todos after insert or update on app.slot_booking for each row execute function app.slot_booking_todos();

create function app.lead_todos() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.status <> 'new' then perform app.todo_close('lead_reply', new.id); end if;
  if new.status is distinct from old.status and new.status = 'contacted' then new.last_contact_at := now(); end if;
  return new;
end $$;
create trigger lead_a_todos before update on app.lead for each row execute function app.lead_todos();

-- Run due: a To-do for Operations when a planned run is close. It closes when the run moves on.
create function app.job_run_due(p_today date default (now() at time zone 'America/Toronto')::date) returns integer
language plpgsql security definer set search_path = app as $$
declare r record; n integer := 0;
begin
  for r in select run.id, run.run_date, a.name from app.run join app.area a on a.id = run.area_id
           where run.status = 'planned' and run.run_date between p_today and p_today + app.setting_int('run_due_days', 7)
             and exists (select 1 from app.slot_booking b where b.run_id = run.id and b.status in ('booked', 'artwork_ok', 'printed'))
             and not exists (select 1 from app.todo t where t.kind = 'run_due' and t.subject_id = run.id) loop
    perform app.todo_open('run_due', r.id, 'Run due: ' || r.name || ' on ' || to_char(r.run_date, 'Mon FMDD'), 'ops', '/staff/runs', r.run_date, 1);
    perform app.alert_raise('run_due', 'Run due: ' || r.name || ' on ' || to_char(r.run_date, 'Mon FMDD'), null, '/staff/runs');
    n := n + 1;
  end loop;
  return n;
end $$;
create function app.run_todos() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.status <> 'planned' then perform app.todo_close('run_due', new.id); end if;
  perform app.live_bump(array['runs']);
  return null;
end $$;
create trigger run_todos after update on app.run for each row execute function app.run_todos();

-- Every public form lands here: one lead, the advertiser, the consent record, and a slot request when the form asks
-- for one. The server calls it after the bot check and the rate limit. Returns ids and the public token, never more.
create function app.capture(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare
  v_kind text := coalesce(p ->> 'kind', 'contact');
  v_name text := nullif(btrim(left(p ->> 'name', 120)), '');
  v_business text := nullif(btrim(left(p ->> 'business_name', 160)), '');
  v_email text := nullif(lower(btrim(left(p ->> 'email', 254))), '');
  v_phone text := nullif(btrim(left(p ->> 'phone', 32)), '');
  v_message text := nullif(btrim(left(p ->> 'message', 4000)), '');
  v_industry text := nullif(p ->> 'industry', '');
  v_run uuid := nullif(p ->> 'run_id', '')::uuid;
  v_area uuid;
  v_slot text := coalesce(nullif(p ->> 'slot_type', ''), 'door_hanger');
  v_adv uuid; v_lead uuid; v_booking uuid; v_number text; v_token text; v_area_name text;
begin
  if v_kind not in ('contact', 'estimate', 'slot_request', 'place_lead') then raise exception 'That form is not known.' using errcode = 'P0001'; end if;
  if v_name is null then raise exception 'Add your name.' using errcode = 'P0001'; end if;
  if v_email is null and v_phone is null then raise exception 'Add an email address or a phone number.' using errcode = 'P0001'; end if;
  if v_email is not null and v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  if v_industry is not null and not exists (select 1 from app.industry where id = v_industry and active) then v_industry := null; end if;
  if not exists (select 1 from app.slot_type where id = v_slot and active) then raise exception 'Pick a slot type.' using errcode = 'P0001'; end if;
  select id, name into v_area, v_area_name from app.area where slug = p ->> 'area' and active;

  -- The same form sent twice within ten minutes is one lead.
  select l.id into v_lead from app.lead l where l.kind = v_kind and l.created_at > now() - interval '10 minutes'
    and ((v_email is not null and l.email = v_email) or (v_email is null and l.phone = v_phone)) order by l.created_at desc limit 1;
  if v_lead is not null then
    select b.id, b.number, b.public_token into v_booking, v_number, v_token from app.slot_booking b where b.lead_id = v_lead;
    return jsonb_build_object('lead_id', v_lead, 'booking_id', v_booking, 'number', v_number, 'token', v_token, 'repeat', true);
  end if;

  if v_kind = 'slot_request' then
    if v_area is null then raise exception 'Pick an area.' using errcode = 'P0001'; end if;
    if v_run is not null then
      if not exists (select 1 from app.run where id = v_run and area_id = v_area) then raise exception 'That run date is not available. Pick another run date.' using errcode = 'P0001'; end if;
      perform app.run_check(v_run, v_industry);
    end if;
  end if;

  if v_email is not null then
    insert into app.advertiser (business_name, contact_name, email, phone, industry_id) values (v_business, v_name, v_email, v_phone, v_industry)
    on conflict (email) where email is not null do update set business_name = coalesce(excluded.business_name, app.advertiser.business_name),
      contact_name = excluded.contact_name, phone = coalesce(excluded.phone, app.advertiser.phone),
      industry_id = coalesce(excluded.industry_id, app.advertiser.industry_id), updated_at = now()
    returning id into v_adv;
  else
    select id into v_adv from app.advertiser where phone = v_phone order by created_at limit 1;
    if v_adv is null then insert into app.advertiser (business_name, contact_name, phone, industry_id) values (v_business, v_name, v_phone, v_industry) returning id into v_adv; end if;
  end if;

  insert into app.lead (name, business_name, email, phone, message, source, path, visitor, brand_id, kind, advertiser_id, form_data)
  values (v_name, v_business, v_email, v_phone, v_message, coalesce(nullif(left(p ->> 'source', 60), ''), 'website'),
          case when p ->> 'path' ~ '^/[^ ]*$' then left(p ->> 'path', 500) end, nullif(left(p ->> 'visitor', 80), ''), 'adrunners', v_kind, v_adv,
          coalesce(p -> 'form_data', '{}'::jsonb))
  returning id into v_lead;

  -- Consent for AdRunners only. A ticked box is express; an enquiry alone is implied (CASL), and either can be withdrawn.
  if v_email is not null then
    insert into app.contact_consent (email, phone, brand_id, channel, status, basis)
    values (v_email, v_phone, 'adrunners', 'email', 'granted', case when coalesce((p ->> 'consent_marketing')::boolean, false) then 'express' else 'implied' end);
  end if;

  if v_kind in ('slot_request', 'estimate') then
    insert into app.slot_booking (advertiser_id, lead_id, area_id, run_id, slot_type_id, industry_id, service, quantity, config, estimate_cents, landing_page, message)
    values (v_adv, v_lead, v_area, v_run, v_slot, v_industry, nullif(left(p ->> 'service', 120), ''),
            case when (p ->> 'quantity') ~ '^[0-9]{1,7}$' and (p ->> 'quantity')::integer > 0 then (p ->> 'quantity')::integer end,
            coalesce(p -> 'config', '{}'::jsonb),
            case when (p ->> 'estimate_cents') ~ '^[0-9]{1,9}$' then (p ->> 'estimate_cents')::integer end,
            coalesce((p ->> 'landing_page')::boolean, false), v_message)
    returning id, number, public_token into v_booking, v_number, v_token;
    perform app.todo_open('slot_request_reply', v_booking, 'Reply to slot request ' || v_number, 'sales', '/staff/bookings/' || v_booking, null, 1);
    perform app.alert_raise('lead_new', 'New slot request ' || v_number, coalesce(v_area_name, 'Area to confirm'), '/staff/bookings/' || v_booking);
    insert into app.activity (kind, summary, url) values ('slot_request', 'New slot request ' || v_number || coalesce(' for ' || v_area_name, ''), '/staff/bookings/' || v_booking);
  else
    perform app.todo_open('lead_reply', v_lead, 'Reply to a new enquiry', 'sales', '/staff/leads', null, 1);
    perform app.alert_raise('lead_new', 'New enquiry from the website', null, '/staff/leads');
    insert into app.activity (kind, summary, url) values ('lead', 'New enquiry from the website', '/staff/leads');
  end if;
  perform app.live_bump(array['leads', 'activity']);
  return jsonb_build_object('lead_id', v_lead, 'booking_id', v_booking, 'number', v_number, 'token', v_token, 'repeat', false);
end $$;

-- One click ends marketing email for this address, for AdRunners only.
create function app.unsubscribe(p_email text) returns void language plpgsql security definer set search_path = app as $$
begin
  insert into app.contact_consent (email, brand_id, channel, status, basis) values (lower(p_email), 'adrunners', 'email', 'withdrawn', 'express');
  insert into app.email_suppression (address, reason) values (lower(p_email), 'unsubscribe') on conflict (address) do nothing;
end $$;

-- Email queue: one message per moment (the dedupe key), the server writes the branded body.
alter table app.notification_outbox add column code text, add column dedupe_key text;
create unique index notification_outbox_dedupe on app.notification_outbox (dedupe_key) where dedupe_key is not null;
create function app.email_queue(p_to text, p_code text, p_subject text, p_html text, p_text text, p_category text, p_unsubscribe text default null, p_dedupe text default null) returns uuid
language plpgsql security definer set search_path = app as $$
declare v uuid;
begin
  insert into app.notification_outbox (to_address, code, subject, html, body_text, category, unsubscribe_url, dedupe_key)
  values (lower(p_to), p_code, p_subject, p_html, p_text, p_category, p_unsubscribe, p_dedupe)
  on conflict (dedupe_key) where dedupe_key is not null do nothing returning id into v;
  return v;
end $$;

do $$
declare t text;
begin
  foreach t in array array['advertiser', 'slot_booking'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence app.slot_booking_number from public, anon, authenticated;
revoke all on function app.run_open_slots(uuid), app.run_check(uuid, text, uuid), app.slot_booking_guard(), app.slot_booking_todos(), app.lead_todos(),
  app.job_run_due(date), app.run_todos(), app.capture(jsonb), app.unsubscribe(text),
  app.email_queue(text, text, text, text, text, text, text, text) from public, anon, authenticated;

update app.schema_marker set version = 9, applied_at = now();
