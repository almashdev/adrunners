-- Staff tools: bug reports, errors caught in the browser, and the activity log as a page.
-- Pattern from CarmaCars 0433 (client errors), 0960 (bug reports); AdRunners keeps both small: a row per report,
-- an alert to Admins, and a list on the Logs page.
-- Rules held here: a report needs words; browser errors are capped per hour so a broken page cannot fill the table.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.bug_report (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid references app.staff (id) on delete set null,
  page       text check (page is null or (page ~ '^/[^ ]*$' and length(page) <= 300)),
  body       text not null check (length(body) between 1 and 4000),
  status     text not null default 'open' check (status in ('open', 'fixed', 'closed')),
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);
create index bug_report_staff on app.bug_report (staff_id);
create index bug_report_open on app.bug_report (created_at desc) where status = 'open';

create table app.client_error (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  path       text check (path is null or length(path) <= 300),
  message    text not null check (length(message) <= 500),
  digest     text check (digest is null or length(digest) <= 80),
  portal     boolean not null default false,
  count      integer not null default 1
);
create unique index client_error_once on app.client_error (coalesce(path, ''), message, (date_trunc('hour', at at time zone 'UTC')));
alter table app.bug_report enable row level security;
alter table app.client_error enable row level security;
revoke all on app.bug_report, app.client_error from public, anon, authenticated;

-- An error the browser caught. Words only: no address, no person. The same error on the same page counts up within the hour.
create function app.client_error_add(p jsonb) returns void language plpgsql security definer set search_path = app as $$
begin
  if (select count(*) from app.client_error where at > now() - interval '1 hour') >= 200 then return; end if;
  insert into app.client_error (path, message, digest, portal)
  values (case when p ->> 'path' ~ '^/[^ ?#]*$' then left(p ->> 'path', 300) end, left(coalesce(nullif(btrim(p ->> 'message'), ''), 'Unknown error'), 500), nullif(left(p ->> 'digest', 80), ''), coalesce(p ->> 'path', '') like '/staff%')
  on conflict (coalesce(path, ''), message, (date_trunc('hour', at at time zone 'UTC'))) do update set count = app.client_error.count + 1;
  delete from app.client_error where at < now() - interval '30 days';
end $$;

create function app.staff_logs() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'activity', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('at', a.at, 'kind', a.kind, 'summary', a.summary, 'url', a.url, 'by', s.name) x
                 from app.activity a left join app.staff s on s.id::text = a.actor order by a.at desc limit 100) q),
    'bugs', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('id', b.id, 'at', b.created_at, 'page', b.page, 'body', b.body, 'status', b.status, 'by', s.name) x
             from app.bug_report b left join app.staff s on s.id = b.staff_id order by (b.status <> 'open'), b.created_at desc limit 100) q),
    'errors', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('at', e.at, 'path', e.path, 'message', e.message, 'count', e.count, 'portal', e.portal) x
               from app.client_error e order by e.at desc limit 50) q),
    'emails', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('at', o.created_at, 'code', o.code, 'status', o.status, 'provider', o.provider, 'attempts', o.attempts, 'error', o.last_error) x
               from app.notification_outbox o order by o.created_at desc limit 50) q)) $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_read:industries'$o$, $n$when 'staff_read:logs' then return app.staff_logs();
    when 'staff_do:bug_report' then
      if nullif(btrim(p ->> 'body'), '') is null then raise exception 'Say what went wrong.' using errcode = 'P0001'; end if;
      insert into app.bug_report (staff_id, page, body) values (p_staff, case when p ->> 'page' ~ '^/[^ ]*$' then left(p ->> 'page', 300) end, left(btrim(p ->> 'body'), 4000));
      perform app.alert_raise('bug_report', 'New bug report from staff', left(btrim(p ->> 'body'), 140), '/staff/logs');
      perform app.live_bump(array['logs']); return jsonb_build_object('ok', true);
    when 'admin_do:bug_close' then
      update app.bug_report set status = case when p ->> 'to' = 'fixed' then 'fixed' else 'closed' end, closed_at = now() where id = (p ->> 'id')::uuid and status = 'open';
      perform app.live_bump(array['logs']); return jsonb_build_object('ok', true);
    when 'staff_read:industries'$n$);
-- Finance may report a bug too.
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$p_name not in ('todo_close', 'alert_read', 'thread_read')$o$, $n$p_name not in ('todo_close', 'alert_read', 'thread_read', 'bug_report')$n$);

revoke all on function app.client_error_add(jsonb), app.staff_logs() from public, anon, authenticated;
grant execute on function app.client_error_add(jsonb) to service_role;

update app.schema_marker set version = 18, applied_at = now();
