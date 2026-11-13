-- The server reaches the database only by function calls. These are the calls that are not staff door calls:
-- health, the email outbox, sessions and the hub's read models. All are for service_role only.

create function app.health() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('schema', (select version from app.schema_marker)) $$;

create function app.session_revoked(p_sid text, p_staff uuid) returns boolean language sql stable security definer set search_path = app as $$
  select exists (select 1 from app.revoked_sessions where sid = p_sid) or not exists (select 1 from app.staff where id = p_staff and active) $$;
create function app.session_revoke(p_sid text, p_reason text) returns void language sql security definer set search_path = app as $$
  insert into app.revoked_sessions (sid, reason) values (p_sid, left(p_reason, 200)) on conflict (sid) do nothing $$;

-- Rows the minute tick may send now, with what the sender needs to hold the caps.
create function app.outbox_due(p_limit integer default 50) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(x), '[]') from (
      select jsonb_build_object('id', o.id, 'to', o.to_address, 'subject', o.subject, 'html', o.html, 'text', o.body_text, 'category', o.category,
        'attempts', o.attempts, 'unsubscribeUrl', o.unsubscribe_url) x
      from app.notification_outbox o where o.status = 'queued' and o.send_after <= now() order by o.send_after limit least(greatest(p_limit, 1), 200)) q),
    'suppressed', (select coalesce(jsonb_agg(s.address), '[]') from app.email_suppression s
                   where s.address in (select o.to_address from app.notification_outbox o where o.status = 'queued' and o.send_after <= now())),
    'sent_today', (select coalesce(jsonb_object_agg(provider, n), '{}') from (
      select coalesce(provider, 'none') provider, count(*) n from app.notification_outbox
      where status = 'sent' and sent_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto' group by 1) c),
    'from', app.setting_text('from_email'), 'daily_cap', app.setting_int('email_daily_cap', 200)) $$;

-- The outcomes of one run, written back. p is an array of {id, status, provider, message_id, error, retry_at}.
create function app.outbox_result(p jsonb) returns integer language plpgsql security definer set search_path = app as $$
declare r jsonb; n integer := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    update app.notification_outbox set
      status = case r ->> 'status' when 'sent' then 'sent' when 'suppressed' then 'suppressed' when 'failed' then 'failed' else 'queued' end,
      attempts = attempts + case when r ->> 'status' in ('sent', 'retry', 'failed') then 1 else 0 end,
      provider = coalesce(r ->> 'provider', provider), message_id = coalesce(r ->> 'message_id', message_id),
      last_error = case when r ->> 'status' in ('retry', 'failed') then left(r ->> 'error', 300) else last_error end,
      send_after = case when r ->> 'status' = 'retry' then to_timestamp((r ->> 'retry_at')::double precision / 1000) else send_after end,
      sent_at = case when r ->> 'status' = 'sent' then now() else sent_at end
    where id = (r ->> 'id')::uuid and status = 'queued';
    n := n + 1;
  end loop;
  return n;
end $$;

create function app.suppress(p_address text, p_reason text) returns void language sql security definer set search_path = app as $$
  insert into app.email_suppression (address, reason) values (lower(p_address), p_reason) on conflict (address) do nothing $$;

-- Does this address still accept marketing email from AdRunners? The latest consent row decides.
create function app.may_market(p_email text) returns boolean language sql stable security definer set search_path = app as $$
  select coalesce((select c.status = 'granted' and (c.basis = 'express' or c.at > now() - interval '6 months')
                   from app.contact_consent c where c.email = lower(p_email) and c.brand_id = 'adrunners' and c.channel = 'email' order by c.at desc, c.id desc limit 1), false)
     and not exists (select 1 from app.email_suppression s where s.address = lower(p_email)) $$;

-- One page of a hub read model, newest first. The view names are an allow-list; nothing a caller sends is run as SQL.
create function app.internal_list(p_view text, p_limit integer, p_offset integer, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, internal_api as $$
declare v jsonb; v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 200); v_off integer := greatest(coalesce(p_offset, 0), 0);
begin
  case p_view
    when 'todos' then select coalesce(jsonb_agg(to_jsonb(x)), '[]') into v from (select * from internal_api.todos t
      where (p ->> 'status' is null or t.status = p ->> 'status') order by t.opened_at desc, t.id limit v_lim + 1 offset v_off) x;
    when 'alerts' then select coalesce(jsonb_agg(to_jsonb(x)), '[]') into v from (select * from internal_api.alerts a
      where (p ->> 'open' is null or a.cleared_at is null) order by a.raised_at desc, a.id limit v_lim + 1 offset v_off) x;
    when 'activity' then select coalesce(jsonb_agg(to_jsonb(x)), '[]') into v from (select * from internal_api.activity order by at desc, id limit v_lim + 1 offset v_off) x;
    when 'leads' then select coalesce(jsonb_agg(to_jsonb(x)), '[]') into v from (select * from internal_api.leads l
      where (p ->> 'status' is null or l.status = p ->> 'status') order by l.created_at desc, l.id limit v_lim + 1 offset v_off) x;
    when 'orders' then select coalesce(jsonb_agg(to_jsonb(x)), '[]') into v from (select * from internal_api.orders o
      where (p ->> 'status' is null or o.status = p ->> 'status') order by o.placed_at desc, o.id limit v_lim + 1 offset v_off) x;
    when 'staff' then select coalesce(jsonb_agg(to_jsonb(x)), '[]') into v from (select * from internal_api.staff order by staff_id limit v_lim + 1 offset v_off) x;
    when 'customer_changes' then select coalesce(jsonb_agg(to_jsonb(x)), '[]') into v from (
      select id, kind, name, email, email_verified, phone, phone_verified, updated_at, deleted from internal_api.customers c
      where (p ->> 'since' is null or c.updated_at > (p ->> 'since')::timestamptz) order by c.updated_at, c.id limit v_lim + 1 offset v_off) x;
    else raise exception 'Unknown list.' using errcode = 'P0001';
  end case;
  return jsonb_build_object('rows', v, 'limit', v_lim);
end $$;

create function app.internal_customer(p jsonb) returns jsonb language sql stable security definer set search_path = app, internal_api as $$
  select to_jsonb(x) from (
    select id, kind, name, since, orders_count, lifetime_cents, currency, last_order_at, open_orders, consent, flags, url
    from internal_api.customers c
    where (p ->> 'id' is not null and c.id = p ->> 'id') or (p ->> 'email' is not null and c.email = lower(p ->> 'email'))
       or (p ->> 'phone' is not null and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') <> '' and right(regexp_replace(c.phone, '\D', '', 'g'), 10) = right(regexp_replace(p ->> 'phone', '\D', '', 'g'), 10))
    order by c.updated_at desc limit 1) x $$;

create function app.internal_counts() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'leads_new', (select count(*) from app.lead where status = 'new'),
    'todos_open', (select count(*) from app.todo where done_at is null),
    'alerts_open', (select count(*) from (select 1 from app.alert group by code, title, created_at having bool_or(read_at is null)) a),
    'slot_requests_open', (select count(*) from app.slot_booking where status = 'requested'),
    'slots_sold', (select count(*) from app.slot_booking where status in ('booked', 'artwork_ok', 'printed', 'delivered')),
    'runs_due', (select count(*) from app.run where status = 'planned' and run_date between (now() at time zone 'America/Toronto')::date and (now() at time zone 'America/Toronto')::date + 7)) $$;

-- Slot requests still without a reply after p_hours: the count and how long the oldest has waited.
create function app.requests_waiting(p_hours integer default 3) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('count', count(*), 'oldest_hours', coalesce(floor(extract(epoch from now() - min(created_at)) / 3600), 0),
    'to', app.setting_text('staff_alert_email'))
  from app.slot_booking where status = 'requested' and created_at < now() - make_interval(hours => p_hours) $$;
revoke all on function app.requests_waiting(integer) from public, anon, authenticated;
grant execute on function app.requests_waiting(integer) to service_role;

-- Indexes for the foreign keys of the kit's phone and consent tables (every join foreign key has an index).
create index phone_thread_tagged_brand on app.phone_thread (tagged_brand);
create index phone_call_thread on app.phone_call (thread_id);
create index phone_call_answered_by on app.phone_call (answered_by);
create index phone_call_matched_brand on app.phone_call (matched_brand);
create index phone_message_sent_by on app.phone_message (sent_by);
create index phone_note_thread on app.phone_note (thread_id);
create index phone_note_brand on app.phone_note (brand_id);
create index phone_note_author on app.phone_note (author);
create index phone_note_from_call on app.phone_note (from_call);
create index contact_consent_brand on app.contact_consent (brand_id);
create index contact_consent_email on app.contact_consent (email, brand_id, channel, at desc);
create index visitor_signal_brand on app.visitor_signal (brand_id);

revoke all on function app.health(), app.session_revoked(text, uuid), app.session_revoke(text, text), app.outbox_due(integer), app.outbox_result(jsonb),
  app.suppress(text, text), app.may_market(text), app.internal_list(text, integer, integer, jsonb), app.internal_customer(jsonb), app.internal_counts() from public, anon, authenticated;
grant execute on function app.health(), app.session_revoked(text, uuid), app.session_revoke(text, text), app.outbox_due(integer), app.outbox_result(jsonb),
  app.suppress(text, text), app.may_market(text), app.internal_list(text, integer, integer, jsonb), app.internal_customer(jsonb), app.internal_counts() to service_role;

update app.schema_marker set version = 13, applied_at = now();
