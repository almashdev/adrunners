-- Program settings (no constants in code), status flows with history, and grants for the server role.
-- Pattern from CarmaCars 0001_foundation, 0011_status_flows, 0014_reference_data; AdRunners nouns and values.

create table app.setting (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,59}$'),
  value      jsonb not null,
  label      text not null,
  section    text not null default 'general',
  is_public  boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into app.setting (key, value, label, section, is_public) values
  ('brand_name',          '"AdRunners"',                'Business name',                               'brand',   true),
  ('site_origin',         '"https://adrunners.ca"',     'Website address',                             'brand',   true),
  ('support_email',       '"sales@adrunners.ca"',       'Address shown to advertisers',                'brand',   true),
  ('from_email',          '"AdRunners <hello@mail.adrunners.ca>"', 'Sender of every email',            'email',   false),
  ('staff_alert_email',   '"sales@adrunners.ca"',       'Where staff alert emails go',                 'email',   false),
  ('phone',               '""',                         'Shared phone line (from the hub, blank hides Call buttons)', 'brand', true),
  ('reply_promise',       '"We reply within 1 business day."', 'Reply promise on forms',               'brand',   true),
  ('timezone',            '"America/Toronto"',          'Time zone',                                   'general', false),
  ('run_capacity',        '8',                          'Advertiser slots per run',                    'runs',    true),
  ('run_day_of_month',    '15',                         'Day of the month a run goes out',             'runs',    false),
  ('runs_ahead_months',   '3',                          'How many months of runs are planned ahead',   'runs',    false),
  ('run_due_days',        '7',                          'Days before a run that the run-due To-do opens', 'runs', false),
  ('dist_base_cents_per_door', '8',                     'Distribution price per door, cents',          'pricing', true),
  ('bundle_discount_pct', '10',                         'Bundle discount, percent',                    'pricing', true),
  ('qty_min',             '500',                        'Calculator smallest quantity',                'pricing', true),
  ('qty_max',             '25000',                      'Calculator largest quantity',                 'pricing', true),
  ('qty_step',            '500',                        'Calculator quantity step',                    'pricing', true),
  ('estimate_note',       '"Estimates are approximate. Final pricing confirmed after consultation."', 'Note under every estimate', 'pricing', true),
  ('email_daily_cap',     '200',                        'Emails a day, all kinds',                     'email',   false),
  ('lead_unassigned_minutes', '10',                     'Minutes before an unanswered lead alerts again', 'leads', false),
  ('place_quality_gate',  'true',                       'Search pages need real data to be indexed',   'search',  false),
  ('seo_min_facts',       '8',                          'Facts a search page needs',                   'search',  false),
  ('seo_min_open_slots',  '1',                          'Open slots a search page needs',              'search',  false),
  ('seo_campaign_min',    '3',                          'Campaigns before the count is shown',         'search',  false),
  ('search_scope',        '"core"',                     'Search scope (core or full)',                 'search',  false),
  ('seo_index_ar1',       'true',                       'Index the service in area pages that pass',   'search',  false),
  ('indexnow_key',        '""',                         'IndexNow key (blank is off)',                 'search',  false);

create function app.setting_text(p_key text) returns text language sql stable security definer set search_path = app as $$
  select value #>> '{}' from app.setting where key = p_key $$;
create function app.setting_int(p_key text, p_default integer) returns integer language sql stable security definer set search_path = app as $$
  select coalesce((select (value #>> '{}')::integer from app.setting where key = p_key and jsonb_typeof(value) = 'number'), p_default) $$;
create function app.setting_bool(p_key text, p_default boolean) returns boolean language sql stable security definer set search_path = app as $$
  select coalesce((select (value #>> '{}')::boolean from app.setting where key = p_key and jsonb_typeof(value) = 'boolean'), p_default) $$;

-- An Admin changes a setting; the type cannot change and the change is audited by the door.
create function app.setting_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_old jsonb; v_new jsonb := p -> 'value';
begin
  select value into v_old from app.setting where key = p ->> 'key';
  if v_old is null then raise exception 'That setting does not exist.' using errcode = 'P0001'; end if;
  if v_new is null or jsonb_typeof(v_new) <> jsonb_typeof(v_old) then raise exception 'That value is not the right kind for this setting.' using errcode = 'P0001'; end if;
  update app.setting set value = v_new, updated_at = now(), updated_by = current_setting('app.staff_id', true) where key = p ->> 'key';
  perform app.live_bump(array['settings']);
  return jsonb_build_object('ok', true);
end $$;

-- Allowed status moves, one row per move. The guards on each table read this.
create table app.status_flow (
  entity      text not null check (entity in ('slot_booking', 'run', 'lead')),
  from_status text not null,
  to_status   text not null,
  primary key (entity, from_status, to_status)
);
insert into app.status_flow (entity, from_status, to_status) values
  ('slot_booking', 'requested', 'quoted'), ('slot_booking', 'requested', 'booked'), ('slot_booking', 'quoted', 'booked'),
  ('slot_booking', 'booked', 'artwork_ok'), ('slot_booking', 'artwork_ok', 'printed'), ('slot_booking', 'printed', 'delivered'),
  ('slot_booking', 'requested', 'cancelled'), ('slot_booking', 'quoted', 'cancelled'), ('slot_booking', 'booked', 'cancelled'),
  ('slot_booking', 'artwork_ok', 'cancelled'), ('slot_booking', 'printed', 'cancelled'),
  ('run', 'planned', 'printing'), ('run', 'printing', 'out'), ('run', 'out', 'done'),
  ('lead', 'new', 'contacted'), ('lead', 'new', 'won'), ('lead', 'new', 'lost'), ('lead', 'new', 'spam'),
  ('lead', 'contacted', 'won'), ('lead', 'contacted', 'lost'), ('lead', 'contacted', 'spam'), ('lead', 'lost', 'contacted');

create table app.status_history (
  id          bigint generated always as identity primary key,
  entity      text not null,
  entity_id   uuid not null,
  from_status text,
  to_status   text not null,
  at          timestamptz not null default now(),
  actor       text
);
create index status_history_entity on app.status_history (entity, entity_id, at desc);

-- The plain words for each status, used in refusals.
create function app.status_word(p text) returns text language sql immutable as $$
  select case p when 'artwork_ok' then 'artwork approved' else replace(p, '_', ' ') end $$;

create function app.flow_guard() returns trigger language plpgsql security definer set search_path = app as $$
declare v_entity text := tg_argv[0];
begin
  if new.status is distinct from old.status then
    if not exists (select 1 from app.status_flow where entity = v_entity and from_status = old.status and to_status = new.status) then
      raise exception 'A % cannot go from % to %.', replace(v_entity, '_', ' '), app.status_word(old.status), app.status_word(new.status) using errcode = 'P0001';
    end if;
    insert into app.status_history (entity, entity_id, from_status, to_status, actor)
    values (v_entity, new.id, old.status, new.status, nullif(current_setting('app.staff_id', true), ''));
  end if;
  return new;
end $$;
create trigger lead_flow before update of status on app.lead for each row execute function app.flow_guard('lead');

-- To-dos gain what the auto To-dos and the hub contract need.
alter table app.todo
  add column kind text not null default 'manual',
  add column subject_id uuid,
  add column detail text,
  add column role text,
  add column assignee_staff_id uuid references app.staff (id) on delete set null,
  add column url text;
create unique index todo_open_once on app.todo (kind, subject_id) where done_at is null and subject_id is not null;
create index todo_assignee on app.todo (assignee_staff_id) where done_at is null;
create index alert_staff_all on app.alert (staff_id);

create function app.todo_open(p_kind text, p_subject uuid, p_title text, p_role text, p_url text, p_due date default null, p_priority integer default 2) returns void
language plpgsql security definer set search_path = app as $$
begin
  insert into app.todo (kind, subject_id, title, role, url, due, priority, source)
  values (p_kind, p_subject, p_title, p_role, p_url, p_due, p_priority, 'auto')
  on conflict (kind, subject_id) where done_at is null and subject_id is not null do nothing;
  perform app.live_bump(array['todos']);
end $$;
create function app.todo_close(p_kind text, p_subject uuid) returns void
language plpgsql security definer set search_path = app as $$
begin
  update app.todo set done_at = now() where kind = p_kind and subject_id = p_subject and done_at is null;
  if found then perform app.live_bump(array['todos']); end if;
end $$;

-- One alert per staff member whose role is in the rule; a rule switched off sends nothing.
insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('lead_new',         'New lead or slot request',        'leads', array['admin', 'sales'],        'urgent', 'leads',    true,  'Reply the same hour.'),
  ('lead_unassigned',  'Lead still without an owner',     'leads', array['admin', 'sales'],        'normal', 'leads',    false, null),
  ('run_due',          'Run date is close',               'runs',  array['admin', 'ops'],          'normal', 'runs',     false, null),
  ('artwork_missing',  'Slot booked without artwork',     'runs',  array['admin', 'sales', 'ops'], 'normal', 'bookings', false, null),
  ('site_health',      'Site check failed',               'site',  array['admin'],                 'urgent', 'site',     true,  null);

create function app.alert_raise(p_rule text, p_title text, p_body text, p_url text) returns integer
language plpgsql security definer set search_path = app as $$
declare r app.alert_rule; n integer;
begin
  select * into r from app.alert_rule where rule = p_rule and enabled;
  if r.rule is null then return 0; end if;
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select s.id, r.rule, r.tier, p_title, p_body, p_url, r.grp from app.staff s where s.active and (s.role = any (r.who) or s.owner);
  get diagnostics n = row_count;
  perform app.live_bump(array['alerts']);
  return n;
end $$;

-- Staff arrive from the hub: the row is made or refreshed at sign-in. A suspended person stays suspended.
create function app.staff_upsert(p_id uuid, p_email text, p_name text, p_role text, p_owner boolean) returns boolean
language plpgsql security definer set search_path = app as $$
declare v_active boolean;
begin
  if p_role not in ('admin', 'sales', 'ops', 'finance') then raise exception 'That role is not known here.' using errcode = 'P0001'; end if;
  insert into app.staff (id, email, name, role, owner, last_sign_in_at) values (p_id, lower(p_email), p_name, p_role, coalesce(p_owner, false), now())
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, owner = excluded.owner, last_sign_in_at = now()
  returning active into v_active;
  insert into app.audit_log (actor, action, subject) values (p_id::text, 'sign_in', 'sso');
  return v_active;
end $$;

do $$
declare t text;
begin
  foreach t in array array['setting', 'status_flow', 'status_history'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
-- The kit template leaves its trigger function open to PUBLIC; close it with the rest.
revoke all on function app.audit_log_no_change(), app.status_word(text) from public, anon, authenticated;
revoke all on function app.setting_text(text), app.setting_int(text, integer), app.setting_bool(text, boolean), app.setting_set(jsonb), app.flow_guard(),
  app.todo_open(text, uuid, text, text, text, date, integer), app.todo_close(text, uuid), app.alert_raise(text, text, text, text),
  app.staff_upsert(uuid, text, text, text, boolean) from public, anon, authenticated;

update app.schema_marker set version = 7, applied_at = now();
