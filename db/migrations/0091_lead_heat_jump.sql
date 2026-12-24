-- Leads hottest first, with the reason shown, and the staff search box.
-- The heat of a lead is worked out when the list is read, from what the lead did (asked for a slot, worked out a price,
-- left a phone number, came back) and how fresh it is, so there is nothing to keep in step. A closed lead has no heat.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.lead_heat(l app.lead) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with b as (select b.status, b.quantity, r.run_date from app.slot_booking b left join app.run r on r.id = b.run_id where b.lead_id = l.id order by b.created_at desc limit 1),
  why as (
    select 40 as w, 'Asked for a slot' as t where l.kind = 'slot_request'
    union all select 25, 'Worked out a price' where l.kind = 'estimate'
    union all select 10, 'Sent a message' where l.kind not in ('slot_request', 'estimate')
    union all select 25, 'Came in within the hour' where l.status = 'new' and l.created_at > now() - interval '1 hour'
    union all select 15, 'Came in today' where l.status = 'new' and l.created_at <= now() - interval '1 hour' and l.created_at > now() - interval '24 hours'
    union all select 20, 'On the site now' where l.visitor is not null and exists (select 1 from app.visitor_signal v where v.visitor = l.visitor and v.at > now() - interval '15 minutes')
    union all select 20, 'Has a quote to pay' from b where b.status = 'quoted'
    union all select 15, 'Run in ' || (b.run_date - (now() at time zone 'America/Toronto')::date) || ' days' from b
      where b.status in ('requested', 'quoted') and b.run_date between (now() at time zone 'America/Toronto')::date + 1 and (now() at time zone 'America/Toronto')::date + 21
    union all select 10, to_char(b.quantity, 'FM999,999,999') || ' doors' from b where b.quantity >= 5000
    union all select 10, 'Left a phone number' where nullif(btrim(l.phone), '') is not null
    union all select 10, 'Wrote more than once' where l.repeat_of is not null or exists (select 1 from app.lead o where o.repeat_of = l.id)
    union all select -15, 'Already contacted' where l.status = 'contacted'
    union all select -20, 'Older than two weeks' where l.created_at < now() - interval '14 days')
  select case when l.status not in ('new', 'contacted') or exists (select 1 from b where b.status not in ('requested', 'quoted')) then jsonb_build_object('score', 0, 'why', '[]'::jsonb)
    else jsonb_build_object('score', greatest(1, (select coalesce(sum(w), 0) from why)), 'why', (select coalesce(jsonb_agg(t order by w desc, t), '[]'::jsonb) from (select w, t from why where w > 0 order by w desc, t limit 3) q)) end $$;

create or replace function app.staff_leads() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(x || jsonb_build_object('heat', h -> 'score', 'why', h -> 'why') order by (h ->> 'score')::integer desc, x ->> 'created_at' desc), '[]') from (
    select app.lead_heat(l) as h, jsonb_build_object('id', l.id, 'created_at', l.created_at, 'status', l.status, 'kind', l.kind, 'name', l.name, 'business_name', l.business_name,
      'email', l.email, 'phone', l.phone, 'message', l.message, 'path', l.path, 'owner', s.name, 'owner_id', l.owner_id,
      'booking_id', (select b.id from app.slot_booking b where b.lead_id = l.id limit 1), 'source_label', l.source_label, 'source_detail', l.source_detail, 'repeat_of', l.repeat_of,
      'repeat_of_name', (select coalesce(r.name, r.email) from app.lead r where r.id = l.repeat_of),
      'repeats', (select count(*) from app.lead r where r.repeat_of = l.id and r.status <> 'merged'),
      'next', (select coalesce(jsonb_agg(f.to_status), '[]') from app.status_flow f where f.entity = 'lead' and f.from_status = l.status and f.to_status <> 'merged')) x
    from app.lead l left join app.staff s on s.id = l.owner_id where app.lead_seen(l.owner_id) order by (l.status in ('new', 'contacted')) desc, l.created_at desc limit 200) q $$;

-- The search box: a booking number, a business, a person or an area. At least two characters.
create function app.staff_jump(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := lower(btrim(left(coalesce(p ->> 'q', ''), 60))); v_like text;
begin
  if length(v) < 2 then return '[]'::jsonb; end if;
  v_like := '%' || replace(replace(replace(v, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'detail', detail, 'url', url) order by o, at desc), '[]'::jsonb) from (
    (select 1 as o, b.created_at as at, 'booking' as kind, b.number || coalesce(', ' || coalesce(ad.business_name, ad.contact_name), '') as title,
        concat_ws(', ', app.status_word(b.status), a.name, to_char(r.run_date, 'Mon FMDD')) as detail, '/staff/bookings/' || b.id as url
      from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id
      where lower(b.number) like v_like or lower(coalesce(ad.business_name, '')) like v_like or lower(coalesce(ad.contact_name, '')) like v_like or lower(coalesce(ad.email, '')) like v_like
      order by b.created_at desc limit 6)
    union all
    (select 2, ad.created_at, 'advertiser', coalesce(ad.business_name, ad.contact_name, ad.email), ad.contact_name, '/staff/advertisers/' || ad.id from app.advertiser ad
      where lower(coalesce(ad.business_name, '')) like v_like or lower(coalesce(ad.contact_name, '')) like v_like or lower(coalesce(ad.email, '')) like v_like order by ad.created_at desc limit 4)
    union all
    (select 3, now() - (r.run_date - current_date) * interval '1 day', 'run', a.name || ', ' || to_char(r.run_date, 'Mon FMDD, YYYY'), app.status_word(r.status), '/staff/runs/' || r.id
      from app.run r join app.area a on a.id = r.area_id where lower(a.name) like v_like and r.status not in ('done', 'skipped') and r.run_date >= current_date - 7 order by r.run_date limit 4)) q);
end $$;

revoke all on function app.lead_heat(app.lead), app.staff_leads(), app.staff_jump(jsonb) from public, anon, authenticated;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_read:leads' then return app.staff_leads();$o$,
  $n$when 'staff_read:leads' then return app.staff_leads();
    when 'staff_read:jump' then return app.staff_jump(p);$n$);

update app.schema_marker set version = 91, applied_at = now();
