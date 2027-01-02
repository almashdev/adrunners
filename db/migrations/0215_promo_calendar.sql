-- 0215 The calendar of greeting, sale and event emails (almash REQ-150, promo-calendar). See docs/changes/0215_promo_calendar.md.
-- Sales or an Admin plan a sale or an event with a small discount. Nothing leaves before an Admin approved exactly those words, and
-- nothing leaves without our own web address and mailing address (app.greeting_hold), to the people the greetings go to, once each.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_site_round.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;
insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('promo_event_waiting', 'A sale or event email waits for approval', 'site', array['admin'], 'normal', 'settings', 'Once when it is planned, and again when it was changed.');
insert into app.todo_rule (src, role, admin_only) values ('promo_event', 'admin', 'Only an Admin approves an email to many people.');
insert into app.email_life (code, hours) values ('advertiser_promo_event', 10);

create table app.promo_event (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('sale', 'event')),
  name          text not null check (length(btrim(name)) between 3 and 60),
  subject       text not null check (length(btrim(subject)) between 3 and 80),
  message       text not null check (length(btrim(message)) between 10 and 600),
  send_on       date not null,
  percent_bp    integer check (percent_bp between 100 and 2000),
  max_off_cents integer check (max_off_cents between 100 and 50000),
  valid_days    integer not null default 14 check (valid_days between 1 and 60),
  status        text not null default 'waiting' check (status in ('waiting', 'approved', 'sent', 'cancelled', 'missed')),
  version       integer not null default 1,
  code          text,
  created_by    uuid references app.staff (id),
  approved_by   uuid references app.staff (id),
  approved_at   timestamptz,
  created_at    timestamptz not null default now(),
  check ((percent_bp is null) = (max_off_cents is null))
);
create unique index promo_event_day on app.promo_event (send_on) where status in ('waiting', 'approved', 'sent');
create index promo_event_created_by on app.promo_event (created_by);
create index promo_event_approved_by on app.promo_event (approved_by);
create table app.promo_event_send (
  event_id uuid not null references app.promo_event (id) on delete cascade,
  email    text not null,
  name     text,
  status   text not null default 'waiting' check (status in ('waiting', 'queued', 'skipped')),
  tries    integer not null default 0,
  at       timestamptz,
  primary key (event_id, email)
);
do $$ declare t text; begin
  foreach t in array array['promo_event', 'promo_event_send'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

/* The most a sale may take off: the cap on all discounts in Settings, and never more than 20 percent. */
create function app.promo_event_cap() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select least(app.setting_int('discount_cap_bp', 3000), 2000) $$;
/* The people a greeting, a sale or an event goes to now. */
create function app.promo_event_people() returns table (email text, name text) language sql stable security definer set search_path = app, pg_temp as $$
  select distinct on (lower(btrim(p.email))) lower(btrim(p.email)), left(split_part(btrim(coalesce(p.name, '')), ' ', 1), 60) from app.greeting_people() p where app.greeting_may(p.email) order by lower(btrim(p.email)), p.name $$;

create function app.promo_calendar(p_staff uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('today', app.today(), 'hold', app.greeting_hold(), 'cap_bp', app.promo_event_cap(), 'people', (select count(*) from app.promo_event_people()),
    'run_news', jsonb_build_object('on', app.setting_bool('run_news_on', false), 'people', (select count(*) from app.run_news n where n.confirmed_at is not null and n.stopped_at is null)),
    'greetings_on', s.enabled, 'gift', jsonb_build_object('percent_bp', s.discount_bps, 'max_off_cents', s.max_discount_cents, 'valid_days', s.valid_days),
    'greetings', (select coalesce(jsonb_agg(jsonb_build_object('code', h.code, 'name', h.name, 'subject', h.greeting, 'message', h.message, 'solemn', h.is_solemn, 'send_on', d.on_date) order by d.on_date, h.sort), '[]')
      from app.greeting_date d join app.greeting_holiday h on h.code = d.code where h.enabled and d.on_date between app.today() and app.today() + 120),
    'events', (select coalesce(jsonb_agg(to_jsonb(e) - 'created_by' - 'approved_by' || jsonb_build_object('by', c.name, 'mine', e.created_by = p_staff, 'approved_by', a.name,
        'queued', (select count(*) from app.promo_event_send x where x.event_id = e.id and x.status = 'queued'), 'chosen', (select count(*) from app.promo_event_send x where x.event_id = e.id)) order by e.send_on, e.created_at), '[]')
      from app.promo_event e left join app.staff c on c.id = e.created_by left join app.staff a on a.id = e.approved_by where e.send_on >= app.today() - 60))
  from app.greeting_settings s $$;

create function app._promo_day_error(p_day date, p_id uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_day is null then 'Pick the day it goes out.' when p_day <= app.today() then 'Pick a day from tomorrow on.' when p_day > app.today() + 365 then 'Pick a day within a year.'
    when exists (select 1 from app.promo_event e where e.send_on = p_day and e.id is distinct from p_id and e.status in ('waiting', 'approved', 'sent')) then 'Another email is planned for that day. Pick another day.'
    else (select h.name || ' has its own email that day. Pick another day.' from app.greeting_date d join app.greeting_holiday h on h.code = d.code cross join app.greeting_settings s where d.on_date = p_day and h.enabled and s.enabled order by h.sort limit 1) end $$;

create function app.promo_event_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare e app.promo_event; v_id uuid := nullif(p ->> 'id', '')::uuid; v_day date; v_pct numeric; v_most numeric; v_days integer; v_error text;
begin
  if v_id is not null then
    select * into e from app.promo_event where id = v_id for update;
    if e.id is null then raise exception 'That email was not found.' using errcode = 'P0002'; end if;
    if e.status not in ('waiting', 'approved') then raise exception 'That email is over and cannot be changed. Plan a new one.' using errcode = 'P0001'; end if;
  end if;
  begin v_day := nullif(p ->> 'send_on', '')::date; v_pct := nullif(btrim(p ->> 'percent'), '')::numeric; v_most := nullif(btrim(p ->> 'most'), '')::numeric; v_days := coalesce(nullif(btrim(p ->> 'valid_days'), '')::integer, 14);
  exception when others then raise exception 'One of the values is not a number or a date.' using errcode = '22023'; end;
  if coalesce(p ->> 'kind', '') not in ('sale', 'event') then raise exception 'Choose a sale or an event.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p ->> 'name', ''))) not between 3 and 60 then raise exception 'Give it a name of 3 to 60 letters.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p ->> 'subject', ''))) not between 3 and 80 then raise exception 'Write a subject of 3 to 80 letters.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p ->> 'message', ''))) not between 10 and 600 then raise exception 'Write a message of 10 to 600 letters.' using errcode = '22023'; end if;
  if p ->> 'kind' = 'sale' and v_pct is null then raise exception 'A sale needs a percent off.' using errcode = '22023'; end if;
  if (v_pct is null) <> (v_most is null) then raise exception 'Give both the percent off and the most it takes off, or neither.' using errcode = '22023'; end if;
  if v_pct is not null and (v_pct < 1 or v_pct * 100 > app.promo_event_cap()) then raise exception 'The percent off is between 1 and %.', trim_scale(app.promo_event_cap() / 100.0) using errcode = '22023'; end if;
  if v_most is not null and v_most not between 1 and 500 then raise exception 'The most it takes off is between $1 and $500.' using errcode = '22023'; end if;
  if v_days not between 1 and 60 then raise exception 'The code works for 1 to 60 days.' using errcode = '22023'; end if;
  v_error := app._promo_day_error(v_day, v_id);
  if v_error is not null then raise exception '%', v_error using errcode = '22023'; end if;
  if v_id is null then
    insert into app.promo_event (kind, name, subject, message, send_on, percent_bp, max_off_cents, valid_days, created_by)
    values (p ->> 'kind', btrim(p ->> 'name'), btrim(p ->> 'subject'), btrim(p ->> 'message'), v_day, round(v_pct * 100), round(v_most * 100), v_days, p_staff) returning * into e;
  else
    -- changed words are new words: an Admin looks again
    update app.promo_event set kind = p ->> 'kind', name = btrim(p ->> 'name'), subject = btrim(p ->> 'subject'), message = btrim(p ->> 'message'), send_on = v_day, percent_bp = round(v_pct * 100), max_off_cents = round(v_most * 100), valid_days = v_days,
      status = 'waiting', version = version + 1, approved_by = null, approved_at = null where id = e.id returning * into e;
    perform app.todo_close('promo_event', e.id);
  end if;
  perform app.todo_open('promo_event', e.id, 'Approve the email: ' || e.name, 'admin', '/staff/promo-calendar?on=' || e.id || '#e-' || e.id, e.send_on - 1, 2);
  perform app.alert_raise('promo_event_waiting', 'Approve the email: ' || e.name, 'Planned for ' || to_char(e.send_on, 'FMMonth FMDD') || '.', '/staff/promo-calendar?on=' || e.id || '#e-' || e.id);
  perform app.live_bump(array['settings']);
  return jsonb_build_object('ok', true, 'id', e.id);
end $$;

create function app.promo_event_act(p jsonb, p_staff uuid, p_admin boolean) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare e app.promo_event; v_error text;
begin
  select * into e from app.promo_event where id = nullif(p ->> 'id', '')::uuid for update;
  if e.id is null then raise exception 'That email was not found.' using errcode = 'P0002'; end if;
  case p ->> 'what'
    when 'approve' then
      if not p_admin then raise exception 'An Admin approves it.' using errcode = '42501'; end if;
      if e.status <> 'waiting' then raise exception 'That email does not wait for approval.' using errcode = 'P0001'; end if;
      if p ->> 'version' is distinct from e.version::text then raise exception 'It was changed while you were looking. Read it again, then approve it.' using errcode = 'P0001'; end if;
      if e.percent_bp > app.promo_event_cap() then raise exception 'The discount is above the cap in Settings. Change it first.' using errcode = 'P0001'; end if;
      v_error := app._promo_day_error(e.send_on, e.id);
      if v_error is not null then raise exception '%', v_error using errcode = 'P0001'; end if;
      update app.promo_event set status = 'approved', approved_by = p_staff, approved_at = now() where id = e.id;
    when 'cancel' then
      if not p_admin and e.created_by is distinct from p_staff then raise exception 'An Admin, or the person who planned it, cancels it.' using errcode = '42501'; end if;
      if e.status not in ('waiting', 'approved', 'sent') or e.status = 'sent' and not exists (select 1 from app.promo_event_send where event_id = e.id and status = 'waiting') then raise exception 'That email is over already.' using errcode = 'P0001'; end if;
      -- what has not left stays here. A code somebody has in an email keeps working
      update app.promo_event_send set status = 'skipped', at = now() where event_id = e.id and status = 'waiting';
      update app.promo_event set status = 'cancelled' where id = e.id;
    else raise exception 'Press one of the buttons.' using errcode = '22023';
  end case;
  perform app.todo_close('promo_event', e.id);
  perform app.live_bump(array['settings']);
  return jsonb_build_object('ok', true);
end $$;

-- The minute job. It opens the event of today within the hours of the greetings, and closes what nobody approved in time.
create function app.promo_event_next(p_limit integer default 25, p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare e app.promo_event; g app.greeting_settings := (select x from app.greeting_settings x); v_day date := (p_now at time zone 'America/Toronto')::date; v_hour integer := extract(hour from p_now at time zone 'America/Toronto');
  w record; v_out jsonb := '[]'; v_base text; v_code text;
begin
  for e in select * from app.promo_event where status in ('waiting', 'approved') and (send_on < v_day or send_on = v_day and v_hour >= g.until_hour) for update loop
    update app.promo_event set status = 'missed' where id = e.id;
    perform app.todo_close('promo_event', e.id);
  end loop;
  update app.promo_event_send x set status = 'skipped', at = p_now from app.promo_event v where v.id = x.event_id and x.status = 'waiting' and (v.status <> 'sent' or v.send_on < v_day or v_hour >= g.until_hour);
  -- as the greetings: not before the numbers that texted STOP are known
  if app.greeting_hold() is not null or not app.text_stops_known() or v_hour < g.from_hour or v_hour >= g.until_hour then return v_out; end if;
  select * into e from app.promo_event where send_on = v_day and status in ('approved', 'sent') for update;
  if e.id is null then return v_out; end if;
  if e.status = 'approved' then
    if e.percent_bp is not null then
      v_base := left(coalesce(nullif(upper(regexp_replace(e.name, '[^A-Za-z0-9]', '', 'g')), ''), 'SALE'), 12) || to_char(v_day, 'YYMMDD'); v_code := v_base;
      if not app.greeting_code(v_code, e.name, least(e.percent_bp, app.promo_event_cap()), e.max_off_cents, p_now, ((v_day + e.valid_days + 1)::timestamp at time zone 'America/Toronto')) then
        v_code := v_base || upper(substr(md5(e.id::text), 1, 4));
        if not app.greeting_code(v_code, e.name, least(e.percent_bp, app.promo_event_cap()), e.max_off_cents, p_now, ((v_day + e.valid_days + 1)::timestamp at time zone 'America/Toronto')) then raise exception 'No code could be made for %', e.id; end if;
      end if;
    end if;
    update app.promo_event set status = 'sent', code = v_code, percent_bp = least(percent_bp, app.promo_event_cap()) where id = e.id returning * into e;
    insert into app.promo_event_send (event_id, email, name) select e.id, p.email, p.name from app.promo_event_people() p;
    perform app.live_bump(array['settings']);
  end if;
  for w in select x.email, x.name from app.promo_event_send x where x.event_id = e.id and x.status = 'waiting' order by x.tries, x.email limit least(greatest(p_limit, 1), 200) for update of x skip locked loop
    if not app.greeting_may(w.email) then update app.promo_event_send set status = 'skipped', at = p_now where event_id = e.id and email = w.email; continue; end if;
    update app.promo_event_send set tries = tries + 1 where event_id = e.id and email = w.email;
    v_out := v_out || jsonb_build_object('event', e.id, 'email', w.email, 'name', w.name, 'subject', e.subject, 'message', e.message, 'code', e.code, 'percent_bp', e.percent_bp, 'max_off_cents', e.max_off_cents, 'ends_on', e.send_on + e.valid_days);
  end loop;
  return v_out;
end $$;
create function app.promo_event_queue(p_event uuid, p_email text, p_subject text, p_html text, p_text text, p_unsubscribe text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if coalesce(p_unsubscribe, '') !~ '^https?://' then return false; end if;
  update app.promo_event_send set status = 'queued', at = now() where event_id = p_event and email = p_email and status = 'waiting';
  if not found then return false; end if;
  perform app.email_queue(p_email, 'advertiser_promo_event', p_subject, p_html, p_text, 'marketing', p_unsubscribe, 'promo-event:' || p_event || ':' || md5(p_email));
  return true;
end $$;
-- on hold: what waits in the outbox does not leave later either
select pg_temp.patch_fn('app.greeting_room(timestamptz)'::regprocedure, $o$where template = 'holiday_greeting' and$o$, $n$where template in ('holiday_greeting', 'advertiser_promo_event', 'advertiser_run_news') and$n$);
select pg_temp.patch_fn('app.mail_unasked(text)'::regprocedure, $o$'advertiser_holiday_greeting',$o$, $n$'advertiser_holiday_greeting', 'advertiser_promo_event',$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'admin_do:greeting_save' then$o$, $n$    when 'staff_read:promo_calendar', 'staff_do:promo_event_save', 'staff_do:promo_event_act' then
      if v_role not in ('admin', 'sales') and not v_owner then raise exception 'This is for Sales and administrators.' using errcode = '42501'; end if;
      return case p_name when 'promo_calendar' then app.promo_calendar(p_staff) when 'promo_event_save' then app.promo_event_save(p, p_staff) else app.promo_event_act(p, p_staff, v_owner or v_role = 'admin') end;
    when 'admin_do:greeting_save' then$n$);
revoke all on function app.promo_event_cap(), app.promo_event_people(), app.promo_calendar(uuid), app._promo_day_error(date, uuid), app.promo_event_save(jsonb, uuid), app.promo_event_act(jsonb, uuid, boolean), app.promo_event_next(integer, timestamptz),
  app.promo_event_queue(uuid, text, text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function app.promo_event_next(integer, timestamptz), app.promo_event_queue(uuid, text, text, text, text, text) to service_role;
select pg_temp.patch_fn('app.account_delete(uuid, jsonb)'::regprocedure, $o$delete from app.greeting_send where email = ad.email;$o$, $n$delete from app.greeting_send where email = ad.email;
  delete from app.promo_event_send where email = ad.email;$n$);
select pg_temp.patch_fn('app.account_delete(uuid, jsonb)'::regprocedure, $o$delete from app.greeting_send where email = v_old;$o$, $n$delete from app.greeting_send where email = v_old;
    delete from app.promo_event_send where email = v_old;$n$);
update app.schema_marker set version = 215, applied_at = now();
