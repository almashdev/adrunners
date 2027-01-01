-- 0187 small things the reference platform had and we did not (almash REQ-150). See docs/changes/0187_gaps_jan1.md.
--   1. An email about a moment is dropped when the moment is over for that slot, not only when it is old.
--   2. A sign-in from a device the account never used is told to the advertiser.
--   3. Two accounts that are joined keep both ways to sign in, and the advertiser is told.
--   4. An advertiser reports a problem from the request page: we answer with what to do, tell the distributor, and write how it ended.
--   5. Staff see the quote email before it goes.
--   6. A chat belongs to the advertiser who wrote it: only they read it, and the desk sees who they are.
--   7. A scheduled job that failed stays visible until its next good run.
-- Nothing goes to old rows: no email, notice or alert is made here.
-- locks-ok: columns without a rewrite on small tables, one index on the small chat table and one check on notice, read once.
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
  seeded        boolean not null default false,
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
insert into app.advertiser_device (advertiser_id, device, first_at, last_at, seeded)
  select a.id, app.device_words(m.device, m.platform), min(m.created_at), max(m.last_used_at), true from app.mobile_session m join app.advertiser a on a.auth_user_id = m.auth_id where m.revoked_at is null group by 1, 2;
-- Called at every sign-in. Returns what to write about, or null. The first device of an account says nothing: it is the person who made it,
-- or one who was here before we kept devices. Only phones were known from before, so the first browser after that says nothing either.
create function app.account_device_seen(p_auth uuid, p_device text, p_platform text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.advertiser; v text := app.device_words(p_device, p_platform); v_had boolean;
begin
  select * into a from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null for update;
  if a.id is null then return null; end if;
  v_had := exists (select 1 from app.advertiser_device where advertiser_id = a.id and (p_platform is not null or not seeded));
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
  email         text,
  at            timestamptz not null default now()
);
comment on column app.advertiser_sign_in.email is 'The address this sign-in proved. The account is found by it too.';
create index advertiser_sign_in_email on app.advertiser_sign_in (email);
create index advertiser_sign_in_advertiser on app.advertiser_sign_in (advertiser_id);
alter table app.advertiser_sign_in enable row level security;
-- the ways in of an account that is closed: kept away from every join, refused at the door, given back when it opens again
alter table app.advertiser add column closed_sign_ins jsonb;
/* The account an older address belongs to since two accounts were joined. Null when a record has this address itself. */
create function app.advertiser_by_alias(p_email text) returns uuid language sql stable security definer set search_path = app, pg_temp as $$
  select s.advertiser_id from app.advertiser_sign_in s join app.advertiser a on a.id = s.advertiser_id and a.deleted_at is null
   where s.email = lower(btrim(p_email)) and not exists (select 1 from app.advertiser x where x.email = s.email) order by s.at desc limit 1 $$;
/* The addresses that proved they open this account, the main one first. An address that was only typed on a form is not one. */
create function app.advertiser_proven(p_id uuid) returns text[] language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select 1 from app.advertiser_sign_in where advertiser_id = p_id and email is not null)
    then array(select s.email from app.advertiser_sign_in s join app.advertiser a on a.id = s.advertiser_id where s.advertiser_id = p_id and s.email is not null group by s.email, a.email order by s.email is distinct from a.email, min(s.at), s.email)
    else array(select email from app.advertiser where id = p_id and auth_user_id is not null and email is not null) end $$;
create function app.account_proven(p_auth uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select to_jsonb(app.advertiser_proven(a.id)) from app.advertiser a where a.auth_user_id = p_auth and not a.blocked and a.deleted_at is null $$;
revoke all on function app.advertiser_by_alias(text), app.advertiser_proven(uuid), app.account_proven(uuid) from public, anon, authenticated;
grant execute on function app.account_proven(uuid) to service_role;
create function app.advertiser_sign_ins_closed(p_id uuid, p_closed boolean) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p_closed then
    update app.advertiser set closed_sign_ins = (select jsonb_agg(jsonb_build_object('auth_id', s.auth_id, 'email', s.email)) from app.advertiser_sign_in s where s.advertiser_id = p_id)
     where id = p_id and exists (select 1 from app.advertiser_sign_in where advertiser_id = p_id);
    delete from app.advertiser_sign_in where advertiser_id = p_id;
  else
    insert into app.advertiser_sign_in (auth_id, advertiser_id, email) select (x ->> 'auth_id')::uuid, p_id, x ->> 'email' from app.advertiser a, jsonb_array_elements(a.closed_sign_ins) x where a.id = p_id on conflict (auth_id) do nothing;
    update app.advertiser set closed_sign_ins = null where id = p_id;
  end if;
end $$;
revoke all on function app.advertiser_sign_ins_closed(uuid, boolean) from public, anon, authenticated;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$      if not found then raise exception 'That advertiser was not found.' using errcode = 'P0001'; end if;
      return jsonb_build_object('ok', true);
    when 'staff_read:calls' then$o$, $n$      if not found then raise exception 'That advertiser was not found.' using errcode = 'P0001'; end if;
      perform app.advertiser_sign_ins_closed((p ->> 'id')::uuid, (p ->> 'blocked')::boolean);
      return jsonb_build_object('ok', true);
    when 'staff_read:calls' then$n$);
select pg_temp.patch_fn('app.advertiser_link(uuid,text,text)'::regprocedure, $o$  select * into a from app.advertiser where auth_user_id = p_auth;
$o$, $n$  select * into a from app.advertiser where auth_user_id = p_auth;
  -- an account that was joined with another one: both open the one that was kept
  if a.id is null then select x.* into a from app.advertiser x join app.advertiser_sign_in s on s.advertiser_id = x.id where s.auth_id = p_auth and x.auth_user_id is not null; end if;
  if a.id is null and exists (select 1 from app.advertiser where closed_sign_ins @> jsonb_build_array(jsonb_build_object('auth_id', p_auth))) then raise exception 'This account is closed. Write to us and we will help.' using errcode = 'P0001'; end if;
  if a.id is null and app.advertiser_by_alias(v_email) is not null then raise exception 'That address already has an account. Sign in with it.' using errcode = 'P0001'; end if;
$n$);
select pg_temp.patch_fn('app.advertiser_link(uuid,text,text)'::regprocedure, $o$'new', v_new)$o$, $n$'new', v_new, 'auth', a.auth_user_id)$n$);
select pg_temp.patch_fn('app.advertiser_merge(jsonb,uuid)'::regprocedure, $o$  for fk in select$o$, $n$  if a.auth_user_id is not null and b.auth_user_id is not null and not a.blocked and coalesce(p ->> 'confirm', '') not in ('yes', 'true') then
    raise exception 'Both accounts have a sign-in: % (%) and % (%). If this is the same person, turn on "They are the same person" and press again. Both can then open the account you keep.',
      coalesce(a.contact_name, a.business_name, 'No name'), coalesce(a.email, 'no address'), coalesce(b.contact_name, b.business_name, 'No name'), coalesce(b.email, 'no address') using errcode = 'P0001';
  end if;
  delete from app.advertiser_device where advertiser_id = a.id and device in (select device from app.advertiser_device where advertiser_id = b.id);
  for fk in select$n$);
-- the sign-in of an account that was closed on purpose opens nothing
select pg_temp.patch_fn('app.advertiser_merge(jsonb,uuid)'::regprocedure, $o$auth_user_id = coalesce(auth_user_id, a.auth_user_id)$o$, $n$auth_user_id = coalesce(auth_user_id, case when not a.blocked then a.auth_user_id end)$n$);
select pg_temp.patch_fn('app.advertiser_merge(jsonb,uuid)'::regprocedure, $o$  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'advertiser_merge'$o$, $n$  -- each address that proved itself stays with the account: it signs in, and a request sent from it lands here
  if a.auth_user_id is not null and not a.blocked then
    insert into app.advertiser_sign_in (auth_id, advertiser_id, email) values (a.auth_user_id, b.id, a.email) on conflict (auth_id) do update set advertiser_id = excluded.advertiser_id;
    if b.auth_user_id is not null then insert into app.advertiser_sign_in (auth_id, advertiser_id, email) values (b.auth_user_id, b.id, b.email) on conflict (auth_id) do nothing; end if;
  end if;
  if a.auth_user_id is not null and b.auth_user_id is not null and not a.blocked then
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
select pg_temp.patch_fn('app.push_words(text)'::regprocedure, $o$    else 'An update on your slot'$o$, $n$    when 'advertiser_problem_received' then 'We have your report'
    when 'advertiser_problem_settled' then 'We answered your report'
    when 'account_joined' then 'Your two accounts are one now'
    else 'An update on your slot'$n$);
-- a request, a game, a lead and an email from the older address find the account that was kept
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$  if v_email is not null then
    insert into app.advertiser (business_name$o$, $n$  v_adv := app.advertiser_by_alias(v_email);
  if v_adv is not null then
    update app.advertiser set business_name = coalesce(v_business, business_name), contact_name = v_name, phone = case when phone_sure then phone else coalesce(v_phone, phone) end, industry_id = coalesce(v_industry, industry_id), updated_at = now() where id = v_adv;
  elsif v_email is not null then
    insert into app.advertiser (business_name$n$);
select pg_temp.patch_fn('app.game_claim(jsonb)'::regprocedure, $o$  insert into app.advertiser (contact_name, email, phone) values (v_name, v_email, v_phone)
  on conflict (email) where email is not null do update set phone = coalesce(app.advertiser.phone, excluded.phone), contact_name = coalesce(app.advertiser.contact_name, excluded.contact_name), updated_at = now()
  returning id into v_adv;$o$, $n$  v_adv := app.advertiser_by_alias(v_email);
  if v_adv is null then
    insert into app.advertiser (contact_name, email, phone) values (v_name, v_email, v_phone)
    on conflict (email) where email is not null do update set phone = coalesce(app.advertiser.phone, excluded.phone), contact_name = coalesce(app.advertiser.contact_name, excluded.contact_name), updated_at = now()
    returning id into v_adv;
  end if;$n$);
select pg_temp.patch_fn('app.lead_request(jsonb,uuid)'::regprocedure, $o$where x.email = l.email), (select$o$, $n$where x.email = l.email), app.advertiser_by_alias(l.email), (select$n$);
select pg_temp.patch_fn('app.internal_customer(jsonb)'::regprocedure, $o$c.email = app.email_norm(p ->> 'email', false))$o$, $n$(c.email = app.email_norm(p ->> 'email', false) or c.id = app.advertiser_by_alias(app.email_norm(p ->> 'email', false))::text))$n$);
select pg_temp.patch_fn('app._mail_people(text)'::regprocedure, $o$where lower(a.email) = p_address and$o$, $n$where (lower(a.email) = p_address or a.id = app.advertiser_by_alias(p_address)) and$n$);
-- a deleted account leaves no way in and no address behind
select pg_temp.patch_fn('app.account_delete(uuid,jsonb)'::regprocedure, $o$declare ad app.advertiser; v_open text;$o$, $n$declare ad app.advertiser; v_open text; v_also jsonb; v_old text;$n$);
select pg_temp.patch_fn('app.account_delete(uuid,jsonb)'::regprocedure, $o$where advertiser_id = ad.id and code = 'advertiser_landing_enquiry';$o$, $n$where advertiser_id = ad.id and code in ('advertiser_landing_enquiry', 'account_joined');
  select jsonb_agg(auth_id) into v_also from app.advertiser_sign_in where advertiser_id = ad.id and auth_id <> p_auth;
  -- the older address of a joined account is forgotten like the main one
  for v_old in select email from app.advertiser_sign_in where advertiser_id = ad.id and email is distinct from ad.email and email is not null loop
    insert into app.contact_consent (email, brand_id, channel, status, basis) values (v_old, 'adrunners', 'email', 'withdrawn', 'express');
    perform app.inbox_forget(v_old, 'customer:' || ad.id);
    perform app.lead_erase(v_old, null);
    perform app.sign_doc_email_gone(v_old);
    delete from app.waitlist where email = v_old;
    delete from app.greeting_send where email = v_old;
  end loop;
  -- their chats stay for the record of the team, with no name and no address, and no device opens them again
  update app.chat_conversation set advertiser_id = null, name = null, email = null, phone = null, token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
    status = 'closed', closed_at = coalesce(closed_at, now()), closed_reason = coalesce(closed_reason, 'account_deleted') where advertiser_id = ad.id;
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
-- The email waits in app.notice, written together with the report, so a server that stops in between loses nothing. The minute tick sends it.
alter table app.notice drop constraint notice_audience_check, add constraint notice_audience_check check (audience in ('advertiser', 'staff', 'distributor')),
  drop constraint notice_check, add constraint notice_check check (audience <> 'advertiser' or advertiser_id is not null);
create function app.problem_tell_distributors(p_run uuid, p_kind text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v_key text;
begin
  if p_kind not in ('missed_doors', 'damaged', 'safety') then return; end if;
  for r in select distinct on (distributor_id) id, distributor_id from app.route where run_id = p_run and distributor_id is not null and status in ('started', 'finished', 'sent_back', 'approved') and due_to >= (now() at time zone 'America/Toronto')::date - 30 order by distributor_id, due_to desc, id loop
    v_key := 'route-problem:' || r.id || ':' || (now() at time zone 'America/Toronto')::date;
    continue when exists (select 1 from app.notice where dedupe = v_key);
    insert into app.notice (audience, code, vars, dedupe) select 'distributor', 'distributor_route_problem', jsonb_build_object('mail', m), v_key
      from jsonb_array_elements(app.route_tell(r.id, r.distributor_id, 'distributor_route_problem', app.problem_words(p_kind), v_key)) m on conflict (dedupe) do nothing;
  end loop;
end $$;
-- the private link of the distributor leaves with the email
select pg_temp.patch_fn('app.notices_sent(jsonb)'::regprocedure, $o$set state = 'done', sent_at = now() where id = n.id;$o$, $n$set state = 'done', sent_at = now(), vars = case when audience = 'distributor' then '{}'::jsonb else vars end where id = n.id;$n$);
revoke all on function app.problem_tell_distributors(uuid, text) from public, anon, authenticated;
select pg_temp.patch_fn('app.route_tell(uuid,uuid,text,text,text)'::regprocedure, $o$when 'distributor_route_back' then$o$, $n$when 'distributor_route_problem' then 'A problem on your run' when 'distributor_route_back' then$n$);
create function app.incident_report(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_id uuid; v_kind text := p ->> 'kind';
begin
  select * into b from app.slot_booking where public_token = p_token and length(p_token) = 64 for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if b.status not in ('booked', 'artwork_ok', 'printed', 'delivered') then raise exception 'You can report a problem once your slot is booked. Until then, write to us.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.incident where booking_id = b.id and by_advertiser and status = 'open' and kind = v_kind and body = left(btrim(p ->> 'body'), 4000)) then return jsonb_build_object('ok', true, 'again', true); end if;
  if (select count(*) from app.incident where booking_id = b.id and by_advertiser and created_at > now() - interval '1 day') >= 3 then raise exception 'We have your reports of today. A person on our team answers those first.' using errcode = 'P0001'; end if;
  v_id := (app.incident_add(jsonb_build_object('kind', v_kind, 'body', p ->> 'body', 'number', b.number), null) ->> 'id')::uuid;
  update app.incident set by_advertiser = true where id = v_id;
  perform app.todo_open('advertiser_problem', v_id, app.problem_words(v_kind) || ': ' || b.number, 'ops', '/staff/incidents#i-' || v_id, (now() at time zone 'America/Toronto')::date, 1);
  perform app.notify('advertiser_problem_received', b.id, jsonb_build_object('what', app.problem_words(v_kind), 'kind', v_kind), false, 'advertiser', 'problem:' || v_id);
  perform app.notify('staff_problem_reported', b.id, jsonb_build_object('what', app.problem_words(v_kind)), false, 'staff', 'staffproblem:' || v_id);
  insert into app.activity (kind, summary, url) values ('slot_booking', 'The advertiser reported a problem on ' || b.number, '/staff/bookings/' || b.id);
  perform app.live_bump(array['bookings', 'activity']);
  perform app.problem_tell_distributors(b.run_id, v_kind);
  return jsonb_build_object('ok', true, 'id', v_id);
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

-- 6. A chat belongs to the advertiser who wrote it. Who that is comes from the session on our server, never from the browser.
alter table app.chat_conversation add column advertiser_id uuid references app.advertiser(id) on delete set null;
create index chat_conversation_advertiser on app.chat_conversation (advertiser_id) where advertiser_id is not null;
/* Asked before every step of a chat: may the person on this device go on with it. A signed-in advertiser opens their own, a visitor one that no account
   wrote in. An advertiser who signs in goes on with the chat they began before, when it names nobody or has an address of theirs: it is theirs from then on. */
create function app.chat_mine(p_token text, p_auth uuid) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.chat_conversation; a app.advertiser;
begin
  select * into c from app.chat_conversation where token = p_token;
  if c.id is null then return false; end if;
  select * into a from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null;
  if c.advertiser_id is not null or a.id is null then return c.advertiser_id is not distinct from a.id; end if;
  if (c.name is not null or c.email is not null or c.phone is not null) and not coalesce(lower(c.email) = any (app.advertiser_proven(a.id)), false) then return false; end if;
  update app.chat_conversation set advertiser_id = a.id, name = coalesce(left(a.contact_name, 120), name), email = coalesce(email, a.email) where id = c.id and advertiser_id is null;
  perform app.live_bump(array['messages']);
  return true;
end $$;
revoke all on function app.chat_mine(text, uuid) from public, anon, authenticated;
grant execute on function app.chat_mine(text, uuid) to service_role;

-- 7. A failed job left the list after two hours, before a daily job ran again. It stays until its next good run, and a job that is no longer in the plan is forgotten.
select pg_temp.patch_fn('app.heal_signals(timestamptz)'::regprocedure, $o$where not t.ok and t.at > p_now - interval '2 hours' and t.job <> 'heal'$o$, $n$where not t.ok and t.job <> 'heal'$n$);
select pg_temp.patch_fn('app.heal_tick_report(jsonb,timestamptz)'::regprocedure, $o$    continue when coalesce(r ->> 'name', '')$o$, $n$    if jsonb_typeof(r -> 'plan') = 'array' and r -> 'plan' <> '[]' then delete from app.heal_tick_run t where not t.ok and not (r -> 'plan' ? t.job); end if;
    continue when coalesce(r ->> 'name', '')$n$);
-- failures from before the longest pace (a week) belong to jobs that are gone: no alarm about them on the first run
delete from app.heal_tick_run where not ok and at < now() - interval '8 days';

update app.schema_marker set version = 187, applied_at = now();
