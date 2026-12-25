-- What a door hanger did: scans, visitors, enquiries, calls and what each cost, with the advertiser's own count of jobs
-- beside them, two short emails after delivery, and the same figures for staff by area and industry.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
insert into app.setting (key, value, label, section, is_public) values
  ('results_email_on', 'true', 'Email advertisers how their piece did after delivery', 'results', false),
  ('results_email_first_days', '7', 'Days after delivery for the first results email', 'results', false),
  ('results_email_second_days', '21', 'Days after delivery for the second results email', 'results', false),
  ('results_min_bookings', '3', 'Delivered slots an area or industry needs before it is ranked in Results', 'results', false)
on conflict (key) do nothing;

-- The advertiser's own numbers. They are theirs: shown to them and to staff, never published.
create table app.booking_outcome (
  booking_id uuid primary key references app.slot_booking (id) on delete cascade,
  jobs integer not null check (jobs between 0 and 100000),
  job_value_cents bigint not null check (job_value_cents between 0 and 1000000000),
  updated_at timestamptz not null default now()
);
alter table app.booking_outcome enable row level security;

-- Kept by this feature so it does not depend on when a status row was written: the first time a slot was delivered.
create function app.delivered_at(p_booking uuid) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select min(h.at) from app.status_history h join app.slot_booking b on b.id = h.entity_id where h.entity = 'slot_booking' and h.entity_id = p_booking and h.to_status = 'delivered' and b.status = 'delivered' $$;

create function app.results_json(p_booking uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('scans', t.scans, 'visitors', t.visitors, 'views', t.views, 'calls', t.calls, 'directions', t.directions, 'enquiries', t.enquiries,
    'paid_cents', t.paid, 'cost_per_scan_cents', case when t.paid > 0 and t.scans > 0 then round(t.paid::numeric / t.scans) end,
    'cost_per_enquiry_cents', case when t.paid > 0 and t.enquiries > 0 then round(t.paid::numeric / t.enquiries) end,
    'delivered_at', app.delivered_at(p_booking),
    'jobs', o.jobs, 'job_value_cents', o.job_value_cents, 'earned_cents', o.jobs * o.job_value_cents,
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', q.day, 'scans', q.scans, 'enquiries', q.enquiries) order by q.day), '[]') from (
      select day, coalesce(sum(hits) filter (where kind = 'scan'), 0) as scans, coalesce(sum(hits) filter (where kind = 'enquiry'), 0) as enquiries from app.result_day
      where booking_id = p_booking and kind in ('scan', 'enquiry') group by day order by day desc limit 60) q),
    'devices', (select coalesce(jsonb_object_agg(device, n), '{}') from (select device, sum(hits) as n from app.result_day where booking_id = p_booking and kind = 'scan' group by device) q))
  from (select coalesce(sum(hits) filter (where kind = 'scan'), 0) as scans, coalesce(sum(visitors) filter (where kind = 'scan'), 0) as visitors, coalesce(sum(hits) filter (where kind = 'view'), 0) as views,
      coalesce(sum(hits) filter (where kind = 'call'), 0) as calls, coalesce(sum(hits) filter (where kind = 'directions'), 0) as directions, coalesce(sum(hits) filter (where kind = 'enquiry'), 0) as enquiries,
      (select greatest(0, app.booking_paid_cents(b.number) - (select coalesce(sum(y.refunded_cents), 0) from app.payment y where y.reference = b.number)) from app.slot_booking b where b.id = p_booking) as paid
    from app.result_day where booking_id = p_booking) t
  left join app.booking_outcome o on o.booking_id = p_booking $$;

-- Everything the results section of a request shows, in one read. Enquiries are the advertiser's: staff see the count.
create function app.booking_results(p_booking uuid, p_staff boolean) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('number', b.number, 'status', b.status, 'code', l.code, 'target', l.target, 'url', l.url, 'landing_on', app.setting_bool('landing_on', true), 'landing_asked', b.landing_page,
    'contact', (select jsonb_build_object('business', coalesce(d.business_name, d.contact_name), 'phone', d.phone, 'email', d.email) from app.advertiser d where d.id = b.advertiser_id), 'page', app.landing_json(b.id), 'results', app.results_json(b.id),
    'enquiries', case when p_staff then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'email', q.email, 'phone', q.phone, 'message', q.message, 'at', q.created_at) order by q.created_at desc), '[]')
      from (select * from app.landing_enquiry e where e.booking_id = b.id order by e.created_at desc limit 100) q) end)
    || case when p_staff then jsonb_build_object('log', app.tracking_log(b.id)) else '{}'::jsonb end
  from app.slot_booking b join app.scan_link l on l.booking_id = b.id where b.id = p_booking $$;
create function app.my_results(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.booking_results(b.id, false) from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where b.public_token = p_token and length(p_token) = 64 and not a.blocked $$;

create function app.outcome_set(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.booking_by_token(p_token); v_jobs integer; v_value bigint;
begin
  if (select status from app.slot_booking where id = v) <> 'delivered' then raise exception 'Come back once your piece is delivered.' using errcode = 'P0001'; end if;
  begin v_jobs := nullif(btrim(p ->> 'jobs'), '')::integer; v_value := round(nullif(regexp_replace(coalesce(p ->> 'value', ''), '[$, ]', '', 'g'), '')::numeric * 100)::bigint;
  exception when others then v_jobs := null; end;
  if v_jobs is null or v_value is null or v_jobs not between 0 and 100000 or v_value not between 0 and 1000000000 then
    raise exception 'Add the number of jobs and what one is worth to you, in dollars.' using errcode = 'P0001'; end if;
  insert into app.booking_outcome (booking_id, jobs, job_value_cents) values (v, v_jobs, v_value)
  on conflict (booking_id) do update set jobs = excluded.jobs, job_value_cents = excluded.job_value_cents, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- The same details again for the next run: what the request form is filled in with.
create function app.request_again(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('area', a.slug, 'slot_type', b.slot_type_id, 'industry', b.industry_id, 'quantity', b.quantity, 'landing_page', b.landing_page, 'name', ad.contact_name, 'business', ad.business_name, 'email', ad.email, 'phone', ad.phone,
    'run_id', (select r.id from app.run r where r.area_id = b.area_id and r.status = 'planned' and r.run_date > (now() at time zone 'America/Toronto')::date and r.id is distinct from b.run_id and app.run_open_slots(r.id) > 0
      and (b.industry_id is null or b.industry_id = 'other' or not exists (select 1 from app.slot_booking x where x.run_id = r.id and x.industry_id = b.industry_id and x.status in ('booked', 'artwork_ok', 'printed', 'delivered')))
      order by r.run_date limit 1))
  from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id left join app.area a on a.id = b.area_id where b.public_token = p_token and length(p_token) = 64 and not ad.blocked $$;

-- Once a day: the two results emails, and the clean-up of daily keys and old enquiries. An email goes only when the QR
-- code had somewhere to lead (else there is nothing to report), and never more than a week late, so old work is left alone.
create function app.results_job() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b record; r jsonb; v_code text; v_days integer; n integer := 0;
begin
  delete from app.result_seen where day < (now() at time zone 'America/Toronto')::date - 1;
  delete from app.landing_enquiry where created_at < now() - make_interval(days => greatest(30, app.setting_int('landing_enquiry_keep_days', 365)));
  update app.notice set vars = '{}'::jsonb where code = 'advertiser_landing_enquiry' and state = 'done' and created_at < now() - interval '7 days' and vars <> '{}'::jsonb;
  if not app.setting_bool('results_email_on', true) then return jsonb_build_object('emails', 0); end if;
  foreach v_code in array array['advertiser_results_first', 'advertiser_results_second'] loop
    v_days := greatest(1, app.setting_int(case when v_code like '%first' then 'results_email_first_days' else 'results_email_second_days' end, case when v_code like '%first' then 7 else 21 end));
    for b in select x.id from app.slot_booking x join app.scan_link l on l.booking_id = x.id
             where x.status = 'delivered' and app.delivered_at(x.id) between now() - make_interval(days => v_days + 7) and now() - make_interval(days => v_days)
               and (l.url is not null or exists (select 1 from app.landing_page g where g.booking_id = x.id and g.approved_at is not null))
               and not exists (select 1 from app.notice z where z.dedupe = v_code || ':' || x.id) loop
      r := app.results_json(b.id);
      perform app.notify(v_code, b.id, jsonb_build_object('scans', r -> 'scans', 'visitors', r -> 'visitors', 'enquiries', r -> 'enquiries', 'calls', r -> 'calls', 'per_scan_cents', r -> 'cost_per_scan_cents', 'days', v_days), false, 'advertiser', v_code || ':' || b.id);
      n := n + 1;
    end loop;
  end loop;
  return jsonb_build_object('emails', n);
end $$;

-- Staff: results per slot, and the areas and industries that do best (delivered slots with a working code only).
create function app.staff_results() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with base as (
    select b.id, b.number, b.status, b.area_id, b.industry_id, coalesce(b.quantity, 0) as doors, ad.business_name, a.name as area, i.name as industry, r.run_date, l.url is not null or g.status = 'live' as linked, g.status as page,
      coalesce((select sum(hits) from app.result_day d where d.booking_id = b.id and d.kind = 'scan'), 0) as scans, coalesce((select sum(visitors) from app.result_day d where d.booking_id = b.id and d.kind = 'scan'), 0) as visitors,
      coalesce((select sum(hits) from app.result_day d where d.booking_id = b.id and d.kind = 'enquiry'), 0) as enquiries, coalesce((select sum(hits) from app.result_day d where d.booking_id = b.id and d.kind = 'call'), 0) as calls
    from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id join app.scan_link l on l.booking_id = b.id left join app.landing_page g on g.booking_id = b.id
      left join app.area a on a.id = b.area_id left join app.industry i on i.id = b.industry_id left join app.run r on r.id = b.run_id
    where b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and b.created_at > now() - interval '12 months'),
  done as (select * from base where status = 'delivered' and linked and doors > 0)
  select jsonb_build_object('min', greatest(1, app.setting_int('results_min_bookings', 3)),
    'rows', (select coalesce(jsonb_agg(to_jsonb(q) - 'area_id' - 'industry_id' order by q.run_date desc nulls last, q.number desc), '[]') from (select * from base order by run_date desc nulls last, number desc limit 200) q),
    'checks', (select coalesce(jsonb_agg(jsonb_build_object('id', g.booking_id, 'number', b.number, 'business', g.business) order by g.updated_at), '[]') from app.landing_page g join app.slot_booking b on b.id = g.booking_id where g.status = 'review' or exists (select 1 from app.todo t where t.kind = 'landing_check' and t.subject_id = g.booking_id and t.done_at is null)),
    'areas', (select coalesce(jsonb_agg(to_jsonb(q) order by q.per_1000 desc), '[]') from (select area as name, count(*) as slots, sum(scans) as scans, sum(enquiries) as enquiries, round(sum(scans) * 1000.0 / sum(doors), 1) as per_1000 from done where area is not null group by area having count(*) >= greatest(1, app.setting_int('results_min_bookings', 3))) q),
    'industries', (select coalesce(jsonb_agg(to_jsonb(q) order by q.per_1000 desc), '[]') from (select industry as name, count(*) as slots, sum(scans) as scans, sum(enquiries) as enquiries, round(sum(scans) * 1000.0 / sum(doors), 1) as per_1000 from done where industry is not null group by industry having count(*) >= greatest(1, app.setting_int('results_min_bookings', 3))) q)) $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:booking_note' then$o$,
  $n$    when 'staff_read:results' then return app.staff_results();
    when 'staff_read:booking_results' then return app.booking_results((p ->> 'id')::uuid, true);
    when 'staff_do:booking_note' then$n$);

-- Artwork made in the designer goes in by the private request link too: the same function, the same rules.
drop function app.artwork_add(jsonb, uuid, uuid);
create function app.artwork_add(p jsonb, p_auth uuid default null, p_staff uuid default null, p_token text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_adv uuid; v_id uuid;
begin
  if num_nonnulls(p_auth, p_staff, p_token) <> 1 then raise exception 'Sign in again.' using errcode = 'P0001'; end if;
  select * into b from app.slot_booking where id = case when p_token is not null then app.booking_by_token(p_token) else (p ->> 'booking_id')::uuid end for update;
  if p_auth is not null then
    select id into v_adv from app.advertiser where auth_user_id = p_auth and not blocked;
    if v_adv is null or b.id is null or b.advertiser_id <> v_adv then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  elsif b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001';
  end if;
  if p_token is not null then v_adv := b.advertiser_id; end if;
  if b.status in ('printed', 'delivered', 'cancelled') then raise exception 'This slot booking is closed, so artwork can no longer be added.' using errcode = 'P0001'; end if;
  if b.artwork_status = 'approved' and p_staff is null then raise exception 'The artwork is already approved. Write to us to change it.' using errcode = 'P0001'; end if;
  if (select count(*) from app.artwork_file where booking_id = b.id) >= least(app.setting_int('artwork_max_files', 10), 50) then
    raise exception 'This slot booking already has the most files it can hold. Write to us to replace one.' using errcode = 'P0001';
  end if;
  if (p ->> 'bytes')::integer > least(app.setting_int('artwork_max_mb', 25), 25) * 1048576 then raise exception 'That file is too large.' using errcode = 'P0001'; end if;
  insert into app.artwork_file (booking_id, storage_key, content_type, bytes, sha256, label, by_advertiser, by_staff)
  values (b.id, p ->> 'storage_key', p ->> 'content_type', (p ->> 'bytes')::integer, p ->> 'sha256', nullif(btrim(left(p ->> 'label', 120)), ''), v_adv, p_staff)
  returning id into v_id;
  if b.artwork_status = 'missing' then update app.slot_booking set artwork_status = 'received' where id = b.id; end if;
  if p_staff is null then
    perform app.alert_raise('artwork_received', 'Artwork arrived for ' || b.number, null, '/staff/bookings/' || b.id);
    insert into app.activity (kind, summary, url) values ('artwork', 'Artwork arrived for ' || b.number, '/staff/bookings/' || b.id);
  end if;
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('id', v_id, 'number', b.number);
end $$;

revoke all on function app.delivered_at(uuid), app.results_json(uuid), app.booking_results(uuid, boolean), app.my_results(text), app.outcome_set(text, jsonb), app.request_again(text), app.results_job(), app.staff_results(),
  app.artwork_add(jsonb, uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function app.my_results(text), app.outcome_set(text, jsonb), app.request_again(text), app.results_job(), app.artwork_add(jsonb, uuid, uuid, text) to service_role;
update app.schema_marker set version = 91, applied_at = now();
