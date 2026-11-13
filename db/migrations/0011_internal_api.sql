-- The read models the Almash hub asks for (internal API v1). Views in their own schema with the documented columns;
-- db/tests/03_internal_api.sql pins the column lists. Titles and summaries carry no email address or phone number.
create schema internal_api;
revoke all on schema internal_api from public;

create view internal_api.todos as
  select t.id::text as id, t.kind, t.title, t.detail,
         case t.priority when 1 then 'high' when 3 then 'low' else 'normal' end as priority,
         t.due::timestamptz as due_at, t.role, t.assignee_staff_id::text as assignee_staff_id,
         case when t.done_at is not null then 'closed' when t.snoozed_until > now() then 'snoozed' else 'open' end as status,
         t.url, t.created_at as opened_at, t.done_at as closed_at
  from app.todo t;

create view internal_api.alerts as
  select min(a.id::text) as id, case a.tier when 'urgent' then 'high' when 'digest' then 'low' else 'normal' end as severity,
         a.title, a.body as detail, null::text as role, a.url, a.created_at as raised_at,
         case when bool_and(a.read_at is not null) then max(a.read_at) end as cleared_at
  from app.alert a group by a.code, a.tier, a.title, a.body, a.url, a.created_at;

create view internal_api.activity as
  select a.id::text as id, a.at, case when a.actor ~ '^[0-9a-f-]{36}$' then a.actor end as actor_staff_id,
         case when a.actor is null then 'Website' else 'Staff' end as actor_label,
         'recorded'::text as verb, a.kind as object_kind, a.id::text as object_id, a.summary, a.url
  from app.activity a;

create view internal_api.leads as
  select l.id::text as id, l.created_at, l.status, l.source, l.business_name as name, l.email is not null as has_email, l.phone is not null as has_phone,
         l.owner_id::text as assignee_staff_id, l.last_contact_at, null::text as next_step,
         (select b.estimate_cents from app.slot_booking b where b.lead_id = l.id limit 1) as value_cents, 'CAD'::text as currency,
         l.advertiser_id::text as customer_id, '/staff/leads'::text as url
  from app.lead l;

create view internal_api.orders as
  select b.id::text as id, 'slot_booking'::text as kind, b.number, b.status,
         case b.status when 'requested' then 'new' when 'quoted' then 'waiting' when 'delivered' then 'done' when 'cancelled' then 'cancelled' else 'active' end as status_group,
         b.created_at as placed_at, r.run_date::timestamptz as starts_at, null::timestamptz as ends_at,
         b.advertiser_id::text as customer_id, ad.business_name as customer_name,
         coalesce(b.estimate_cents, 0) as total_cents, 0 as paid_cents, coalesce(b.estimate_cents, 0) as balance_cents, 'CAD'::text as currency,
         b.assignee_staff_id::text as assignee_staff_id, '/staff/bookings/' || b.id as url
  from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id left join app.run r on r.id = b.run_id;

create view internal_api.staff as
  select s.id::text as staff_id, s.role, array[s.role] as functions, s.last_sign_in_at as last_active_at,
         (select count(*)::integer from app.todo t where t.assignee_staff_id = s.id and t.done_at is null) as open_todos, false as on_shift
  from app.staff s where s.active;

create view internal_api.customers as
  select ad.id::text as id, 'advertiser'::text as kind, ad.business_name as name, ad.email, false as email_verified, ad.phone, false as phone_verified,
         ad.updated_at, false as deleted, ad.created_at as since,
         (select count(*)::integer from app.slot_booking b where b.advertiser_id = ad.id and b.status <> 'cancelled') as orders_count,
         0 as lifetime_cents, 'CAD'::text as currency,
         (select max(b.created_at) from app.slot_booking b where b.advertiser_id = ad.id) as last_order_at,
         (select count(*)::integer from app.slot_booking b where b.advertiser_id = ad.id and b.status not in ('delivered', 'cancelled')) as open_orders,
         jsonb_build_object(
           'email', coalesce((select c.status from app.contact_consent c where c.email = ad.email and c.brand_id = 'adrunners' and c.channel = 'email' order by c.at desc, c.id desc limit 1), 'none'),
           'text',  coalesce((select c.status from app.contact_consent c where c.phone = ad.phone and c.brand_id = 'adrunners' and c.channel = 'text' order by c.at desc, c.id desc limit 1), 'none')) as consent,
         '{}'::text[] as flags, '/staff/leads'::text as url
  from app.advertiser ad;

-- Staff notes on a lead or a slot booking.
create table app.note (
  id           bigint generated always as identity primary key,
  subject_kind text not null check (subject_kind in ('lead', 'slot_booking')),
  subject_id   uuid not null,
  body         text not null check (length(body) between 1 and 2000),
  author       uuid references app.staff (id) on delete set null,
  at           timestamptz not null default now()
);
create index note_subject on app.note (subject_kind, subject_id, at desc);
create index note_author on app.note (author);
alter table app.note enable row level security;
revoke all on app.note from public, anon, authenticated;
create function app.note_add(p_kind text, p_id uuid, p_body text, p_staff uuid) returns void language plpgsql security definer set search_path = app as $$
begin
  if nullif(btrim(p_body), '') is null then raise exception 'Write the note first.' using errcode = 'P0001'; end if;
  if length(p_body) > 2000 then raise exception 'Keep the note under 2,000 characters.' using errcode = 'P0001'; end if;
  insert into app.note (subject_kind, subject_id, body, author) values (p_kind, p_id, btrim(p_body), p_staff);
  insert into app.activity (kind, summary, url, actor)
  values (p_kind || '_note', 'Note added to a ' || replace(p_kind, '_', ' '), case p_kind when 'lead' then '/staff/leads' else '/staff/bookings/' || p_id end, p_staff::text);
  perform app.live_bump(array['activity', case p_kind when 'lead' then 'leads' else 'bookings' end]);
end $$;
revoke all on function app.note_add(text, uuid, text, uuid) from public, anon, authenticated;

-- Staff actions the hub may ask for (spec 7.5). Each is the same rule the door applies.
create function app.hub_action(p_action text, p_id text, p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_days integer;
begin
  if not exists (select 1 from app.staff where id = p_staff and active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  perform set_config('app.staff_id', p_staff::text, true);
  insert into app.audit_log (actor, action, subject) values (p_staff::text, 'hub:' || p_action, p_id);
  case p_action
    when 'todo.close' then update app.todo set done_at = now() where id = p_id::uuid and done_at is null;
    when 'todo.assign' then update app.todo set assignee_staff_id = (p ->> 'staff_id')::uuid where id = p_id::uuid;
    when 'todo.snooze' then
      v_days := least(7, greatest(1, coalesce((p ->> 'days')::integer, 1)));
      update app.todo set snoozed_until = now() + make_interval(days => v_days) where id = p_id::uuid;
    when 'lead.assign' then update app.lead set owner_id = (p ->> 'staff_id')::uuid where id = p_id::uuid;
    when 'lead.status' then update app.lead set status = p ->> 'status' where id = p_id::uuid;
    when 'lead.note' then perform app.note_add('lead', p_id::uuid, p ->> 'note', p_staff);
    when 'order.note' then perform app.note_add('slot_booking', p_id::uuid, p ->> 'note', p_staff);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
  perform app.live_bump(array['todos', 'leads']);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.hub_action(text, text, jsonb, uuid) from public, anon, authenticated;

update app.schema_marker set version = 11, applied_at = now();
