-- 0054 Phone alerts for the native app (REQ-068; reference build 0300 push, 0390 native apps, adapted: Firebase only,
-- advertisers only, one topic). Every in-app notice for an advertiser (0026) is also a phone alert on each phone that
-- turned alerts on (app.push_device, 0033), unless the advertiser turned the phone channel off for that topic (app.notify_allows, 0035). The words are the notice title only: no name, number or amount.
-- The minute tick sends what is due through Firebase (src/server/push.ts) and records the outcome; a removed app forgets
-- its phone. Without the Firebase key in production the queue waits (docs/apps/publish.md).
alter table app.push_device add column fails integer not null default 0, add column last_sent_at timestamptz;

create table app.push_outbox (
  id         bigint generated always as identity primary key,
  token      text not null references app.push_device (token) on delete cascade,
  urgent     boolean not null default false,
  payload    jsonb not null,
  status     text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts   integer not null default 0,
  send_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  error      text
);
create index push_outbox_due on app.push_outbox (send_after) where status = 'queued';
create index push_outbox_token on app.push_outbox (token);
alter table app.push_outbox enable row level security;
revoke all on app.push_outbox from public, anon, authenticated;

-- one alert per active phone of the advertiser the notice is for
create function app.push_on_notice() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.push_outbox (token, urgent, payload)
    select d.token, new.urgent, jsonb_build_object('title', 'An update on your slot', 'body', 'Open AdRunners to see it.', 'url', '/account', 'tag', left(new.code, 64), 'code', new.code)
    from app.push_device d join app.advertiser a on a.auth_user_id = d.auth_id and not a.blocked
    where a.id = new.advertiser_id and d.active and app.notify_allows('advertiser', new.code, a.email, 'push');
  return new;
end $$;
create trigger notice_push after insert on app.notice for each row when (new.audience = 'advertiser') execute function app.push_on_notice();

-- a test alert for the signed-in person's phones (the Settings screen button)
create function app.push_test(p_auth uuid) returns integer language sql security definer set search_path = app, pg_temp as $$
  with x as (insert into app.push_outbox (token, payload)
    select token, jsonb_build_object('title', 'AdRunners alerts are on', 'body', 'This is how a quote, a proof or a delivery will reach you.', 'url', '/account', 'tag', 'test', 'code', 'test')
    from app.push_device where auth_id = p_auth and active returning 1)
  select count(*)::integer from x $$;

-- the sender's side (the minute tick)
create function app.push_due(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  with due as (select o.id from app.push_outbox o join app.push_device d on d.token = o.token where o.status = 'queued' and o.send_after <= now() and d.active
                 order by o.id limit least(greatest(coalesce((p ->> 'limit')::integer, 50), 1), 200) for update of o skip locked),
       u as (update app.push_outbox o set attempts = o.attempts + 1, send_after = now() + interval '5 minutes' from due where o.id = due.id returning o.id, o.token, o.urgent, o.payload)
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'token', u.token, 'platform', d.platform, 'urgent', u.urgent, 'payload', u.payload) order by u.id), '[]'::jsonb)
                                      from u join app.push_device d on d.token = u.token)) $$;

create function app.push_result(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; o app.push_outbox; n integer := 0;
begin
  for r in select * from jsonb_array_elements(coalesce(p -> 'results', '[]'::jsonb)) loop
    select * into o from app.push_outbox where id = (r ->> 'id')::bigint and status = 'queued';
    continue when o.id is null;
    if r ->> 'outcome' = 'sent' then
      update app.push_outbox set status = 'sent', sent_at = now(), error = null where id = o.id;
      update app.push_device set last_sent_at = now(), fails = 0 where token = o.token;
    elsif r ->> 'outcome' = 'gone' then
      delete from app.push_device where token = o.token;    -- the app was removed: its queue goes with it
    elsif r ->> 'outcome' = 'refused' then
      update app.push_outbox set status = 'failed', error = left(r ->> 'error', 300) where id = o.id;
      update app.push_device set fails = fails + 1 where token = o.token;
      delete from app.push_device where token = o.token and fails >= 3;
    else
      update app.push_outbox set status = case when o.attempts >= 5 then 'failed' else 'queued' end, error = left(r ->> 'error', 300) where id = o.id;
    end if;
    n := n + 1;
  end loop;
  delete from app.push_outbox where created_at < now() - interval '14 days';
  return jsonb_build_object('n', n);
end $$;

revoke all on function app.push_on_notice(), app.push_test(uuid), app.push_due(jsonb), app.push_result(jsonb) from public, anon, authenticated, service_role;
grant execute on function app.push_test(uuid), app.push_due(jsonb), app.push_result(jsonb) to service_role;
update app.schema_marker set version = 54, applied_at = now();
