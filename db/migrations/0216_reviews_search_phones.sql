-- 0216 Published reviews on the site, a search of your own records, and a customer's phone number by role (almash REQ-150:
-- contact-masking-by-role, global-search). See docs/changes/0216_reviews_search_phones.md.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_site_round.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;
-- ---- 1. reviews. Null while none is published. The average counts every review we got, also the ones that are not shown, so it is
-- never better than the truth. No name of a person or a business; words with an address, a number or a link in them stay out.
create function app.reviews_public() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select 1 from app.review where status = 'published') then jsonb_build_object(
    'average', (select round(avg(rating), 1) from app.review), 'count', (select count(*) from app.review), 'shown', (select count(*) from app.review where status = 'published'),
    'rows', (select jsonb_agg(x.r order by x.created_at desc) from (select rv.created_at, jsonb_build_object('rating', rv.rating, 'area', a.name, 'industry', nullif(i.name, 'Other'), 'on', (rv.created_at at time zone 'America/Toronto')::date,
        'body', case when rv.body !~* '(@|https?:|www\.|\.(com|ca|net|org)\M)' and rv.body !~ '(\d[^\d\n]{0,2}){7,}' then rv.body end) as r
      from app.review rv join app.slot_booking b on b.id = rv.booking_id left join app.area a on a.id = b.area_id left join app.industry i on i.id = b.industry_id
      where rv.status = 'published' order by rv.created_at desc limit 60) x)) end $$;
revoke all on function app.reviews_public() from public, anon, authenticated, service_role;
grant execute on function app.reviews_public() to service_role;
select pg_temp.patch_fn('app.site_data()'::regprocedure, $o$'run_news_open',$o$, $n$'reviews_shown', exists (select 1 from app.review where status = 'published'), 'run_news_open',$n$);

-- Four and five stars were published by themselves, before any review could show on the site. Now an Admin presses Publish first.
select pg_temp.patch_fn('app.review_submit(text, jsonb)'::regprocedure, $o$case when v_rating >= 4 then 'published' else 'private' end$o$, $n$'private'$n$);
update app.review set status = 'private' where status = 'published';

-- ---- 2. an advertiser finds their own requests, invoices, proofs and runs. The account is the one of the sign-in, never one from the page.
create function app.account_search(p_auth uuid, p_q text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare ad app.advertiser; v text := lower(btrim(left(coalesce(p_q, ''), 60))); v_like text;
begin
  select * into ad from app.advertiser where auth_user_id = p_auth and not blocked and deleted_at is null;
  if ad.id is null or length(v) < 2 then return '[]'; end if;
  v_like := '%' || replace(replace(replace(v, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return (with b as materialized (select b.*, a.name as area, r.run_date, r.status as run_status, st.name as slot, i.name as trade, lower(to_char(r.run_date, 'FMMonth FMDD, YYYY')) as day
      from app.slot_booking b join app.slot_type st on st.id = b.slot_type_id left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id left join app.industry i on i.id = b.industry_id where b.advertiser_id = ad.id),
    hit as (
      (select 1 as o, b.created_at as at, 'requests' as kind, 'Request ' || b.number as title, concat_ws(', ', app.status_word(b.status), b.area, b.slot) as sub, '/my-request/' || b.public_token as href from b
        where lower(concat_ws(' ', 'request', b.number, b.area, b.slot, b.trade, app.status_word(b.status), b.message)) like v_like order by b.created_at desc limit 8)
      union all (select 2, b.created_at, 'invoices', (case when b.paid_at is null then 'Invoice ' else 'Receipt ' end) || b.number, app.money_text(b.quote_cents + coalesce(b.tax_cents, 0)), '/my-request/' || b.public_token || '#quote' from b
        where b.quote_cents is not null and lower(concat_ws(' ', 'invoice receipt', b.number, b.area)) like v_like order by b.created_at desc limit 8)
      union all (select 2, i.created_at, 'invoices', 'Invoice ' || i.number, app.money_text(i.total_cents), '/invoice/' || i.public_token from app.invoice i
        where i.sent_at is not null and (i.advertiser_id = ad.id or i.email = any (app.advertiser_proven(ad.id))) and lower(concat_ws(' ', 'invoice', i.number, i.bill_to, i.note)) like v_like order by i.created_at desc limit 8)
      union all (select 3, f.created_at, 'proofs', coalesce(nullif(f.label, ''), 'Artwork file'), 'Request ' || b.number, '/my-request/' || b.public_token || '#proof-h' from b join app.artwork_file f on f.booking_id = b.id
        where lower(concat_ws(' ', 'proof artwork file', f.label, b.number, b.area)) like v_like order by f.created_at desc limit 8)
      union all (select 4, b.run_date::timestamptz, 'runs', b.area || ', ' || to_char(b.run_date, 'FMMonth FMDD, YYYY'), concat_ws(', ', app.status_word(b.run_status), 'request ' || b.number), '/my-request/' || b.public_token from b
        where b.run_date is not null and b.status <> 'cancelled' and lower(concat_ws(' ', 'run', b.area, b.day, b.run_date, b.number)) like v_like order by b.run_date desc limit 8))
    select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'sub', sub, 'href', href) order by o, at desc), '[]') from hit);
end $$;
revoke all on function app.account_search(uuid, text) from public, anon, authenticated, service_role;
grant execute on function app.account_search(uuid, text) to service_role;

-- ---- 3. phone numbers. Admin and Sales read them. Finance and Operations read the last four digits, unless the record is theirs:
-- they own it, or it is a booked slot on a run that Operations work on now. The Call button needs no number on the screen.
create function app._phone_mine(p_staff uuid, p_role text, p_kind text, p_id uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(case p_kind
    when 'booking' then (select b.assignee_staff_id is not distinct from p_staff or p_role = 'ops' and b.status in ('booked', 'artwork_ok', 'printed') and r.status in ('planned', 'printing', 'out') from app.slot_booking b left join app.run r on r.id = b.run_id where b.id = p_id)
    when 'advertiser' then exists (select 1 from app.slot_booking b where b.advertiser_id = p_id and app._phone_mine(p_staff, p_role, 'booking', b.id)) or exists (select 1 from app.lead l where l.advertiser_id = p_id and l.owner_id = p_staff)
    when 'lead' then (select l.owner_id is not distinct from p_staff from app.lead l where l.id = p_id) or exists (select 1 from app.slot_booking b where b.lead_id = p_id and app._phone_mine(p_staff, p_role, 'booking', b.id))
    when 'waitlist' then (select app._phone_mine(p_staff, p_role, 'booking', w.booking_id) from app.waitlist w where w.id = p_id)
    when 'chat' then (select c.assigned_to is not distinct from p_staff from app.chat_conversation c where c.id = p_id)
    when 'thread' then exists (select 1 from app.phone_message m where m.thread_id = p_id and m.sent_by = p_staff)
      or exists (select 1 from app.phone_thread t cross join lateral app.phone_person(t.phone) p where t.id = p_id and (app._phone_mine(p_staff, p_role, 'advertiser', (p ->> 'advertiser_id')::uuid)
           or exists (select 1 from jsonb_array_elements(p -> 'items') i where i ->> 'kind' = 'lead' and app._phone_mine(p_staff, p_role, 'lead', (i ->> 'id')::uuid))))
    end, false) $$;
create function app._phone_hides(p_staff uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select s.role from app.staff s where s.id = p_staff and not s.owner and s.role in ('ops', 'finance') $$;
/* The number as this person may read it. Null staff: the database itself asks. */
create function app._phone_for(p_staff uuid, p_kind text, p_id uuid, p_phone text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_phone is null or p_phone = '' or app._phone_hides(p_staff) is null or app._phone_mine(p_staff, app._phone_hides(p_staff), p_kind, p_id) then p_phone
    else 'Ends in ' || right(regexp_replace(p_phone, '\D', '', 'g'), 4) end $$;
create function app._me() returns uuid language sql stable set search_path = app, pg_temp as $$ select nullif(current_setting('app.staff_id', true), '')::uuid $$;

select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$'phone', l.phone,$o$, $n$'phone', app._phone_for(app._me(), 'lead', l.id, l.phone),$n$);
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$'phone', ad.phone,$o$, $n$'phone', app._phone_for(app._me(), 'booking', b.id, ad.phone),$n$);
select pg_temp.patch_fn('app.staff_advertiser(jsonb)'::regprocedure, $o$'phone', a.phone,$o$, $n$'phone', app._phone_for(app._me(), 'advertiser', a.id, a.phone),$n$);
select pg_temp.patch_fn('app.staff_advertisers(jsonb)'::regprocedure, $o$'phone', a.phone,$o$, $n$'phone', app._phone_for(app._me(), 'advertiser', a.id, a.phone),$n$);
select pg_temp.patch_fn('app.staff_waitlist()'::regprocedure, $o$'phone', w.phone,$o$, $n$'phone', app._phone_for(app._me(), 'waitlist', w.id, w.phone),$n$);
select pg_temp.patch_fn('app.staff_threads()'::regprocedure, $o$'phone', t.phone,$o$, $n$'phone', app._phone_for(app._me(), 'thread', t.id, t.phone),$n$);
select pg_temp.patch_fn('app.staff_thread(jsonb)'::regprocedure, $o$'phone', t.phone,$o$, $n$'phone', app._phone_for(app._me(), 'thread', t.id, t.phone),$n$);
select pg_temp.patch_fn('app.staff_calls(uuid)'::regprocedure, $o$'number', t.phone,$o$, $n$'number', app._phone_for(p_staff, 'thread', t.id, t.phone),$n$);
select pg_temp.patch_fn('app.chat_inbox(uuid, jsonb)'::regprocedure, $o$'phone', c.phone,$o$, $n$'phone', app._phone_for(p_by, 'chat', c.id, c.phone),$n$);
select pg_temp.patch_fn('app.chat_thread(uuid, jsonb)'::regprocedure, $o$'phone', c.phone,$o$, $n$'phone', app._phone_for(p_by, 'chat', c.id, c.phone),$n$);

-- the inbox: a conversation that is theirs shows the number, and a row that has only a number for a name shows its last digits
create function app._inbox_phones(p_staff uuid, v jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_role text := app._phone_hides(p_staff); v_key text := coalesce(v ->> 'person', case when v ->> 'lead' is not null then 'lead:' || (v ->> 'lead') end); v_hide text := '^\+?[0-9 ().-]{7,}$';
begin
  if v_role is null or jsonb_typeof(v) <> 'object' then return v; end if;
  if v ? 'rows' then
    return jsonb_set(v, '{rows}', (select coalesce(jsonb_agg(case when r ->> 'name' ~ v_hide then r || jsonb_build_object('name', 'Ends in ' || right(regexp_replace(r ->> 'name', '\D', '', 'g'), 4)) else r end order by o), '[]') from jsonb_array_elements(v -> 'rows') with ordinality x(r, o)));
  end if;
  if coalesce((v ->> 'mine')::boolean, false) or split_part(v_key, ':', 1) in ('customer', 'lead') and app._phone_mine(p_staff, v_role, case split_part(v_key, ':', 1) when 'customer' then 'advertiser' else 'lead' end, split_part(v_key, ':', 2)::uuid) then return v; end if;
  -- the way to answer by text names the number too
  if jsonb_typeof(v -> 'ways') = 'array' then
    v := jsonb_set(v, '{ways}', (select coalesce(jsonb_agg(case when w ->> 'channel' = 'text' and w ->> 'to' is not null then w || jsonb_build_object('to', 'Ends in ' || right(regexp_replace(w ->> 'to', '\D', '', 'g'), 4)) else w end order by o), '[]') from jsonb_array_elements(v -> 'ways') with ordinality x(w, o)));
  end if;
  if v ->> 'phone' is not null then v := v || jsonb_build_object('phone', 'Ends in ' || right(regexp_replace(v ->> 'phone', '\D', '', 'g'), 4)); end if;
  if v ->> 'name' ~ v_hide then v := v || jsonb_build_object('name', 'Ends in ' || right(regexp_replace(v ->> 'name', '\D', '', 'g'), 4)); end if;
  if v #>> '{card,phone}' is not null then v := jsonb_set(v, '{card,phone}', to_jsonb('Ends in ' || right(regexp_replace(v #>> '{card,phone}', '\D', '', 'g'), 4))); end if;
  if v #>> '{card,label}' ~ v_hide then v := jsonb_set(v, '{card,label}', v #> '{card,phone}'); end if;
  return v;
end $$;

-- Unanswered and its dry run name a caller by their number, and say where a text goes
create function app._wait_phones(p_staff uuid, v jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_hide text := '^\+?[0-9 ().-]{7,}$';
begin
  if app._phone_hides(p_staff) is null then return v; end if;
  return (select coalesce(jsonb_agg(r || case when r ->> 'name' ~ v_hide then jsonb_build_object('name', app._phone_for(p_staff, k.kind, k.id, r ->> 'name')) else '{}' end
        || case when r ->> 'to' ~ v_hide then jsonb_build_object('to', app._phone_for(p_staff, k.kind, k.id, r ->> 'to')) else '{}' end order by o), '[]')
    from jsonb_array_elements(v) with ordinality x(r, o)
    cross join lateral (select case when r ->> 'kind' = 'lead' then 'lead' else 'thread' end as kind,
        case r ->> 'kind' when 'missed_call' then (select c.thread_id from app.phone_call c where c.id::text = r ->> 'id') when 'chat' then null else (r ->> 'id')::uuid end as id) k);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$return app.unanswered_list();$o$,
  $n$return (select u || jsonb_build_object('rows', app._wait_phones(p_staff, u -> 'rows')) from app.unanswered_list() u);$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$return app.answer_batch(p_staff);$o$, $n$return app._wait_phones(p_staff, app.answer_batch(p_staff));$n$);

-- "Show the number": for one record, written down with who and when
create function app.phone_show(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid := case when p ->> 'id' ~ '^[0-9a-f-]{36}$' then (p ->> 'id')::uuid end; v_phone text;
begin
  v_phone := case p ->> 'kind' when 'booking' then (select a.phone from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where b.id = v_id) when 'advertiser' then (select a.phone from app.advertiser a where a.id = v_id)
    when 'lead' then (select l.phone from app.lead l where l.id = v_id and app.lead_seen(l.owner_id)) when 'waitlist' then (select w.phone from app.waitlist w where w.id = v_id) when 'thread' then (select t.phone from app.phone_thread t where t.id = v_id) end;
  if v_phone is null then raise exception 'There is no phone number here.' using errcode = 'P0002'; end if;
  if not app.rate_check('phone-show:' || p_staff, 60, '1 hour') then raise exception 'That is a lot of numbers in one hour. Use the Call button, or ask an Admin.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'phone.show', (p ->> 'kind') || ':' || v_id, '{}');
  return jsonb_build_object('ok', true, 'message', regexp_replace(v_phone, '^\+1(\d{3})(\d{3})(\d{4})$', '(\1) \2-\3'));
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$then return app.inbox_read(p_staff, p);$o$, $n$then return app._inbox_phones(p_staff, app.inbox_read(p_staff, p));
    when 'staff_do:phone_show' then return app.phone_show(p, p_staff);$n$);
-- a read-only role may ask too: it changes nothing but the log
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$'release_seen_mark', 'alert_read',$o$, $n$'release_seen_mark', 'phone_show', 'alert_read',$n$);
revoke all on function app._phone_mine(uuid, text, text, uuid), app._phone_hides(uuid), app._phone_for(uuid, text, uuid, text), app._me(), app._inbox_phones(uuid, jsonb), app._wait_phones(uuid, jsonb), app.phone_show(jsonb, uuid) from public, anon, authenticated, service_role;
update app.schema_marker set version = 216, applied_at = now();
