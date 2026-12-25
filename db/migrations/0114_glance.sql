-- 0114 Glance (REQ-120, kit 0.66.1): what the phone app shows outside the app: the Home and Lock Screen widget, and the Lock
-- Screen and Dynamic Island card while a delivery route runs. The first part is the kit's sql/glance.sql.tmpl. The second is this
-- business's: whose phone it is, the facts of an advertiser, a distributor and a staff member, and the triggers that make the
-- next minute tick look at their phones. The words are the server's (src/features/mobile/glance-view.ts) and never carry a
-- name, a place, an address or an amount.
create table app.glance_phone (
  token          text primary key check (length(token) between 20 and 4096 and token !~ '\s'),
  who            text not null check (who ~ '^[a-z][a-z_]{1,19}:\S.{0,199}$'),
  platform       text not null check (platform in ('ios', 'android')),
  app            text check (length(app) <= 40),
  start_token    text check (start_token ~ '^[0-9a-f]{20,}$' and length(start_token) <= 600),
  activity       text check (length(activity) between 1 and 80),
  activity_token text check (activity_token ~ '^[0-9a-f]{20,}$' and length(activity_token) <= 600),
  activity_at    timestamptz,
  key            text check (length(key) <= 100),
  said           text check (length(said) <= 4096),
  checked_at     timestamptz,
  opened_at      timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
create index glance_phone_who on app.glance_phone (who);
create index glance_phone_due on app.glance_phone (checked_at nulls first) where platform = 'ios';
create table app.glance_card (
  token    text not null references app.glance_phone (token) on delete cascade,
  key      text not null check (key ~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$'),
  given_at timestamptz not null default now(),
  ended_at timestamptz,
  ended    text check (ended in ('done', 'swiped', 'eight_hours', 'refused')),
  primary key (token, key)
);
create table app.glance_send (
  id      bigint generated always as identity primary key,
  token   text not null references app.glance_phone (token) on delete cascade,
  event   text not null check (event in ('start', 'update', 'end')),
  key     text not null,
  outcome text not null check (outcome in ('sent', 'gone', 'refused', 'retry')),
  error   text check (length(error) <= 300),
  at      timestamptz not null default now()
);
create index glance_send_token on app.glance_send (token);
create index glance_send_at on app.glance_send (at);
alter table app.glance_phone enable row level security;
alter table app.glance_card enable row level security;
alter table app.glance_send enable row level security;
revoke all on app.glance_phone, app.glance_card, app.glance_send from public, anon, authenticated, service_role;

-- the running card of a phone is over: why goes on the card, the phone's slot is free
create function app.glance_over(p_token text, p_why text) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.glance_card c set ended_at = now(), ended = p_why from app.glance_phone g where g.token = p_token and c.token = g.token and c.key = g.key and c.ended_at is null;
  update app.glance_phone set activity = null, activity_token = null, activity_at = null, key = null, said = null where token = p_token;
$$;

-- p: who, token, platform, app, start (or null), draws (false: the phone does not keep the card's drawing code, so none is started)
create function app.glance_phone_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_token text := btrim(coalesce(p ->> 'token', ''));
  v_who   text := p ->> 'who';
  v_draws boolean := coalesce((p ->> 'draws')::boolean, true);
  v_start text := lower(nullif(p ->> 'start', ''));
  v_old   text;
  g       app.glance_phone;
begin
  if coalesce(p ->> 'platform', '') not in ('ios', 'android') or length(v_token) < 20 or v_token ~ '\s' or coalesce(v_who, '') !~ '^[a-z][a-z_]{1,19}:\S' then
    raise exception 'This phone could not be set up. Update the app and try again.' using errcode = '22023';
  end if;
  if v_start !~ '^[0-9a-f]{20,}$' or length(v_start) > 600 then v_start := null; end if;
  select who into v_old from app.glance_phone where token = v_token for update;
  -- another person signed in on the phone: the cards of the one before are not theirs
  if v_old is distinct from v_who then delete from app.glance_phone where token = v_token; end if;
  insert into app.glance_phone as t (token, who, platform, app, start_token) values (v_token, v_who, p ->> 'platform', left(p ->> 'app', 40), case when v_draws then v_start end)
  on conflict (token) do update set platform = excluded.platform, app = excluded.app, opened_at = now(),
    -- the app hands the start token over when Apple gives it, which is not at every open
    start_token = case when v_draws then coalesce(excluded.start_token, t.start_token) end
  returning * into g;
  if g.activity_at < now() - interval '8 hours' then perform app.glance_over(v_token, 'eight_hours'); g.key := null; end if;
  return jsonb_build_object('showing', g.key, 'seen', (select coalesce(jsonb_agg(c.key order by c.given_at), '[]'::jsonb) from app.glance_card c where c.token = v_token));
end $$;

-- p: who, token, and either {key, activity, live} (the card runs; `live` is Apple's token, which can come later) or {over: 'swiped'} (it is not on
-- the phone any more) or {over: 'done'} (the app ended it: nothing is in progress)
create function app.glance_card_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  g      app.glance_phone;
  v_key  text := p ->> 'key';
  v_id   text := left(p ->> 'activity', 80);
  v_live text := lower(nullif(p ->> 'live', ''));
begin
  select * into g from app.glance_phone where token = p ->> 'token' and who = p ->> 'who' for update;
  if g.token is null then return jsonb_build_object('ok', false); end if;
  if p ->> 'over' in ('swiped', 'done') then
    perform app.glance_over(g.token, p ->> 'over');
    return jsonb_build_object('ok', true);
  end if;
  if coalesce(v_key, '') !~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$' or coalesce(v_id, '') = '' or v_live !~ '^[0-9a-f]{20,}$' or length(v_live) > 600 then
    raise exception 'This card could not be kept.' using errcode = '22023';
  end if;
  insert into app.glance_card (token, key) values (g.token, v_key) on conflict do nothing;
  update app.glance_phone set key = v_key, said = case when key = v_key and activity = v_id then said end, activity = v_id,
    activity_token = coalesce(v_live, case when activity = v_id then activity_token end),
    -- a card the server started has no token until the app has seen it: its 8 hours began when it was sent
    activity_at = case when activity = v_id or (activity is null and key = v_key) then coalesce(activity_at, now()) else now() end
  where token = g.token;
  return jsonb_build_object('ok', true);
end $$;

create function app.glance_phone_drop(p_who text, p_token text) returns void
language sql security definer set search_path = app, pg_temp as $$ delete from app.glance_phone where token = p_token and who = coalesce(p_who, who) $$;

create function app.glance_nudge(p_who text) returns void
language sql security definer set search_path = app, pg_temp as $$ update app.glance_phone set checked_at = null where who = p_who and platform = 'ios' and checked_at is not null $$;

create function app.glance_due(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  delete from app.glance_phone where opened_at < now() - interval '90 days';
  delete from app.glance_send where at < now() - interval '14 days';
  perform app.glance_over(token, 'eight_hours') from app.glance_phone where activity_at < now() - interval '8 hours';
  with due as (
    select token from app.glance_phone
     where platform = 'ios' and (start_token is not null or activity_token is not null) and (checked_at is null or checked_at < now() - interval '5 minutes')
     order by checked_at nulls first limit least(greatest(coalesce(p_limit, 100), 1), 500) for update skip locked),
  u as (update app.glance_phone g set checked_at = now() from due where g.token = due.token returning g.*)
  select coalesce(jsonb_agg(jsonb_build_object('token', u.token, 'who', u.who, 'app', u.app, 'start', u.start_token, 'activity', u.activity_token, 'activity_at', u.activity_at,
           'key', u.key, 'hash', u.said, 'seen', (select coalesce(jsonb_agg(c.key), '[]'::jsonb) from app.glance_card c where c.token = u.token)) order by u.token), '[]'::jsonb)
    into v from u;
  return v;
end $$;

-- p: [{token, event, key, hash, outcome, error}] (kit glance runLive)
create function app.glance_result(p jsonb) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; n integer := 0; v_token text; v_event text; v_out text;
begin
  for r in select * from jsonb_array_elements(coalesce(p, '[]'::jsonb)) loop
    v_token := r ->> 'token'; v_event := r ->> 'event'; v_out := r ->> 'outcome';
    continue when not exists (select 1 from app.glance_phone where token = v_token);
    insert into app.glance_send (token, event, key, outcome, error) values (v_token, v_event, left(coalesce(r ->> 'key', ''), 100), v_out, left(r ->> 'error', 300));
    n := n + 1;
    continue when v_out = 'retry'; -- our side or an outage: nothing changed, the next look tries again
    if v_event = 'start' then
      -- a refused start is not repeated either; the phone's start token goes only when Apple no longer knows it
      insert into app.glance_card (token, key, ended_at, ended) values (v_token, r ->> 'key', case when v_out <> 'sent' then now() end, case when v_out <> 'sent' then 'refused' end) on conflict do nothing;
      if v_out = 'sent' then update app.glance_phone set key = r ->> 'key', said = r ->> 'hash', activity = null, activity_token = null, activity_at = now() where token = v_token;
      elsif v_out = 'gone' then update app.glance_phone set start_token = null where token = v_token; end if;
    elsif v_out <> 'sent' then
      perform app.glance_over(v_token, 'swiped'); -- Apple no longer knows the card: it was swiped away or it ended
    elsif v_event = 'end' then
      perform app.glance_over(v_token, 'done');
    else
      insert into app.glance_card (token, key) values (v_token, r ->> 'key') on conflict do nothing;
      update app.glance_phone set key = r ->> 'key', said = r ->> 'hash' where token = v_token;
    end if;
  end loop;
  return n;
end $$;

-- ---------- whose phone it is (the route has checked who is signed in; a distributor shows their private link) ----------
create function app.glance_who(p jsonb) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_id uuid;
begin
  case p ->> 'kind'
    when 'advertiser' then select auth_user_id into v_id from app.advertiser where auth_user_id = (p ->> 'auth')::uuid and not blocked;
    when 'distributor' then v_id := (app.distributor_by_token(p ->> 'link')).id;
    when 'staff' then select id into v_id from app.staff where id = (p ->> 'staff')::uuid and active;
    else null;
  end case;
  if v_id is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  return (p ->> 'kind') || ':' || v_id;
end $$;

-- a distributor's phone keeps which link it was set up with (its hash): when that link closes or runs out, the phone goes
alter table app.glance_phone add column link_hash text;
create function app.glance_links_check(p_id uuid default null) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from app.glance_phone g where g.who like 'distributor:%' and (p_id is null or g.who = 'distributor:' || p_id)
    and not exists (select 1 from app.distributor d where g.who = 'distributor:' || d.id and d.status in ('active', 'paused')
      and (g.link_hash = d.link_hash or exists (select 1 from app.distributor_key k where k.key_hash = g.link_hash and k.distributor_id = d.id and k.expires_at > now()))) $$;

-- the app opened: keep the phone (one with no Firebase token is only read) and answer what it shows. A staff phone has the
-- widget and no card. Ten phones a person: the ones opened longest ago go.
create function app.glance_open(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who text := app.glance_who(p); v jsonb := '{"showing": null, "seen": []}';
begin
  if length(coalesce(p ->> 'token', '')) >= 20 then
    v := app.glance_phone_put(p || jsonb_build_object('who', v_who, 'start', case when p ->> 'kind' <> 'staff' then p ->> 'start' end));
    if p ->> 'kind' = 'distributor' then update app.glance_phone set link_hash = encode(sha256(convert_to(p ->> 'link', 'UTF8')), 'hex') where token = btrim(p ->> 'token'); end if;
    delete from app.glance_phone where token in (select g.token from app.glance_phone g where g.who = v_who order by g.opened_at desc, g.token = p ->> 'token' desc offset 10);
  end if;
  return v || jsonb_build_object('facts', app.glance_facts(v_who));
end $$;
create function app.glance_card_of(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select app.glance_card_put((p - 'who') || jsonb_build_object('who', app.glance_who(p))) $$;
-- nobody is signed in on the phone any more. Its Firebase token is the only proof it can still give, and all this does is forget it
create function app.glance_forget(p_token text) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.glance_phone_drop(null, p_token) $$;

-- ---------- what a person's phone may know: numbers, days and states ----------
create function app.glance_facts(p_who text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_kind text := split_part(p_who, ':', 1); v_id uuid := split_part(p_who, ':', 2)::uuid; v_ad uuid; v_role text; n jsonb;
begin
  if v_kind = 'advertiser' then
    select id into v_ad from app.advertiser where auth_user_id = v_id and not blocked;
    if v_ad is null then return '{"kind": "none"}'; end if;
    return jsonb_build_object('kind', 'advertiser',
      -- the next drops, one row for each booked slot
      'drops', (select coalesce(jsonb_agg(jsonb_build_object('number', b.number, 'day', r.run_date, 'out', r.status = 'out') order by r.status = 'out' desc, r.run_date, b.number), '[]')
                from app.slot_booking b join app.run r on r.id = b.run_id where b.advertiser_id = v_ad and b.status in ('booked', 'artwork_ok', 'printed') and r.status not in ('done', 'skipped')),
      -- a route of the run is being walked now: since the first one of today began
      'walking', (select coalesce(jsonb_agg(distinct jsonb_build_object('run', r.id, 'day', app.today(), 'since', w.since)), '[]')
                from app.slot_booking b join app.run r on r.id = b.run_id and r.status = 'out'
                cross join lateral (select min(x.started_at) as since from app.route x where x.run_id = r.id and x.status in ('started', 'finished', 'approved') and (x.started_at at time zone 'America/Toronto')::date = app.today()
                                    having bool_or(x.status = 'started')) w
                where b.advertiser_id = v_ad and b.status in ('booked', 'artwork_ok', 'printed')),
      'quotes', (select coalesce(jsonb_agg(jsonb_build_object('number', b.number, 'ends', b.quote_expires_at) order by b.quote_expires_at nulls last, b.number), '[]')
                from app.slot_booking b where b.advertiser_id = v_ad and b.status = 'quoted' and b.paid_at is null and (b.quote_expires_at is null or b.quote_expires_at > now())),
      'proofs', (select coalesce(jsonb_agg(b.number order by b.proof_sent_at), '[]') from app.slot_booking b where b.advertiser_id = v_ad and b.proof_status = 'sent' and b.status = 'booked'),
      'artwork', (select coalesce(jsonb_agg(jsonb_build_object('number', b.number, 'due', r.run_date - app.setting_int('artwork_deadline_days', 10)) order by r.run_date nulls last, b.number), '[]')
                from app.slot_booking b left join app.run r on r.id = b.run_id where b.advertiser_id = v_ad and b.status = 'booked' and b.artwork_status = 'missing' and not app.own_prints(b)));
  elsif v_kind = 'distributor' then
    if not exists (select 1 from app.distributor where id = v_id and status in ('active', 'paused')) then return '{"kind": "none"}'; end if;
    return jsonb_build_object('kind', 'distributor', 'today', app.today(),
      'routes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'status', x.status, 'doors', x.doors_planned, 'from', x.due_from, 'to', x.due_to, 'since', x.started_at)
                  order by array_position(array['started', 'sent_back', 'offered', 'accepted'], x.status), x.due_from, x.id), '[]')
                from app.route x where x.distributor_id = v_id and x.status in ('offered', 'accepted', 'started', 'sent_back')));
  elsif v_kind = 'staff' then
    select role into v_role from app.staff where id = v_id and active;
    if v_role is null then return '{"kind": "none"}'; end if;
    n := app.staff_nav_counts(v_id, v_role);
    return jsonb_build_object('kind', 'staff', 'role', v_role,
      'next', (select min(run_date) from app.run where status not in ('done', 'skipped') and run_date >= app.today()), 'out', (select count(*) from app.run where status = 'out'),
      'late', (select count(*) from app.route where status in ('unassigned', 'offered', 'accepted', 'started', 'sent_back') and due_to < app.today()),
      'requests', coalesce((n ->> '/staff/bookings')::integer, 0), 'approvals', coalesce((n ->> '/staff/approvals')::integer, 0), 'todos', coalesce((n ->> '/staff/todos')::integer, 0));
  end if;
  return '{"kind": "none"}';
end $$;

-- ---------- a change here is looked at on the next minute, not in five ----------
create function app.glance_run_nudge(p_run uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.glance_nudge('advertiser:' || q.a) from (select distinct ad.auth_user_id as a from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id
    where b.run_id = p_run and b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and ad.auth_user_id is not null) q $$;
create function app.glance_on_route() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.glance_nudge('distributor:' || q.d) from (select new.distributor_id as d union select old.distributor_id) q where q.d is not null;
  if new.status = 'started' or old.status = 'started' then perform app.glance_run_nudge(new.run_id); end if;
  return null;
end $$;
create trigger route_glance after update of status, distributor_id on app.route for each row when (new.status is distinct from old.status or new.distributor_id is distinct from old.distributor_id) execute function app.glance_on_route();
create function app.glance_on_run() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin perform app.glance_run_nudge(new.id); return null; end $$;
create trigger run_glance after update of status on app.run for each row when (new.status is distinct from old.status) execute function app.glance_on_run();

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
-- a distributor's private link changed or their access ended: their phones show nothing until the app opens with a link that works
select pg_temp.patch_fn('app.distributor_phones_check(uuid)'::regprocedure, $o$declare v_dead text[];
begin$o$, $n$declare v_dead text[];
begin
  perform app.glance_links_check(p_id);$n$);
-- a link that runs out by itself: the minute tick lets its phone go before it is handed out
select pg_temp.patch_fn('app.glance_due(integer)'::regprocedure, $o$  delete from app.glance_send where at$o$, $n$  perform app.glance_links_check();
  delete from app.glance_send where at$n$);
-- an advertiser signed out, on the phone or everywhere: no phone of theirs is sent a card until the app opens signed in
create function app.glance_session_closed() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin delete from app.glance_phone where who = 'advertiser:' || new.auth_id; return null; end $$;
create trigger glance_session_closed after update of revoked_at on app.mobile_session for each row when (old.revoked_at is null and new.revoked_at is not null) execute function app.glance_session_closed();

revoke all on function app.glance_over(text, text), app.glance_phone_put(jsonb), app.glance_card_put(jsonb), app.glance_phone_drop(text, text), app.glance_nudge(text), app.glance_due(integer), app.glance_result(jsonb),
  app.glance_who(jsonb), app.glance_open(jsonb), app.glance_card_of(jsonb), app.glance_forget(text), app.glance_facts(text), app.glance_run_nudge(uuid), app.glance_on_route(), app.glance_on_run(), app.glance_links_check(uuid), app.glance_session_closed() from public, anon, authenticated, service_role;
grant execute on function app.glance_open(jsonb), app.glance_card_of(jsonb), app.glance_forget(text), app.glance_facts(text), app.glance_due(integer), app.glance_result(jsonb) to service_role;

update app.schema_marker set version = 114, applied_at = now();
