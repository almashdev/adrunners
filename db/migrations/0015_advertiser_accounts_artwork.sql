-- Advertiser accounts and artwork files.
-- Pattern from CarmaCars 0003_identity (the person row linked to the auth user), 0030 (uploads: server-built keys,
-- one row per file); AdRunners nouns. New here: artwork files belong to a slot booking, and the first file moves the
-- booking's artwork from missing to received, which closes the "artwork missing" To-do by itself.
-- Rules held here: an account sees only its own slot bookings; a file is added only by the booking's advertiser or by
-- staff through the door; ten files a booking; the type is one of PNG, JPEG or PDF (the server reads it from the bytes).

alter table app.advertiser
  add column auth_user_id uuid unique,
  add column account_at timestamptz,
  add column blocked boolean not null default false;

create table app.artwork_file (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null references app.slot_booking (id) on delete cascade,
  storage_key   text not null unique check (storage_key ~ '^artwork/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(png|jpg|pdf)$'),
  content_type  text not null check (content_type in ('image/png', 'image/jpeg', 'application/pdf')),
  bytes         integer not null check (bytes between 1 and 26214400),
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  label         text check (length(label) <= 120),
  by_advertiser uuid references app.advertiser (id) on delete set null,
  by_staff      uuid references app.staff (id) on delete set null,
  created_at    timestamptz not null default now(),
  check (num_nonnulls(by_advertiser, by_staff) <= 1)
);
create index artwork_file_booking on app.artwork_file (booking_id, created_at desc);
create index artwork_file_by_advertiser on app.artwork_file (by_advertiser);
create index artwork_file_by_staff on app.artwork_file (by_staff);
alter table app.artwork_file enable row level security;
revoke all on app.artwork_file from public, anon, authenticated;

insert into app.setting (key, value, label, section, is_public) values
  ('artwork_max_mb',      '25',    'Largest artwork file, in MB (25 at most)',            'runs',  true),
  ('artwork_max_files',   '10',    'Most artwork files on one slot booking',              'runs',  false),
  ('signin_password',     'true',  'Advertisers may sign in with a password',             'signin', true),
  ('signin_email_link',   'true',  'Advertisers may sign in with an emailed link',        'signin', true),
  ('signin_google',       'false', 'Advertisers may sign in with Google',                 'signin', true);

-- The account for a signed-in person. The auth service has already proved the address, so an advertiser row with the
-- same address (made earlier by a form) becomes this account; otherwise a new row is made. Returns the account, or a
-- refusal when it is blocked.
create function app.advertiser_link(p_auth uuid, p_email text, p_name text default null) returns jsonb
language plpgsql security definer set search_path = app as $$
declare a app.advertiser; v_email text := nullif(lower(btrim(p_email)), ''); v_new boolean := false;
begin
  if p_auth is null or v_email is null then raise exception 'Sign in again.' using errcode = 'P0001'; end if;
  select * into a from app.advertiser where auth_user_id = p_auth;
  if a.id is null then
    select * into a from app.advertiser where email = v_email for update;
    if a.id is not null and a.auth_user_id is not null and a.auth_user_id <> p_auth then
      raise exception 'That address already has an account. Sign in with it.' using errcode = 'P0001';
    end if;
    if a.id is null then
      insert into app.advertiser (email, contact_name, auth_user_id, account_at) values (v_email, nullif(btrim(left(p_name, 120)), ''), p_auth, now()) returning * into a;
    else
      update app.advertiser set auth_user_id = p_auth, account_at = now(), contact_name = coalesce(contact_name, nullif(btrim(left(p_name, 120)), '')), updated_at = now() where id = a.id returning * into a;
    end if;
    v_new := true;
  end if;
  if a.blocked then raise exception 'This account is closed. Write to us and we will help.' using errcode = 'P0001'; end if;
  return jsonb_build_object('id', a.id, 'email', a.email, 'name', a.contact_name, 'business_name', a.business_name, 'new', v_new);
end $$;

-- Everything the account page shows, in one read. Null when the account is missing or blocked (the session ends).
create function app.account_data(p_auth uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', ad.id, 'email', ad.email, 'name', ad.contact_name, 'business_name', ad.business_name, 'phone', ad.phone,
    'bookings', (select coalesce(jsonb_agg(x order by x ->> 'created_at' desc), '[]') from (
      select jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status, 'created_at', b.created_at, 'area', a.name, 'run_date', r.run_date,
        'slot_type', st.name, 'quantity', b.quantity, 'estimate_cents', b.estimate_cents, 'artwork_status', b.artwork_status, 'token', b.public_token,
        'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label, 'content_type', f.content_type, 'bytes', f.bytes, 'created_at', f.created_at) order by f.created_at desc), '[]')
                  from app.artwork_file f where f.booking_id = b.id)) x
      from app.slot_booking b join app.slot_type st on st.id = b.slot_type_id left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id
      where b.advertiser_id = ad.id) q))
  from app.advertiser ad where ad.auth_user_id = p_auth and not ad.blocked $$;

-- The account holder changes their own name, business name and phone. Nothing else.
create function app.account_update(p_auth uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_name text := nullif(btrim(left(p ->> 'name', 120)), '');
begin
  if v_name is null then raise exception 'Add your name.' using errcode = 'P0001'; end if;
  update app.advertiser set contact_name = v_name, business_name = nullif(btrim(left(p ->> 'business_name', 160)), ''),
    phone = nullif(btrim(left(p ->> 'phone', 32)), ''), updated_at = now() where auth_user_id = p_auth and not blocked;
  if not found then raise exception 'Sign in again.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- One artwork file is recorded after the server stored it. p_auth is the signed-in advertiser, or p_staff the staff
-- member (the door calls it). The first file moves artwork from missing to received.
create function app.artwork_add(p jsonb, p_auth uuid default null, p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = app as $$
declare b app.slot_booking; v_adv uuid; v_id uuid;
begin
  if (p_auth is null) = (p_staff is null) then raise exception 'Sign in again.' using errcode = 'P0001'; end if;
  select * into b from app.slot_booking where id = (p ->> 'booking_id')::uuid for update;
  if p_auth is not null then
    select id into v_adv from app.advertiser where auth_user_id = p_auth and not blocked;
    if v_adv is null or b.id is null or b.advertiser_id <> v_adv then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  elsif b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001';
  end if;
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
  if p_auth is not null then
    perform app.alert_raise('artwork_received', 'Artwork arrived for ' || b.number, null, '/staff/bookings/' || b.id);
    insert into app.activity (kind, summary, url) values ('artwork', 'Artwork arrived for ' || b.number, '/staff/bookings/' || b.id);
  end if;
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('id', v_id, 'number', b.number);
end $$;

-- May this person open this file? Returns where it is stored, or null. One of p_auth and p_staff is given.
create function app.artwork_file_for(p_id uuid, p_auth uuid default null, p_staff uuid default null) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('storage_key', f.storage_key, 'content_type', f.content_type, 'number', b.number)
  from app.artwork_file f join app.slot_booking b on b.id = f.booking_id
  where f.id = p_id and (
    (p_staff is not null and p_auth is null and exists (select 1 from app.staff s where s.id = p_staff and s.active))
    or (p_auth is not null and p_staff is null and exists (select 1 from app.advertiser a where a.id = b.advertiser_id and a.auth_user_id = p_auth and not a.blocked))) $$;

-- Staff see the files on the booking page.
create function app.staff_artwork(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label, 'content_type', f.content_type, 'bytes', f.bytes, 'created_at', f.created_at,
    'by', case when f.by_staff is not null then coalesce(s.name, 'Staff') else 'Advertiser' end) order by f.created_at desc), '[]')
  from app.artwork_file f left join app.staff s on s.id = f.by_staff where f.booking_id = (p ->> 'id')::uuid $$;

-- The door gains the artwork calls (staff read the list; Sales and Operations add a file).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_read:industries'$o$, $n$when 'staff_read:artwork' then return app.staff_artwork(p);
    when 'staff_do:artwork_add' then return app.artwork_add(p, null, p_staff);
    when 'admin_do:advertiser_block' then
      update app.advertiser set blocked = (p ->> 'blocked')::boolean, updated_at = now() where id = (p ->> 'id')::uuid;
      if not found then raise exception 'That advertiser was not found.' using errcode = 'P0001'; end if;
      return jsonb_build_object('ok', true);
    when 'staff_read:industries'$n$);

revoke all on function app.advertiser_link(uuid, text, text), app.account_data(uuid), app.account_update(uuid, jsonb), app.artwork_add(jsonb, uuid, uuid),
  app.artwork_file_for(uuid, uuid, uuid), app.staff_artwork(jsonb) from public, anon, authenticated;
grant execute on function app.advertiser_link(uuid, text, text), app.account_data(uuid), app.account_update(uuid, jsonb), app.artwork_add(jsonb, uuid, uuid),
  app.artwork_file_for(uuid, uuid, uuid) to service_role;

update app.schema_marker set version = 15, applied_at = now();
