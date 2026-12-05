-- 0050 (REQ-022, notification map Dec 5): an unfinished slot request is remembered by email, and one reminder with a
-- link back goes out after 30 minutes (advertiser_continue_request, catalogued but never sent before). One draft per
-- address; one reminder per address every 14 days; a draft is dropped once a lead from that address arrives, or after 30 days.
create table app.request_draft (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  email       text not null check (email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:][:space:]]{2,}$' and length(email) <= 254),
  name        text check (length(name) <= 120),
  area        text check (length(area) <= 60),
  run_id      text check (length(run_id) <= 36),
  promo       text check (length(promo) <= 24),
  reminded_at timestamptz,
  constraint request_draft_email_key unique (email)
);
create index request_draft_due on app.request_draft (updated_at) where reminded_at is null;
alter table app.request_draft enable row level security;
revoke all on app.request_draft from public, anon, authenticated;

create function app.request_draft_save(p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text := lower(btrim(coalesce(p ->> 'email', '')));
begin
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' or length(v_email) > 254 then return; end if;
  insert into app.request_draft (email, name, area, run_id, promo)
  values (v_email, left(nullif(btrim(p ->> 'name'), ''), 120), left(nullif(btrim(p ->> 'area'), ''), 60), left(nullif(btrim(p ->> 'run_id'), ''), 36), left(nullif(btrim(p ->> 'promo'), ''), 24))
  on conflict (email) do update set name = coalesce(excluded.name, app.request_draft.name), area = coalesce(excluded.area, app.request_draft.area),
    run_id = coalesce(excluded.run_id, app.request_draft.run_id), promo = coalesce(excluded.promo, app.request_draft.promo), updated_at = now(),
    reminded_at = case when app.request_draft.reminded_at < now() - interval '14 days' then null else app.request_draft.reminded_at end;
end $$;

-- Drafts quiet for 30 minutes (and under a day old), not yet reminded, from an address that may get mail and has not
-- sent a lead since. Old drafts are deleted here, so nothing is kept past 30 days.
create function app.request_drafts_due() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.request_draft where updated_at < now() - interval '30 days';
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'email', d.email, 'name', d.name, 'area', d.area, 'run_id', d.run_id, 'promo', d.promo) order by d.updated_at)
    from (select * from app.request_draft x
           where x.reminded_at is null and x.updated_at < now() - interval '30 minutes' and x.updated_at > now() - interval '1 day'
             and app.email_may_send(x.email, 'transactional')
             and not exists (select 1 from app.lead l where lower(l.email) = x.email and l.created_at >= x.created_at)
           order by x.updated_at limit 20) d), '[]'::jsonb);
end $$;

create function app.request_draft_sent(p_id uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.request_draft set reminded_at = now() where id = p_id $$;

do $$
declare f text;
begin
  foreach f in array array['app.request_draft_save(jsonb)', 'app.request_drafts_due()', 'app.request_draft_sent(uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 50, applied_at = now();
