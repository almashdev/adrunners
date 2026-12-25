-- The campaign landing page: one fast page for one campaign (/c/<slug>). The advertiser writes it on their request page,
-- staff check it once before it goes live, and what people send from it goes to the advertiser by email and on their list.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('landing_on', 'true', 'Advertisers can make a campaign landing page for their slot', 'results', false),
  ('landing_consent', '"I agree that this business may contact me about my message."', 'Words beside the tick box on a campaign landing page form', 'results', false),
  ('landing_enquiry_keep_days', '365', 'Days an enquiry from a campaign landing page is kept before it is deleted', 'results', false)
on conflict (key) do nothing;

create table app.landing_page (
  booking_id uuid primary key references app.slot_booking (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 70),
  status text not null default 'draft' check (status in ('draft', 'review', 'live', 'off')),
  business text not null check (length(business) between 1 and 80),
  headline text not null default '' check (length(headline) <= 90),
  offer text not null default '' check (length(offer) <= 240),
  points jsonb not null default '[]' check (jsonb_typeof(points) = 'array' and jsonb_array_length(points) <= 5),
  offer_code text check (length(offer_code) <= 24),
  hours text check (length(hours) <= 300),
  phone text check (length(phone) <= 32),
  address text check (length(address) <= 160),
  colour text not null default '#125C8C' check (colour ~ '^#[0-9A-Fa-f]{6}$'),
  notify_email text check (length(notify_email) <= 254),
  ends_on date,
  logo_key text check (logo_key ~ '^landing/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(png|jpg)$'),
  photo_key text check (photo_key ~ '^landing/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(png|jpg)$'),
  staff_note text check (length(staff_note) <= 500),
  live jsonb,
  approved_at timestamptz, approved_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index landing_page_approved_by on app.landing_page (approved_by);
create table app.landing_enquiry (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references app.landing_page (booking_id) on delete cascade,
  name text not null check (length(name) between 1 and 120), email text check (length(email) <= 254), phone text check (length(phone) <= 32),
  message text check (length(message) <= 2000), consent_text text not null, created_at timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create index landing_enquiry_booking on app.landing_enquiry (booking_id, created_at desc);
alter table app.landing_page enable row level security;
alter table app.landing_enquiry enable row level security;

create function app.landing_ended(l app.landing_page) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select l.ends_on is not null and l.ends_on < (now() at time zone 'America/Toronto')::date $$;
-- The words and pictures a visitor sees. landing_page.live holds the copy staff checked: that copy is what the public page shows,
-- so an advertiser's change to a live page waits for a check while the page stays up as it was.
create function app.landing_face(l app.landing_page) returns jsonb language sql immutable set search_path = app, pg_temp as $$
  select jsonb_build_object('business', l.business, 'headline', l.headline, 'offer', l.offer, 'points', l.points, 'offer_code', l.offer_code, 'hours', l.hours, 'phone', l.phone, 'address', l.address, 'colour', l.colour,
    'logo', substring(l.logo_key from '[^/]+$'), 'photo', substring(l.photo_key from '[^/]+$'), 'keys', jsonb_build_array(l.logo_key, l.photo_key),
    'notify_email', l.notify_email) $$;   -- never shown (landing_public takes it out), but checked too: enquiries go only to an address staff saw
create function app.landing_json(p_booking uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('slug', l.slug, 'status', l.status, 'ended', app.landing_ended(l), 'checked', l.approved_at is not null, 'waiting', l.status = 'live' and l.live is distinct from app.landing_face(l), 'staff_note', l.staff_note, 'business', l.business, 'headline', l.headline, 'offer', l.offer,
    'points', l.points, 'offer_code', l.offer_code, 'hours', l.hours, 'phone', l.phone, 'address', l.address, 'colour', l.colour, 'notify_email', l.notify_email, 'ends_on', l.ends_on,
    'logo', substring(l.logo_key from '[^/]+$'), 'photo', substring(l.photo_key from '[^/]+$'), 'consent', app.setting_text('landing_consent'), 'updated_at', l.updated_at)
  from app.landing_page l where l.booking_id = p_booking $$;

-- Save the page. The first save makes it. A live page stays up as it was checked while it is edited.
create function app.landing_save(p_booking uuid, p jsonb, p_actor text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; a app.advertiser; l app.landing_page; v_name text; v_points jsonb; v_email text; v_ends date;
begin
  select * into b from app.slot_booking where id = p_booking for update;
  if b.id is null then raise exception 'That request was not found.' using errcode = 'P0001'; end if;
  if b.status = 'cancelled' then raise exception 'This request is cancelled, so it has no campaign page.' using errcode = 'P0001'; end if;
  if not app.setting_bool('landing_on', true) then raise exception 'Campaign pages are not open right now. Write to us and we help.' using errcode = 'P0001'; end if;
  select * into a from app.advertiser where id = b.advertiser_id;
  select * into l from app.landing_page where booking_id = b.id;
  v_name := left(coalesce(nullif(btrim(p ->> 'business'), ''), l.business, a.business_name, a.contact_name, 'Our business'), 80);
  if l.booking_id is null then
    insert into app.landing_page (booking_id, slug, business, phone, notify_email)
    values (b.id, coalesce(nullif(btrim(left(btrim(regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'), '-'), 48), '-'), ''), 'offer') || '-' || (select code from app.scan_link where booking_id = b.id),
            v_name, left(a.phone, 32), a.email);
    if not b.landing_page then update app.slot_booking set landing_page = true where id = b.id; end if;
  end if;
  if p ? 'points' then
    if jsonb_typeof(p -> 'points') <> 'array' then raise exception 'The points could not be read.' using errcode = 'P0001'; end if;
    select coalesce(jsonb_agg(left(btrim(x), 90) order by n), '[]') into v_points from (select x, n from jsonb_array_elements_text(p -> 'points') with ordinality e(x, n) where btrim(x) <> '' limit 5) q;
  end if;
  v_email := app.email_norm(p ->> 'notify_email');
  if v_email is not null and v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  if nullif(btrim(p ->> 'phone'), '') is not null and (p ->> 'phone') !~ '^[0-9+() .x-]{7,32}$' then raise exception 'That phone number does not look right.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'colour', '') is not null and (p ->> 'colour') !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Pick a colour.' using errcode = 'P0001'; end if;
  begin v_ends := nullif(p ->> 'ends_on', '')::date; exception when others then raise exception 'That end date does not look right.' using errcode = 'P0001'; end;
  update app.landing_page set business = v_name,
    headline = case when p ? 'headline' then left(btrim(coalesce(p ->> 'headline', '')), 90) else headline end,
    offer = case when p ? 'offer' then left(btrim(coalesce(p ->> 'offer', '')), 240) else offer end,
    points = coalesce(v_points, points),
    offer_code = case when p ? 'offer_code' then nullif(left(btrim(p ->> 'offer_code'), 24), '') else offer_code end,
    hours = case when p ? 'hours' then nullif(left(btrim(p ->> 'hours'), 300), '') else hours end,
    phone = case when p ? 'phone' then nullif(btrim(p ->> 'phone'), '') else phone end,
    address = case when p ? 'address' then nullif(left(btrim(p ->> 'address'), 160), '') else address end,
    colour = coalesce(nullif(p ->> 'colour', ''), colour),
    notify_email = case when p ? 'notify_email' then v_email else notify_email end,
    ends_on = case when p ? 'ends_on' then v_ends else ends_on end, updated_at = now()
  where booking_id = b.id;
  insert into app.audit_log (actor, action, subject) values (p_actor, 'landing_save', b.id::text);
  perform app.live_bump(array['bookings']);
  return jsonb_build_object('ok', true);
end $$;

-- What happens to the page: publish (staff check every new wording), take down, and the staff answer.
create function app.landing_move(p_booking uuid, p_to text, p_note text, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.landing_page; v_number text; v_status text; v_blocked boolean; v_wait boolean := false;
begin
  select * into l from app.landing_page where booking_id = p_booking for update;
  if l.booking_id is null then raise exception 'Write the page first.' using errcode = 'P0001'; end if;
  select b.number, a.blocked or b.status = 'cancelled' into v_number, v_blocked from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where b.id = p_booking;
  if p_to = 'publish' then
    if v_blocked then raise exception 'This request is closed, so its page cannot go live.' using errcode = 'P0001'; end if;
    if l.headline = '' or l.offer = '' then raise exception 'Add a headline and your offer first.' using errcode = 'P0001'; end if;
    if l.phone is null and l.notify_email is null then raise exception 'Add a phone number or an email address, so people can reach you.' using errcode = 'P0001'; end if;
    v_wait := p_staff is null and l.live is distinct from app.landing_face(l);
    v_status := case when not v_wait or l.status = 'live' then 'live' else 'review' end;
  elsif p_to = 'off' then v_status := 'off';
  elsif p_to = 'back' and p_staff is not null then
    if length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Say what to change.' using errcode = 'P0001'; end if;
    v_status := case when l.status = 'live' then 'live' else 'draft' end;   -- changes to a live page go back, the page stays
  else raise exception 'That action is not available.' using errcode = 'P0001';
  end if;
  update app.landing_page set status = v_status, staff_note = case when p_to = 'back' then left(btrim(p_note), 500) when p_to = 'publish' then null else staff_note end,
    live = case when p_to = 'publish' and not v_wait then app.landing_face(l) when v_status = 'draft' or (v_status = 'off' and p_staff is not null) then null else live end,   -- what staff take down or send back is checked again
    approved_at = case when v_status = 'draft' then null when v_status = 'live' then coalesce(approved_at, now()) else approved_at end,
    approved_by = case when v_status = 'draft' then null when v_status = 'live' and approved_at is null then p_staff else approved_by end, updated_at = now() where booking_id = p_booking;
  if v_wait then perform app.todo_open('landing_check', p_booking, case when v_status = 'live' then 'Check the changes to the campaign page of ' else 'Check the campaign page of ' end || v_number, 'sales', '/staff/bookings/' || p_booking || '#results', null, 1);
  else perform app.todo_close('landing_check', p_booking); end if;
  -- a page that goes live is where the QR code leads, unless the advertiser already set their own address
  if v_status = 'live' then update app.scan_link set target = 'page', updated_at = now() where booking_id = p_booking and url is null; end if;
  if p_to = 'back' then perform app.notify('advertiser_landing_changes', p_booking, jsonb_build_object('note', left(btrim(p_note), 500)), false, 'advertiser', 'landback:' || p_booking || ':' || floor(extract(epoch from clock_timestamp())));
  elsif v_status = 'live' and l.approved_at is null then perform app.notify('advertiser_landing_live', p_booking, jsonb_build_object('slug', l.slug), false, 'advertiser', 'landlive:' || p_booking); end if;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(p_staff::text, 'advertiser'), 'landing_move', p_booking::text, jsonb_build_object('to', v_status));
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', 'Campaign page of ' || v_number || case when p_to = 'back' then ' went back for changes' when v_wait then ' is waiting for a check' when v_status = 'live' then ' is live' else ' is taken down' end,
    '/staff/bookings/' || p_booking, p_staff::text);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'status', v_status, 'waiting', v_wait);
end $$;
create function app.landing_image_save(p_booking uuid, p_which text, p_key text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_old text;
begin
  if p_which not in ('logo', 'photo') then raise exception 'That picture is not on the page.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.landing_page where booking_id = p_booking) then perform app.landing_save(p_booking, '{}'::jsonb, 'advertiser'); end if;
  select case p_which when 'logo' then logo_key else photo_key end into v_old from app.landing_page where booking_id = p_booking for update;
  update app.landing_page set logo_key = case when p_which = 'logo' then p_key else logo_key end, photo_key = case when p_which = 'photo' then p_key else photo_key end, updated_at = now() where booking_id = p_booking;
  return jsonb_build_object('ok', true, 'replaced', case when not coalesce((select live -> 'keys' ? v_old from app.landing_page where booking_id = p_booking), false) then v_old end);   -- the page still shows it until the change is checked
end $$;

-- Private-link doors (the advertiser) and the staff door share the functions above.
create function app.landing_act(p_token text, p_what text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.booking_by_token(p_token); r jsonb;
begin
  r := case p_what when 'save' then app.landing_save(v, p, 'advertiser') when 'publish' then app.landing_move(v, 'publish', null, null) when 'off' then app.landing_move(v, 'off', null, null)
    when 'image' then app.landing_image_save(v, p ->> 'which', nullif(p ->> 'key', '')) end;
  -- a change to a live page goes to staff by itself
  if p_what in ('save', 'image') and exists (select 1 from app.landing_page where booking_id = v and status = 'live') then r := r || app.landing_move(v, 'publish', null, null); end if;
  return r;
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:booking_note' then$o$,
  $n$    when 'staff_do:landing_save' then return app.landing_save((p ->> 'id')::uuid, p, p_staff::text);
    when 'staff_do:landing_move' then
      if p ->> 'to' = 'publish' and p ? 'pictures' and p ->> 'pictures' is distinct from (select coalesce(substring(l.logo_key from '[^/]+$'), '') || '|' || coalesce(substring(l.photo_key from '[^/]+$'), '') from app.landing_page l where l.booking_id = (p ->> 'id')::uuid for update) then
        raise exception 'A picture changed while you were looking. Look at the page again, then approve it.' using errcode = 'P0001';
      end if;
      return app.landing_move((p ->> 'id')::uuid, p ->> 'to', p ->> 'note', p_staff);
    when 'staff_do:landing_image' then return app.landing_image_save((p ->> 'id')::uuid, p ->> 'which', nullif(p ->> 'key', ''));
    when 'staff_do:booking_note' then$n$);

-- The public page: facts only when it is live. An ended page answers with the name and nothing else.
create function app.landing_public(p_slug text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when app.landing_ended(l) then jsonb_build_object('ended', true, 'business', l.live -> 'business', 'colour', l.live -> 'colour', 'phone', l.live -> 'phone')
    else (app.landing_json(l.booking_id) || l.live) - array['notify_email', 'staff_note', 'checked', 'waiting', 'updated_at', 'keys'] end
  from app.landing_page l join app.slot_booking b on b.id = l.booking_id join app.advertiser a on a.id = b.advertiser_id
  where l.slug = p_slug and l.status = 'live' and b.status <> 'cancelled' and not a.blocked $$;
create function app.landing_live(p_slug text) returns uuid language sql stable security definer set search_path = app, pg_temp as $$
  select l.booking_id from app.landing_page l join app.slot_booking b on b.id = l.booking_id join app.advertiser a on a.id = b.advertiser_id
  where l.slug = p_slug and l.status = 'live' and not app.landing_ended(l) and b.status <> 'cancelled' and not a.blocked $$;
create function app.landing_tap(p_slug text, p_kind text, p_device text, p_visitor text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.landing_live(p_slug);
begin if v is not null and p_kind in ('view', 'call', 'directions') then perform app.result_hit(v, p_kind, p_device, p_visitor); end if; end $$;
-- The file behind a picture name on a page (the name is a random id, so it opens only for someone who has the page).
create function app.landing_image_key(p_slug text, p_file text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select distinct k from app.landing_page l join app.slot_booking b on b.id = l.booking_id and b.status <> 'cancelled' join app.advertiser a on a.id = b.advertiser_id and not a.blocked,
    unnest(array[l.logo_key, l.photo_key, l.live -> 'keys' ->> 0, l.live -> 'keys' ->> 1]) k where l.slug = p_slug and k like '%/' || p_file and p_file ~ '^[0-9a-f-]{36}\.(png|jpg)$' $$;

create function app.landing_enquire(p_slug text, p jsonb, p_device text, p_visitor text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.landing_live(p_slug); v_name text := nullif(btrim(left(p ->> 'name', 120)), ''); v_email text := app.email_norm(p ->> 'email'); v_phone text := nullif(btrim(left(p ->> 'phone', 32)), ''); v_id uuid;
begin
  if v is null then raise exception 'This offer has ended, so the form is closed.' using errcode = 'P0001'; end if;
  if v_name is null then raise exception 'Add your name.' using errcode = 'P0001'; end if;
  if v_email is null and v_phone is null then raise exception 'Add an email address or a phone number.' using errcode = 'P0001'; end if;
  if v_email is not null and v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'That email address does not look right.' using errcode = 'P0001'; end if;
  if v_phone is not null and v_phone !~ '^[0-9+() .x-]{7,32}$' then raise exception 'That phone number does not look right.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'consent')::boolean, false) is not true then raise exception 'Tick the box so the business may answer you.' using errcode = 'P0001'; end if;
  -- the same person twice in ten minutes is one enquiry
  if exists (select 1 from app.landing_enquiry e where e.booking_id = v and e.created_at > now() - interval '10 minutes' and (e.email = v_email or e.phone = v_phone)) then return jsonb_build_object('ok', true); end if;
  insert into app.landing_enquiry (booking_id, name, email, phone, message, consent_text) values (v, v_name, v_email, v_phone, nullif(btrim(left(p ->> 'message', 2000)), ''), coalesce(app.setting_text('landing_consent'), ''))
  returning id into v_id;
  perform app.result_hit(v, 'enquiry', p_device, p_visitor);
  perform app.notify('advertiser_landing_enquiry', v, jsonb_strip_nulls(jsonb_build_object('enquirer', v_name, 'enquirer_email', v_email, 'enquirer_phone', v_phone, 'note', left(btrim(p ->> 'message'), 2000),
    'send_to', (select live ->> 'notify_email' from app.landing_page where booking_id = v))), false, 'advertiser', 'enq:' || v_id);
  return jsonb_build_object('ok', true);
end $$;
-- an enquiry goes to the address on the page when the advertiser set another one there
select pg_temp.patch_fn('app.notices_due(integer)'::regprocedure, $o$ else ad.email end,$o$, $n$ when n.code = 'advertiser_landing_enquiry' then coalesce(n.vars ->> 'send_to', ad.email) else ad.email end,$n$);

-- the QR code may lead to the page
select pg_temp.patch_fn('app.scan_go(text, boolean, text, text)'::regprocedure, $o$ and app.link_problem(l.url) is null then l.url end);$o$, $n$ and app.link_problem(l.url) is null then l.url end,
    'slug', (select g.slug from app.landing_page g where g.booking_id = b.id and g.status = 'live' and v_open));$n$);

-- a page taken down does not strand the people who scan: they go to the advertiser's own address when there is one
select pg_temp.patch_fn('app.scan_go(text, boolean, text, text)'::regprocedure, $o$and l.target = 'url' and$o$, $n$and (l.target = 'url' or not exists (select 1 from app.landing_page g where g.booking_id = b.id and g.status = 'live')) and$n$);

-- Email choices: results and enquiries are one topic an advertiser may switch off.
insert into app.notify_topic (audience, topic, label, hint, locked, channels, sort) values
  ('advertiser', 'results', 'Results and enquiries', 'Messages from your campaign page, and how your door hanger did.', false, '{email,push}', 10) on conflict do nothing;
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$      when p_code in ('advertiser_run_started', 'advertiser_run_done') then 'runs'$o$, $n$      when p_code in ('advertiser_run_started', 'advertiser_run_done') then 'runs'
      when p_code like 'advertiser\_landing\_%' or p_code like 'advertiser\_results\_%' then 'results'$n$);

-- closing an account takes its pages and the people who wrote through them with it
select pg_temp.patch_fn('app.account_delete(uuid, jsonb)'::regprocedure, $o$  delete from app.payment_customer where party_id = ad.id;$o$, $n$  delete from app.payment_customer where party_id = ad.id;
  delete from app.landing_page where booking_id in (select id from app.slot_booking where advertiser_id = ad.id);
  update app.scan_link set url = null, target = 'url', updated_at = now() where booking_id in (select id from app.slot_booking where advertiser_id = ad.id);
  update app.notice set vars = '{}'::jsonb where advertiser_id = ad.id and code = 'advertiser_landing_enquiry';$n$);

revoke all on function app.landing_ended(app.landing_page), app.landing_face(app.landing_page), app.landing_json(uuid), app.landing_save(uuid, jsonb, text), app.landing_move(uuid, text, text, uuid), app.landing_image_save(uuid, text, text), app.landing_act(text, text, jsonb),
  app.landing_public(text), app.landing_live(text), app.landing_tap(text, text, text, text), app.landing_image_key(text, text), app.landing_enquire(text, jsonb, text, text) from public, anon, authenticated, service_role;
grant execute on function app.landing_act(text, text, jsonb), app.landing_public(text), app.landing_tap(text, text, text, text), app.landing_image_key(text, text), app.landing_enquire(text, jsonb, text, text) to service_role;
update app.schema_marker set version = 90, applied_at = now();
