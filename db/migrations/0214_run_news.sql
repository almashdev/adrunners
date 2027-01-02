-- 0214 New run dates and new areas by email (almash REQ-150, new-listing-digest). See docs/changes/0214_run_news.md.
-- A person picks areas, says yes from a link we email, and then gets at most one email a day with what is new, each run once.
-- This yes is for run dates only: it lives here and never counts as a yes to offers (app.contact_consent).
-- Shipped off (setting run_news_on). It also waits for our own web address and our mailing address, as the greetings do.
-- locks-ok: one column without a rewrite on a small table.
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
insert into app.setting (key, value, label, section, is_public) values
  ('run_news_on', 'false', 'People can ask for an email about new run dates and new areas', 'runs', true);
insert into app.email_life (code, hours) values ('advertiser_run_news', 48), ('advertiser_run_news_confirm', 72);

create table app.run_news (
  id           uuid primary key default gen_random_uuid(),
  email        text not null unique check (email = lower(btrim(email)) and length(email) <= 254),
  new_areas    boolean not null default false,
  asked        jsonb,
  asked_at     timestamptz not null default now(),
  confirmed_at timestamptz,
  stopped_at   timestamptz,
  sent_at      timestamptz
);
comment on column app.run_news.asked is 'What was typed on the site and not yet confirmed from the email. Nothing of it counts before that.';
create table app.run_news_area (
  news_id uuid not null references app.run_news (id) on delete cascade,
  area_id uuid not null references app.area (id) on delete cascade,
  since   timestamptz not null default now(),
  primary key (news_id, area_id)
);
create index run_news_area_area on app.run_news_area (area_id);
-- one row for each run or area a person was told about: never twice
create table app.run_news_told (
  news_id uuid not null references app.run_news (id) on delete cascade,
  subject uuid not null,
  at      timestamptz not null default now(),
  primary key (news_id, subject)
);
do $$ declare t text; begin
  foreach t in array array['run_news', 'run_news_area', 'run_news_told'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- the day an area opened for the first time. Areas that are open now are not news
alter table app.area add column opened_at timestamptz;
update app.area set opened_at = created_at where active;
create function app.area_opened() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if new.active and new.opened_at is null then new.opened_at := now(); end if;
  return new;
end $$;
revoke all on function app.area_opened() from public, anon, authenticated, service_role;
create trigger area_opened before insert or update of active on app.area for each row execute function app.area_opened();

/* May we offer it now: an Admin switched it on, and an email of ours can carry our address. */
create function app.run_news_open() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select app.setting_bool('run_news_on', false) and app.greeting_hold() is null $$;
select pg_temp.patch_fn('app.site_data()'::regprocedure, $o$'own_address',$o$, $n$'run_news_open', app.run_news_open(), 'own_address',$n$);

-- The form on the site. The answer to the visitor is always the same, so nobody learns whose address is on the list.
-- Null: no email goes out (asked too often, or the address cannot get one).
create function app.run_news_ask(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text := app.email_norm(p ->> 'email'); v_new boolean := coalesce((p ->> 'new_areas')::boolean, false); v_areas jsonb; n app.run_news;
begin
  if not app.run_news_open() then raise exception 'These emails are not open yet. Write to us and we tell you the dates.' using errcode = 'P0001'; end if;
  if v_email is null or v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'Add a valid email address.' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(a.id), '[]') into v_areas from app.area a where a.active and case when jsonb_typeof(p -> 'areas') = 'array' then p -> 'areas' else '[]' end ? a.slug;
  if v_areas = '[]' and not v_new then raise exception 'Pick an area, or new areas.' using errcode = 'P0001'; end if;
  if not app.email_may_send(v_email, 'transactional') or not app.rate_check('run-news:' || encode(sha256(convert_to(v_email, 'UTF8')), 'hex'), 3, '1 day') then return null; end if;
  insert into app.run_news (email, asked) values (v_email, jsonb_build_object('areas', v_areas, 'new_areas', v_new))
    on conflict (email) do update set asked = excluded.asked, asked_at = now() returning * into n;
  return jsonb_build_object('id', n.id, 'email', n.email);
end $$;

-- The page behind the signed link. The server checks the signature; the id is never shown to anybody else.
create function app.run_news_view(p_id uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('email', n.email, 'state', case when n.asked is not null then 'asked' when n.stopped_at is not null or n.confirmed_at is null then 'off' else 'on' end,
    'on', n.confirmed_at is not null and n.stopped_at is null,
    'new_areas', case when n.asked is not null then (n.asked ->> 'new_areas')::boolean else n.new_areas end,
    'areas', (select coalesce(jsonb_agg(a.slug order by a.sort, a.name), '[]') from app.area a where a.active and case when n.asked is not null then n.asked -> 'areas' ? a.id::text else exists (select 1 from app.run_news_area x where x.news_id = n.id and x.area_id = a.id) end))
  from app.run_news n where n.id = p_id $$;
create function app.run_news_set(p_id uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare n app.run_news; v_new boolean := coalesce((p ->> 'new_areas')::boolean, false); v_areas uuid[];
begin
  select * into n from app.run_news where id = p_id for update;
  if n.id is null then raise exception 'That link is not valid any more. Ask again on the site.' using errcode = 'P0001'; end if;
  if p ->> 'what' = 'stop' then
    update app.run_news set stopped_at = coalesce(stopped_at, now()), asked = null where id = n.id;
    return jsonb_build_object('ok', true, 'state', 'off');
  end if;
  if p ->> 'what' is distinct from 'save' then raise exception 'Press one of the buttons.' using errcode = '22023'; end if;
  select coalesce(array_agg(a.id), '{}') into v_areas from app.area a where a.active and case when jsonb_typeof(p -> 'areas') = 'array' then p -> 'areas' else '[]' end ? a.slug;
  if v_areas = '{}' and not v_new then raise exception 'Pick an area, or new areas. To get none of these emails, press Stop.' using errcode = 'P0001'; end if;
  if app.email_texted_stop(n.email) then raise exception 'You texted STOP to us, so we send you no news. Write to us to get it again.' using errcode = 'P0001'; end if;
  -- somebody who stopped all our emails once and now asks for this one gets this one only: the stop stays for every other email (app.run_news_address_ok)
  if n.stopped_at is not null or n.confirmed_at is null then delete from app.run_news_area where news_id = n.id; end if;
  update app.run_news set confirmed_at = case when stopped_at is null then coalesce(confirmed_at, now()) else now() end, stopped_at = null, asked = null, new_areas = v_new where id = n.id;
  delete from app.run_news_area where news_id = n.id and area_id <> all (v_areas);
  insert into app.run_news_area (news_id, area_id) select n.id, unnest(v_areas) on conflict do nothing;
  if n.confirmed_at is null or n.stopped_at is not null then insert into app.activity (kind, summary, url) values ('run_news', 'Somebody asked for new run dates by email', '/staff/promo-calendar#run-news'); end if;
  return jsonb_build_object('ok', true, 'state', 'on');
end $$;

/* What is new for one person: open runs planned after they asked for the area, and areas that opened since. */
create function app.run_news_items(n app.run_news) returns table (subject uuid, item jsonb, is_area boolean) language sql stable security definer set search_path = app, pg_temp as $$
  select r.id, jsonb_build_object('area', a.name, 'slug', a.slug, 'run_id', r.id, 'run_date', r.run_date, 'open', app.run_open_slots(r.id)), false
    from app.run_news_area x join app.area a on a.id = x.area_id and a.active join app.run r on r.area_id = a.id
   where x.news_id = n.id and r.created_at > x.since and r.status = 'planned' and r.run_date > app.today() and app.run_open_slots(r.id) > 0
     and not exists (select 1 from app.run_news_told t where t.news_id = n.id and t.subject = r.id)
  union all
  select a.id, jsonb_build_object('area', a.name, 'slug', a.slug), true from app.area a
   where n.new_areas and a.active and a.opened_at > n.confirmed_at and not exists (select 1 from app.run_news_told t where t.news_id = n.id and t.subject = a.id) $$;
-- These emails have their own yes: an earlier unsubscribe does not hold them back, a bounce, a complaint or a text STOP does.
create function app.run_news_address_ok(p_email text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select app.email_may_send(p_email, 'transactional') and not app.email_texted_stop(p_email)
     and exists (select 1 from app.run_news n where n.email = lower(btrim(p_email)) and n.confirmed_at is not null and n.stopped_at is null) $$;
create function app.run_news_may(n app.run_news) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select n.confirmed_at is not null and n.stopped_at is null and app.run_news_address_ok(n.email) $$;
-- the guard of the outbox asks that question for this one email, and the usual one for every other
select pg_temp.patch_fn('app.notification_outbox_guard()'::regprocedure, pg_get_functiondef('app.notification_outbox_guard()'::regprocedure),
  replace(replace(pg_get_functiondef('app.notification_outbox_guard()'::regprocedure), 'not app.email_may_send(new.to_address, ', 'not (case when new.code = ''advertiser_run_news'' then app.run_news_address_ok(new.to_address) else app.email_may_send(new.to_address, '),
    'else new.category end)', 'else new.category end) end)'));

-- Who gets an email now: in the day, at most one a day each, and only while the day's email limit has room.
create function app.run_news_due(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_room integer;
begin
  if not app.run_news_open() or extract(hour from p_now at time zone 'America/Toronto') not between 10 and 17 then return '[]'; end if;
  v_room := least(coalesce(app.greeting_room(p_now), 0), 25);
  if v_room <= 0 then return '[]'; end if;
  return (select coalesce(jsonb_agg(q.x), '[]') from (
    select jsonb_build_object('id', n.id, 'email', n.email, 'subjects', i.subjects, 'runs', i.runs, 'areas', i.areas) as x
      from app.run_news n cross join lateral (select jsonb_agg(t.subject) as subjects, coalesce(jsonb_agg(t.item order by t.item ->> 'run_date', t.item ->> 'area') filter (where not t.is_area), '[]') as runs,
        coalesce(jsonb_agg(t.item order by t.item ->> 'area') filter (where t.is_area), '[]') as areas from app.run_news_items(n) t) i
     where app.run_news_may(n) and (n.sent_at is null or (n.sent_at at time zone 'America/Toronto')::date < (p_now at time zone 'America/Toronto')::date) and i.subjects is not null
     order by n.sent_at nulls first, n.confirmed_at limit v_room) q);
end $$;
-- The email joins the outbox and the runs are marked in one step, so nobody reads about a run twice.
create function app.run_news_queue(p_id uuid, p_subjects jsonb, p_subject text, p_html text, p_text text, p_unsubscribe text, p_now timestamptz default now()) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare n app.run_news;
begin
  select * into n from app.run_news where id = p_id for update;
  if n.id is null or not app.run_news_open() or not app.run_news_may(n) or coalesce(p_unsubscribe, '') !~ '^https?://' or (n.sent_at at time zone 'America/Toronto')::date >= (p_now at time zone 'America/Toronto')::date
    or exists (select 1 from app.run_news_told t where t.news_id = n.id and p_subjects ? t.subject::text) then return false; end if;
  insert into app.run_news_told (news_id, subject, at) select n.id, s::uuid, p_now from jsonb_array_elements_text(p_subjects) s;
  update app.run_news set sent_at = p_now where id = n.id;
  perform app.email_queue(n.email, 'advertiser_run_news', p_subject, p_html, p_text, 'marketing', p_unsubscribe, 'run-news:' || n.id || ':' || to_char(p_now at time zone 'America/Toronto', 'YYYYMMDD'));
  return true;
end $$;

-- "Stop all emails" stops these too, and a deleted account leaves nothing here
select pg_temp.patch_fn('app.unsubscribe(text)'::regprocedure, $o$on conflict (address) do nothing;$o$, $n$on conflict (address) do nothing;
  update app.run_news set stopped_at = coalesce(stopped_at, now()), asked = null where email = lower(btrim(p_email));$n$);
select pg_temp.patch_fn('app.account_delete(uuid, jsonb)'::regprocedure, $o$delete from app.waitlist where email = ad.email;$o$, $n$delete from app.waitlist where email = ad.email;
  delete from app.run_news where email = ad.email;$n$);
select pg_temp.patch_fn('app.account_delete(uuid, jsonb)'::regprocedure, $o$delete from app.waitlist where email = v_old;$o$, $n$delete from app.waitlist where email = v_old;
    delete from app.run_news where email = v_old;$n$);
select pg_temp.patch_fn('app.advertiser_export(uuid)'::regprocedure, $o$    'promo_codes', (select$o$, $n$    'run_date_emails', (select app.run_news_view(n.id) from app.run_news n where n.email = a.email),
    'promo_codes', (select$n$);
-- somebody who said no to our emails and then asked for run dates is still never written to by our outreach
create function app.email_said_no(p_email text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select c.status = 'withdrawn' from app.contact_consent c where c.email = app.email_norm(p_email, false) and c.channel = 'email' order by c.at desc, c.id desc limit 1), false) $$;
select pg_temp.patch_fn('app.recruit_next(timestamptz)'::regprocedure, $o$and exists (select 1 from app.email_suppression s where s.address = app.email_norm(r.email, false))$o$, $n$and (app.email_said_no(r.email) or exists (select 1 from app.email_suppression s where s.address = app.email_norm(r.email, false)))$n$);
select pg_temp.patch_fn('app.recruit_queue(uuid, integer, text, text, text, text)'::regprocedure, $o$or not app.email_may_send(r.email, 'marketing')$o$, $n$or app.email_said_no(r.email) or not app.email_may_send(r.email, 'marketing')$n$);

revoke all on function app.run_news_open(), app.run_news_ask(jsonb), app.run_news_view(uuid), app.run_news_set(uuid, jsonb), app.run_news_items(app.run_news), app.run_news_may(app.run_news), app.run_news_address_ok(text), app.run_news_due(timestamptz),
  app.run_news_queue(uuid, jsonb, text, text, text, text, timestamptz), app.email_said_no(text) from public, anon, authenticated, service_role;
grant execute on function app.run_news_ask(jsonb), app.run_news_view(uuid), app.run_news_set(uuid, jsonb), app.run_news_due(timestamptz), app.run_news_queue(uuid, jsonb, text, text, text, text, timestamptz) to service_role;
update app.schema_marker set version = 214, applied_at = now();
