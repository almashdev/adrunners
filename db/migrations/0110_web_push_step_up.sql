-- 0110 Alerts in a computer or phone browser (web push), for staff, distributors and advertisers who turn them on.
--   From the reference platform (0300_push_notifications) (subscription storage, outcomes), adapted: a browser is one more device in
--   app.push_device (0033, 0054, 0086), so the queue, the topics, the sender and the clean-up stay the ones the app uses.
--   A staff alert (app.alert) also goes to the staff member's browsers. Alerts that are not urgent wait for the end of the
--   person's quiet hours (app.quiet_end, 0035), in the app and in the browser: the choices page promised it, nothing did it.
-- The money step-up (almash REQ-097) of this release needs no table: the second step's time is already in the staff session.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- a browser's row: the token is the address its push service gave it, with the two keys that encrypt for it
alter table app.push_device add column staff_id uuid references app.staff (id) on delete cascade, add column p256dh text, add column auth_key text;
create index push_device_staff on app.push_device (staff_id);
alter table app.push_device drop constraint push_device_owner, drop constraint push_device_platform_check;
alter table app.push_device add constraint push_device_owner check (num_nonnulls(auth_id, distributor_id, staff_id) > 0),
  add constraint push_device_platform_check check (platform in ('ios', 'android', 'web')),
  -- only the browsers' own push services: the server posts to this address
  add constraint push_device_web check (case when platform = 'web'
    then p256dh is not null and auth_key is not null and p256dh ~ '^[A-Za-z0-9_-]{87}$' and auth_key ~ '^[A-Za-z0-9_-]{22,64}$'
      and token ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)/[^[:space:]]+$'
    else p256dh is null and auth_key is null end);

-- One person's browser: 'state' (is it on), 'on', 'off', 'test'. p_ref: the staff id, the advertiser's sign-in id, or the
-- distributor's private link. A browser may belong to more than one of them; turning it off ends only the one who asked.
create function app.web_push(p_kind text, p_ref text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_staff uuid; v_auth uuid; v_dist uuid; v_link text; v_do text := coalesce(p ->> 'do', 'state'); v_token text := p ->> 'endpoint'; v_n integer := 0; v_on boolean;
begin
  if p_kind = 'staff' then select id into v_staff from app.staff where id = p_ref::uuid and active;
  elsif p_kind = 'advertiser' then select auth_user_id into v_auth from app.advertiser where auth_user_id = p_ref::uuid and not blocked;
  elsif p_kind = 'distributor' then
    select id into v_dist from app.distributor_by_token(p_ref);
    v_link := encode(sha256(convert_to(p_ref, 'UTF8')), 'hex');
  end if;
  if num_nonnulls(v_staff, v_auth, v_dist) = 0 then raise exception 'Sign in again.' using errcode = 'P0001'; end if;
  if v_do = 'on' then
    begin
      insert into app.push_device (token, platform, device, p256dh, auth_key, staff_id, auth_id, distributor_id, link_hash)
      values (v_token, 'web', left(coalesce(nullif(btrim(p ->> 'device'), ''), 'Browser'), 80), p ->> 'p256dh', p ->> 'auth', v_staff, v_auth, v_dist, case when v_dist is not null then v_link end)
      on conflict (token) do update set p256dh = excluded.p256dh, auth_key = excluded.auth_key, device = excluded.device, active = true, fails = 0, updated_at = now(),
        staff_id = coalesce(excluded.staff_id, push_device.staff_id), auth_id = coalesce(excluded.auth_id, push_device.auth_id),
        distributor_id = coalesce(excluded.distributor_id, push_device.distributor_id), link_hash = coalesce(excluded.link_hash, push_device.link_hash);
    exception when check_violation or not_null_violation then raise exception 'This browser could not be set up for alerts.' using errcode = 'P0001';
    end;
    -- at most ten browsers for one person: the oldest go
    delete from app.push_device where platform = 'web' and token in (select d.token from app.push_device d where d.platform = 'web'
      and (d.staff_id = v_staff or d.auth_id = v_auth or d.distributor_id = v_dist) order by d.updated_at desc, d.token offset 10);
  elsif v_do = 'off' then
    delete from app.push_device where token = v_token and platform = 'web' and (staff_id = v_staff or auth_id = v_auth or distributor_id = v_dist)
      and num_nonnulls(staff_id, auth_id, distributor_id) = 1;
    update app.push_device set staff_id = case when v_staff is null then staff_id end, auth_id = case when v_auth is null then auth_id end,
      distributor_id = case when v_dist is null then distributor_id end, link_hash = case when v_dist is null then link_hash end, updated_at = now()
      where token = v_token and platform = 'web' and (staff_id = v_staff or auth_id = v_auth or distributor_id = v_dist);
  elsif v_dist is not null then
    -- the distributor opened a newer link in the same browser: its alerts go on with that link
    update app.push_device set link_hash = v_link where token = v_token and platform = 'web' and distributor_id = v_dist and link_hash is distinct from v_link;
  end if;
  v_on := exists (select 1 from app.push_device where token = v_token and platform = 'web' and active and (staff_id = v_staff or auth_id = v_auth or distributor_id = v_dist));
  if v_do = 'test' and v_on then
    insert into app.push_outbox (token, payload) values (v_token, jsonb_build_object('title', 'AdRunners alerts are on', 'body', 'This is how an alert will reach you here.',
      'url', case p_kind when 'staff' then '/staff/alerts' when 'advertiser' then '/account' else '/my-routes' end, 'tag', 'test', 'code', 'test'));
    v_n := 1;
  end if;
  -- "who" lets a shared browser tell one person from the next without a name
  return jsonb_build_object('on', v_on, 'n', v_n, 'who', left(encode(sha256(convert_to(p_kind || ':' || coalesce(v_staff, v_auth, v_dist)::text, 'UTF8')), 'hex'), 16));
end $$;
revoke all on function app.web_push(text, text, jsonb) from public, anon, authenticated;
grant execute on function app.web_push(text, text, jsonb) to service_role;

-- staff go through the door like every other staff call; Finance may set its own alerts
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$'notify_save', 'terms_accept', $o$, $n$'notify_save', 'web_push', 'terms_accept', $n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:notify' then$o$, $n$    when 'staff_read:web_push' then return app.web_push('staff', p_staff::text, p || '{"do": "state"}');
    when 'staff_do:web_push' then return app.web_push('staff', p_staff::text, p);
    when 'staff_read:notify' then$n$);

-- A staff alert, on the staff member's browsers. The rule (app.alert_rule) already decided who gets it. The words are the
-- rule's own label: no name, number or amount. A digest alert waits in the list only.
create function app.push_on_alert() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.push_outbox (token, urgent, payload, send_after)
    select d.token, new.tier = 'urgent', jsonb_build_object('title', coalesce((select r.label from app.alert_rule r where r.rule = new.code), 'A staff alert'), 'body', 'Open AdRunners to see it.',
      'url', case when new.url like '/staff/%' then new.url else '/staff/alerts' end, 'tag', left(new.code, 64), 'code', new.code),
      case when new.tier = 'urgent' then now() else coalesce(app.quiet_end(app.nwho('staff', s.email)), now()) end
    from app.push_device d join app.staff s on s.id = d.staff_id and s.active where s.id = new.staff_id and d.active;
  return new;
end $$;
revoke all on function app.push_on_alert() from public, anon, authenticated, service_role;
create trigger alert_push after insert on app.alert for each row when (new.tier <> 'digest') execute function app.push_on_alert();

select pg_temp.patch_fn('app.push_on_notice()'::regprocedure, $o$(token, urgent, payload)$o$, $n$(token, urgent, payload, send_after)$n$);
select pg_temp.patch_fn('app.push_on_notice()'::regprocedure, $o$'code', new.code)$o$, $n$'code', new.code), case when new.urgent then now() else coalesce(app.quiet_end(app.nwho('advertiser', a.email)), now()) end$n$);

-- the sender says which ways out it has: without the browser keys (or with an older image) those alerts wait untouched
select pg_temp.patch_fn('app.push_due(jsonb)'::regprocedure, $o$and o.send_after <= now() and d.active$o$,
  $n$and o.send_after <= now() and d.active and case when d.platform = 'web' then coalesce((p ->> 'web')::boolean, false) else coalesce((p ->> 'phone')::boolean, true) end$n$);
select pg_temp.patch_fn('app.push_due(jsonb)'::regprocedure, $o$'platform', d.platform,$o$, $n$'platform', d.platform, 'p256dh', d.p256dh, 'auth', d.auth_key,$n$);

-- the app's own calls stay about phones: signing out of the app leaves the browsers alone, and a test goes to phones
select pg_temp.patch_fn('app.push_device_remove(uuid, text)'::regprocedure, $o$where auth_id = p_auth and$o$, $n$where auth_id = p_auth and platform <> 'web' and$n$);
select pg_temp.patch_fn('app.push_test(uuid)'::regprocedure, $o$where auth_id = p_auth and active$o$, $n$where auth_id = p_auth and active and platform <> 'web'$n$);
select pg_temp.patch_fn('app.distributor_phones_check(uuid)'::regprocedure, $o$any (v_dead) and auth_id is null;$o$, $n$any (v_dead) and auth_id is null and staff_id is null;$n$);

-- Another person on the same phone or browser: what still waits for the one before is theirs, so it goes. Alerts of the other
-- people who use this device (a distributor who is also an advertiser) stay.
create function app.push_owner_changed() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if (old.auth_id is not null and new.auth_id is distinct from old.auth_id) or (old.staff_id is not null and new.staff_id is distinct from old.staff_id) then
    delete from app.push_outbox where token = new.token and status = 'queued' and coalesce(payload ->> 'code', '') not like 'distributor\_%'; end if;
  if old.distributor_id is not null and new.distributor_id is distinct from old.distributor_id then
    delete from app.push_outbox where token = new.token and status = 'queued' and (payload ->> 'code' like 'distributor\_%' or payload ->> 'code' = 'test'); end if;
  return null;
end $$;
revoke all on function app.push_owner_changed() from public, anon, authenticated, service_role;
create trigger push_owner_changed after update of auth_id, staff_id, distributor_id on app.push_device for each row execute function app.push_owner_changed();
-- an alert a day past the moment it was due is no news: it is not sent, and it is cleared by that moment, not by when it was made
select pg_temp.patch_fn('app.push_due(jsonb)'::regprocedure, $o$and o.send_after <= now() and$o$, $n$and o.send_after <= now() and o.send_after > now() - interval '1 day' and$n$);
select pg_temp.patch_fn('app.push_result(jsonb)'::regprocedure, $o$where created_at < now() - interval '14 days'$o$,
  $n$where (status = 'queued' and send_after < now() - interval '1 day') or (status <> 'queued' and coalesce(sent_at, send_after) < now() - interval '14 days')$n$);

update app.schema_marker set version = 110, applied_at = now();
