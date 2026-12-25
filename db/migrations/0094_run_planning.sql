-- Run planning: add, move or skip a run date with conflict checks and a notice to every advertiser on it; a run page with
-- artwork readiness and the industries still open; a run goes to print only with something booked on it.
-- plan_date is the date the nightly planner gave the run, so a run moved from the 15th to the 18th is not planned a second
-- time on the 15th. A skipped run stays as a row for the same reason: the planner sees it and leaves the month alone.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.run add column plan_date date;
update app.run set plan_date = run_date;
alter table app.run drop constraint run_status_check, add constraint run_status_check check (status in ('planned', 'printing', 'out', 'done', 'skipped'));
insert into app.status_flow (entity, from_status, to_status) values ('run', 'planned', 'skipped'), ('run', 'skipped', 'planned') on conflict do nothing;

select pg_temp.patch_fn('app.job_runs_plan(date)'::regprocedure, 'insert into app.run (area_id, run_date, capacity)', 'insert into app.run (area_id, run_date, capacity, plan_date)');
select pg_temp.patch_fn('app.job_runs_plan(date)'::regprocedure, 'select a.id, d.run_date, v_cap', 'select a.id, d.run_date, v_cap, d.run_date');
select pg_temp.patch_fn('app.job_runs_plan(date)'::regprocedure, 'where a.active and d.run_date > p_today + 3',
  'where a.active and d.run_date > p_today + 3 and not exists (select 1 from app.run x where x.area_id = a.id and x.plan_date = d.run_date)');
select pg_temp.patch_fn('app.staff_overview()'::regprocedure, $o$where r.status <> 'done'$o$, $n$where r.status not in ('done', 'skipped')$n$);
-- the older list keeps its shape; skipping has its own checks, so it is never offered as a plain next step
select pg_temp.patch_fn('app.staff_runs()'::regprocedure, $o$f.from_status = r.status)$o$, $n$f.from_status = r.status and f.to_status <> 'skipped' and (f.to_status <> 'printing' or app.run_open_slots(r.id) < r.capacity))$n$);
select pg_temp.patch_fn('app.job_run_due(date)'::regprocedure, $o$'ops', '/staff/runs', r.run_date, 1)$o$, $n$'ops', '/staff/runs/' || r.id, r.run_date, 1)$n$);
select pg_temp.patch_fn('app.job_run_due(date)'::regprocedure, $o$null, '/staff/runs')$o$, $n$null, '/staff/runs/' || r.id)$n$);

-- A booking that brings its own printed pieces (distribution only) needs no proof from us.
create function app.own_prints(b app.slot_booking) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select coalesce(b.config ->> 'tab', '') = 'Distribution' $$;
create function app.booking_ready(b app.slot_booking) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select b.proof_status = 'approved' or b.status in ('artwork_ok', 'printed', 'delivered') or app.own_prints(b) $$;
/* the booked slots of a run whose proof is not approved */
create function app.run_unready(p_run uuid) returns text[] language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(array_agg(b.number order by b.number), '{}') from app.slot_booking b where b.run_id = p_run and b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and not app.booking_ready(b) $$;

create function app.run_move(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.run; v_to text := p ->> 'to'; v_open text[];
begin
  select * into r from app.run where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'That run was not found.' using errcode = 'P0001'; end if;
  if v_to = 'skipped' then raise exception 'Skip a run from its page, so its advertisers are moved and told.' using errcode = 'P0001'; end if;
  if v_to = 'planned' and r.run_date <= (now() at time zone 'America/Toronto')::date then raise exception 'That date has passed. Add a new run instead.' using errcode = 'P0001'; end if;
  if v_to = 'printing' and r.status = 'planned' then
    if app.run_open_slots(r.id) >= r.capacity then raise exception 'Nothing is booked on this run yet, so there is nothing to print.' using errcode = 'P0001'; end if;
    v_open := app.run_unready(r.id);
    if cardinality(v_open) > 0 and coalesce(p ->> 'anyway', '') <> 'true' then
      raise exception 'No approved proof yet for %. Get it approved, or tick Send without them.', array_to_string(v_open, ', ') using errcode = 'P0001';
    end if;
  end if;
  update app.run set status = v_to where id = r.id;
  return jsonb_build_object('ok', true);
end $$;

create function app.run_day(p text) returns date language plpgsql stable set search_path = app, pg_temp as $$
declare d date;
begin
  begin d := p::date; exception when others then d := null; end;
  if d is null then raise exception 'Pick the run date.' using errcode = 'P0001'; end if;
  if d <= (now() at time zone 'America/Toronto')::date then raise exception 'Pick a date after today.' using errcode = 'P0001'; end if;
  if d > (now() at time zone 'America/Toronto')::date + 550 then raise exception 'Pick a date within 18 months.' using errcode = 'P0001'; end if;
  return d;
end $$;

/* the same day is always refused; another run in the same month needs a tick, as an area has one shared run a month */
create function app.run_day_free(p_area uuid, p_day date, p_except uuid, p_anyway boolean) returns void
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare o app.run; v_area text;
begin
  select name into v_area from app.area where id = p_area;
  select * into o from app.run where area_id = p_area and run_date = p_day and id is distinct from p_except;
  if o.id is not null then raise exception '% already has a run on that date%.', v_area, case when o.status = 'skipped' then ' (skipped): put that one back instead' else '' end using errcode = 'P0001'; end if;
  select * into o from app.run where area_id = p_area and id is distinct from p_except and status <> 'skipped' and date_trunc('month', run_date) = date_trunc('month', p_day) limit 1;
  if o.id is not null and p_anyway is not true then raise exception '% already has a run that month, on %. Tick the box to have both.', v_area, to_char(o.run_date, 'Mon FMDD') using errcode = 'P0001'; end if;
end $$;

create function app.run_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_area uuid; v_day date := app.run_day(p ->> 'run_date'); v uuid; v_cap integer;
begin
  select id into v_area from app.area where id = nullif(p ->> 'area_id', '')::uuid and active;
  if v_area is null then raise exception 'Pick the area.' using errcode = 'P0001'; end if;
  perform app.run_day_free(v_area, v_day, null, p ->> 'anyway' = 'true');
  v_cap := coalesce(nullif(p ->> 'capacity', '')::integer, app.setting_int('run_capacity', 8));
  if v_cap not between 1 and 500 then raise exception 'Slots must be between 1 and 500.' using errcode = 'P0001'; end if;
  insert into app.run (area_id, run_date, capacity) values (v_area, v_day, v_cap) returning id into v;
  insert into app.activity (kind, summary, url, actor) select 'run', 'Run added: ' || name || ' on ' || to_char(v_day, 'Mon FMDD'), '/staff/runs/' || v, current_setting('app.staff_id', true) from app.area where id = v_area;
  perform app.live_bump(array['runs', 'activity']);
  return jsonb_build_object('ok', true, 'id', v);
end $$;

/* one notice to each advertiser whose slot changes date, through the change notices they already get */
create function app.run_tell(p_booking uuid, p_old date, p_new date, p_reason text) returns void
language sql security definer set search_path = app, pg_temp as $$
  select app.notify('advertiser_change_run_moved', p_booking, jsonb_build_object('old_run_date', p_old, 'new_run_date', p_new, 'answer', p_reason), false, 'advertiser',
    'runmove:' || p_booking || ':' || p_new || ':' || floor(extract(epoch from clock_timestamp()))::bigint) $$;

create function app.run_date_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.run; v_day date := app.run_day(p ->> 'run_date'); v_reason text := nullif(btrim(left(p ->> 'reason', 500)), ''); b app.slot_booking; n integer := 0;
begin
  select * into r from app.run where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'That run was not found.' using errcode = 'P0001'; end if;
  if r.status <> 'planned' then raise exception 'Only a planned run can change its date.' using errcode = 'P0001'; end if;
  if r.run_date = v_day then raise exception 'The run is on that date already.' using errcode = 'P0001'; end if;
  perform app.run_day_free(r.area_id, v_day, r.id, p ->> 'anyway' = 'true');
  update app.run set run_date = v_day where id = r.id;
  -- the "run due" To-do belongs to the old date; the daily job opens it again near the new one
  delete from app.todo where kind = 'run_due' and subject_id = r.id;
  for b in select * from app.slot_booking where run_id = r.id and status in ('requested', 'quoted', 'booked', 'artwork_ok') for update loop
    update app.slot_booking set artwork_reminded_at = null where id = b.id;
    perform app.run_tell(b.id, r.run_date, v_day, v_reason);
    n := n + 1;
  end loop;
  insert into app.activity (kind, summary, url, actor) select 'run', 'Run moved: ' || name || ' from ' || to_char(r.run_date, 'Mon FMDD') || ' to ' || to_char(v_day, 'Mon FMDD'), '/staff/runs/' || r.id, current_setting('app.staff_id', true) from app.area where id = r.area_id;
  perform app.live_bump(array['runs', 'bookings', 'activity', 'todos']);
  return jsonb_build_object('ok', true, 'told', n);
end $$;

create function app.run_skip(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.run; t app.run; b app.slot_booking; v_reason text := nullif(btrim(left(p ->> 'reason', 500)), ''); v_bad text[] := '{}'; n integer := 0;
begin
  select * into r from app.run where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'That run was not found.' using errcode = 'P0001'; end if;
  if r.status <> 'planned' then raise exception 'Only a planned run can be skipped.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.slot_booking where run_id = r.id and status in ('requested', 'quoted', 'booked', 'artwork_ok', 'printed')) then
    select * into t from app.run where id = nullif(p ->> 'to_run', '')::uuid and area_id = r.area_id and id <> r.id for update;
    if t.id is null then raise exception 'Businesses are on this run. Pick the run they move to.' using errcode = 'P0001'; end if;
    if t.status <> 'planned' or t.run_date <= (now() at time zone 'America/Toronto')::date then raise exception 'Pick a planned run to move them to.' using errcode = 'P0001'; end if;
    for b in select * from app.slot_booking where run_id = r.id and status in ('booked', 'artwork_ok', 'printed', 'quoted', 'requested') order by (status in ('requested', 'quoted')), created_at for update loop
      begin
        -- a booked slot must fit the other run: a free slot and its industry still open
        if b.status not in ('requested', 'quoted') then perform app.run_check(t.id, b.industry_id, b.id); end if;
        update app.slot_booking set run_id = t.id, artwork_reminded_at = null where id = b.id;
        perform app.run_tell(b.id, r.run_date, t.run_date, v_reason);
        n := n + 1;
      exception when sqlstate 'P0001' or unique_violation then v_bad := v_bad || b.number;
      end;
    end loop;
    if cardinality(v_bad) > 0 then raise exception 'The run on % has no room or already has the same industry for %. Move those slots first.', to_char(t.run_date, 'Mon FMDD'), array_to_string(v_bad, ', ') using errcode = 'P0001'; end if;
  end if;
  update app.run set status = 'skipped', notes = coalesce(nullif(concat_ws(E'\n', notes, case when v_reason is not null then 'Skipped: ' || v_reason end), ''), notes) where id = r.id;
  insert into app.activity (kind, summary, url, actor) select 'run', 'Run skipped: ' || name || ' on ' || to_char(r.run_date, 'Mon FMDD'), '/staff/runs/' || r.id, current_setting('app.staff_id', true) from app.area where id = r.area_id;
  perform app.live_bump(array['runs', 'bookings', 'activity', 'todos']);
  return jsonb_build_object('ok', true, 'told', n);
end $$;

-- ------------------------------------------------------------------ reads
-- the calendar: every run from the first day of a month for six months, with its fill and how much of its artwork is ready
create function app.runs_plan(p jsonb) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with f as (select date_trunc('month', case when p ->> 'from' ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then ((p ->> 'from') || '-01')::date else (now() at time zone 'America/Toronto')::date end)::date as d)
  select jsonb_build_object('from', to_char(f.d, 'YYYY-MM'),
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'active', a.active) order by a.sort, a.name), '[]') from app.area a
      where a.active or exists (select 1 from app.run r where r.area_id = a.id and r.run_date >= f.d and r.run_date < f.d + interval '6 months')),
    'runs', (select coalesce(jsonb_agg(x order by x ->> 'run_date', x ->> 'area'), '[]') from (
      select jsonb_build_object('id', r.id, 'area_id', r.area_id, 'area', a.name, 'run_date', r.run_date, 'status', r.status, 'capacity', r.capacity, 'booked', c.booked, 'asked', c.asked, 'ready', c.ready) x
      from app.run r join app.area a on a.id = r.area_id
        cross join lateral (select count(*) filter (where b.status in ('booked', 'artwork_ok', 'printed', 'delivered')) as booked, count(*) filter (where b.status in ('requested', 'quoted')) as asked,
          count(*) filter (where b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and app.booking_ready(b)) as ready from app.slot_booking b where b.run_id = r.id) c
      where r.run_date >= f.d and r.run_date < f.d + interval '6 months') q)) from f $$;

create function app.staff_run(p jsonb) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', r.id, 'area_id', r.area_id, 'area', a.name, 'run_date', r.run_date, 'status', r.status, 'capacity', r.capacity, 'open_slots', app.run_open_slots(r.id), 'notes', r.notes,
    'artwork_due', r.run_date - app.setting_int('artwork_deadline_days', 10), 'unready', to_jsonb(app.run_unready(r.id)),
    'next', (select coalesce(jsonb_agg(f.to_status), '[]') from app.status_flow f where f.entity = 'run' and f.from_status = r.status and f.to_status <> 'skipped' and (f.to_status <> 'printing' or app.run_open_slots(r.id) < r.capacity)),
    'bookings', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status, 'business_name', coalesce(ad.business_name, ad.contact_name), 'industry', i.name, 'quantity', b.quantity,
        'size', b.config ->> 'size', 'artwork_status', b.artwork_status, 'proof_status', b.proof_status, 'own_prints', app.own_prints(b), 'ready', app.booking_ready(b)) order by (b.status in ('requested', 'quoted')), b.created_at), '[]')
      from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id left join app.industry i on i.id = b.industry_id where b.run_id = r.id and b.status <> 'cancelled'),
    'open_industries', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name) order by i.name), '[]') from app.industry i where i.active and i.id <> 'other'
      and not exists (select 1 from app.slot_booking b where b.run_id = r.id and b.industry_id = i.id and b.status in ('booked', 'artwork_ok', 'printed', 'delivered'))),
    'other_runs', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'run_date', o.run_date, 'open_slots', app.run_open_slots(o.id)) order by o.run_date), '[]') from app.run o
      where o.area_id = r.area_id and o.id <> r.id and o.status = 'planned' and o.run_date > (now() at time zone 'America/Toronto')::date),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('at', h.at, 'from', h.from_status, 'to', h.to_status, 'by', s.name) order by h.at desc), '[]')
      from app.status_history h left join app.staff s on s.id::text = h.actor where h.entity = 'run' and h.entity_id = r.id))
  from app.run r join app.area a on a.id = r.area_id where r.id = (p ->> 'id')::uuid $$;

revoke all on function app.own_prints(app.slot_booking), app.booking_ready(app.slot_booking), app.run_unready(uuid), app.run_move(jsonb), app.run_day(text), app.run_day_free(uuid, date, uuid, boolean), app.run_add(jsonb),
  app.run_tell(uuid, date, date, text), app.run_date_set(jsonb), app.run_skip(jsonb), app.runs_plan(jsonb), app.staff_run(jsonb) from public, anon, authenticated;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_read:runs' then return app.staff_runs();$o$,
  $n$when 'staff_read:runs' then return app.staff_runs();
    when 'staff_read:runs_plan' then return app.runs_plan(p);
    when 'staff_read:run' then return app.staff_run(p);
    when 'ops_do:run_add' then return app.run_add(p);
    when 'ops_do:run_date_set' then return app.run_date_set(p);
    when 'ops_do:run_skip' then return app.run_skip(p);$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'ops_do:run_move' then
      update app.run set status = p ->> 'to' where id = (p ->> 'id')::uuid; return jsonb_build_object('ok', true);$o$,
  $n$when 'ops_do:run_move' then return app.run_move(p);$n$);

update app.schema_marker set version = 94, applied_at = now();
