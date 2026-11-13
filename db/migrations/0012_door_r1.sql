-- The AdRunners door: the one entry for staff, with the R1 allow-list. Roles: admin, sales, ops, finance.
-- From @almash/kit sql/door.sql.tmpl; tiers adapted (ops tier: admin and ops; finance reads only).

create function app.staff_overview() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'requests_open', (select count(*) from app.slot_booking where status = 'requested'),
    'booked', (select count(*) from app.slot_booking where status in ('booked', 'artwork_ok', 'printed')),
    'artwork_missing', (select count(*) from app.slot_booking where status = 'booked' and artwork_status = 'missing'),
    'leads_new', (select count(*) from app.lead where status = 'new'),
    'todos_open', (select count(*) from app.todo where done_at is null),
    'runs_next', (select coalesce(jsonb_agg(x order by x ->> 'run_date'), '[]') from (
        select jsonb_build_object('id', r.id, 'area', a.name, 'run_date', r.run_date, 'status', r.status, 'capacity', r.capacity, 'open_slots', app.run_open_slots(r.id)) x
        from app.run r join app.area a on a.id = r.area_id where r.status <> 'done' and r.run_date >= (now() at time zone 'America/Toronto')::date - 7
        order by r.run_date limit 10) q),
    'visitors_today', (select count(distinct visitor) from app.visitor_signal where at > now() - interval '24 hours'),
    'visitors_live', (select count(distinct visitor) from app.visitor_signal where at > now() - interval '5 minutes')
  ) $$;

create function app.staff_bookings(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status, 'created_at', b.created_at, 'business_name', ad.business_name,
      'contact_name', ad.contact_name, 'area', a.name, 'run_date', r.run_date, 'slot_type', st.name, 'quantity', b.quantity,
      'estimate_cents', b.estimate_cents, 'artwork_status', b.artwork_status, 'industry', i.name) x
    from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id join app.slot_type st on st.id = b.slot_type_id
      left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id left join app.industry i on i.id = b.industry_id
    where (p ->> 'status' is null or b.status = p ->> 'status')
    order by b.created_at desc limit 200) q $$;

create function app.staff_booking(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status, 'created_at', b.created_at, 'updated_at', b.updated_at,
    'business_name', ad.business_name, 'contact_name', ad.contact_name, 'email', ad.email, 'phone', ad.phone,
    'area', a.name, 'area_id', b.area_id, 'run_id', b.run_id, 'run_date', r.run_date, 'slot_type', st.name, 'industry_id', b.industry_id, 'industry', i.name,
    'service', b.service, 'quantity', b.quantity, 'config', b.config, 'estimate_cents', b.estimate_cents, 'artwork_status', b.artwork_status,
    'artwork_note', b.artwork_note, 'landing_page', b.landing_page, 'message', b.message, 'assignee_staff_id', b.assignee_staff_id,
    'next', (select coalesce(jsonb_agg(f.to_status), '[]') from app.status_flow f where f.entity = 'slot_booking' and f.from_status = b.status),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', r2.id, 'run_date', r2.run_date, 'open_slots', app.run_open_slots(r2.id)) order by r2.run_date), '[]')
             from app.run r2 where r2.area_id = b.area_id and r2.status = 'planned' and r2.run_date > (now() at time zone 'America/Toronto')::date),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('at', h.at, 'from', h.from_status, 'to', h.to_status, 'by', s.name) order by h.at desc), '[]')
                from app.status_history h left join app.staff s on s.id::text = h.actor where h.entity = 'slot_booking' and h.entity_id = b.id),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('at', n.at, 'body', n.body, 'by', s.name) order by n.at desc), '[]')
              from app.note n left join app.staff s on s.id = n.author where n.subject_kind = 'slot_booking' and n.subject_id = b.id))
  from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id join app.slot_type st on st.id = b.slot_type_id
    left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id left join app.industry i on i.id = b.industry_id
  where b.id = (p ->> 'id')::uuid $$;

create function app.staff_leads() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', l.id, 'created_at', l.created_at, 'status', l.status, 'kind', l.kind, 'name', l.name, 'business_name', l.business_name,
      'email', l.email, 'phone', l.phone, 'message', l.message, 'path', l.path, 'owner', s.name, 'owner_id', l.owner_id,
      'booking_id', (select b.id from app.slot_booking b where b.lead_id = l.id limit 1),
      'next', (select coalesce(jsonb_agg(f.to_status), '[]') from app.status_flow f where f.entity = 'lead' and f.from_status = l.status)) x
    from app.lead l left join app.staff s on s.id = l.owner_id order by l.created_at desc limit 200) q $$;

create function app.staff_todos() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', t.id, 'title', t.title, 'kind', t.kind, 'role', t.role, 'due', t.due, 'priority', t.priority, 'url', t.url,
      'created_at', t.created_at, 'done_at', t.done_at, 'auto', t.source = 'auto') x
    from app.todo t where t.done_at is null or t.done_at > now() - interval '2 days'
    order by (t.done_at is not null), t.priority, t.created_at desc limit 200) q $$;

create function app.staff_runs() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', r.id, 'area', a.name, 'run_date', r.run_date, 'status', r.status, 'capacity', r.capacity, 'open_slots', app.run_open_slots(r.id),
      'notes', r.notes, 'next', (select coalesce(jsonb_agg(f.to_status), '[]') from app.status_flow f where f.entity = 'run' and f.from_status = r.status),
      'bookings', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status, 'business_name', ad.business_name, 'industry', i.name, 'artwork_status', b.artwork_status) order by b.created_at), '[]')
                   from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id left join app.industry i on i.id = b.industry_id
                   where b.run_id = r.id and b.status <> 'cancelled')) x
    from app.run r join app.area a on a.id = r.area_id
    where r.run_date >= (now() at time zone 'America/Toronto')::date - 30 order by r.run_date, a.name limit 300) q $$;

create function app.staff_alerts(p_staff uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'url', a.url, 'tier', a.tier, 'created_at', a.created_at, 'read_at', a.read_at) x
    from app.alert a where a.staff_id = p_staff order by a.created_at desc limit 100) q $$;

create function app.staff_visitors() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('visitor', left(v.visitor, 8), 'last_at', max(v.at), 'pages', count(*) filter (where v.kind = 'page'),
      'last_path', (array_agg(v.path order by v.at desc))[1], 'kinds', jsonb_agg(distinct v.kind), 'referrer', (array_agg(v.referrer order by v.at) filter (where v.referrer is not null))[1]) x
    from app.visitor_signal v where v.at > now() - interval '24 hours' group by v.visitor order by max(v.at) desc limit 100) q $$;

create function app.admin_settings() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'settings', (select jsonb_agg(jsonb_build_object('key', key, 'value', value, 'label', label, 'section', section) order by section, key) from app.setting),
    'areas', (select jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'name', name, 'dist_mult', dist_mult, 'households', households, 'dwellings_houses', dwellings_houses, 'data_source', data_source, 'active', active) order by sort) from app.area),
    'rates', (select jsonb_agg(jsonb_build_object('kind', kind, 'key', key, 'value', value) order by kind, sort) from app.rate),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'active', active, 'last_sign_in_at', last_sign_in_at) order by name), '[]') from app.staff),
    'audit', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('at', l.at, 'by', coalesce(s.name, l.actor), 'action', l.action, 'subject', l.subject) x
              from app.audit_log l left join app.staff s on s.id::text = l.actor order by l.at desc limit 100) q)) $$;

create function app.booking_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.slot_booking;
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if p ? 'artwork_status' and p ->> 'artwork_status' not in ('missing', 'received') then raise exception 'Artwork is either missing or received.' using errcode = 'P0001'; end if;
  if p ? 'run_id' and nullif(p ->> 'run_id', '') is not null and not exists (select 1 from app.run where id = (p ->> 'run_id')::uuid and area_id = b.area_id) then
    raise exception 'That run is in another area.' using errcode = 'P0001';
  end if;
  update app.slot_booking set
    run_id = case when p ? 'run_id' then nullif(p ->> 'run_id', '')::uuid else run_id end,
    industry_id = case when p ? 'industry_id' then nullif(p ->> 'industry_id', '') else industry_id end,
    artwork_status = case when p ? 'artwork_status' and artwork_status <> 'approved' then p ->> 'artwork_status' else artwork_status end,
    artwork_note = case when p ? 'artwork_note' then nullif(left(p ->> 'artwork_note', 500), '') else artwork_note end,
    estimate_cents = case when p ? 'estimate_cents' then (p ->> 'estimate_cents')::integer else estimate_cents end,
    assignee_staff_id = case when p ? 'assignee_staff_id' then nullif(p ->> 'assignee_staff_id', '')::uuid else assignee_staff_id end
  where id = b.id;
  return jsonb_build_object('ok', true);
end $$;

create function app.booking_move(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_number text;
begin
  update app.slot_booking set status = p ->> 'to' where id = (p ->> 'id')::uuid returning number into v_number;
  if v_number is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  insert into app.activity (kind, summary, url, actor)
  values ('slot_booking', 'Slot booking ' || v_number || ' is now ' || app.status_word(p ->> 'to'), '/staff/bookings/' || (p ->> 'id'), current_setting('app.staff_id', true));
  perform app.live_bump(array['activity']);
  return jsonb_build_object('ok', true, 'number', v_number);
end $$;

create or replace function app.door(p_staff uuid, p_aal text, p_call text, p_name text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  v_role  text;
  v_owner boolean;
  v_write boolean := p_call like '%\_do';
  v_tier  text := split_part(p_call, '_', 1);
begin
  select role, owner into v_role, v_owner from app.staff where id = p_staff and active;
  if v_role is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if p_aal is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if v_tier = 'admin' and not (v_owner or v_role = 'admin') then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  if v_tier = 'ops' and v_role not in ('admin', 'ops') and not v_owner then raise exception 'This is for operations staff.' using errcode = '42501'; end if;
  if v_write and v_role = 'finance' and not v_owner and p_name not in ('todo_close', 'alert_read') then raise exception 'Finance staff can read here. Ask Sales or Operations to make this change.' using errcode = '42501'; end if;
  perform set_config('app.staff_id', p_staff::text, true);
  perform set_config('app.staff_role', v_role, true);
  if v_write then insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, p_call, p_name, jsonb_build_object('keys', (select coalesce(jsonb_agg(k), '[]') from jsonb_object_keys(p) k), 'id', p ->> 'id', 'key', p ->> 'key')); end if;

  case p_call || ':' || p_name
    when 'staff_read:whoami' then return jsonb_build_object('id', p_staff, 'role', v_role, 'owner', v_owner);
    when 'staff_read:overview' then return app.staff_overview();
    when 'staff_read:bookings' then return app.staff_bookings(p);
    when 'staff_read:booking' then return app.staff_booking(p);
    when 'staff_read:leads' then return app.staff_leads();
    when 'staff_read:todos' then return app.staff_todos();
    when 'staff_read:runs' then return app.staff_runs();
    when 'staff_read:alerts' then return app.staff_alerts(p_staff);
    when 'staff_read:visitors' then return app.staff_visitors();
    when 'staff_read:industries' then return (select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name) from app.industry where active);
    when 'staff_read:versions' then return (select coalesce(jsonb_object_agg(topic, version), '{}') from app.live_topic);
    when 'admin_read:settings' then return app.admin_settings();
    when 'staff_do:booking_move' then return app.booking_move(p);
    when 'staff_do:booking_set' then return app.booking_set(p);
    when 'staff_do:booking_note' then perform app.note_add('slot_booking', (p ->> 'id')::uuid, p ->> 'note', p_staff); return jsonb_build_object('ok', true);
    when 'staff_do:lead_status' then
      update app.lead set status = p ->> 'to', owner_id = coalesce(owner_id, p_staff) where id = (p ->> 'id')::uuid;
      perform app.live_bump(array['leads']); return jsonb_build_object('ok', true);
    when 'staff_do:lead_take' then
      update app.lead set owner_id = p_staff where id = (p ->> 'id')::uuid;
      perform app.live_bump(array['leads']); return jsonb_build_object('ok', true);
    when 'staff_do:todo_close' then
      update app.todo set done_at = now() where id = (p ->> 'id')::uuid and done_at is null;
      perform app.live_bump(array['todos']); return jsonb_build_object('ok', true);
    when 'staff_do:todo_add' then
      if nullif(btrim(p ->> 'title'), '') is null then raise exception 'Write what needs doing.' using errcode = 'P0001'; end if;
      insert into app.todo (title, due, source, kind) values (left(btrim(p ->> 'title'), 200), nullif(p ->> 'due', '')::date, 'staff', 'manual');
      perform app.live_bump(array['todos']); return jsonb_build_object('ok', true);
    when 'staff_do:alert_read' then
      update app.alert set read_at = now() where staff_id = p_staff and read_at is null and (p ->> 'id' is null or id = (p ->> 'id')::uuid);
      perform app.live_bump(array['alerts']); return jsonb_build_object('ok', true);
    when 'ops_do:run_move' then
      update app.run set status = p ->> 'to' where id = (p ->> 'id')::uuid; return jsonb_build_object('ok', true);
    when 'ops_do:run_set' then
      update app.run set capacity = coalesce((p ->> 'capacity')::integer, capacity), notes = case when p ? 'notes' then nullif(left(p ->> 'notes', 1000), '') else notes end where id = (p ->> 'id')::uuid;
      perform app.live_bump(array['runs']); return jsonb_build_object('ok', true);
    when 'admin_do:setting_set' then return app.setting_set(p);
    when 'admin_do:rate_set' then
      update app.rate set value = (p ->> 'value')::numeric where kind = p ->> 'kind' and key = p ->> 'key';
      if not found then raise exception 'That rate does not exist.' using errcode = 'P0001'; end if;
      perform app.live_bump(array['settings']); return jsonb_build_object('ok', true);
    when 'admin_do:area_set' then
      update app.area set dist_mult = coalesce((p ->> 'dist_mult')::numeric, dist_mult),
        households = case when p ? 'households' then nullif(p ->> 'households', '')::integer else households end,
        dwellings_houses = case when p ? 'dwellings_houses' then nullif(p ->> 'dwellings_houses', '')::integer else dwellings_houses end,
        data_source = case when p ? 'data_source' then nullif(left(p ->> 'data_source', 200), '') else data_source end,
        active = coalesce((p ->> 'active')::boolean, active), updated_at = now() where id = (p ->> 'id')::uuid;
      perform app.live_bump(array['settings']); return jsonb_build_object('ok', true);
    when 'admin_do:staff_active' then
      update app.staff set active = (p ->> 'active')::boolean where id = (p ->> 'id')::uuid and id <> p_staff;
      if not found then raise exception 'You cannot change your own access.' using errcode = 'P0001'; end if;
      return jsonb_build_object('ok', true);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;

revoke all on function app.staff_overview(), app.staff_bookings(jsonb), app.staff_booking(jsonb), app.staff_leads(), app.staff_todos(), app.staff_runs(),
  app.staff_alerts(uuid), app.staff_visitors(), app.admin_settings(), app.booking_set(jsonb), app.booking_move(jsonb) from public, anon, authenticated;

-- What the web server (service_role) may call and read. The door is the only way to staff data; the rest is public
-- reads, capture, the jobs and the hub's read models. Everything else stays closed.
grant usage on schema app to service_role;
grant execute on function app.door(uuid, text, text, text, jsonb), app.capture(jsonb), app.site_data(), app.my_request(text), app.seo_page(text, text, text),
  app.seo_indexable_json(), app.seo_terms_json(), app.track(text, text, text, text, jsonb, jsonb), app.unsubscribe(text), app.email_queue(text, text, text, text, text, text, text, text),
  app.rate_check(text, integer, text), app.rate_limit_purge(), app.sso_jti_remember(text, timestamptz), app.staff_upsert(uuid, text, text, text, boolean),
  app.job_runs_plan(date), app.job_run_due(date), app.job_visitor_purge(), app.hub_action(text, text, jsonb, uuid), app.alert_raise(text, text, text, text),
  app.setting_text(text), app.setting_int(text, integer), app.live_bump(text[]) to service_role;

update app.schema_marker set version = 12, applied_at = now();
