-- 0049 Incidents (REQ-068 parity, from the reference platform's incident log): staff record a problem on a run or a slot
-- (missed doors, a complaint, damaged goods, a safety issue), Operations and Admin resolve it with a note. Every new
-- incident raises an alert for Admin and Operations. Staff of any role may record one; only Admin and Operations resolve.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.incident (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('missed_doors', 'complaint', 'damaged', 'safety', 'other')),
  body        text not null check (length(body) between 3 and 4000),
  run_id      uuid references app.run (id) on delete set null,
  booking_id  uuid references app.slot_booking (id) on delete set null,
  reporter_id uuid references app.staff (id) on delete set null,
  status      text not null default 'open' check (status in ('open', 'resolved')),
  resolution  text check (resolution is null or length(resolution) <= 2000),
  resolved_at timestamptz,
  resolved_by uuid references app.staff (id) on delete set null
);
create index incident_run on app.incident (run_id);
create index incident_booking on app.incident (booking_id);
create index incident_reporter on app.incident (reporter_id);
create index incident_resolved_by on app.incident (resolved_by);
create index incident_open on app.incident (created_at desc) where status = 'open';
alter table app.incident enable row level security;
revoke all on app.incident from public, anon, authenticated;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('incident_new', 'A new incident was recorded', 'runs', array['admin', 'ops'], 'urgent', 'runs', true, 'Look at it the same day.');

create function app.incidents_list() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('open', (select count(*) from app.incident where status = 'open'),
    'rows', coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (
      select jsonb_build_object('id', i.id, 'created_at', i.created_at, 'kind', i.kind, 'body', i.body, 'status', i.status, 'resolution', i.resolution,
        'run_date', r.run_date, 'booking_id', b.id, 'number', b.number, 'reporter', s.name) x
      from app.incident i left join app.run r on r.id = i.run_id left join app.slot_booking b on b.id = i.booking_id left join app.staff s on s.id = i.reporter_id
      order by i.created_at desc limit 200) q), '[]'::jsonb)) $$;

create function app.incident_add(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid; v_book uuid; v_run uuid;
begin
  if p ->> 'kind' not in ('missed_doors', 'complaint', 'damaged', 'safety', 'other') then raise exception 'Pick what kind of incident it is.' using errcode = 'P0001'; end if;
  if coalesce(length(btrim(p ->> 'body')), 0) < 3 then raise exception 'Say what happened.' using errcode = 'P0001'; end if;
  if nullif(btrim(p ->> 'number'), '') is not null then
    select id, run_id into v_book, v_run from app.slot_booking where number = upper(btrim(p ->> 'number'));
    if v_book is null then raise exception 'No request has that number.' using errcode = 'P0001'; end if;
  end if;
  insert into app.incident (kind, body, run_id, booking_id, reporter_id) values (p ->> 'kind', left(btrim(p ->> 'body'), 4000), v_run, v_book, p_staff) returning id into v;
  perform app.alert_raise('incident_new', 'New incident: ' || replace(p ->> 'kind', '_', ' '), left(btrim(p ->> 'body'), 140), '/staff/incidents');
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'id', v);
end $$;

create function app.incident_resolve(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if coalesce(length(btrim(p ->> 'resolution')), 0) < 3 then raise exception 'Say how it was settled.' using errcode = 'P0001'; end if;
  update app.incident set status = 'resolved', resolution = left(btrim(p ->> 'resolution'), 2000), resolved_at = now(), resolved_by = p_staff where id = (p ->> 'id')::uuid and status = 'open';
  if not found then raise exception 'That incident is not open.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.incidents_list(), app.incident_add(jsonb, uuid), app.incident_resolve(jsonb, uuid) from public, anon, authenticated;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$when 'staff_read:todos' then return app.staff_todos();$o$,
  $n$when 'staff_read:todos' then return app.staff_todos();
    when 'staff_read:incidents' then return app.incidents_list();
    when 'staff_do:incident_add' then return app.incident_add(p, p_staff);
    when 'staff_do:incident_resolve' then
      if v_role not in ('admin', 'ops') and not v_owner then raise exception 'This is for Operations and administrators.' using errcode = '42501'; end if;
      return app.incident_resolve(p, p_staff);$n$);
update app.schema_marker set version = 49, applied_at = now();
