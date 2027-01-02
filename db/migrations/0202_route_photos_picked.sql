-- 0202 Several route photos at once, from the camera or the gallery (almash REQ-150). See docs/changes/0202_route_photos_picked.md.
-- A photo picked from the gallery says so, keeps the time inside the file, and is refused when that time is before the route began. Before, its time was silently set to now.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql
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


alter table app.route_photo add column picked boolean not null default false;
comment on column app.route_photo.picked is 'Picked from the gallery, not taken on the page. taken_at is the time in the file, or when it arrived when the file has none.';
select pg_temp.patch_fn('app.route_photo_add(text,jsonb)'::regprocedure, $o$  if v_at is null or v_at >$o$, $n$  if p ->> 'picked' = 'true' and v_at < r.started_at - interval '1 hour' then return jsonb_build_object('state', 'early'); end if;
  if v_at is null or v_at >$n$);
select pg_temp.patch_fn('app.route_photo_add(text,jsonb)'::regprocedure, $o$storage_key, bytes, sha256)$o$, $n$storage_key, bytes, sha256, picked)$n$);
select pg_temp.patch_fn('app.route_photo_add(text,jsonb)'::regprocedure, $o$p ->> 'sha256')
  on conflict$o$, $n$p ->> 'sha256', coalesce(p ->> 'picked', '') = 'true')
  on conflict$n$);
select pg_temp.patch_fn('app.route_view(jsonb)'::regprocedure, $o$'seen_before', exists$o$, $n$'picked', f.picked, 'seen_before', exists$n$);

update app.schema_marker set version = 202, applied_at = now();
