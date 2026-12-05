-- 0048 Reviews (REQ-068 parity, from the reference platform's review page and reviews desk): an advertiser rates a delivered
-- slot on /review/<token> (the long request token from the delivered email). One review per slot. A rating of 4 or 5 is
-- published and, when the setting review_url is set, the page then offers the public review link; a rating of 3 or less
-- raises a Sales and Admin alert at once and stays private until staff publish it. Staff read the list under /staff/reviews;
-- Admin hides or publishes one.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.review (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null unique references app.slot_booking (id) on delete cascade,
  advertiser_id uuid references app.advertiser (id) on delete set null,
  rating        integer not null check (rating between 1 and 5),
  body          text check (body is null or length(body) <= 2000),
  status        text not null check (status in ('published', 'private', 'hidden')),
  created_at    timestamptz not null default now()
);
create index review_advertiser on app.review (advertiser_id);
create index review_created on app.review (created_at desc);
alter table app.review enable row level security;
revoke all on app.review from public, anon, authenticated;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('review_low', 'A review of 3 stars or less', 'bookings', array['admin', 'sales'], 'urgent', 'bookings', true, 'Call the advertiser the same day.');

-- The page: what the token's slot is and whether it can be rated.
create function app.review_get(p_token text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('number', b.number, 'area', a.name, 'run_date', r.run_date, 'delivered', b.status = 'delivered',
    'rating', rv.rating, 'body', rv.body, 'public_url', nullif(app.setting_text('review_url'), ''))
  from app.slot_booking b left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id left join app.review rv on rv.booking_id = b.id
  where b.public_token = p_token $$;

create function app.review_submit(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_rating integer := nullif(p ->> 'rating', '')::integer; v_body text := nullif(btrim(left(p ->> 'body', 2000)), '');
begin
  select * into b from app.slot_booking where public_token = p_token;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if b.status <> 'delivered' then raise exception 'You can rate a slot once it is delivered.' using errcode = 'P0001'; end if;
  if v_rating is null or v_rating not between 1 and 5 then raise exception 'Pick 1 to 5 stars.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.review where booking_id = b.id) then raise exception 'This slot already has a review. Thank you.' using errcode = 'P0001'; end if;
  insert into app.review (booking_id, advertiser_id, rating, body, status) values (b.id, b.advertiser_id, v_rating, v_body, case when v_rating >= 4 then 'published' else 'private' end);
  if v_rating <= 3 then perform app.alert_raise('review_low', v_rating || ' star review on ' || b.number, coalesce(left(v_body, 140), 'No comment left.'), '/staff/reviews'); end if;
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('ok', true, 'rating', v_rating, 'public_url', case when v_rating >= 4 then nullif(app.setting_text('review_url'), '') end);
end $$;

create function app.staff_reviews() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('average', (select round(avg(rating), 2) from app.review), 'count', (select count(*) from app.review),
    'rows', coalesce((select jsonb_agg(x order by x ->> 'created_at' desc) from (select jsonb_build_object('id', rv.id, 'rating', rv.rating, 'body', rv.body, 'status', rv.status, 'created_at', rv.created_at,
      'number', b.number, 'booking_id', b.id, 'business', ad.business_name) x from app.review rv join app.slot_booking b on b.id = rv.booking_id left join app.advertiser ad on ad.id = rv.advertiser_id
      order by rv.created_at desc limit 200) q), '[]'::jsonb)) $$;

create function app.review_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p ->> 'status' not in ('published', 'hidden') then raise exception 'Choose publish or hide.' using errcode = 'P0001'; end if;
  update app.review set status = p ->> 'status' where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That review was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function app.review_get(text), app.review_submit(text, jsonb), app.staff_reviews(), app.review_set(jsonb) from public, anon, authenticated;
grant execute on function app.review_get(text), app.review_submit(text, jsonb) to service_role;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$when 'staff_read:todos' then return app.staff_todos();$o$,
  $n$when 'staff_read:todos' then return app.staff_todos();
    when 'staff_read:reviews' then
      if v_role not in ('admin', 'sales', 'ops') and not v_owner then raise exception 'This is for Sales, Operations and administrators.' using errcode = '42501'; end if;
      return app.staff_reviews();
    when 'admin_do:review_set' then return app.review_set(p);$n$);
update app.schema_marker set version = 48, applied_at = now();
