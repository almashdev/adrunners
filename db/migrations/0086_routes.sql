-- 0086: routes. Operations splits a run into routes, a distributor walks one from a private link with photos, times and
-- places, and a finished route records the drop that a second person confirms (0056: the payout and the books do not change).
-- The distributor never reads an advertiser: every read here names its columns, and db/tests/83_routes.sql proves it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare v text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v) = 0 then raise exception 'patch text not found in %', p_sig; end if;
  execute replace(v, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('route_photo_doors_each', '100', 'A route needs one photo for this many doors', 'runs', false),
  ('route_photo_min',        '5',   'The fewest photos a route needs before it can be finished', 'runs', false),
  ('route_photo_max',        '200', 'The most photos one route can hold', 'runs', false),
  ('route_photo_max_mb',     '8',   'The largest route photo in MB', 'runs', false),
  ('route_photos_per_hour',  '240', 'Photos one distributor link can send in an hour', 'runs', false),
  ('route_doors_over_bp',    '1000', 'How far the doors on a finished route may pass the plan, in hundredths of a percent (1000 is 10 percent)', 'runs', false),
  ('route_link_days',        '45',  'Days a route link in an email stays open', 'runs', false);
update app.setting set is_public = true where key = 'distributor_rate_per_1000_cents';   -- the calculator on /deliver
insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('route_declined', 'A distributor declined a route',  'runs', array['admin', 'ops'], 'normal', 'runs', 'The route is unassigned again.'),
  ('route_late',     'A route is past its due date',    'runs', array['admin', 'ops'], 'normal', 'runs', 'Raised once for each route.'),
  ('run_late',       'A run is past its date, not done', 'runs', array['admin', 'ops'], 'normal', 'runs', 'Raised once for each run.');

create table app.route (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  run_id uuid not null references app.run (id),
  name text not null check (length(name) between 2 and 80),
  hood text not null check (length(hood) between 2 and 80),
  instructions text check (length(instructions) <= 2000),
  streets text check (length(streets) <= 4000),
  map_key text, map_type text check (map_type in ('image/png', 'image/jpeg', 'application/pdf')),
  doors_planned integer not null check (doors_planned between 1 and 100000),
  due_from date not null, due_to date not null,
  distributor_id uuid references app.distributor (id),
  status text not null default 'unassigned' check (status in ('unassigned', 'offered', 'accepted', 'started', 'finished', 'sent_back', 'approved', 'cancelled')),
  started_at timestamptz, start_lat numeric(9, 6), start_lng numeric(9, 6),
  finished_at timestamptz, doors_done integer check (doors_done between 1 and 100000), finish_note text check (length(finish_note) <= 1000),
  drop_id uuid references app.distributor_drop (id),
  back_reason text check (length(back_reason) <= 500),
  late_at timestamptz, reminded_at timestamptz,
  created_by uuid references app.staff (id), offered_by uuid references app.staff (id), planned_by uuid references app.staff (id),
  check (due_to >= due_from), check ((map_key is null) = (map_type is null)),
  check ((status in ('unassigned', 'cancelled')) or distributor_id is not null)
);
create index route_run on app.route (run_id);
create index route_distributor on app.route (distributor_id);
create index route_drop on app.route (drop_id);
create index route_created_by on app.route (created_by);
create index route_offered_by on app.route (offered_by);
create index route_planned_by on app.route (planned_by);
create index route_open on app.route (due_to) where status not in ('approved', 'cancelled');

create table app.route_event (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  route_id uuid not null references app.route (id),
  kind text not null check (kind in ('offered', 'removed', 'changed', 'accepted', 'declined', 'started', 'finished', 'sent_back', 'approved', 'cancelled')),
  who text not null, note text check (length(note) <= 500)
);
create index route_event_route on app.route_event (route_id, at);

-- The photo's own bytes carry no place or time (re-encoded on the server); those live here only.
create table app.route_photo (
  id uuid primary key,
  created_at timestamptz not null default now(),
  route_id uuid not null references app.route (id),
  taken_at timestamptz not null,
  lat numeric(9, 6) check (lat between -90 and 90), lng numeric(9, 6) check (lng between -180 and 180), accuracy_m integer check (accuracy_m >= 0),
  storage_key text not null unique, bytes integer not null check (bytes > 0), sha256 text not null,
  shared boolean not null default false, shared_by uuid references app.staff (id),
  check ((lat is null) = (lng is null)), unique (route_id, sha256)
);
create index route_photo_sha on app.route_photo (sha256);
create index route_photo_shared_by on app.route_photo (shared_by);

create table app.route_problem (
  id uuid primary key,
  at timestamptz not null default now(),
  route_id uuid not null references app.route (id),
  kind text not null check (kind in ('dog', 'no_flyers', 'building_closed', 'unsafe', 'other')),
  note text check (length(note) <= 500),
  lat numeric(9, 6) check (lat between -90 and 90), lng numeric(9, 6) check (lng between -180 and 180),
  check ((lat is null) = (lng is null))
);
create index route_problem_route on app.route_problem (route_id, at);

-- A route email carries its own key, so a second email never closes the page of someone who is out on a route.
create table app.distributor_key (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  distributor_id uuid not null references app.distributor (id),
  created_at timestamptz not null default now(), expires_at timestamptz not null
);
create index distributor_key_distributor on app.distributor_key (distributor_id);

do $$ declare t text; begin
  foreach t in array array['route', 'route_event', 'route_photo', 'route_problem', 'distributor_key'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- phone alerts for a distributor: the same devices and the same sender as the advertiser app (0054)
alter table app.push_device alter column auth_id drop not null;
alter table app.push_device add column distributor_id uuid references app.distributor (id);
alter table app.push_device add constraint push_device_owner check (auth_id is not null or distributor_id is not null);
create index push_device_distributor on app.push_device (distributor_id);

-- ---------- the private link ----------
create function app.distributor_by_token(p_token text) returns app.distributor language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.distributor; v text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{64}$' then return null; end if;
  v := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  select x.* into d from app.distributor x where x.status in ('active', 'paused')
    and (x.link_hash = v or x.id = (select k.distributor_id from app.distributor_key k where k.key_hash = v and k.expires_at > now()));
  return d;
end $$;
create function app.distributor_key_new(p_id uuid) returns text language plpgsql security definer set search_path = app, pg_temp as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from app.distributor_key where expires_at < now();
  insert into app.distributor_key (key_hash, distributor_id, expires_at)
  values (encode(sha256(convert_to(v, 'UTF8')), 'hex'), p_id, now() + make_interval(days => greatest(1, app.setting_int('route_link_days', 45))));
  return v;
end $$;
-- "Email a new private link" is how staff close a lost link, so it closes the route keys too.
select pg_temp.patch_fn('app.distributor_link(jsonb)'::regprocedure, $o$  return jsonb_build_object('ok', true, 'mail'$o$, $n$  delete from app.distributor_key where distributor_id = d.id;
  return jsonb_build_object('ok', true, 'mail'$n$);
select pg_temp.patch_fn('app.distributor_portal(text)'::regprocedure, $o$  if coalesce(p_token, '') !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into d from app.distributor where link_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and status in ('active', 'paused');$o$, $n$  d := app.distributor_by_token(p_token);$n$);
-- A key from a route email shows the routes and the statement and nothing about the bank: app.distributor_bank and
-- app.distributor_bank_save still ask for the private link, which only an Admin sends. The portal says which of the two it is.
select pg_temp.patch_fn('app.distributor_portal(text)'::regprocedure, $o$jsonb_build_object('name', d.name$o$, $n$jsonb_build_object('bank_link', d.link_hash is not distinct from encode(sha256(convert_to(p_token, 'UTF8')), 'hex'), 'name', d.name$n$);
-- the private link is sent to this address, so a change of it is an Admin's (the first address is anyone's in Operations)
select pg_temp.patch_fn('app.distributor_save(jsonb, uuid, boolean)'::regprocedure, $o$  update app.distributor set name = coalesce($o$, $n$  if not p_admin and p ? 'email' and exists (select 1 from app.distributor x where x.id = (p ->> 'id')::uuid and coalesce(x.email, x.payout_email) is not null and lower(nullif(btrim(p ->> 'email'), '')) is distinct from x.email) then
    raise exception 'Only an administrator changes a distributor''s email: their private link goes there.' using errcode = '42501';
  end if;
  update app.distributor set name = coalesce($n$);

-- ---------- small helpers ----------
create function app.today() returns date language sql stable set search_path = app, pg_temp as $$ select (now() at time zone 'America/Toronto')::date $$;
create function app.route_photos_needed(p_doors integer) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select least(greatest(app.setting_int('route_photo_min', 5), ceil(coalesce(p_doors, 0)::numeric / greatest(app.setting_int('route_photo_doors_each', 100), 1))::integer, 1), greatest(app.setting_int('route_photo_max', 200), 1)) $$;
create function app.route_log(p_route uuid, p_kind text, p_who text, p_note text default null) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.route_event (route_id, kind, who, note) values (p_route, p_kind, left(p_who, 120), left(nullif(btrim(p_note), ''), 500)) $$;
-- A place the phone sent: both numbers in range, or nothing at all. A bad place never stops the work.
create function app.geo_num(p text, p_max numeric) returns numeric language sql immutable set search_path = app, pg_temp as $$
  select case when p ~ '^-?[0-9]{1,3}(\.[0-9]{1,15})?$' and abs(p::numeric) <= p_max then round(p::numeric, 6) end $$;

-- The email and the phone alert of one route. The key goes out in the email only; the alert opens the app's own saved link.
create function app.route_tell(p_route uuid, p_distributor uuid, p_code text, p_what text, p_dedupe text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor; r record;
begin
  select * into d from app.distributor where id = p_distributor and status in ('active', 'paused');
  if d.id is null then return '[]'::jsonb; end if;
  select x.name, x.hood, x.doors_planned, x.due_from, x.due_to, a.name as area into r from app.route x join app.run u on u.id = x.run_id join app.area a on a.id = u.area_id where x.id = p_route;
  insert into app.push_outbox (token, urgent, payload)
  select t.token, false, jsonb_build_object('title', case p_code when 'distributor_route_offered' then 'A route for you' when 'distributor_route_tomorrow' then 'Route tomorrow' when 'distributor_route_back' then 'A route needs one more thing' else 'A route changed' end,
    'body', r.name || ', ' || r.hood, 'url', '/my-routes', 'tag', 'route:' || p_route, 'code', p_code)
  from app.push_device t where t.distributor_id = d.id and t.active;
  if coalesce(d.email, d.payout_email) is null then return '[]'::jsonb; end if;
  return app.distributor_mail(d, p_code, jsonb_build_object('token', app.distributor_key_new(d.id), 'route', r.name, 'hood', r.hood, 'area', r.area, 'doors', r.doors_planned,
    'due_from', r.due_from, 'due_to', r.due_to, 'reason', p_what), p_dedupe);
end $$;

-- ---------- Operations ----------
create function app.route_row(r app.route) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', r.id, 'run_id', r.run_id, 'run_date', u.run_date, 'area', a.name, 'name', r.name, 'hood', r.hood, 'doors_planned', r.doors_planned, 'doors_done', r.doors_done,
    'due_from', r.due_from, 'due_to', r.due_to, 'status', r.status, 'distributor_id', r.distributor_id, 'distributor', (select name from app.distributor where id = r.distributor_id),
    'late', r.status in ('unassigned', 'offered', 'accepted', 'started', 'sent_back') and r.due_to < app.today(), 'started_at', r.started_at, 'finished_at', r.finished_at,
    'photos', (select count(*) from app.route_photo p where p.route_id = r.id), 'problems', (select count(*) from app.route_problem p where p.route_id = r.id))
  from app.run u join app.area a on a.id = u.area_id where u.id = r.run_id $$;

create function app.routes_list(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('today', app.today(),
    'photos_min', app.setting_int('route_photo_min', 5), 'photos_doors_each', app.setting_int('route_photo_doors_each', 100),
    'routes', coalesce((select jsonb_agg(app.route_row(r) order by r.due_from, r.name) from (select * from app.route r where r.status <> 'cancelled'
        and case when nullif(p ->> 'run', '') is not null then r.run_id = (p ->> 'run')::uuid else r.status <> 'approved' or r.updated_at > now() - interval '30 days' end order by r.due_from, r.name limit 500) r), '[]'),
    'distributors', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'has_email', coalesce(d.email, d.payout_email) is not null) order by d.name) from app.distributor d where d.status = 'active'), '[]'),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'run_date', u.run_date, 'area', a.name, 'status', u.status,
        'routes', (select count(*) from app.route r where r.run_id = u.id and r.status <> 'cancelled'), 'doors', (select coalesce(sum(r.doors_planned), 0) from app.route r where r.run_id = u.id and r.status <> 'cancelled')) order by u.run_date, a.name)
      from app.run u join app.area a on a.id = u.area_id
      where u.id = nullif(p ->> 'run', '')::uuid or (u.status <> 'done' and u.run_date between app.today() - 30 and app.today() + 60)), '[]')) $$;

create function app.route_view(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare r app.route;
begin
  select * into r from app.route where id = (p ->> 'id')::uuid;
  if r.id is null then raise exception 'That route was not found.' using errcode = 'P0001'; end if;
  return app.route_row(r) || jsonb_build_object('instructions', r.instructions, 'streets', r.streets, 'map', r.map_type, 'finish_note', r.finish_note, 'back_reason', r.back_reason,
    'start_lat', r.start_lat, 'start_lng', r.start_lng, 'photos_needed', app.route_photos_needed(coalesce(r.doors_done, r.doors_planned)),
    'drop', (select jsonb_build_object('id', x.id, 'status', x.status, 'amount_cents', x.amount_cents, 'rate_per_1000_cents', x.rate_per_1000_cents) from app.distributor_drop x where x.id = r.drop_id),
    -- a drop typed by hand for the same person, run and day could pay twice
    'other_drop', exists (select 1 from app.distributor_drop x join app.distributor_drop mine on mine.id = r.drop_id where x.distributor_id = r.distributor_id and x.run_id = r.run_id and x.drop_on = mine.drop_on and x.status <> 'void'
        and not exists (select 1 from app.route o where o.drop_id = x.id)),
    'photo_list', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'taken_at', f.taken_at, 'received_at', f.created_at, 'lat', f.lat, 'lng', f.lng, 'accuracy_m', f.accuracy_m, 'shared', f.shared,
        'seen_before', exists (select 1 from app.route_photo o where o.sha256 = f.sha256 and o.route_id <> f.route_id)) order by f.taken_at, f.id) from app.route_photo f where f.route_id = r.id), '[]'),
    'problem_list', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'note', x.note, 'at', x.at, 'lat', x.lat, 'lng', x.lng) order by x.at) from app.route_problem x where x.route_id = r.id), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('kind', e.kind, 'who', e.who, 'note', e.note, 'at', e.at) order by e.id desc) from app.route_event e where e.route_id = r.id), '[]'),
    'distributors', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'has_email', coalesce(d.email, d.payout_email) is not null) order by d.name) from app.distributor d where d.status = 'active'), '[]'));
end $$;

create function app.route_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.route; o app.route; v_who text := coalesce((select name from app.staff where id = p_staff), 'Staff'); v_to uuid; v_mail jsonb := '[]'; v_new boolean := nullif(p ->> 'id', '') is null; v_run app.run;
begin
  if v_new then
    select * into v_run from app.run where id = nullif(p ->> 'run_id', '')::uuid;
    if v_run.id is null then raise exception 'Pick the run.' using errcode = 'P0001'; end if;
    if v_run.status = 'done' then raise exception 'That run is done. Pick a run that is still open.' using errcode = 'P0001'; end if;
    r.run_id := v_run.id; r.id := gen_random_uuid(); r.status := 'unassigned';
  else
    select * into r from app.route where id = (p ->> 'id')::uuid for update;
    if r.id is null then raise exception 'That route was not found.' using errcode = 'P0001'; end if;
    if r.status in ('finished', 'approved', 'cancelled') then raise exception 'This route is finished or cancelled, so it cannot be changed.' using errcode = 'P0001'; end if;
  end if;
  o := r;
  if v_new or p ? 'name' then r.name := left(btrim(coalesce(p ->> 'name', '')), 80); end if;
  if v_new or p ? 'hood' then r.hood := left(btrim(coalesce(p ->> 'hood', '')), 80); end if;
  if p ? 'instructions' then r.instructions := nullif(left(btrim(p ->> 'instructions'), 2000), ''); end if;
  if p ? 'streets' then r.streets := nullif(left(btrim(p ->> 'streets'), 4000), ''); end if;
  if length(r.name) < 2 then raise exception 'Give the route a name.' using errcode = 'P0001'; end if;
  if length(r.hood) < 2 then raise exception 'Add the neighbourhood or postal area.' using errcode = 'P0001'; end if;
  if v_new or p ? 'doors_planned' then
    if coalesce(p ->> 'doors_planned', '') !~ '^[0-9]{1,5}$' or (p ->> 'doors_planned')::integer < 1 then raise exception 'Write how many doors the route has.' using errcode = 'P0001'; end if;
    r.doors_planned := (p ->> 'doors_planned')::integer;
  end if;
  begin
    if v_new or p ? 'due_from' then r.due_from := (p ->> 'due_from')::date; end if;
    if v_new or p ? 'due_to' then r.due_to := coalesce(nullif(p ->> 'due_to', '')::date, r.due_from); end if;
  exception when others then raise exception 'Enter the dates as YYYY-MM-DD.' using errcode = 'P0001'; end;
  if r.due_from is null then raise exception 'Pick the first day of the route.' using errcode = 'P0001'; end if;
  if r.due_to < r.due_from then raise exception 'The last day is before the first day.' using errcode = 'P0001'; end if;
  if v_new and r.due_to < app.today() then raise exception 'The last day has already passed.' using errcode = 'P0001'; end if;
  if r.due_to is distinct from o.due_to and r.due_to >= app.today() then r.late_at := null; end if;
  if r.due_from is distinct from o.due_from then r.reminded_at := null; end if;
  if p ? 'distributor_id' then
    v_to := nullif(p ->> 'distributor_id', '')::uuid;
    if v_to is distinct from r.distributor_id then
      if r.status in ('started', 'sent_back') then raise exception 'This route has started. Cancel it and add a new one for the doors that are left.' using errcode = 'P0001'; end if;
      if v_to is not null then
        if not exists (select 1 from app.distributor where id = v_to and status = 'active') then raise exception 'Pick an active distributor.' using errcode = 'P0001'; end if;
        if not exists (select 1 from app.distributor where id = v_to and coalesce(email, payout_email) is not null) then raise exception 'Add the distributor''s email first. The route is offered by email.' using errcode = 'P0001'; end if;
      end if;
      r.distributor_id := v_to; r.status := case when v_to is null then 'unassigned' else 'offered' end; r.reminded_at := null;
    end if;
  end if;
  if v_new then
    insert into app.route (id, run_id, name, hood, instructions, streets, doors_planned, due_from, due_to, distributor_id, status, created_by, offered_by)
    values (r.id, r.run_id, r.name, r.hood, r.instructions, r.streets, r.doors_planned, r.due_from, r.due_to, r.distributor_id, r.status, p_staff, case when r.distributor_id is not null then p_staff end);
  else
    update app.route set name = r.name, hood = r.hood, instructions = r.instructions, streets = r.streets, doors_planned = r.doors_planned, planned_by = case when r.doors_planned is distinct from o.doors_planned then p_staff else planned_by end, due_from = r.due_from, due_to = r.due_to,
      distributor_id = r.distributor_id, offered_by = case when r.distributor_id is distinct from o.distributor_id then p_staff else offered_by end, status = r.status, late_at = r.late_at, reminded_at = r.reminded_at, updated_at = now() where id = r.id;
  end if;
  if o.distributor_id is not null and o.distributor_id is distinct from r.distributor_id then
    perform app.route_log(r.id, 'removed', v_who, (select name from app.distributor where id = o.distributor_id));
    v_mail := v_mail || app.route_tell(r.id, o.distributor_id, 'distributor_route_changed', 'It is no longer yours. You do not need to do anything.', 'rgone:' || r.id || ':' || extract(epoch from clock_timestamp())::bigint);
  end if;
  if r.distributor_id is not null and r.distributor_id is distinct from o.distributor_id then
    perform app.route_log(r.id, 'offered', v_who, (select name from app.distributor where id = r.distributor_id));
    v_mail := v_mail || app.route_tell(r.id, r.distributor_id, 'distributor_route_offered', null, 'roffer:' || r.id || ':' || extract(epoch from clock_timestamp())::bigint);
  elsif not v_new and r.distributor_id is not null and (r.name, r.hood, r.instructions, r.streets, r.doors_planned, r.due_from, r.due_to) is distinct from (o.name, o.hood, o.instructions, o.streets, o.doors_planned, o.due_from, o.due_to) then
    perform app.route_log(r.id, 'changed', v_who);
    v_mail := v_mail || app.route_tell(r.id, r.distributor_id, 'distributor_route_changed', null, 'rchange:' || r.id || ':' || extract(epoch from clock_timestamp())::bigint);
  end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'id', r.id, 'mail', v_mail);
end $$;

create function app.route_cancel(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.route; v_mail jsonb := '[]';
begin
  select * into r from app.route where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'That route was not found.' using errcode = 'P0001'; end if;
  if r.status = 'cancelled' then return jsonb_build_object('ok', true); end if;
  if r.status in ('finished', 'approved') then raise exception 'This route is finished. Send it back first if it is wrong.' using errcode = 'P0001'; end if;
  update app.route set status = 'cancelled', updated_at = now() where id = r.id;
  perform app.route_log(r.id, 'cancelled', coalesce((select name from app.staff where id = p_staff), 'Staff'));
  if r.distributor_id is not null then v_mail := app.route_tell(r.id, r.distributor_id, 'distributor_route_changed', 'It is cancelled. You do not need to do anything.', 'rcancel:' || r.id); end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'mail', v_mail);
end $$;

create function app.route_map_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.route;
begin
  select * into r from app.route where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'That route was not found.' using errcode = 'P0001'; end if;
  if r.status in ('finished', 'approved', 'cancelled') then raise exception 'This route is finished or cancelled, so it cannot be changed.' using errcode = 'P0001'; end if;
  update app.route set map_key = nullif(p ->> 'storage_key', ''), map_type = nullif(p ->> 'content_type', ''), updated_at = now() where id = r.id;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'replaced', r.map_key);
end $$;

-- What a change of the route's drop does to the route, wherever it was confirmed or voided. Called by distributor_drop_act.
create function app.route_drop_changed(p_drop uuid, p_what text, p_reason text, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.route; v_who text := coalesce((select name from app.staff where id = p_staff), 'Staff');
begin
  select * into r from app.route where drop_id = p_drop for update;
  if r.id is null then return '{}'::jsonb; end if;
  perform app.live_bump(array['runs']);
  if p_what = 'confirm' then
    update app.route set status = 'approved', updated_at = now() where id = r.id;
    perform app.route_log(r.id, 'approved', v_who);
    return '{}'::jsonb;
  end if;
  update app.route set status = 'sent_back', back_reason = left(btrim(p_reason), 500), drop_id = null, finished_at = null, updated_at = now() where id = r.id;
  perform app.route_log(r.id, 'sent_back', v_who, p_reason);
  return jsonb_build_object('mail', app.route_tell(r.id, r.distributor_id, 'distributor_route_back', left(btrim(p_reason), 500), 'rback:' || p_drop));
end $$;
-- the distributor records the drop of a route, so the second person is anyone but the one who gave them the route
select pg_temp.patch_fn('app.distributor_drop_act(jsonb, uuid, boolean)'::regprocedure, $o$    update app.distributor_drop set status = 'confirmed'$o$, $n$    if not p_admin and exists (select 1 from app.route r where r.drop_id = x.id and p_staff in (r.created_by, r.offered_by, r.planned_by)) then raise exception 'You gave out this route or changed its doors, so someone else confirms it.' using errcode = '42501'; end if;
    update app.distributor_drop set status = 'confirmed'$n$);
select pg_temp.patch_fn('app.distributor_drop_act(jsonb, uuid, boolean)'::regprocedure, $o$  return jsonb_build_object('ok', true);$o$,
  $n$  return jsonb_build_object('ok', true) || app.route_drop_changed(x.id, p ->> 'what', p ->> 'reason', p_staff);$n$);

create function app.route_review(p jsonb, p_staff uuid, p_admin boolean) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.route;
begin
  select * into r from app.route where id = (p ->> 'id')::uuid;
  if r.id is null then raise exception 'That route was not found.' using errcode = 'P0001'; end if;
  if p ->> 'what' = 'confirm' and r.status = 'finished' then return app.distributor_drop_act(jsonb_build_object('id', r.drop_id, 'what', 'confirm'), p_staff, p_admin); end if;
  if p ->> 'what' = 'back' and r.status in ('finished', 'approved') then
    if coalesce(length(btrim(p ->> 'reason')), 0) < 3 then raise exception 'Say what is missing. The distributor reads it.' using errcode = 'P0001'; end if;
    return app.distributor_drop_act(jsonb_build_object('id', r.drop_id, 'what', 'void', 'reason', p ->> 'reason'), p_staff, p_admin);
  end if;
  raise exception 'This route is not waiting for a review.' using errcode = 'P0001';
end $$;

create function app.route_photo_share(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_on boolean := coalesce(p ->> 'on', '') = 'true';
begin
  update app.route_photo set shared = v_on, shared_by = case when v_on then p_staff end where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That photo was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true);
end $$;
create function app.route_file(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when p ->> 'what' = 'map' then (select jsonb_build_object('storage_key', map_key, 'content_type', map_type) from app.route where id = (p ->> 'id')::uuid and map_key is not null)
              else (select jsonb_build_object('storage_key', storage_key, 'content_type', 'image/jpeg') from app.route_photo where id = (p ->> 'id')::uuid) end $$;

-- ---------- the distributor's page ----------
create function app.distributor_routes(p_token text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.distributor := app.distributor_by_token(p_token);
begin
  if d.id is null then return null; end if;
  return jsonb_build_object('name', d.name, 'today', app.today(), 'rate_per_1000_cents', d.rate_per_1000_cents, 'photos_min', app.setting_int('route_photo_min', 5),
    'photos_doors_each', greatest(app.setting_int('route_photo_doors_each', 100), 1), 'photos_max', app.setting_int('route_photo_max', 200), 'photo_max_mb', app.setting_int('route_photo_max_mb', 8),
    'routes', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'hood', r.hood, 'area', a.name, 'instructions', r.instructions, 'streets', r.streets, 'map', r.map_type,
        'doors_planned', r.doors_planned, 'doors_done', r.doors_done, 'due_from', r.due_from, 'due_to', r.due_to, 'status', r.status, 'back_reason', case when r.status = 'sent_back' then r.back_reason end,
        'started_at', r.started_at, 'finished_at', r.finished_at,
        'photos', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'taken_at', f.taken_at, 'place', f.lat is not null) order by f.taken_at, f.id) from app.route_photo f where f.route_id = r.id), '[]'),
        'problems', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'note', x.note, 'at', x.at) order by x.at) from app.route_problem x where x.route_id = r.id), '[]')) order by r.due_from, r.name)
      from app.route r join app.run u on u.id = r.run_id join app.area a on a.id = u.area_id
      where r.distributor_id = d.id and r.status in ('offered', 'accepted', 'started', 'sent_back', 'finished', 'approved') and (r.status <> 'approved' or r.updated_at > now() - interval '14 days')), '[]'));
end $$;

create function app.route_do(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor := app.distributor_by_token(p_token); r app.route; w text := p ->> 'what'; v_lat numeric := app.geo_num(p ->> 'lat', 90); v_lng numeric := app.geo_num(p ->> 'lng', 180);
  v_reason text := left(btrim(coalesce(p ->> 'reason', '')), 500); v_doors integer; v_photos integer; v_need integer; v_drop uuid; v_key text;
begin
  if d.id is null then raise exception 'This link has expired. Ask us for a new one.' using errcode = 'P0001'; end if;
  select * into r from app.route where id = (p ->> 'id')::uuid and distributor_id = d.id and status <> 'cancelled' for update;
  if r.id is null then raise exception 'This route is no longer yours.' using errcode = 'P0001'; end if;
  if v_lat is null or v_lng is null then v_lat := null; v_lng := null; end if;
  case w
    when 'accept' then
      if r.status = 'accepted' then return jsonb_build_object('ok', true); end if;
      if r.status <> 'offered' then raise exception 'This route is already under way.' using errcode = 'P0001'; end if;
      update app.route set status = 'accepted', updated_at = now() where id = r.id;
      perform app.route_log(r.id, 'accepted', d.name);
    when 'decline' then
      if r.status not in ('offered', 'accepted') then raise exception 'This route has started. Call us if you cannot finish it.' using errcode = 'P0001'; end if;
      if length(v_reason) < 3 then raise exception 'Tell us why, in a few words.' using errcode = 'P0001'; end if;
      update app.route set status = 'unassigned', distributor_id = null, reminded_at = null, updated_at = now() where id = r.id;
      perform app.route_log(r.id, 'declined', d.name, v_reason);
      perform app.alert_raise('route_declined', d.name || ' declined ' || r.name, v_reason, '/staff/routes/' || r.id);
    when 'start' then
      if r.status in ('started', 'sent_back') then return jsonb_build_object('ok', true); end if;
      if r.status not in ('offered', 'accepted') then raise exception 'This route is already finished.' using errcode = 'P0001'; end if;
      if r.due_from > app.today() then raise exception 'This route starts on %.', to_char(r.due_from, 'FMMonth FMDD') using errcode = 'P0001'; end if;
      update app.route set status = 'started', started_at = now(), start_lat = v_lat, start_lng = v_lng, updated_at = now() where id = r.id;
      perform app.route_log(r.id, 'started', d.name);
    when 'problem' then
      if r.status not in ('started', 'sent_back') then raise exception 'Start the route first.' using errcode = 'P0001'; end if;
      if coalesce(p ->> 'kind', '') not in ('dog', 'no_flyers', 'building_closed', 'unsafe', 'other') then raise exception 'Pick what the problem is.' using errcode = 'P0001'; end if;
      if coalesce(p ->> 'item', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'That did not send. Try again.' using errcode = 'P0001'; end if;
      if (select count(*) from app.route_problem where route_id = r.id) >= 200 then raise exception 'That is a lot of notes for one route. Call us.' using errcode = 'P0001'; end if;
      insert into app.route_problem (id, route_id, kind, note, lat, lng) values ((p ->> 'item')::uuid, r.id, p ->> 'kind', nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''), v_lat, v_lng) on conflict (id) do nothing;
    when 'photo_remove' then
      if r.status not in ('started', 'sent_back') then raise exception 'This route is finished, so its photos stay.' using errcode = 'P0001'; end if;
      delete from app.route_photo where id = (p ->> 'item')::uuid and route_id = r.id returning storage_key into v_key;
      perform app.live_bump(array['runs']);
      return jsonb_build_object('ok', true, 'removed', v_key);
    when 'finish' then
      if r.status in ('finished', 'approved') then return jsonb_build_object('ok', true); end if;
      if r.status not in ('started', 'sent_back') then raise exception 'Start the route first.' using errcode = 'P0001'; end if;
      if coalesce(p ->> 'doors', '') !~ '^[0-9]{1,5}$' or (p ->> 'doors')::integer < 1 then raise exception 'Write how many doors you delivered.' using errcode = 'P0001'; end if;
      v_doors := (p ->> 'doors')::integer;
      if v_doors > ceil(r.doors_planned * (10000 + greatest(app.setting_int('route_doors_over_bp', 1000), 0)) / 10000.0) then raise exception 'This route was planned for % doors. Write to us first, so we change the plan.', r.doors_planned using errcode = 'P0001'; end if;
      if coalesce(p ->> 'rules', '') <> 'true' then raise exception 'Confirm that you skipped every door with a no flyers or no junk mail sign.' using errcode = 'P0001'; end if;
      select count(*) into v_photos from app.route_photo where route_id = r.id;
      v_need := app.route_photos_needed(v_doors);
      if v_photos < v_need then raise exception 'This route needs % photos for % doors. You have %.', v_need, v_doors, v_photos using errcode = 'P0001'; end if;
      insert into app.distributor_drop (distributor_id, run_id, drop_on, doors, rate_per_1000_cents, proof)
      values (d.id, r.run_id, app.today(), v_doors, d.rate_per_1000_cents, 'Route ' || r.name || ', ' || r.hood || ': ' || v_photos || ' photos on the route page') returning id into v_drop;
      update app.route set status = 'finished', finished_at = now(), doors_done = v_doors, finish_note = nullif(left(btrim(coalesce(p ->> 'note', '')), 1000), ''), drop_id = v_drop, back_reason = null, updated_at = now() where id = r.id;
      perform app.route_log(r.id, 'finished', d.name, v_doors || ' doors, ' || v_photos || ' photos');
      perform app.todo_open('distributor_drop', v_drop, 'Review the route ' || r.name || ' by ' || d.name || ' (' || v_doors || ' doors)', 'ops', '/staff/routes/' || r.id, null, 2);
      perform app.live_bump(array['money']);
    else raise exception 'That choice is not available.' using errcode = 'P0001';
  end case;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true);
end $$;

-- Asked before the server reads a photo's bytes: may this link add this photo now? 'have' = it already arrived (a retry).
create function app.route_photo_ask(p_token text, p_route uuid, p_id uuid) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.distributor := app.distributor_by_token(p_token); r app.route;
begin
  if d.id is null then return 'gone'; end if;
  select * into r from app.route where id = p_route and distributor_id = d.id;
  if r.id is null or r.status = 'cancelled' then return 'gone'; end if;
  if exists (select 1 from app.route_photo where id = p_id and route_id = r.id) then return 'have'; end if;
  if r.status not in ('started', 'sent_back') then return 'closed'; end if;
  if (select count(*) from app.route_photo where route_id = r.id) >= app.setting_int('route_photo_max', 200) then return 'full'; end if;
  return 'ok';
end $$;
create function app.route_photo_add(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_ask text; v_at timestamptz; v_lat numeric := app.geo_num(p ->> 'lat', 90); v_lng numeric := app.geo_num(p ->> 'lng', 180); r app.route;
begin
  select * into r from app.route where id = (p ->> 'route')::uuid for update;
  v_ask := app.route_photo_ask(p_token, (p ->> 'route')::uuid, (p ->> 'id')::uuid);
  if v_ask <> 'ok' then return jsonb_build_object('state', v_ask); end if;
  if exists (select 1 from app.route_photo where route_id = r.id and sha256 = p ->> 'sha256') then return jsonb_build_object('state', 'same'); end if;
  if v_lat is null or v_lng is null then v_lat := null; v_lng := null; end if;
  -- the phone's clock is a claim: outside the time of the route it is replaced by the server's own
  begin v_at := (p ->> 'taken_at')::timestamptz; exception when others then v_at := null; end;
  if v_at is null or v_at > now() + interval '5 minutes' or v_at < r.started_at - interval '1 hour' then v_at := now(); end if;
  insert into app.route_photo (id, route_id, taken_at, lat, lng, accuracy_m, storage_key, bytes, sha256)
  values ((p ->> 'id')::uuid, r.id, v_at, v_lat, v_lng, case when v_lat is not null and coalesce(p ->> 'accuracy', '') ~ '^[0-9]{1,6}$' then (p ->> 'accuracy')::integer end, p ->> 'storage_key', (p ->> 'bytes')::integer, p ->> 'sha256')
  on conflict (id) do nothing;
  if not found then return jsonb_build_object('state', 'gone'); end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('state', 'ok');
end $$;
create function app.route_my_file(p_token text, p_what text, p_id uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_what = 'map' then (select jsonb_build_object('storage_key', r.map_key, 'content_type', r.map_type) from app.route r where r.id = p_id and r.map_key is not null and r.distributor_id = d.id and r.status <> 'cancelled')
              else (select jsonb_build_object('storage_key', f.storage_key, 'content_type', 'image/jpeg') from app.route_photo f join app.route r on r.id = f.route_id where f.id = p_id and r.distributor_id = d.id and r.status <> 'cancelled') end
  from (select (app.distributor_by_token(p_token)).id) d where d.id is not null $$;
create function app.distributor_device_save(p_token text, p_push text, p_platform text, p_device text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor := app.distributor_by_token(p_token);
begin
  if d.id is null then return false; end if;
  insert into app.push_device (token, distributor_id, platform, device) values (p_push, d.id, p_platform, left(coalesce(nullif(btrim(p_device), ''), 'Phone'), 80))
  on conflict (token) do update set distributor_id = excluded.distributor_id, platform = excluded.platform, device = excluded.device, active = true, updated_at = now();
  return true;
end $$;

-- ---------- the advertiser's delivery proof ----------
-- Doors are the confirmed drops of the run. Photos only when staff picked them. Places are rounded to about 100 m and then
-- scaled to a picture 0 to 100 wide, so the answer holds no coordinates and no address can be read from it.
create function app.delivery_proof(p_token text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_pts jsonb; v_doors bigint; v_route_doors bigint;
begin
  if length(coalesce(p_token, '')) <> 64 then return null; end if;
  select * into b from app.slot_booking where public_token = p_token and run_id is not null and status in ('booked', 'artwork_ok', 'printed', 'delivered');
  if b.id is null then return null; end if;
  select coalesce(sum(doors), 0) into v_doors from app.distributor_drop where run_id = b.run_id and status in ('confirmed', 'paid');
  if v_doors = 0 then return null; end if;
  select coalesce(sum(doors_done), 0) into v_route_doors from app.route where run_id = b.run_id and status = 'approved';
  with raw as (select distinct round(f.lat, 3) as y, round(f.lng, 3) as x from app.route_photo f join app.route r on r.id = f.route_id where r.run_id = b.run_id and r.status = 'approved' and f.lat is not null),
    box as (select min(x) as x0, max(x) as x1, min(y) as y0, max(y) as y1, cos(radians(avg(y)))::numeric as k, count(*) as n from raw),
    size as (select *, greatest((x1 - x0) * k, y1 - y0, 0.004) as w from box)
  select case when max(n) >= 3 then jsonb_agg(jsonb_build_array(round(50 + ((x - (x0 + x1) / 2) * k) / w * 90), round(50 - (y - (y0 + y1) / 2) / w * 90))) end into v_pts from raw, size;
  return jsonb_build_object('number', b.number, 'area', (select name from app.area where id = b.area_id), 'doors', v_doors, 'other_doors', greatest(v_doors - v_route_doors, 0),
    'first_on', (select min(drop_on) from app.distributor_drop where run_id = b.run_id and status in ('confirmed', 'paid')),
    'last_on', (select max(drop_on) from app.distributor_drop where run_id = b.run_id and status in ('confirmed', 'paid')),
    'hoods', coalesce((select jsonb_agg(jsonb_build_object('hood', q.hood, 'doors', q.doors, 'first_on', q.a, 'last_on', q.z) order by q.hood) from (
        select r.hood, sum(r.doors_done) as doors, min(x.drop_on) as a, max(x.drop_on) as z from app.route r join app.distributor_drop x on x.id = r.drop_id where r.run_id = b.run_id and r.status = 'approved' group by r.hood) q), '[]'),
    'photo_count', (select count(*) from app.route_photo f join app.route r on r.id = f.route_id where r.run_id = b.run_id and r.status = 'approved'),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'hood', q.hood, 'on', q.d) order by q.taken_at) from (
        select f.id, r.hood, f.taken_at, (f.taken_at at time zone 'America/Toronto')::date as d from app.route_photo f join app.route r on r.id = f.route_id where r.run_id = b.run_id and r.status = 'approved' and f.shared order by f.taken_at limit 60) q), '[]'),
    'points', coalesce(v_pts, '[]'::jsonb));
end $$;
create function app.delivery_photo(p_token text, p_id uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('storage_key', f.storage_key, 'content_type', 'image/jpeg') from app.slot_booking b join app.route r on r.run_id = b.run_id and r.status = 'approved' join app.route_photo f on f.route_id = r.id and f.shared
  where length(coalesce(p_token, '')) = 64 and b.public_token = p_token and b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and f.id = p_id $$;

-- ---------- the daily job: late once, tomorrow once ----------
create function app.job_routes(p_today date default (now() at time zone 'America/Toronto')::date) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v_mail jsonb := '[]';
begin
  for r in select x.id, x.name, x.hood, x.due_to, d.name as who from app.route x left join app.distributor d on d.id = x.distributor_id
           where x.status in ('unassigned', 'offered', 'accepted', 'started', 'sent_back') and x.due_to < p_today and x.late_at is null for update of x loop
    update app.route set late_at = now() where id = r.id;
    perform app.alert_raise('route_late', 'Late route: ' || r.name || ', ' || r.hood, 'It was due by ' || to_char(r.due_to, 'FMMonth FMDD') || '. ' || coalesce('It is with ' || r.who || '.', 'Nobody has it.'), '/staff/routes/' || r.id);
  end loop;
  for r in select u.id, u.run_date, a.name from app.run u join app.area a on a.id = u.area_id where u.status <> 'done' and u.run_date < p_today and u.run_date >= p_today - 30
             and (exists (select 1 from app.route x where x.run_id = u.id and x.status <> 'cancelled') or exists (select 1 from app.slot_booking b where b.run_id = u.id and b.status in ('booked', 'artwork_ok', 'printed')))
             and not exists (select 1 from app.todo t where t.kind = 'run_late' and t.subject_id = u.id) loop
    perform app.todo_open('run_late', r.id, 'Finish the run: ' || r.name || ', ' || to_char(r.run_date, 'Mon FMDD'), 'ops', '/staff/routes?run=' || r.id, p_today, 1);
    perform app.alert_raise('run_late', 'Run not finished: ' || r.name || ', ' || to_char(r.run_date, 'Mon FMDD'), null, '/staff/routes?run=' || r.id);
  end loop;
  for r in select x.id, x.distributor_id from app.route x where x.status in ('offered', 'accepted') and x.due_from = p_today + 1 and x.reminded_at is null for update loop
    update app.route set reminded_at = now() where id = r.id;
    v_mail := v_mail || app.route_tell(r.id, r.distributor_id, 'distributor_route_tomorrow', null, 'rtomorrow:' || r.id || ':' || (p_today + 1));
  end loop;
  return jsonb_build_object('mail', v_mail);
end $$;
select pg_temp.patch_fn('app.run_todos()'::regprocedure, $o$  if new.status <> 'planned' then$o$, $n$  if new.status = 'done' then perform app.todo_close('run_late', new.id); end if;
  if new.status <> 'planned' then$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'ops_do:run_move' then$o$, $n$    when 'ops_read:routes' then return app.routes_list(p);
    when 'ops_read:route' then return app.route_view(p);
    when 'ops_read:route_file' then return app.route_file(p);
    when 'ops_do:route_save' then return app.route_save(p, p_staff);
    when 'ops_do:route_cancel' then return app.route_cancel(p, p_staff);
    when 'ops_do:route_map_set' then return app.route_map_set(p);
    when 'ops_do:route_review' then return app.route_review(p, p_staff, v_owner or v_role = 'admin');
    when 'ops_do:route_photo_share' then return app.route_photo_share(p, p_staff);
    when 'ops_do:run_move' then$n$);

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname in (
    'distributor_by_token', 'distributor_key_new', 'today', 'route_photos_needed', 'route_log', 'geo_num', 'route_tell', 'route_row', 'routes_list', 'route_view', 'route_save', 'route_cancel', 'route_map_set',
    'route_drop_changed', 'route_review', 'route_photo_share', 'route_file', 'distributor_routes', 'route_do', 'route_photo_ask', 'route_photo_add', 'route_my_file', 'distributor_device_save', 'delivery_proof', 'delivery_photo', 'job_routes') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('distributor_routes', 'route_do', 'route_photo_ask', 'route_photo_add', 'route_my_file', 'distributor_device_save', 'delivery_proof', 'delivery_photo', 'job_routes') then
      execute format('grant execute on function %s to service_role', f.sig);
    else execute format('revoke all on function %s from service_role', f.sig); end if;
  end loop;
end $$;
update app.schema_marker set version = 86, applied_at = now();
