-- The sold-out waitlist: a business whose industry is taken on a run, or who finds the run full, joins a line for it.
-- When a place frees up (a cancel, a move, an expired quote, more room) the first in line gets one email whose link holds
-- the place for a set time, then the next. A held place counts as taken for everyone else, in one rule (app.run_check).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
insert into app.setting (key, value, label, section, is_public) values
  ('waitlist_on', 'true', 'Offer a waitlist when a run is full or an industry is taken', 'runs', true),
  ('waitlist_hold_hours', '24', 'Hours a freed place is held for the first business on the waitlist', 'runs', true),
  ('waitlist_quote_hours', '72', 'Hours the place stays held after that business sends its request, so staff can quote it', 'runs', false)
on conflict (key) do nothing;

create table app.waitlist (
  id uuid primary key default gen_random_uuid(),
  place bigint generated always as identity,
  run_id uuid not null references app.run (id) on delete cascade,
  industry_id text not null references app.industry (id),
  business_name text check (length(business_name) <= 160), contact_name text not null check (length(contact_name) between 1 and 120),
  email text not null check (email = lower(email) and length(email) <= 254), phone text check (length(phone) <= 32),
  status text not null default 'waiting' check (status in ('waiting', 'offered', 'claimed', 'missed', 'left', 'closed')),
  token_sha256 text unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  offered_at timestamptz, mailed_at timestamptz, hold_until timestamptz,
  booking_id uuid references app.slot_booking (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index waitlist_once on app.waitlist (run_id, industry_id, email) where status in ('waiting', 'offered');
create index waitlist_line on app.waitlist (run_id, place) where status in ('waiting', 'offered', 'claimed');
create index waitlist_industry on app.waitlist (industry_id);
create index waitlist_booking on app.waitlist (booking_id) where booking_id is not null;
alter table app.waitlist enable row level security;

-- Is this place held right now? From the offer to its time limit; then, once they sent the request, while staff quote it
-- and while that quote can be paid. A booked slot counts as booked, no longer as held.
create function app.waitlist_holds(w app.waitlist) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select case w.status when 'offered' then w.hold_until > now()
    when 'claimed' then exists (select 1 from app.slot_booking b where b.id = w.booking_id and b.run_id = w.run_id
      and ((b.status = 'requested' and w.hold_until > now()) or (b.status = 'quoted' and b.quote_expires_at > now()))) else false end $$;

-- Held places count in the one capacity rule. p_except may be the booking being checked or the waitlist place being used.
select pg_temp.patch_fn('app.run_check(uuid, text, uuid)'::regprocedure, $o$and b.id is distinct from p_except) >= r.capacity then$o$,
  $n$and b.id is distinct from p_except)
     + (select count(*) from app.waitlist w where w.run_id = p_run and w.id is distinct from p_except and (p_except is null or w.booking_id is distinct from p_except) and app.waitlist_holds(w)) >= r.capacity then$n$);
select pg_temp.patch_fn('app.run_check(uuid, text, uuid)'::regprocedure, $o$    raise exception 'Another business in your industry already holds this run. Pick another run date.' using errcode = 'P0001';
  end if;$o$, $n$    raise exception 'Another business in your industry already holds this run. Pick another run date.' using errcode = 'P0001';
  end if;
  if p_industry is not null and p_industry <> 'other' and exists (select 1 from app.waitlist w where w.run_id = p_run and w.industry_id = p_industry
      and w.id is distinct from p_except and (p_except is null or w.booking_id is distinct from p_except) and app.waitlist_holds(w)) then
    raise exception 'This place is held for a business on the waitlist. Pick another run date.' using errcode = 'P0001';
  end if;$n$);
select pg_temp.patch_fn('app.run_open_slots(uuid)'::regprocedure, $o$and b.status in ('booked', 'artwork_ok', 'printed', 'delivered')))$o$,
  $n$and b.status in ('booked', 'artwork_ok', 'printed', 'delivered'))
    - (select count(*)::integer from app.waitlist w where w.run_id = r.id and app.waitlist_holds(w)))$n$);
create function app.run_taken(p_run uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(distinct q.industry_id), '[]') from (
    select b.industry_id from app.slot_booking b where b.run_id = p_run and b.industry_id is not null and b.status in ('booked', 'artwork_ok', 'printed', 'delivered')
    union all select w.industry_id from app.waitlist w where w.run_id = p_run and app.waitlist_holds(w)) q where q.industry_id <> 'other' $$;
select pg_temp.patch_fn('app.site_data()'::regprocedure, $o$(select coalesce(jsonb_agg(distinct b.industry_id), '[]') from app.slot_booking b
                             where b.run_id = r.id and b.industry_id is not null and b.industry_id <> 'other' and b.status in ('booked', 'artwork_ok', 'printed', 'delivered'))$o$, $n$app.run_taken(r.id)$n$);
-- the other areas, nearest first (from the place facts; an area without them comes last), for "free nearby"
select pg_temp.patch_fn('app.site_data()'::regprocedure, $o$'updated_at', a.updated_at,$o$, $n$'updated_at', a.updated_at,
        'near', (select coalesce(jsonb_agg(o.slug order by (select min((q.lat - z.lat) ^ 2 + ((q.lng - z.lng) * 0.72) ^ 2) from app.place_area m join app.place z on z.slug = m.place_slug, app.place_area k join app.place q on q.slug = k.place_slug
                   where m.area_id = a.id and k.area_id = o.id) nulls last, o.sort, o.name), '[]') from app.area o where o.active and o.id <> a.id),$n$);

create function app.waitlist_join(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.run; v_ind text := p ->> 'industry'; v_email text := app.email_norm(p ->> 'email'); v_name text := nullif(btrim(left(p ->> 'name', 120)), ''); v_id uuid; v_place bigint;
begin
  if not app.setting_bool('waitlist_on', true) then raise exception 'The waitlist is not open right now. Pick another run date.' using errcode = 'P0001'; end if;
  if v_name is null then raise exception 'Add your name.' using errcode = 'P0001'; end if;
  if v_email is null or v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'Add a valid email address, so we can tell you when a place opens.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.industry where id = v_ind and active) then raise exception 'Pick your industry.' using errcode = 'P0001'; end if;
  select * into r from app.run where id = nullif(p ->> 'run_id', '')::uuid for update;
  if r.id is null or r.status <> 'planned' or r.run_date <= (now() at time zone 'America/Toronto')::date then raise exception 'That run is closed. Pick a later run date.' using errcode = 'P0001'; end if;
  select id, place into v_id, v_place from app.waitlist where run_id = r.id and industry_id = v_ind and email = v_email and status in ('waiting', 'offered');
  if v_id is null then
    -- a place that is open is asked for, not waited for (unless others already wait for it)
    if app.run_open_slots(r.id) > 0 and not (app.run_taken(r.id) ? v_ind) and not exists (select 1 from app.waitlist w where w.run_id = r.id and w.status = 'waiting') then
      raise exception 'That run has an open place for you right now. Send your request instead.' using errcode = 'P0001';
    end if;
    insert into app.waitlist (run_id, industry_id, business_name, contact_name, email, phone) values (r.id, v_ind, nullif(btrim(left(p ->> 'business_name', 160)), ''), v_name, v_email, nullif(btrim(left(p ->> 'phone', 32)), ''))
    returning id, place into v_id, v_place;
    insert into app.activity (kind, summary, url) select 'waitlist', 'New on the waitlist: ' || i.name || ', ' || a.name || ', ' || r.run_date, '/staff/runs' from app.industry i, app.area a where i.id = v_ind and a.id = r.area_id;
    perform app.live_bump(array['runs', 'activity']);
  end if;
  return jsonb_build_object('ok', true, 'position', (select count(*) from app.waitlist w where w.run_id = r.id and w.industry_id = v_ind and w.status in ('waiting', 'offered') and w.place <= v_place));
end $$;

-- Every minute: close what ran out, then offer each free place to the first in line it fits. A quote that can still be
-- paid keeps its place, so nobody who was already quoted loses it to the line. The links leave with their emails: a row that was offered but not
-- mailed yet comes back with a new link, so a missed send is repeated and a sent one is not.
create function app.waitlist_tick() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.run; w app.waitlist; v_free integer; v_out jsonb := '[]'; v_token text; v_hours integer := greatest(1, app.setting_int('waitlist_hold_hours', 24)); n integer := 0;
begin
  update app.waitlist set status = 'missed' where status = 'offered' and hold_until <= now();
  update app.waitlist set status = 'closed' where status = 'waiting' and run_id in (select id from app.run where status <> 'planned' or run_date <= (now() at time zone 'America/Toronto')::date);
  if app.setting_bool('waitlist_on', true) then
    for r in select * from app.run where id in (select run_id from app.waitlist where status = 'waiting') order by run_date for update loop
      v_free := app.run_open_slots(r.id) - (select count(*)::integer from app.slot_booking b where b.run_id = r.id and b.status = 'quoted' and b.quote_expires_at > now()
        and not exists (select 1 from app.waitlist h where h.booking_id = b.id and h.run_id = r.id and app.waitlist_holds(h)));
      for w in select * from app.waitlist where run_id = r.id and status = 'waiting' order by place loop
        exit when v_free < 1;
        continue when app.run_taken(r.id) ? w.industry_id or (w.industry_id <> 'other' and exists (select 1 from app.slot_booking b where b.run_id = r.id and b.industry_id = w.industry_id and b.status = 'quoted' and b.quote_expires_at > now()));
        update app.waitlist set status = 'offered', offered_at = now(), hold_until = now() + make_interval(hours => v_hours) where id = w.id;
        v_free := v_free - 1; n := n + 1;
      end loop;
    end loop;
  end if;
  for w in select * from app.waitlist where status = 'offered' and mailed_at is null order by place for update skip locked loop
    v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    update app.waitlist set token_sha256 = app.sha256_hex(v_token) where id = w.id;
    v_out := v_out || (select jsonb_build_object('id', w.id, 'token', v_token, 'email', w.email, 'name', w.contact_name, 'area', a.name, 'run_date', x.run_date, 'industry', i.name, 'hold_until', w.hold_until)
      from app.run x join app.area a on a.id = x.area_id join app.industry i on i.id = w.industry_id where x.id = w.run_id);
  end loop;
  if n > 0 then perform app.live_bump(array['runs']); end if;
  return v_out;
end $$;
create function app.waitlist_mailed(p_id uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.waitlist set mailed_at = now() where id = p_id and mailed_at is null $$;

create function app.waitlist_view(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('status', case when w.status = 'offered' and w.hold_until <= now() then 'missed' else w.status end, 'hold_until', w.hold_until, 'area', a.slug, 'area_name', a.name, 'run_id', r.id, 'run_date', r.run_date,
    'industry', w.industry_id, 'industry_name', i.name, 'name', w.contact_name, 'business', w.business_name, 'email', w.email, 'phone', w.phone)
  from app.waitlist w join app.run r on r.id = w.run_id join app.area a on a.id = r.area_id join app.industry i on i.id = w.industry_id where w.token_sha256 = app.sha256_hex(p_token) and length(p_token) = 64 $$;
create function app.waitlist_leave(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.waitlist set status = 'left', hold_until = null where token_sha256 = app.sha256_hex(p_token) and length(p_token) = 64 and status in ('waiting', 'offered');
  if not found then raise exception 'That place is not on the waitlist any more.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true);
end $$;

-- The request that uses a held place: the hold does not stand in its own way, and then belongs to the booking.
create function app.waitlist_ref(p_hold text, p_run uuid, p_industry text) returns uuid language sql stable security definer set search_path = app, pg_temp as $$
  select w.id from app.waitlist w where length(p_hold) = 64 and w.token_sha256 = app.sha256_hex(p_hold) and w.run_id = p_run and w.industry_id = p_industry and w.status = 'offered' and w.hold_until > now() $$;
create function app.waitlist_claim(p_booking uuid, p_hold text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.waitlist w set status = 'claimed', booking_id = b.id, hold_until = now() + make_interval(hours => greatest(1, app.setting_int('waitlist_quote_hours', 72)))
  from app.slot_booking b where b.id = p_booking and w.id = app.waitlist_ref(p_hold, b.run_id, b.industry_id);
  if found then insert into app.note (subject_kind, subject_id, body) values ('slot_booking', p_booking, 'From the waitlist: this place on the run is held for them. Send the quote soon.'); end if;
end $$;
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$perform app.run_check(v_run, v_industry);$o$, $n$perform app.run_check(v_run, v_industry, app.waitlist_ref(p ->> 'hold', v_run, v_industry));$n$);
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$    perform app.request_extras(v_booking, p);$o$, $n$    perform app.waitlist_claim(v_booking, p ->> 'hold');
    perform app.request_extras(v_booking, p);$n$);

create function app.staff_waitlist() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'run_id', r.id, 'run_date', r.run_date, 'area', a.name, 'industry', i.name, 'business_name', w.business_name, 'name', w.contact_name, 'email', w.email, 'phone', w.phone,
    'status', w.status, 'hold_until', w.hold_until, 'booking_id', w.booking_id, 'number', b.number, 'created_at', w.created_at) order by r.run_date, w.place), '[]')
  from app.waitlist w join app.run r on r.id = w.run_id join app.area a on a.id = r.area_id join app.industry i on i.id = w.industry_id left join app.slot_booking b on b.id = w.booking_id
  where r.run_date >= (now() at time zone 'America/Toronto')::date and w.status in ('waiting', 'offered', 'claimed', 'missed') $$;
create function app.waitlist_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.waitlist set status = 'left', hold_until = null where id = (p ->> 'id')::uuid and status in ('waiting', 'offered');
  if not found then raise exception 'That business is not waiting any more.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:booking_note' then$o$,
  $n$    when 'staff_read:waitlist' then return app.staff_waitlist();
    when 'staff_do:waitlist_remove' then return app.waitlist_remove(p);
    when 'staff_do:booking_note' then$n$);
select pg_temp.patch_fn('app.account_delete(uuid, jsonb)'::regprocedure, $o$  delete from app.payment_customer where party_id = ad.id;$o$, $n$  delete from app.payment_customer where party_id = ad.id;
  delete from app.waitlist where email = ad.email;$n$);

revoke all on function app.waitlist_holds(app.waitlist), app.run_taken(uuid), app.waitlist_join(jsonb), app.waitlist_tick(), app.waitlist_mailed(uuid), app.waitlist_view(text), app.waitlist_leave(text), app.waitlist_ref(text, uuid, text),
  app.waitlist_claim(uuid, text), app.staff_waitlist(), app.waitlist_remove(jsonb) from public, anon, authenticated, service_role;
grant execute on function app.waitlist_join(jsonb), app.waitlist_tick(), app.waitlist_mailed(uuid), app.waitlist_view(text), app.waitlist_leave(text) to service_role;
update app.schema_marker set version = 92, applied_at = now();
