-- 0186 small things the reference platform had and we did not (almash REQ-150). See docs/changes/0186_gaps_jan1.md.
--   1. An email about a moment is dropped when the moment is over for that slot, not only when it is old.
--   2. A sign-in from a device the account never used is told to the advertiser.
--   3. Two accounts that are joined keep both ways to sign in, and the advertiser is told.
--   4. An advertiser reports a problem from the request page: we answer with what to do, tell the distributor, and write how it ended.
--   5. Staff see the quote email before it goes.
--   6. The chat of a signed-in advertiser shows who they are.
-- Nothing goes to old rows: no email, notice or alert is made here.
-- locks-ok: two columns without a rewrite on one small table.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzz_gaps_jan1.sql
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

-- 1. The age of an email counts from the moment it is about (the notice), and a reminder for something that is done since is not sent.
select pg_temp.patch_fn('app.outbox_expire(timestamptz)'::regprocedure, $o$declare n integer;$o$, $n$declare n integer; m integer;$n$);
select pg_temp.patch_fn('app.outbox_expire(timestamptz)'::regprocedure, $o$  return n;$o$, $n$  update app.notification_outbox o set status = 'suppressed', last_error = case when y.old then 'Not sent: it waited too long and was out of date.' else 'Not sent: it was settled before the email could go.' end
    from (select q.id, coalesce(n.created_at < p_now - make_interval(hours => l.hours), false) as old,
        case q.code
          when 'advertiser_quote_reminder' then b.status <> 'quoted' or b.quote_expires_at < p_now
          when 'advertiser_quote_unfinished' then b.status <> 'quoted' or b.quote_expires_at < p_now
          when 'advertiser_artwork_reminder' then b.artwork_status <> 'missing' or b.status <> 'booked'
          when 'advertiser_run_soon' then b.status in ('cancelled', 'delivered') or r.run_date <= (p_now at time zone 'America/Toronto')::date
          when 'advertiser_run_started' then b.status in ('cancelled', 'delivered')
          when 'advertiser_balance_overdue' then app.booking_due_cents(b.id) = 0
          when 'advertiser_change_proposed' then not exists (select 1 from app.change_offer f where f.booking_id = b.id and f.status = 'waiting' and f.expires_at > p_now)
          else false end as done
      from app.notification_outbox q join app.notice n on n.id = case when q.dedupe_key ~ '^notice:[0-9a-f-]{36}$' then substr(q.dedupe_key, 8)::uuid end
        left join app.slot_booking b on b.id = n.booking_id left join app.run r on r.id = b.run_id left join app.email_life l on l.code = q.code
      where q.status = 'queued' and coalesce(q.claimed_at < p_now - interval '5 minutes', true)) y
    where o.id = y.id and (y.old or y.done);
  get diagnostics m = row_count;
  return n + m;$n$);

-- 2. The devices of an account, as words: no address and no full browser line.
create table app.advertiser_device (
  advertiser_id uuid not null references app.advertiser(id) on delete cascade,
  device        text not null check (length(device) between 1 and 80),
  first_at      timestamptz not null default now(),
  last_at       timestamptz not null default now(),
  primary key (advertiser_id, device)
);
alter table app.advertiser_device enable row level security;
create function app.device_words(p_ua text, p_platform text default null) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when p_platform is not null then 'the AdRunners app on ' || case p_platform when 'ios' then 'iPhone' else 'Android' end
        || coalesce(' (' || nullif(nullif(btrim(left(regexp_replace(coalesce(p_ua, ''), '[^A-Za-z0-9 -]', ' ', 'g'), 30)), ''), 'Phone') || ')', '')
      when u is null or u = '' then 'a device we do not know' else browser || ' on ' || os end
  from (select u, case when u ~ 'iphone' then 'iPhone' when u ~ 'ipad' then 'iPad' when u ~ 'android' then 'Android' when u ~ 'windows' then 'Windows' when u ~ 'cros' then 'a Chromebook' when u ~ 'macintosh|mac os' then 'a Mac' when u ~ 'linux' then 'Linux' else 'another device' end as os,
    case when u ~ 'edg(e|a|ios)?/' then 'Edge' when u ~ 'opr/|opera' then 'Opera' when u ~ 'samsungbrowser' then 'Samsung Internet' when u ~ 'firefox|fxios' then 'Firefox' when u ~ 'chrome|crios' then 'Chrome' when u ~ 'safari' then 'Safari' else 'A browser' end as browser
    from (select lower(btrim(p_ua)) as u) a) b $$;
revoke all on function app.device_words(text, text) from public, anon, authenticated;
-- phones that are signed in today are known already
insert into app.advertiser_device (advertiser_id, device, first_at, last_at)
  select a.id, app.device_words(m.device, m.platform), min(m.created_at), max(m.last_used_at) from app.mobile_session m join app.advertiser a on a.auth_user_id = m.auth_id where m.revoked_at is null group by 1, 2;
-- Called at every sign-in. Returns what to write about, or null. The first device of an account says nothing: it is the person who made it,
-- or one who was here before we kept devices.
create function app.account_device_seen(p_auth uuid, p_device text, p_platform text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.advertiser; v text := app.device_words(p_device, p_platform); v_had boolean;
begin
  select * into a from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null for update;
  if a.id is null then return null; end if;
  v_had := exists (select 1 from app.advertiser_device where advertiser_id = a.id);
  update app.advertiser_device set last_at = now() where advertiser_id = a.id and device = v;
  if found then return null; end if;
  insert into app.advertiser_device (advertiser_id, device) values (a.id, v);
  return case when v_had and a.email is not null then jsonb_build_object('id', a.id, 'email', a.email, 'device', v, 'at', now()) end;
end $$;
revoke all on function app.account_device_seen(uuid, text, text) from public, anon, authenticated;
grant execute on function app.account_device_seen(uuid, text, text) to service_role;

-- 3. More than one way to sign in to the same account, after two accounts were joined.
create table app.advertiser_sign_in (
  auth_id       uuid primary key,
  advertiser_id uuid not null references app.advertiser(id) on delete cascade,
  at            timestamptz not null default now()
);
create index advertiser_sign_in_advertiser on app.advertiser_sign_in (advertiser_id);
alter table app.advertiser_sign_in enable row level security;
select pg_temp.patch_fn('app.advertiser_link(uuid,text,text)'::regprocedure, $o$  select * into a from app.advertiser where auth_user_id = p_auth;
$o$, $n$  select * into a from app.advertiser where auth_user_id = p_auth;
  -- an account that was joined with another one: both open the one that was kept
  if a.id is null then select x.* into a from app.advertiser x join app.advertiser_sign_in s on s.advertiser_id = x.id where s.auth_id = p_auth and x.auth_user_id is not null; end if;
$n$);
select pg_temp.patch_fn('app.advertiser_link(uuid,text,text)'::regprocedure, $o$'new', v_new)$o$, $n$'new', v_new, 'auth', a.auth_user_id)$n$);
select pg_temp.patch_fn('app.advertiser_merge(jsonb,uuid)'::regprocedure, $o$  for fk in select$o$, $n$  delete from app.advertiser_device where advertiser_id = a.id and device in (select device from app.advertiser_device where advertiser_id = b.id);
  for fk in select$n$);
select pg_temp.patch_fn('app.advertiser_merge(jsonb,uuid)'::regprocedure, $o$  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'advertiser_merge'$o$, $n$  if a.auth_user_id is not null and b.auth_user_id is not null and not a.blocked then
    insert into app.advertiser_sign_in (auth_id, advertiser_id) values (a.auth_user_id, b.id) on conflict (auth_id) do update set advertiser_id = excluded.advertiser_id;
    update app.mobile_session set revoked_at = now() where auth_id = a.auth_user_id and revoked_at is null;
  end if;
  -- only an address that signs in hears of it: an address that was only typed on a form is not proven
  if (a.auth_user_id is not null and not a.blocked and a.email is not null) or (b.auth_user_id is not null and b.email is not null) then
    insert into app.notice (audience, advertiser_id, code, vars, dedupe) values ('advertiser', b.id, 'account_joined', jsonb_strip_nulls(jsonb_build_object(
      'send_to', case when b.auth_user_id is not null and b.email is not null then b.email else a.email end,
      'also_to', case when b.auth_user_id is not null and b.email is not null and a.auth_user_id is not null and not a.blocked then a.email end,
      'both', case when a.auth_user_id is not null and b.auth_user_id is not null and not a.blocked then 'yes' end)), 'joined:' || a.id);
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'advertiser_merge'$n$);
select pg_temp.patch_fn('app.notices_due(integer)'::regprocedure, $o$when n.code = 'advertiser_landing_enquiry' then$o$, $n$when n.code in ('advertiser_landing_enquiry', 'account_joined') then$n$);
select pg_temp.patch_fn('app.push_on_notice()'::regprocedure, $o$'title', 'An update on your slot'$o$, $n$'title', case when new.code like 'account\_%' then 'An update on your account' else 'An update on your slot' end$n$);
-- a deleted account leaves no way in and no address behind
select pg_temp.patch_fn('app.account_delete(uuid,jsonb)'::regprocedure, $o$declare ad app.advertiser; v_open text;$o$, $n$declare ad app.advertiser; v_open text; v_also jsonb;$n$);
select pg_temp.patch_fn('app.account_delete(uuid,jsonb)'::regprocedure, $o$where advertiser_id = ad.id and code = 'advertiser_landing_enquiry';$o$, $n$where advertiser_id = ad.id and code in ('advertiser_landing_enquiry', 'account_joined');
  select jsonb_agg(auth_id) into v_also from app.advertiser_sign_in where advertiser_id = ad.id;
  delete from app.advertiser_sign_in where advertiser_id = ad.id;
  delete from app.advertiser_device where advertiser_id = ad.id;
  update app.incident set body = 'The account was deleted.', answer = null where by_advertiser and booking_id in (select id from app.slot_booking where advertiser_id = ad.id);$n$);
select pg_temp.patch_fn('app.account_delete(uuid,jsonb)'::regprocedure, $o$'name', ad.contact_name);$o$, $n$'name', ad.contact_name, 'also', coalesce(v_also, '[]'::jsonb));$n$);

-- 4. A problem reported by the advertiser. Staff record theirs as before.
alter table app.incident add column by_advertiser boolean not null default false, add column answer text check (length(answer) <= 1000);
comment on column app.incident.answer is 'What the advertiser reads about how it ended. The note of the team (resolution) stays inside.';
create function app.problem_words(p_kind text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case p_kind when 'missed_doors' then 'Doors we missed' when 'damaged' then 'Something was damaged' when 'safety' then 'A safety concern' when 'complaint' then 'A complaint' else 'Something else' end $$;
revoke all on function app.problem_words(text) from public, anon, authenticated;
-- The distributors who worked on the run in the last 30 days, once a day for a route. They read the kind of problem, never the words or the name of the advertiser.
create function app.problem_tell_distributors(p_run uuid, p_kind text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v jsonb := '[]'; v_key text;
begin
  if p_kind not in ('missed_doors', 'damaged', 'safety') then return v; end if;
  for r in select distinct on (distributor_id) id, distributor_id from app.route where run_id = p_run and distributor_id is not null and status in ('started', 'finished', 'sent_back', 'approved') and due_to >= (now() at time zone 'America/Toronto')::date - 30 order by distributor_id, due_to desc, id loop
    v_key := 'route-problem:' || r.id || ':' || (now() at time zone 'America/Toronto')::date;
    continue when exists (select 1 from app.notification_outbox where dedupe_key = v_key);
    v := v || app.route_tell(r.id, r.distributor_id, 'distributor_route_problem', app.problem_words(p_kind), v_key);
  end loop;
  return v;
end $$;
revoke all on function app.problem_tell_distributors(uuid, text) from public, anon, authenticated;
select pg_temp.patch_fn('app.route_tell(uuid,uuid,text,text,text)'::regprocedure, $o$when 'distributor_route_back' then$o$, $n$when 'distributor_route_problem' then 'A problem on your run' when 'distributor_route_back' then$n$);
create function app.incident_report(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_id uuid; v_kind text := p ->> 'kind';
begin
  select * into b from app.slot_booking where public_token = p_token and length(p_token) = 64 for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if b.status not in ('booked', 'artwork_ok', 'printed', 'delivered') then raise exception 'You can report a problem once your slot is booked. Until then, write to us.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.incident where booking_id = b.id and by_advertiser and status = 'open' and kind = v_kind and body = left(btrim(p ->> 'body'), 4000)) then return jsonb_build_object('ok', true, 'again', true, 'mail', '[]'::jsonb); end if;
  if (select count(*) from app.incident where booking_id = b.id and by_advertiser and created_at > now() - interval '1 day') >= 3 then raise exception 'We have your reports of today. A person on our team answers those first.' using errcode = 'P0001'; end if;
  v_id := (app.incident_add(jsonb_build_object('kind', v_kind, 'body', p ->> 'body', 'number', b.number), null) ->> 'id')::uuid;
  update app.incident set by_advertiser = true where id = v_id;
  perform app.todo_open('advertiser_problem', v_id, app.problem_words(v_kind) || ': ' || b.number, 'ops', '/staff/incidents#i-' || v_id, (now() at time zone 'America/Toronto')::date, 1);
  perform app.notify('advertiser_problem_received', b.id, jsonb_build_object('what', app.problem_words(v_kind), 'kind', v_kind), false, 'advertiser', 'problem:' || v_id);
  perform app.notify('staff_problem_reported', b.id, jsonb_build_object('what', app.problem_words(v_kind)), false, 'staff', 'staffproblem:' || v_id);
  insert into app.activity (kind, summary, url) values ('slot_booking', 'The advertiser reported a problem on ' || b.number, '/staff/bookings/' || b.id);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'id', v_id, 'mail', app.problem_tell_distributors(b.run_id, v_kind));
end $$;
revoke all on function app.incident_report(text, jsonb) from public, anon, authenticated;
grant execute on function app.incident_report(text, jsonb) to service_role;
-- the alert opens the incident itself
select pg_temp.patch_fn('app.incident_add(jsonb,uuid)'::regprocedure, $o$left(btrim(p ->> 'body'), 140), '/staff/incidents')$o$, $n$left(btrim(p ->> 'body'), 140), '/staff/incidents#i-' || v)$n$);
select pg_temp.patch_fn('app.incident_resolve(jsonb,uuid)'::regprocedure, $o$begin
$o$, $n$declare i app.incident; v_answer text := nullif(btrim(left(p ->> 'answer', 1000)), '');
begin
  select * into i from app.incident where id = (p ->> 'id')::uuid and status = 'open' for update;
  if i.by_advertiser and coalesce(length(v_answer), 0) < 3 then raise exception 'The advertiser reported this one. Write what they should read about how it ended.' using errcode = 'P0001'; end if;
$n$);
select pg_temp.patch_fn('app.incident_resolve(jsonb,uuid)'::regprocedure, $o$  perform app.live_bump(array['runs']);$o$, $n$  if i.by_advertiser then
    update app.incident set answer = v_answer where id = i.id;
    perform app.todo_close('advertiser_problem', i.id);
    perform app.notify('advertiser_problem_settled', i.booking_id, jsonb_build_object('what', app.problem_words(i.kind), 'answer', v_answer), false, 'advertiser', 'problem-done:' || i.id);
  end if;
  perform app.live_bump(array['runs', 'bookings']);$n$);
select pg_temp.patch_fn('app.incidents_list()'::regprocedure, $o$'reporter', s.name)$o$, $n$'reporter', case when i.by_advertiser then 'The advertiser' else s.name end, 'by_advertiser', i.by_advertiser, 'answer', i.answer)$n$);
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$'service', b.service, 'id', b.id,$o$, $n$'service', b.service, 'id', b.id, 'can_report', b.status in ('booked', 'artwork_ok', 'printed', 'delivered'),
    'problems', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'what', app.problem_words(i.kind), 'body', i.body, 'status', i.status, 'answer', i.answer, 'created_at', i.created_at) order by i.created_at desc), '[]'::jsonb) from app.incident i where i.booking_id = b.id and i.by_advertiser),$n$);
select pg_temp.patch_fn('app.advertiser_export(uuid)'::regprocedure, $o$    'promo_codes', (select$o$, $n$    'problems_reported', (select coalesce(jsonb_agg(jsonb_build_object('number', b.number, 'kind', i.kind, 'body', i.body, 'answer', i.answer, 'created_at', i.created_at) order by i.created_at), '[]'::jsonb) from app.incident i join app.slot_booking b on b.id = i.booking_id where i.by_advertiser and b.advertiser_id = a.id),
    'promo_codes', (select$n$);
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$'advertiser_change_proposed') then 'booking'$o$, $n$'advertiser_change_proposed', 'advertiser_problem_received', 'advertiser_problem_settled') then 'booking'$n$);

-- 5. The quote as it would go out. The quote is really made and then taken back, so the preview can never differ from the email. The link stays out.
create function app.quote_preview(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; v_text text;
begin
  begin
    perform app.quote_send(p || '{"tell": "true"}');
    -- first in line, however many wait: this too is taken back
    update app.notice set created_at = now() - interval '100 years' where booking_id = (p ->> 'id')::uuid and audience = 'advertiser' and state = 'queued' and created_at = now();
    select x into v from jsonb_array_elements(app.notices_due(20)) x
      where x -> 'vars' ->> 'booking_id' = p ->> 'id' and x ->> 'audience' = 'advertiser' and (x ->> 'created_at')::timestamptz < now() - interval '50 years' limit 1;
    raise exception 'taken back' using errcode = 'AR001', detail = coalesce(v, '{}'::jsonb)::text;
  exception when sqlstate 'AR001' then
    get stacked diagnostics v_text = pg_exception_detail;
  end;
  v := v_text::jsonb;
  if v ->> 'code' is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'code', v ->> 'code', 'to', v ->> 'to', 'vars', (v -> 'vars') - 'token');
end $$;
revoke all on function app.quote_preview(jsonb) from public, anon, authenticated;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_do:booking_quote' then$o$, $n$    when 'staff_read:quote_preview' then
      if v_role = 'finance' and not v_owner then raise exception 'Finance staff can read here. Ask Sales or Operations to make this change.' using errcode = '42501'; end if;
      return app.quote_preview(p);
    when 'staff_do:booking_quote' then$n$);

-- 6. A chat that is open already takes the name of the advertiser who signs in later. The server sends it, never the browser.
select pg_temp.patch_fn('app.chat_open(jsonb)'::regprocedure, $o$  return jsonb_build_object('ok', true, 'token', c.token,$o$, $n$  if c.name is null and nullif(btrim(p ->> 'name'), '') is not null or c.email is null and nullif(btrim(p ->> 'email'), '') is not null then
    update app.chat_conversation set name = coalesce(name, left(nullif(btrim(p ->> 'name'), ''), 120)), email = coalesce(email, left(lower(nullif(btrim(p ->> 'email'), '')), 254)) where id = c.id;
    perform app.live_bump(array['messages']);
  end if;
  return jsonb_build_object('ok', true, 'token', c.token,$n$);

update app.schema_marker set version = 186, applied_at = now();
