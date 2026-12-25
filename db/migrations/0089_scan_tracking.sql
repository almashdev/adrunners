-- Scan tracking: every slot booking has a short code for its QR (/q/<code>). A scan is counted by day and rough device
-- type and sent on to the advertiser's own web address, or to their campaign landing page. No address, name or device id
-- of a visitor is stored: the visitor key is a hash that changes every day and is deleted after two days.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('scan_on', 'true', 'Count scans of the QR code on a printed piece', 'results', false),
  ('scan_blocked_hosts', '["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly", "rebrand.ly", "cutt.ly"]', 'Web addresses a QR code may not lead to (a site and everything under it). Short links are here because they hide where they go', 'results', false)
on conflict (key) do nothing;

create table app.scan_link (
  booking_id uuid primary key references app.slot_booking (id) on delete cascade,
  code text not null unique check (code ~ '^[2-9a-hjkmnp-z]{7}$'),
  target text not null default 'url' check (target in ('url', 'page')),
  url text check (length(url) <= 500),
  updated_at timestamptz not null default now()
);
-- Counts only, one row for each booking, day, kind and device type.
create table app.result_day (
  booking_id uuid not null references app.slot_booking (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('scan', 'view', 'call', 'directions', 'enquiry')),
  device text not null check (device in ('phone', 'tablet', 'computer', 'other')),
  hits integer not null default 0 check (hits >= 0),
  visitors integer not null default 0 check (visitors >= 0),
  primary key (booking_id, day, kind, device)
);
-- Which daily keys were seen, only to count a person once a day. Emptied after two days.
create table app.result_seen (
  booking_id uuid not null references app.slot_booking (id) on delete cascade,
  day date not null, kind text not null, visitor text not null check (visitor ~ '^[0-9a-f]{32}$'),
  primary key (booking_id, day, kind, visitor)
);
create index result_seen_day on app.result_seen (day);
alter table app.scan_link enable row level security;
alter table app.result_day enable row level security;
alter table app.result_seen enable row level security;

-- Seven letters and digits, without the ones people mix up (0 o 1 l i).
create function app.scan_code_new() returns text language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare v_set constant text := '23456789abcdefghjkmnpqrstuvwxyz'; v_raw bytea; v text; i integer;
begin
  loop
    v_raw := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex'); v := '';
    -- the first bytes of each uuid are random (the version and variant bits sit further in)
    foreach i in array array[0, 1, 2, 3, 16, 17, 18] loop v := v || substr(v_set, get_byte(v_raw, i) % 31 + 1, 1); end loop;
    exit when not exists (select 1 from app.scan_link where code = v);
  end loop;
  return v;
end $$;
create function app.scan_link_new() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.scan_link (booking_id, code) values (new.id, app.scan_code_new());
  return null;
end $$;
create trigger slot_booking_scan_link after insert on app.slot_booking for each row execute function app.scan_link_new();
insert into app.scan_link (booking_id, code) select id, app.scan_code_new() from app.slot_booking;

-- What is wrong with a web address, in words, or null. https only, a real site name, no sign-in part, no port, no raw
-- number address, not this site itself (a loop) and not on the blocked list.
create function app.link_problem(p_url text) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_host text; v_own text := lower(regexp_replace(coalesce(app.setting_text('site_origin'), ''), '^https?://(www\.)?|[/:].*$', '', 'g'));
begin
  if p_url is null or length(p_url) > 500 then return 'Add a web address of up to 500 characters.'; end if;
  if p_url !~* '^https://' then return 'The address must start with https://. Ask whoever runs your website to switch it on.'; end if;
  if p_url ~ '[[:space:][:cntrl:]<>"\\^`{|}]' then return 'That web address has a character that is not allowed.'; end if;
  v_host := lower(substring(p_url from '^[A-Za-z]+://([^/?#]*)'));
  if v_host !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,24}|xn--[a-z0-9-]{2,59})$' then return 'That web address does not look right. For example: https://yourbusiness.ca'; end if;
  if v_host ~ '\.(local|localhost|internal|lan|home|corp|test|invalid|onion)$' and v_host !~ '(^|\.)example\.test$' then return 'That web address is not on the public web.'; end if;
  if v_own <> '' and (v_host = v_own or v_host like '%.' || v_own) then return 'Use your own web address here. To send people to your AdRunners page, pick your campaign page.'; end if;
  if exists (select 1 from app.setting s, jsonb_array_elements_text(case when jsonb_typeof(s.value) = 'array' then s.value else '[]' end) h
             where s.key = 'scan_blocked_hosts' and btrim(h) <> '' and (v_host = lower(btrim(h)) or right(v_host, length(btrim(h)) + 1) = '.' || lower(btrim(h)))) then
    return 'We cannot send people to that address. Use your own web address, not a short link.';
  end if;
  return null;
end $$;

-- One counted moment. The first time a daily key is seen counts one visitor.
create function app.result_hit(p_booking uuid, p_kind text, p_device text, p_visitor text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_day date := (now() at time zone 'America/Toronto')::date; v_new integer := 0;
begin
  if p_visitor ~ '^[0-9a-f]{32}$' then
    insert into app.result_seen (booking_id, day, kind, visitor) values (p_booking, v_day, p_kind, p_visitor) on conflict do nothing;
    get diagnostics v_new = row_count;
  end if;
  insert into app.result_day (booking_id, day, kind, device, hits, visitors)
  values (p_booking, v_day, p_kind, case when p_device in ('phone', 'tablet', 'computer') then p_device else 'other' end, 1, v_new)
  on conflict (booking_id, day, kind, device) do update set hits = app.result_day.hits + 1, visitors = app.result_day.visitors + excluded.visitors;
end $$;

-- A scan: count it (unless it is a robot or a repeat burst) and say where to go. The address is checked again here, so a
-- site added to the blocked list stops at once. Null when the code is not known.
create function app.scan_go(p_code text, p_count boolean, p_device text, p_visitor text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.scan_link; b app.slot_booking; v_name text; v_open boolean;
begin
  select * into l from app.scan_link where code = lower(p_code);
  if l.booking_id is null then return null; end if;
  select * into b from app.slot_booking where id = l.booking_id;
  if p_count and app.setting_bool('scan_on', true) and b.status <> 'cancelled' then perform app.result_hit(b.id, 'scan', p_device, p_visitor); end if;
  select a.business_name, not a.blocked and b.status <> 'cancelled' into v_name, v_open from app.advertiser a where a.id = b.advertiser_id;
  return jsonb_build_object('business', case when v_open then v_name end, 'url', case when v_open and l.target = 'url' and l.url is not null and app.link_problem(l.url) is null then l.url end);
end $$;

-- The advertiser (or staff) sets where the QR leads. Every change is logged with the address before and after.
create function app.tracking_save(p_booking uuid, p jsonb, p_actor text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; l app.scan_link; v_url text := nullif(btrim(coalesce(p ->> 'url', '')), ''); v_target text := coalesce(nullif(p ->> 'target', ''), 'url'); v_bad text;
begin
  select * into b from app.slot_booking where id = p_booking for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'This request is cancelled, so its QR code leads nowhere.' using errcode = 'P0001'; end if;
  if v_target not in ('url', 'page') then raise exception 'Pick where the QR code leads.' using errcode = 'P0001'; end if;
  if v_target = 'url' and v_url is not null then
    if v_url ~* '^https://' then v_url := lower(substring(v_url from '^[^/]+//[^/?#]*')) || regexp_replace(v_url, '^[^/]+//[^/?#]*', ''); end if;
    v_bad := app.link_problem(v_url);
    if v_bad is not null then raise exception '%', v_bad using errcode = 'P0001'; end if;
  end if;
  select * into l from app.scan_link where booking_id = b.id for update;
  if v_target = 'page' then v_url := l.url; end if;
  if l.url is distinct from v_url or l.target <> v_target then
    update app.scan_link set url = v_url, target = v_target, updated_at = now() where booking_id = b.id;
    insert into app.audit_log (actor, action, subject, detail) values (p_actor, 'scan_link', b.id::text,
      jsonb_build_object('from', case l.target when 'page' then 'campaign page' else l.url end, 'to', case v_target when 'page' then 'campaign page' else v_url end));
    insert into app.activity (kind, summary, url) values ('slot_booking', 'QR code address changed for ' || b.number, '/staff/bookings/' || b.id);
    perform app.live_bump(array['bookings', 'activity']);
  end if;
  return jsonb_build_object('ok', true);
end $$;
-- The booking behind a private request link. One place, so every private-link function reads the same rule.
create function app.booking_by_token(p_token text) returns uuid language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  select b.id into v from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where b.public_token = p_token and length(p_token) = 64 and not a.blocked;
  if v is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  return v;
end $$;
create function app.tracking_set(p_token text, p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select app.tracking_save(app.booking_by_token(p_token), p, 'advertiser') $$;
-- The last changes, for staff.
create function app.tracking_log(p_booking uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', q.at, 'from', q.detail ->> 'from', 'to', q.detail ->> 'to', 'by', coalesce(s.name, 'The advertiser')) order by q.at desc), '[]')
  from (select * from app.audit_log where action = 'scan_link' and subject = p_booking::text order by at desc limit 10) q left join app.staff s on s.id::text = q.actor $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:booking_note' then$o$,
  $n$    when 'staff_do:tracking_set' then return app.tracking_save((p ->> 'id')::uuid, p, p_staff::text);
    when 'staff_do:booking_note' then$n$);

revoke all on function app.scan_code_new(), app.scan_link_new(), app.link_problem(text), app.result_hit(uuid, text, text, text), app.scan_go(text, boolean, text, text), app.tracking_save(uuid, jsonb, text),
  app.booking_by_token(text), app.tracking_set(text, jsonb), app.tracking_log(uuid) from public, anon, authenticated, service_role;
grant execute on function app.scan_go(text, boolean, text, text), app.tracking_set(text, jsonb) to service_role;
update app.schema_marker set version = 89, applied_at = now();
