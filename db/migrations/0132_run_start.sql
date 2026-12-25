-- 0132 The start of a run (almash REQ-112). See docs/changes/0132_run_start.md
-- The kit's start watch (kit 0.80.0 sql/start-watch.sql.tmpl, without the damage and at-the-door words, which no page here
-- reads, and without the table grant: the server reaches tables only through functions).
create table app.watch_open (
  kind       text not null,
  key        text not null check (char_length(key) between 1 and 200),
  todo_id    uuid references app.todo (id) on delete set null,
  opened_at  timestamptz not null default now(),
  alerted_at timestamptz,
  alerts     integer not null default 0,
  alert_ids  uuid[] not null default '{}',
  primary key (kind, key)
);
create index watch_open_todo on app.watch_open (todo_id);
alter table app.watch_open enable row level security;
revoke all on app.watch_open from public, anon, authenticated, service_role;

-- p_rows, an array of: key (this one thing), code (its rule in app.alert_rule), title, detail, url, role (who does the To do),
-- priority (1), every (minutes between two alerts, none: said once), max (alerts in all, 12), quiet (true: no alert now, the
-- To do stands). Answers {opened: [keys], alerted: [keys], closed: n}. A To do a person closed means somebody took it: it is
-- not opened again and nothing more is said while the thing lasts.
create function app.watch_sync(p_kind text, p_rows jsonb, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  x jsonb; w app.watch_open; r app.alert_rule; v_todo uuid; v_n integer; v_closed integer := 0;
  v_opened jsonb := '[]'; v_alerted jsonb := '[]'; v_url text; c record;
begin
  perform pg_advisory_xact_lock(hashtext('watch:' || p_kind));
  -- gone: the To do closes by itself
  for w in delete from app.watch_open o where o.kind = p_kind
             and not exists (select 1 from jsonb_array_elements(coalesce(p_rows, '[]')) e where e ->> 'key' = o.key) returning * loop
    update app.todo set done_at = p_now where id = w.todo_id and done_at is null;
    get diagnostics v_n = row_count; v_closed := v_closed + v_n;
    update app.alert set read_at = p_now where id = any (w.alert_ids) and read_at is null;
  end loop;
  for x in select e from jsonb_array_elements(coalesce(p_rows, '[]')) e loop
    v_url := case when x ->> 'url' ~ '^/[^/\\]' then left(x ->> 'url', 300) else '/staff' end;
    select * into w from app.watch_open where kind = p_kind and key = x ->> 'key';
    if not found then
      insert into app.todo (title, priority, source, due) values (left(x ->> 'title', 300), coalesce((x ->> 'priority')::integer, 1), 'watch:' || p_kind || ':' || (x ->> 'key'), null) returning id into v_todo;
      -- a business whose To dos have an owner role, a link and words gets them filled
      for c in select attname from pg_attribute where attrelid = 'app.todo'::regclass and not attisdropped and attname in ('role', 'url', 'detail', 'kind') loop
        execute format('update app.todo set %I = coalesce($2, %1$I) where id = $1', c.attname) using v_todo,
          case c.attname when 'role' then x ->> 'role' when 'url' then v_url when 'detail' then left(x ->> 'detail', 1000) else p_kind end;
      end loop;
      insert into app.watch_open (key, kind, todo_id, opened_at) values (x ->> 'key', p_kind, v_todo, p_now) returning * into w;
      v_opened := v_opened || to_jsonb(w.key);
    elsif w.todo_id is null or exists (select 1 from app.todo t where t.id = w.todo_id and t.done_at is not null) then
      continue;   -- somebody took it
    else
      update app.todo set title = left(x ->> 'title', 300) where id = w.todo_id and title is distinct from left(x ->> 'title', 300);
      if x ->> 'detail' is not null and exists (select 1 from pg_attribute where attrelid = 'app.todo'::regclass and attname = 'detail' and not attisdropped) then
        execute 'update app.todo set detail = $2 where id = $1 and detail is distinct from $2' using w.todo_id, left(x ->> 'detail', 1000);
      end if;
    end if;
    continue when coalesce((x ->> 'quiet')::boolean, false) or w.alerts >= coalesce((x ->> 'max')::integer, 12)
      or exists (select 1 from app.todo t where t.id = w.todo_id and t.snoozed_until > p_now)
      or (w.alerted_at is not null and (x ->> 'every' is null or w.alerted_at > p_now - make_interval(mins => (x ->> 'every')::integer)));
    select * into r from app.alert_rule where rule = x ->> 'code' and enabled;
    continue when r.rule is null;
    -- the one before is read, so a person sees one line and not twelve
    update app.alert set read_at = p_now where id = any (w.alert_ids) and read_at is null;
    with a as (
      insert into app.alert (staff_id, code, tier, title, body, url, grp)
        select s.id, r.rule, r.tier, left(x ->> 'title', 200), left(x ->> 'detail', 400), v_url, r.grp
          from app.staff s where s.active and s.email not like '%@agents.invalid' and (s.role = any (r.who) or (s.owner and 'admin' = any (r.who))) returning id)
    update app.watch_open set alerted_at = p_now, alerts = alerts + 1, alert_ids = coalesce((select array_agg(id) from a), '{}') where kind = p_kind and key = w.key;
    perform app.live_bump(array['alerts', 'todos', r.topic]);
    v_alerted := v_alerted || to_jsonb(w.key);
  end loop;
  return jsonb_build_object('opened', v_opened, 'alerted', v_alerted, 'closed', v_closed);
end $$;

revoke all on function app.watch_sync(text, jsonb, timestamptz) from public, anon, authenticated;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('run_sign_watch_days',  '14', 'Days before a run when a slot that is not signed or not paid becomes a To do for Sales', 'runs', false),
  ('run_ready_watch_days', '2',  'Days before a run when a run that is not ready becomes a To do for Operations', 'runs', false),
  ('run_photo_watch_days', '14', 'Days after a run in which missing delivery photos are asked for each morning', 'runs', false),
  ('run_photo_watch_from', to_jsonb(to_char(app.today(), 'YYYY-MM-DD')), 'Ask for missing delivery photos of runs from this date on (year-month-day)', 'runs', false),
  ('run_photo_max',        '60', 'The most delivery photos staff can add to one run', 'runs', false);

insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('booking_unsigned',   'A slot is not signed or not paid close to its run', 'bookings', array['admin', 'sales'], 'normal', 'bookings', 'Comes back once a day until it is signed and paid, or somebody closes the To do.'),
  ('run_not_ready',      'A run is close and not ready to go out',            'runs',     array['admin', 'ops'],   'urgent', 'runs',     'Comes back every four hours in the day until the run is ready, or somebody closes the To do.'),
  ('run_photos_missing', 'A run went out and its delivery photos are missing', 'runs',    array['admin', 'ops'],   'normal', 'runs',     'Comes back once a day until the photos are there, or somebody closes the To do.');

-- ---- the nearest free dates when a run is full or the industry is taken
create function app.run_near_free(p_area uuid, p_industry text, p_day date, p_run uuid, p_most integer default 3) returns table (id uuid, run_date date, open_slots integer)
language sql stable security definer set search_path = app, pg_temp as $$
  select q.id, q.run_date, q.open_slots from (select r.id, r.run_date, app.run_open_slots(r.id) as open_slots from app.run r
      where r.area_id = p_area and r.id is distinct from p_run and r.status = 'planned' and r.run_date > app.today()) q
   where q.open_slots > 0 and (coalesce(p_industry, 'other') = 'other' or not app.run_taken(q.id) ? p_industry)
   order by abs(q.run_date - coalesce(p_day, app.today())), q.run_date limit p_most $$;

-- why a run cannot take this business: full, taken, or null
create function app.run_no_room(p_run uuid, p_industry text, p_booking uuid) returns text
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if exists (select 1 from app.run where id = p_run and (status <> 'planned' or run_date <= app.today())) then return null; end if;
  perform app.run_check(p_run, p_industry, p_booking);
  return null;
exception when sqlstate 'P0001' then return case when sqlerrm like 'This run is full%' then 'full' else 'taken' end;
end $$;

-- the refusal itself names the free dates, wherever it is shown: a request, a change, a payment, a staff page
create function app.run_near_words(p_run uuid, p_industry text) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(' Free close to it: ' || string_agg(to_char(n.run_date, 'FMMonth FMDD'), ', ' order by n.run_date) || '.', '')
  from app.run r, app.run_near_free(r.area_id, p_industry, r.run_date, r.id) n where r.id = p_run $$;
select pg_temp.patch_fn('app.run_check(uuid, text, uuid)'::regprocedure, $o$raise exception 'This run is full. Pick another run date.' using$o$, $n$raise exception 'This run is full. Pick another run date.%', app.run_near_words(p_run, p_industry) using$n$);
select pg_temp.patch_fn('app.run_check(uuid, text, uuid)'::regprocedure, $o$raise exception 'Another business in your industry already holds this run. Pick another run date.' using$o$, $n$raise exception 'Another business in your industry already holds this run. Pick another run date.%', app.run_near_words(p_run, p_industry) using$n$);
select pg_temp.patch_fn('app.run_check(uuid, text, uuid)'::regprocedure, $o$raise exception 'This place is held for a business on the waitlist. Pick another run date.' using$o$, $n$raise exception 'This place is held for a business on the waitlist. Pick another run date.%', app.run_near_words(p_run, p_industry) using$n$);
-- the advertiser's own list never offers a date that would be refused
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$and app.run_open_slots(r2.id) > 0)$o$, $n$and app.run_open_slots(r2.id) > 0
               and (coalesce(b.industry_id, 'other') = 'other' or not app.run_taken(r2.id) ? b.industry_id))$n$);
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$    'history', (select coalesce$o$, $n$    'no_room', case when b.status in ('requested', 'quoted') and b.run_id is not null then app.run_no_room(b.run_id, b.industry_id, b.id) end,
    'free_runs', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'run_date', n.run_date, 'open_slots', n.open_slots) order by abs(n.run_date - r.run_date), n.run_date), '[]') from app.run_near_free(b.area_id, b.industry_id, r.run_date, b.run_id) n),
    'history', (select coalesce$n$);

-- ---- delivery photos staff add to a run whose doors have no route
create table app.run_photo (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  run_id uuid not null references app.run (id),
  storage_key text not null unique,
  bytes integer not null check (bytes > 0),
  sha256 text not null,
  shared boolean not null default false,
  shared_by uuid references app.staff (id),
  added_by uuid references app.staff (id),
  unique (run_id, sha256)
);
create index run_photo_shared_by on app.run_photo (shared_by);
create index run_photo_added_by on app.run_photo (added_by);
alter table app.run_photo enable row level security;
revoke all on app.run_photo from public, anon, authenticated, service_role;

-- How many photos a run still owes. A route cannot be finished without its photos, so this counts the doors typed by hand
-- (no route) and a done run with nothing on file.
create function app.run_photos(p_run uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with f as (select u.status,
      (select coalesce(sum(d.doors), 0) from app.distributor_drop d where d.run_id = u.id and d.status <> 'void' and not exists (select 1 from app.route x where x.drop_id = d.id))::integer as hand,
      (select count(*) from app.route x where x.run_id = u.id and x.status in ('finished', 'approved')) as walked,
      (select count(*) from app.slot_booking b where b.run_id = u.id and b.status in ('booked', 'artwork_ok', 'printed', 'delivered')) as slots,
      (select count(*) from app.run_photo p where p.run_id = u.id)::integer as have
    from app.run u where u.id = p_run),
  n as (select f.*, case when status not in ('out', 'done') then 0 when hand > 0 then app.route_photos_needed(hand) when status = 'done' and walked = 0 and slots > 0 then app.route_photos_needed(0) else 0 end as need from f)
  select jsonb_build_object('have', have, 'need', need, 'missing', greatest(need - have, 0), 'open', status in ('out', 'done'), 'max', app.setting_int('run_photo_max', 60),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'at', p.created_at, 'by', s.name, 'shared', p.shared) order by p.created_at, p.id), '[]') from app.run_photo p left join app.staff s on s.id = p.added_by where p.run_id = p_run)) from n $$;

create function app.run_photo_add(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.run; v_id uuid;
begin
  select * into r from app.run where id = (p ->> 'run_id')::uuid for update;
  if r.id is null then raise exception 'That run was not found.' using errcode = 'P0001'; end if;
  if r.status not in ('out', 'done') then raise exception 'Delivery photos go on a run that is out or done.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.run_photo where run_id = r.id and sha256 = p ->> 'sha256') then raise exception 'This photo is on the run already.' using errcode = 'P0001'; end if;
  if (select count(*) from app.run_photo where run_id = r.id) >= app.setting_int('run_photo_max', 60) then raise exception 'This run has all the photos it can hold.' using errcode = 'P0001'; end if;
  insert into app.run_photo (run_id, storage_key, bytes, sha256, added_by) values (r.id, p ->> 'storage_key', (p ->> 'bytes')::integer, p ->> 'sha256', p_staff) returning id into v_id;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
create function app.run_photo_share(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_on boolean := coalesce(p ->> 'on', '') = 'true';
begin
  update app.run_photo set shared = v_on, shared_by = case when v_on then p_staff end where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That photo was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true);
end $$;
-- a photo of the wrong street or with a face in it goes for good: the server deletes the file it names
create function app.run_photo_remove(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_key text;
begin
  delete from app.run_photo where id = (p ->> 'id')::uuid returning storage_key into v_key;
  if v_key is null then raise exception 'That photo was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'removed', v_key);
end $$;
select pg_temp.patch_fn('app.route_file(jsonb)'::regprocedure, $o$              else (select$o$, $n$              when p ->> 'what' = 'run' then (select jsonb_build_object('storage_key', storage_key, 'content_type', 'image/jpeg') from app.run_photo where id = (p ->> 'id')::uuid)
              else (select$n$);
-- the advertiser's proof counts them, and shows the ones staff picked
select pg_temp.patch_fn('app.delivery_proof(text)'::regprocedure, $o$where r.run_id = b.run_id and r.status = 'approved'),
    'photos'$o$, $n$where r.run_id = b.run_id and r.status = 'approved') + (select count(*) from app.run_photo p where p.run_id = b.run_id),
    'photos'$n$);
select pg_temp.patch_fn('app.delivery_proof(text)'::regprocedure, $o$and r.status = 'approved' and f.shared order by f.taken_at limit 60) q)$o$, $n$and r.status = 'approved' and f.shared
        union all select p.id, (select name from app.area where id = b.area_id), p.created_at, coalesce((select max(x.drop_on) from app.distributor_drop x where x.run_id = p.run_id and x.status <> 'void'), (p.created_at at time zone 'America/Toronto')::date)
          from app.run_photo p where p.run_id = b.run_id and p.shared order by taken_at limit 60) q)$n$);
select pg_temp.patch_fn('app.delivery_photo(text, uuid)'::regprocedure, $o$and f.id = p_id$o$, $n$and f.id = p_id
  union all select jsonb_build_object('storage_key', f.storage_key, 'content_type', 'image/jpeg') from app.slot_booking b join app.run_photo f on f.run_id = b.run_id and f.shared
  where length(coalesce(p_token, '')) = 64 and b.public_token = p_token and b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and f.id = p_id$n$);

-- ---- Good to go or Not yet: one list for the page, the phone app and the rule that refuses the start
create function app.run_ready(p_run uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  -- the terms are accepted by paying online. A slot paid another way, or booked by staff, cannot be signed any more: it never stops the run.
  with r as (select u.*, app.run_print(u.id) as pr from app.run u where u.id = p_run),
  b as (select x.*, app.own_prints(x) as own, app.booking_ready(x) as proof_ok from app.slot_booking x where x.run_id = p_run and x.status in ('booked', 'artwork_ok', 'printed', 'delivered')),
  t as (select x.* from app.route x where x.run_id = p_run and x.status <> 'cancelled'),
  s as (select (select count(*) from b) as n,
    (select string_agg(number, ', ' order by number) from b where terms_accepted_at is null and paid_at is null) as unsigned, (select id from b where terms_accepted_at is null and paid_at is null order by number limit 1) as unsigned_id,
    (select string_agg(number, ', ' order by number) from b where paid_at is null) as unpaid, (select id from b where paid_at is null order by number limit 1) as unpaid_id,
    (select string_agg(number, ', ' order by number) from b where not proof_ok) as unproofed, (select id from b where not proof_ok order by number limit 1) as unproofed_id,
    (select count(*) from b where not own) as to_print, (select count(*) from t) as routes,
    (select string_agg(name, ', ' order by name) from t where status in ('unassigned', 'offered')) as waiting, (select id from t where status in ('unassigned', 'offered') order by name limit 1) as waiting_id)
  select jsonb_build_array(
    jsonb_build_object('key', 'slots', 'label', 'Businesses are on this run', 'done', s.n > 0, 'hint', 'Nothing is booked on it yet.', 'href', '/staff/runs/' || r.id || '?tab=slots', 'act', 'See the slots'),
    jsonb_build_object('key', 'signed', 'label', 'Every business signed or paid', 'done', s.unsigned is null, 'optional', true, 'hint', 'Booked by staff, not signed and not paid: ' || s.unsigned || '.', 'href', '/staff/bookings/' || s.unsigned_id || '?tab=money', 'act', 'Open the first'),
    jsonb_build_object('key', 'paid', 'label', 'Every slot is paid', 'done', s.unpaid is null, 'optional', true, 'hint', 'Not paid yet: ' || s.unpaid || '.', 'href', '/staff/bookings/' || s.unpaid_id || '?tab=money', 'act', 'Open the first'),
    jsonb_build_object('key', 'proofs', 'label', 'Every proof is approved', 'done', s.unproofed is null, 'hint', 'Not approved yet: ' || s.unproofed || '.', 'href', '/staff/bookings/' || s.unproofed_id || '?tab=artwork', 'act', 'Open the first'),
    jsonb_build_object('key', 'prints', 'label', 'The prints are here', 'done', s.to_print = 0 or coalesce(r.pr ->> 'status' = 'received', r.status <> 'planned'),
      'hint', case when r.pr is null then 'No print order yet.' else 'Order ' || (r.pr ->> 'number') || ' is not marked as received.' end,
      'href', case when r.pr is null then '/staff/runs/' || r.id || '?tab=print' else '/staff/print/' || (r.pr ->> 'id') end, 'act', case when r.pr is null then 'Order the prints' else 'Open the order' end),
    -- a run may go out without routes (doors typed by hand afterwards); a route somebody made needs a distributor who said yes
    jsonb_build_object('key', 'routes', 'label', case when s.routes = 0 then 'Routes are planned' else 'Every route has a distributor who accepted' end, 'done', s.routes > 0 and s.waiting is null, 'optional', s.routes = 0,
      'hint', case when s.routes = 0 then 'With routes, the photos and doors arrive by themselves.' else 'Still waiting: ' || s.waiting || '.' end,
      'href', case when s.routes = 0 then '/staff/routes?run=' || r.id else '/staff/routes/' || s.waiting_id end, 'act', case when s.routes = 0 then 'Add routes' else 'Open the first' end))
  from r, s $$;
-- what still stops the start, in one sentence, or null
create function app.run_not_ready(p_run uuid) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select string_agg(l ->> 'hint', ' ' order by n) from jsonb_array_elements(app.run_ready(p_run)) with ordinality q(l, n) where not (l ->> 'done')::boolean and not coalesce((l ->> 'optional')::boolean, false) $$;

select pg_temp.patch_fn('app.run_move(jsonb)'::regprocedure, $o$  update app.run set status = v_to where id = r.id;$o$, $n$  if v_to = 'out' and r.status = 'printing' and coalesce(p ->> 'anyway', '') <> 'true' and app.run_not_ready(r.id) is not null then
    raise exception 'Not yet. % Finish it, or tick Send it out anyway.', app.run_not_ready(r.id) using errcode = 'P0001';
  end if;
  update app.run set status = v_to where id = r.id;$n$);
select pg_temp.patch_fn('app.staff_run(jsonb)'::regprocedure, $o$    'next', (select coalesce$o$, $n$    'ready', case when r.status in ('planned', 'printing') then app.run_ready(r.id) end, 'photos', app.run_photos(r.id),
    'next', (select coalesce$n$);
-- the distributor sees whether the flyers wait for them, and nothing about who is on the run
select pg_temp.patch_fn('app.distributor_routes(text)'::regprocedure, $o$        'started_at', r.started_at,$o$, $n$        'flyers', u.status in ('out', 'done') or coalesce(app.run_print(u.id) ->> 'status' = 'received', u.status <> 'planned')
          or not exists (select 1 from app.slot_booking x where x.run_id = u.id and x.status in ('booked', 'artwork_ok', 'printed', 'delivered') and not app.own_prints(x)), 'started_at', r.started_at,$n$);

-- ---- the watch, every five minutes: what is wrong now opens a To do, and the alert comes back in the day until it is done
create function app.run_start_watch(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_day date := (p_now at time zone 'America/Toronto')::date; v_quiet boolean := extract(hour from p_now at time zone 'America/Toronto') not between 8 and 19; a jsonb; b jsonb; c jsonb;
  v_from date := case when app.setting_text('run_photo_watch_from') ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then app.setting_text('run_photo_watch_from')::date else '-infinity' end;
begin
  select coalesce(jsonb_agg(jsonb_build_object('key', x.id, 'code', 'booking_unsigned', 'role', 'sales', 'url', '/staff/bookings/' || x.id || '?tab=money', 'every', 1440, 'quiet', v_quiet, 'priority', 1,
      'title', case when x.status <> 'quoted' then 'Booked, not signed or paid: ' when x.terms_accepted_at is null then 'Not signed yet: ' else 'Signed, not paid: ' end || x.number || ', ' || ar.name || ' on ' || to_char(u.run_date, 'FMMonth FMDD'),
      'detail', 'The run is close. Call them, or offer the place to the next business. This closes by itself when it is done.')), '[]') into a
    from app.slot_booking x join app.run u on u.id = x.run_id join app.area ar on ar.id = u.area_id
    where u.status in ('planned', 'printing') and u.run_date between v_day and v_day + app.setting_int('run_sign_watch_days', 14)
      and (x.status = 'quoted' or (x.status in ('booked', 'artwork_ok', 'printed') and x.terms_accepted_at is null and x.paid_at is null));
  select coalesce(jsonb_agg(jsonb_build_object('key', u.id, 'code', 'run_not_ready', 'role', 'ops', 'url', '/staff/runs/' || u.id, 'every', 240, 'quiet', v_quiet, 'priority', 1,
      'title', 'Not ready to go out: ' || ar.name || ' on ' || to_char(u.run_date, 'FMMonth FMDD'), 'detail', app.run_not_ready(u.id))), '[]') into b
    from app.run u join app.area ar on ar.id = u.area_id
    where u.status in ('planned', 'printing') and u.run_date between v_day and v_day + app.setting_int('run_ready_watch_days', 2)
      and exists (select 1 from app.slot_booking x where x.run_id = u.id and x.status in ('booked', 'artwork_ok', 'printed')) and app.run_not_ready(u.id) is not null;
  select coalesce(jsonb_agg(jsonb_build_object('key', u.id, 'code', 'run_photos_missing', 'role', 'ops', 'url', '/staff/runs/' || u.id || '?tab=routes', 'every', 1440, 'quiet', v_quiet, 'priority', 1,
      'title', 'Delivery photos missing: ' || ar.name || ', ' || to_char(u.run_date, 'FMMonth FMDD'),
      'detail', (f.p ->> 'missing') || ' more needed. Ask the distributor for them and add them to the run.')), '[]') into c
    from app.run u join app.area ar on ar.id = u.area_id cross join lateral (select app.run_photos(u.id) as p) f
    where u.status in ('out', 'done') and u.run_date between greatest(v_day - app.setting_int('run_photo_watch_days', 14), v_from) and v_day - 1 and (f.p ->> 'missing')::integer > 0;
  return jsonb_build_object('unsigned', app.watch_sync('booking_unsigned', a, p_now), 'ready', app.watch_sync('run_not_ready', b, p_now), 'photos', app.watch_sync('run_photos_missing', c, p_now));
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'ops_do:run_move' then$o$, $n$    when 'ops_do:run_photo_add' then return app.run_photo_add(p, p_staff);
    when 'ops_do:run_photo_share' then return app.run_photo_share(p, p_staff);
    when 'ops_do:run_photo_remove' then return app.run_photo_remove(p);
    when 'ops_do:run_move' then$n$);

revoke all on function app.run_near_free(uuid, text, date, uuid, integer), app.run_no_room(uuid, text, uuid), app.run_near_words(uuid, text), app.run_photos(uuid), app.run_photo_add(jsonb, uuid),
  app.run_photo_share(jsonb, uuid), app.run_photo_remove(jsonb), app.run_ready(uuid), app.run_not_ready(uuid), app.run_start_watch(timestamptz) from public, anon, authenticated, service_role;
grant execute on function app.run_start_watch(timestamptz) to service_role;

update app.schema_marker set version = 132, applied_at = now();
