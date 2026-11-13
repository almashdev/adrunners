-- The shared phone line in this app: calls and texts arrive from the hub, texts leave through the hub.
-- Pattern from CarmaCars 0085_quo_phone, 0800 (caller pop-up), 2720 (call helper); changed for the shared line:
-- this app holds no phone key and no number of its own. The hub forwards each call and text of a number this
-- business knows (app.phone_event), and sends our texts (the minute tick posts the rows of app.text_outbox).
-- Rules held here: one thread per number; a text is signed with the staff member's first name and no business name;
-- the same text to the same number is sent once; STOP ends marketing texts only; a missed call opens a To-do.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.text_outbox (
  id          uuid primary key default gen_random_uuid(),
  thread_id   uuid not null references app.phone_thread (id) on delete cascade,
  to_phone    text not null check (to_phone ~ '^\+[0-9]{8,15}$'),
  body        text not null check (length(body) between 1 and 700),
  kind        text not null default 'reply' check (kind in ('reply', 'transactional', 'marketing')),
  status      text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts    integer not null default 0,
  send_after  timestamptz not null default now(),
  sent_by     uuid references app.staff (id) on delete set null,
  provider_id text,
  last_error  text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index text_outbox_due on app.text_outbox (send_after) where status = 'queued';
create index text_outbox_thread on app.text_outbox (thread_id, created_at desc);
create index text_outbox_sent_by on app.text_outbox (sent_by);
alter table app.text_outbox enable row level security;
revoke all on app.text_outbox from public, anon, authenticated;

insert into app.setting (key, value, label, section, is_public) values
  ('texts_on',           'true', 'Staff may send texts through the shared line',           'phone', false),
  ('missed_call_todo',   'true', 'A missed call from a known number opens a To-do',        'phone', false);

insert into app.call_script (brand_id, kind, code, title, body) values
  ('adrunners', 'situation', 'new_enquiry', 'New enquiry', '{"steps":["Ask which area they want to reach and what kind of business they run.","Open Areas and read the next run date and the open slots for that area.","Say that one business per industry is on each run, and check their industry on that run.","Offer to send the slot request for them, or text them the request page.","Add a note with what was agreed."]}'),
  ('adrunners', 'situation', 'request_status', 'Where is my request', '{"steps":["Open the caller''s slot request from the record on this card.","Read the status and the run date.","If artwork is missing, ask them to upload it from their account or send it by email.","Add a note."]}'),
  ('adrunners', 'situation', 'artwork', 'Artwork questions', '{"steps":["Files accepted: PNG, JPEG or PDF.","They can upload from their account page, on the request.","If they need design help, take the details in a note and open a To-do for Sales."]}'),
  ('adrunners', 'situation', 'price', 'Price questions', '{"steps":["Open Pricing: every rate is on that page and in Settings.","Use the calculator with the caller and read the estimate.","Say the final price is confirmed before anything is booked."]}');

-- Does this business know the number? The advertiser and its open items, for the pop-up and the thread.
create function app.phone_person(p_phone text) returns jsonb language sql stable security definer set search_path = app as $$
  with d as (select right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10) as n),
  ad as (select a.* from app.advertiser a, d where length(d.n) = 10 and right(regexp_replace(coalesce(a.phone, ''), '\D', '', 'g'), 10) = d.n order by a.updated_at desc limit 1),
  ld as (select l.* from app.lead l, d where length(d.n) = 10 and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = d.n order by l.created_at desc limit 5)
  select jsonb_build_object(
    'known', exists (select 1 from ad) or exists (select 1 from ld),
    'advertiser_id', (select id from ad), 'name', coalesce((select contact_name from ad), (select name from ld limit 1)),
    'business_name', coalesce((select business_name from ad), (select business_name from ld where business_name is not null limit 1)),
    'items', (select coalesce(jsonb_agg(x order by (x ->> 'open')::boolean desc, x ->> 'at' desc), '[]') from (
      select jsonb_build_object('kind', 'booking', 'id', b.id, 'label', 'Slot request ' || b.number, 'status', b.status, 'at', b.created_at,
        'open', b.status not in ('delivered', 'cancelled'), 'url', '/staff/bookings/' || b.id) x
      from app.slot_booking b where b.advertiser_id = (select id from ad)
      union all
      select jsonb_build_object('kind', 'lead', 'id', l.id, 'label', 'Enquiry', 'status', l.status, 'at', l.created_at, 'open', l.status in ('new', 'contacted'), 'url', '/staff/leads')
      from ld l where not exists (select 1 from app.slot_booking b where b.lead_id = l.id)) q)) $$;

-- One call or text forwarded by the hub. p: { type: call | message, id, phone, direction, at, answered_at, ended_at,
-- missed, body, keyword: stop | start }. Safe to receive twice.
create function app.phone_event(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare
  v_phone text := p ->> 'phone'; v_thread uuid; v_known boolean; v_dir text := coalesce(p ->> 'direction', 'in');
  v_at timestamptz := coalesce((p ->> 'at')::timestamptz, now()); v_new integer := 0; v_name text;
begin
  if v_phone is null or v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'The number is not in the international form.' using errcode = 'P0001'; end if;
  if p ->> 'type' not in ('call', 'message') or nullif(p ->> 'id', '') is null or v_dir not in ('in', 'out') then raise exception 'The event is not known.' using errcode = 'P0001'; end if;
  v_thread := app.phone_thread_for(v_phone);
  v_known := (app.phone_person(v_phone) ->> 'known')::boolean;
  v_name := app.phone_person(v_phone) ->> 'name';
  update app.phone_thread set last_at = greatest(last_at, v_at),
    matched_brands = case when v_known then array['adrunners'] else matched_brands end,
    tagged_brand = case when v_known then 'adrunners' else tagged_brand end where id = v_thread;
  if p ->> 'type' = 'call' then
    insert into app.phone_call (id, thread_id, direction, line, started_at, answered_at, ended_at, missed, matched_brand)
    values (left(p ->> 'id', 120), v_thread, v_dir, left(p ->> 'line', 40), v_at, (p ->> 'answered_at')::timestamptz, (p ->> 'ended_at')::timestamptz,
            coalesce((p ->> 'missed')::boolean, false), case when v_known then 'adrunners' end)
    on conflict (id) do update set answered_at = coalesce(excluded.answered_at, app.phone_call.answered_at), ended_at = coalesce(excluded.ended_at, app.phone_call.ended_at),
      missed = excluded.missed;
    if v_dir = 'in' and coalesce((p ->> 'missed')::boolean, false) and v_known and app.setting_bool('missed_call_todo', true) then
      perform app.todo_open('call_back', v_thread, 'Call back ' || coalesce(v_name, 'a caller') || ' (missed call)', 'sales', '/staff/phone?thread=' || v_thread, null, 1);
      perform app.alert_raise('missed_call', 'Missed call from ' || coalesce(v_name, 'a known number'), null, '/staff/phone?thread=' || v_thread);
    end if;
    perform app.live_bump(array['calls']);
  else
    insert into app.phone_message (id, thread_id, direction, at, body, kind)
    values (left(p ->> 'id', 120), v_thread, v_dir, v_at, left(coalesce(p ->> 'body', ''), 2000), 'reply') on conflict (id) do nothing;
    get diagnostics v_new = row_count;
    if v_new > 0 and v_dir = 'in' then
      update app.phone_thread set unread = unread + 1 where id = v_thread;
      if p ->> 'keyword' = 'stop' then perform app.phone_keyword(v_phone, true); end if;
      if p ->> 'keyword' = 'start' then perform app.phone_keyword(v_phone, false); end if;
      if v_known then perform app.alert_raise('text_in', 'New text from ' || coalesce(v_name, 'a known number'), null, '/staff/phone?thread=' || v_thread); end if;
    end if;
    perform app.live_bump(array['texts']);
  end if;
  return jsonb_build_object('ok', true, 'thread_id', v_thread, 'known', v_known);
end $$;

-- A call back To-do closes itself when the number is called or texted by us, or picks up a later call.
create function app.phone_call_todos() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if tg_table_name = 'phone_call' then
    if new.direction = 'out' or new.answered_at is not null then perform app.todo_close('call_back', new.thread_id); end if;
  elsif new.direction = 'out' then
    perform app.todo_close('call_back', new.thread_id);
  end if;
  return null;
end $$;
create trigger phone_call_todos after insert or update on app.phone_call for each row execute function app.phone_call_todos();
create trigger phone_message_todos after insert on app.phone_message for each row execute function app.phone_call_todos();

-- The pop-up: calls ringing or on the line now, and those that ended in the last ten minutes.
create function app.staff_calls(p_staff uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'me', (select split_part(name, ' ', 1) from app.staff where id = p_staff),
    'line', app.setting_text('phone'),
    'calls', (select coalesce(jsonb_agg(x order by x ->> 'at' desc), '[]') from (
      select jsonb_build_object('id', c.id, 'thread_id', c.thread_id, 'number', t.phone, 'at', c.started_at, 'answered_at', c.answered_at, 'ended_at', c.ended_at,
        'missed', c.missed, 'live', c.ended_at is null and not c.missed, 'person', app.phone_person(t.phone),
        'past', jsonb_build_object('calls', (select count(*) from app.phone_call c2 where c2.thread_id = t.id and c2.id <> c.id), 'texts', (select count(*) from app.phone_message m where m.thread_id = t.id)),
        'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.at, 'by', coalesce(s.name, 'Staff')) order by n.at desc), '[]')
                  from (select * from app.phone_note n0 where n0.thread_id = t.id order by n0.at desc limit 5) n left join app.staff s on s.id = n.author)) x
      from app.phone_call c join app.phone_thread t on t.id = c.thread_id
      where c.direction = 'in' and c.started_at > now() - interval '2 hours' and (c.ended_at is null or c.ended_at > now() - interval '10 minutes')
      order by c.started_at desc limit 5) q),
    'scripts', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'title', title, 'steps', body -> 'steps') order by title), '[]') from app.call_script where kind = 'situation' and (brand_id = 'adrunners' or brand_id is null))) $$;

create function app.staff_threads() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', t.id, 'phone', t.phone, 'last_at', t.last_at, 'unread', t.unread, 'opted_out', t.marketing_opt_out,
      'name', app.phone_person(t.phone) ->> 'name', 'business_name', app.phone_person(t.phone) ->> 'business_name',
      'last', (select jsonb_build_object('body', left(m.body, 140), 'direction', m.direction) from app.phone_message m where m.thread_id = t.id order by m.at desc limit 1),
      'missed', exists (select 1 from app.todo td where td.kind = 'call_back' and td.subject_id = t.id and td.done_at is null)) x
    from app.phone_thread t order by t.last_at desc limit 200) q $$;

create function app.staff_thread(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', t.id, 'phone', t.phone, 'opted_out', t.marketing_opt_out, 'person', app.phone_person(t.phone),
    'events', (select coalesce(jsonb_agg(x order by x ->> 'at'), '[]') from (
      select jsonb_build_object('type', 'text', 'id', m.id, 'at', m.at, 'direction', m.direction, 'body', m.body, 'by', s.name, 'status', 'sent') x
      from app.phone_message m left join app.staff s on s.id = m.sent_by where m.thread_id = t.id
      union all
      select jsonb_build_object('type', 'text', 'id', o.id, 'at', o.created_at, 'direction', 'out', 'body', o.body, 'by', s.name, 'status', o.status)
      from app.text_outbox o left join app.staff s on s.id = o.sent_by where o.thread_id = t.id and o.status <> 'sent'
      union all
      select jsonb_build_object('type', 'call', 'id', c.id, 'at', c.started_at, 'direction', c.direction, 'missed', c.missed,
        'seconds', case when c.answered_at is not null and c.ended_at is not null then ceil(extract(epoch from c.ended_at - c.answered_at)) end)
      from app.phone_call c where c.thread_id = t.id) q),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.at, 'by', coalesce(s.name, 'Staff')) order by n.at desc), '[]')
              from app.phone_note n left join app.staff s on s.id = n.author where n.thread_id = t.id))
  from app.phone_thread t where t.id = (p ->> 'id')::uuid $$;

-- A staff member sends a text. It waits in the outbox until the hub takes it; the tick tries every minute for a day.
create function app.text_send(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app as $$
declare
  v_body text := btrim(coalesce(p ->> 'body', '')); v_thread uuid; v_phone text; v_signer text; v_id uuid;
begin
  if not app.setting_bool('texts_on', true) then raise exception 'Texts are switched off in Settings.' using errcode = 'P0001'; end if;
  if nullif(app.setting_text('phone'), '') is null then raise exception 'The shared phone line is not set up yet, so texts cannot be sent.' using errcode = 'P0001'; end if;
  if v_body = '' then raise exception 'Write the text.' using errcode = 'P0001'; end if;
  if length(v_body) > 600 then raise exception 'Keep a text under 600 characters.' using errcode = 'P0001'; end if;
  if p ->> 'thread' is not null then select id, phone into v_thread, v_phone from app.phone_thread where id = (p ->> 'thread')::uuid;
  elsif p ->> 'phone' ~ '^\+[0-9]{8,15}$' then v_phone := p ->> 'phone'; v_thread := app.phone_thread_for(v_phone);
  end if;
  if v_thread is null then raise exception 'That phone number does not look right.' using errcode = 'P0001'; end if;
  select split_part(name, ' ', 1) into v_signer from app.staff where id = p_staff;
  v_body := v_body || E'\n- ' || coalesce(nullif(v_signer, ''), 'The team');
  if exists (select 1 from app.text_outbox where thread_id = v_thread and body = v_body and created_at > now() - interval '2 minutes') then
    raise exception 'That text was already sent a moment ago.' using errcode = 'P0001';
  end if;
  insert into app.text_outbox (thread_id, to_phone, body, kind, sent_by) values (v_thread, v_phone, v_body, 'reply', p_staff) returning id into v_id;
  update app.phone_thread set last_at = now(), unread = 0 where id = v_thread;
  perform app.live_bump(array['texts']);
  return jsonb_build_object('ok', true, 'id', v_id, 'thread', v_thread);
end $$;

create function app.texts_due(p_limit integer default 20) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', o.id, 'to', o.to_phone, 'body', o.body, 'kind', o.kind, 'attempts', o.attempts) x
    from app.text_outbox o where o.status = 'queued' and o.send_after <= now() order by o.send_after limit least(greatest(p_limit, 1), 100)) q $$;

-- The outcomes of one run. p: [{ id, ok, provider_id, error, final }]. A text that the hub does not take is tried
-- again with a growing wait, for 24 hours; then it fails and staff are told.
create function app.texts_result(p jsonb) returns integer language plpgsql security definer set search_path = app as $$
declare r jsonb; o app.text_outbox; n integer := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    select * into o from app.text_outbox where id = (r ->> 'id')::uuid and status = 'queued' for update;
    continue when o.id is null;
    if (r ->> 'ok')::boolean then
      update app.text_outbox set status = 'sent', sent_at = now(), attempts = attempts + 1, provider_id = left(r ->> 'provider_id', 120) where id = o.id;
      insert into app.phone_message (id, thread_id, direction, at, body, sent_by, kind)
      values (coalesce(nullif(left(r ->> 'provider_id', 120), ''), 'out-' || o.id), o.thread_id, 'out', now(), o.body, o.sent_by, case when o.kind = 'marketing' then 'marketing' else 'reply' end)
      on conflict (id) do nothing;
    elsif coalesce((r ->> 'final')::boolean, false) or o.created_at < now() - interval '24 hours' then
      update app.text_outbox set status = 'failed', attempts = attempts + 1, last_error = left(r ->> 'error', 300) where id = o.id;
      perform app.alert_raise('text_failed', 'A text could not be sent', left(r ->> 'error', 200), '/staff/phone?thread=' || o.thread_id);
    else
      update app.text_outbox set attempts = attempts + 1, last_error = left(r ->> 'error', 300),
        send_after = now() + make_interval(mins => least(60, (2 ^ least(o.attempts, 6))::integer)) where id = o.id;
    end if;
    n := n + 1;
  end loop;
  perform app.live_bump(array['texts']);
  return n;
end $$;

-- The shared number comes from the hub. Blank hides every Call and Text button.
create function app.hub_line_set(p_number text) returns boolean language plpgsql security definer set search_path = app as $$
declare v text := btrim(coalesce(p_number, ''));
begin
  if v <> '' and v !~ '^\+?[0-9() .-]{7,24}$' then raise exception 'The number does not look right.' using errcode = 'P0001'; end if;
  update app.setting set value = to_jsonb(v), updated_at = now(), updated_by = 'hub' where key = 'phone' and value is distinct from to_jsonb(v);
  if found then perform app.live_bump(array['settings']); return true; end if;
  return false;
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_read:industries'$o$, $n$when 'staff_read:calls' then return app.staff_calls(p_staff);
    when 'staff_read:threads' then return app.staff_threads();
    when 'staff_read:thread' then return app.staff_thread(p);
    when 'staff_do:text_send' then return app.text_send(p, p_staff);
    when 'staff_do:thread_read' then
      update app.phone_thread set unread = 0 where id = (p ->> 'id')::uuid and unread > 0;
      perform app.live_bump(array['texts']); return jsonb_build_object('ok', true);
    when 'staff_do:phone_note' then
      if nullif(btrim(p ->> 'body'), '') is null then raise exception 'Write the note.' using errcode = 'P0001'; end if;
      insert into app.phone_note (thread_id, brand_id, body, author, from_call) values ((p ->> 'thread')::uuid, 'adrunners', left(btrim(p ->> 'body'), 4000), p_staff, nullif(p ->> 'call', ''));
      perform app.live_bump(array['calls', 'texts']); return jsonb_build_object('ok', true);
    when 'staff_read:industries'$n$);
-- Finance may mark a thread as read; everything else it reads only.
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$p_name not in ('todo_close', 'alert_read')$o$, $n$p_name not in ('todo_close', 'alert_read', 'thread_read')$n$);

revoke all on function app.phone_person(text), app.phone_event(jsonb), app.phone_call_todos(), app.staff_calls(uuid), app.staff_threads(), app.staff_thread(jsonb),
  app.text_send(jsonb, uuid), app.texts_due(integer), app.texts_result(jsonb), app.hub_line_set(text) from public, anon, authenticated;
grant execute on function app.phone_event(jsonb), app.texts_due(integer), app.texts_result(jsonb), app.hub_line_set(text) to service_role;

update app.schema_marker set version = 16, applied_at = now();
