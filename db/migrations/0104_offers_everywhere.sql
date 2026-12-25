-- Every offer on every page, and Toronto (almash REQ-012, docs/seo/keywords.md gaps 2 and 4).
--  1. The area pages name both products. A text an Admin changed is kept: only the first wording is replaced.
--  2. Toronto answers with the runs of the part of the city we deliver to. The page says which part ("part" is true when
--     the delivery area is a part of the place and not a municipality of its own), so it never claims the whole city.
update app.area set headline = 'Door Hanger and Flyer Campaigns in ' || name, updated_at = now() where headline = 'Door Hanger Campaigns in ' || name;
update app.area set meta_title = 'Flyer and Door Hanger Delivery in ' || name || ' | AdRunners', updated_at = now() where meta_title = 'Door Hanger Marketing in ' || name || ' | AdRunners';
update app.area set meta_description = 'Door hanger and flyer printing and door-to-door delivery in ' || name || '. Reach local households with one done-for-you campaign from AdRunners.', updated_at = now()
  where meta_description = 'Targeted door hanger printing and distribution in ' || name || '. Reach local households with a done-for-you campaign from AdRunners.';

insert into app.place_area (place_slug, area_id) select 'toronto', a.id from app.area a
  where a.slug = 'etobicoke' and exists (select 1 from app.place where slug = 'toronto') and not exists (select 1 from app.place_area where place_slug = 'toronto');
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.seo_page(text, text, text)'::regprocedure, $o$jsonb_build_object('page_slug', pl.slug, 'area_slug', v_area));$o$,
  $n$jsonb_build_object('page_slug', pl.slug, 'area_slug', v_area, 'part', not exists (select 1 from app.place where slug = v_area)));$n$);

--  3. A customer who brings their own pieces (app.own_prints, 0094) has no artwork for us to get: no reminder, no To do and
--     no count. "Book the next run" keeps the choice, and the customer's pages know it.
select pg_temp.patch_fn('app.request_again(text)'::regprocedure, $o$'landing_page', b.landing_page,$o$, $n$'landing_page', b.landing_page, 'own_prints', app.own_prints(b),$n$);
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$'proof_note', b.proof_note,$o$, $n$'proof_note', b.proof_note, 'own_prints', app.own_prints(b),$n$);
select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $o$'artwork_status', b.artwork_status,$o$, $n$'artwork_status', b.artwork_status, 'own_prints', app.own_prints(b),$n$);
select pg_temp.patch_fn('app.staff_bookings(jsonb)'::regprocedure, $o$'artwork_status', b.artwork_status,$o$, $n$'artwork_status', b.artwork_status, 'own_prints', app.own_prints(b),$n$);
select pg_temp.patch_fn('app.pay_view_slot(text)'::regprocedure, $o$'terms_version', b.terms_version,$o$, $n$'terms_version', b.terms_version, 'own_prints', app.own_prints(b),$n$);
select pg_temp.patch_fn('app.notices_due(integer)'::regprocedure, $o$'proof_note', b.proof_note,$o$, $n$'proof_note', b.proof_note, 'own_prints', b.id is not null and app.own_prints(b),$n$);
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure, $o$sb.artwork_status = 'missing' and$o$, $n$sb.artwork_status = 'missing' and not app.own_prints(sb) and$n$);
select pg_temp.patch_fn('app.slot_booking_todos()'::regprocedure, $o$new.artwork_status = 'missing' then$o$, $n$new.artwork_status = 'missing' and not app.own_prints(new) then$n$);
select pg_temp.patch_fn('app.slot_booking_guard()'::regprocedure, $o$if new.artwork_status = 'missing' then$o$, $n$if new.artwork_status = 'missing' and not app.own_prints(new) then$n$);
select pg_temp.patch_fn('app.staff_overview()'::regprocedure, $o$from app.slot_booking where status = 'booked' and artwork_status = 'missing')$o$,
  $n$from app.slot_booking k where k.status = 'booked' and k.artwork_status = 'missing' and not app.own_prints(k))$n$);
select pg_temp.patch_fn('app.digest_lines(text)'::regprocedure, $o$from app.slot_booking where status = 'booked' and artwork_status = 'missing')$o$,
  $n$from app.slot_booking k where k.status = 'booked' and k.artwork_status = 'missing' and not app.own_prints(k))$n$);
update app.schema_marker set version = 104, applied_at = now();
