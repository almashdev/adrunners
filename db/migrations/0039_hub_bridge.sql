-- 0039 the hub's admin bridge: approvals, the door catalogue and door calls for the Almash hub (kit internal/bridge.ts).
-- AdRunners feeds social posts and advertiser change requests (decided in the hub) and refund asks (listed; decided here).

-- from @almash/kit sql/hub-bridge.sql.tmpl: the hub's admin bridge (kit internal/bridge.ts). The hub calls this
-- business's own door as the signed-in staff member, only for names on app.hub_door_allow, and every write is in this
-- business's audit log with via 'hub'. Money is never moved from the hub (hub spec D7): money names are never on the
-- list, and approvals that move money answer "decide in the portal".
-- Copy, then fill: the allow-list rows, app.internal_approvals() and the cases of app.internal_approval_decide().

create table app.hub_door_allow (
  call  text not null check (call in ('staff_read', 'staff_do', 'ops_read', 'ops_do', 'admin_read', 'admin_do')),
  name  text not null check (name ~ '^[a-z][a-z0-9_]{1,59}$'),
  area  text not null check (area ~ '^[a-z][a-z_]{1,30}$'),
  label text not null check (length(label) between 2 and 80),
  path  text check (path ~ '^/[a-z0-9/_-]*$'),
  primary key (call, name)
);
alter table app.hub_door_allow enable row level security;
revoke all on app.hub_door_allow from public, anon, authenticated;

-- one door call for the hub: on the list, as the staff member, second step passed at the hub (the actor token is only
-- issued to a session with it)
create function app._hub_door(p_staff uuid, p_call text, p_name text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.hub_door_allow a where a.call = p_call and a.name = p_name) then
    raise exception 'The hub cannot do that here. Open it in this business''s portal.' using errcode = '42883';
  end if;
  return coalesce(app.door(p_staff, 'aal2', p_call, p_name, (coalesce(p, '{}'::jsonb) - '_via') || jsonb_build_object('_via', 'hub')), 'null'::jsonb);
end $$;

create function app.hub_door(p_staff uuid, p_call text, p_name text, p jsonb, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb; v_audit bigint;
begin
  v := app._hub_door(p_staff, p_call, p_name, p);
  if p_call like '%\_do' then
    insert into app.audit_log (actor, action, subject, detail)
    values (p_staff::text, 'hub_door', p_name, jsonb_build_object('via', 'hub', 'call', p_call, 'request_id', left(p_request, 80), 'target', left(p ->> 'id', 80)))
    returning id into v_audit;
  end if;
  return jsonb_build_object('result', v, 'audit_id', v_audit);
end $$;

create function app.hub_catalog() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('call', a.call, 'name', a.name, 'area', a.area, 'label', a.label, 'path', a.path) order by a.area, a.label), '[]'::jsonb)
    from app.hub_door_allow a $$;

-- The audit row of a decision made from the hub, and its id for the hub's own audit row.
create function app._hub_decided(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v bigint;
begin
  insert into app.audit_log (actor, action, subject, detail)
  values (p_staff::text, case when p_approve then 'hub_approve' else 'hub_decline' end, left(p_id, 90),
          jsonb_build_object('via', 'hub', 'request_id', left(p_request, 80), 'reason', left(p_reason, 500)))
  returning id into v;
  return jsonb_build_object('ok', true, 'audit_id', v::text);
end $$;

-- An approval that moves money: listed in the hub, decided in the portal.
create function app._hub_money() returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  raise exception 'This moves money, so it is decided in this business''s portal.' using errcode = 'P0001';
end $$;

insert into app.hub_door_allow (call, name, area, label, path) values
  ('admin_read', 'settings', 'running', 'Settings', '/staff/settings'),
  ('admin_read', 'terms', 'running', 'Terms', '/staff/terms'),
  ('staff_do', 'change_decide', 'approvals', 'Change decide', '/staff'),
  ('staff_do', 'social_act', 'content', 'Social act', '/staff/social'),
  ('staff_read', 'accounting', 'money', 'Accounting', '/staff/accounting'),
  ('staff_read', 'advertiser', 'customers', 'Advertiser', '/staff/advertisers'),
  ('staff_read', 'advertisers', 'customers', 'Advertisers', '/staff/advertisers'),
  ('staff_read', 'alerts', 'running', 'Alerts', '/staff/alerts'),
  ('staff_read', 'approvals', 'approvals', 'Approvals', '/staff/approvals'),
  ('staff_read', 'artwork', 'running', 'Artwork', '/staff'),
  ('staff_read', 'booking', 'work', 'Booking', '/staff/bookings'),
  ('staff_read', 'bookings', 'work', 'Bookings', '/staff/bookings'),
  ('staff_read', 'calls', 'inbox', 'Calls', '/staff'),
  ('staff_read', 'changes', 'approvals', 'Changes', '/staff'),
  ('staff_read', 'data_checks', 'running', 'Data checks', '/staff/data-checks'),
  ('staff_read', 'dispute_kit', 'money', 'Dispute kit', '/staff/disputes'),
  ('staff_read', 'disputes', 'money', 'Disputes', '/staff/disputes'),
  ('staff_read', 'evidence', 'money', 'Evidence', '/staff/evidence'),
  ('staff_read', 'industries', 'running', 'Industries', '/staff'),
  ('staff_read', 'leads', 'leads', 'Leads', '/staff/leads'),
  ('staff_read', 'logs', 'running', 'Logs', '/staff/logs'),
  ('staff_read', 'notify', 'running', 'Notify', '/staff'),
  ('staff_read', 'overview', 'running', 'Overview', '/staff'),
  ('staff_read', 'places', 'running', 'Places', '/staff/places'),
  ('staff_read', 'promos', 'running', 'Promos', '/staff/promos'),
  ('staff_read', 'runs', 'work', 'Runs', '/staff/runs'),
  ('staff_read', 'seo', 'content', 'Seo', '/staff/seo'),
  ('staff_read', 'social', 'content', 'Social', '/staff/social'),
  ('staff_read', 'terms_pending', 'running', 'Terms pending', '/staff/terms'),
  ('staff_read', 'thread', 'inbox', 'Thread', '/staff'),
  ('staff_read', 'threads', 'inbox', 'Threads', '/staff'),
  ('staff_read', 'todos', 'running', 'Todos', '/staff/todos'),
  ('staff_read', 'versions', 'running', 'Versions', '/staff'),
  ('staff_read', 'visitors', 'visitors', 'Visitors', '/staff/visitors')
;

-- Everything waiting for an Admin decision, newest first, in the bridge shape.
create function app.internal_approvals() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(x order by x ->> 'raised_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', 'social_post:' || s.id, 'kind', 'social_post', 'title', initcap(s.channel) || ' post for ' || to_char(s.day, 'FMMon FMDD'),
             'detail', left(s.caption, 280), 'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub', 'role', 'sales', 'requested_by', 'Monthly plan',
             'url', '/staff/social', 'raised_at', s.created_at, 'due_at', (s.day::timestamp at time zone 'America/Toronto')) as x
      from app.social_post s where s.status = 'draft'
    union all
    select jsonb_build_object('id', 'change:' || a.id, 'kind', 'change', 'title', 'Change request on ' || b.number || ': ' || replace(a.kind, '_', ' '),
             'detail', left(a.note, 280), 'amount_cents', a.refund_cents, 'currency', case when a.refund_cents is not null then 'CAD' end,
             'money', a.kind = 'cancel', 'decide', case when a.kind = 'cancel' then 'portal' else 'hub' end, 'role', 'admin', 'requested_by', coalesce(ad.business_name, 'Advertiser'),
             'url', '/staff/bookings/' || b.id, 'raised_at', a.created_at, 'due_at', null)
      from app.change_ask a join app.slot_booking b on b.id = a.booking_id left join app.advertiser ad on ad.id = b.advertiser_id where a.status = 'waiting'
    union all
    select jsonb_build_object('id', 'refund:' || r.id, 'kind', 'refund', 'title', 'Refund on ' || b.number, 'detail', left(r.reason, 280),
             'amount_cents', r.amount_cents, 'currency', 'CAD', 'money', true, 'decide', 'portal', 'role', 'admin', 'requested_by', st.name,
             'url', '/staff/approvals', 'raised_at', r.created_at, 'due_at', null)
      from app.refund_ask r join app.slot_booking b on b.id = r.booking_id left join app.staff st on st.id = r.asked_by where r.status = 'waiting'
    limit 200) q(x) $$;

create function app.internal_approval_decide(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_kind text := split_part(p_id, ':', 1); v_ref uuid; v_cancel boolean;
begin
  if not p_approve and length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say why it is declined.' using errcode = 'P0001'; end if;
  begin v_ref := split_part(p_id, ':', 2)::uuid; exception when others then raise exception 'That item was not found.' using errcode = 'P0001'; end;
  case v_kind
    when 'social_post' then
      perform app._hub_door(p_staff, 'staff_do', 'social_act', jsonb_build_object('id', v_ref, 'what', case when p_approve then 'approve' else 'reject' end, 'note', p_reason));
    when 'change' then
      select kind = 'cancel' into v_cancel from app.change_ask where id = v_ref;
      if v_cancel then perform app._hub_money(); end if;
      perform app._hub_door(p_staff, 'staff_do', 'change_decide', jsonb_build_object('id', v_ref, 'approve', p_approve, 'answer', p_reason));
    when 'refund' then perform app._hub_money();
    else raise exception 'That item was not found.' using errcode = 'P0001';
  end case;
  return app._hub_decided(p_staff, p_id, p_approve, p_reason, p_request);
end $$;

do $$
declare f text;
begin
  foreach f in array array['app._hub_door(uuid, text, text, jsonb)', 'app._hub_decided(uuid, text, boolean, text, text)', 'app._hub_money()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  foreach f in array array['app.hub_door(uuid, text, text, jsonb, text)', 'app.hub_catalog()', 'app.internal_approvals()', 'app.internal_approval_decide(uuid, text, boolean, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 39, applied_at = now();
