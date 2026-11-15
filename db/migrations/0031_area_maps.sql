-- Area coverage maps, ported from the earlier GitHub branch claude/improve-design-animations-Te3ht (its
-- adrunners_zone_maps table and admin zone page): an Admin uploads a map of the streets an area's runs cover (PNG,
-- JPEG or PDF), and the area page shows it to advertisers. One map per area; a new upload replaces the old one.
-- The bytes stay in the server's own storage; the public route asks app.area_map_for for the key of an active area.

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.area
  add column map_key        text check (map_key ~ '^area-maps/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(png|jpg|pdf)$'),
  add column map_type       text check (map_type in ('image/png', 'image/jpeg', 'application/pdf')),
  add column map_label      text check (char_length(map_label) <= 120),
  add column map_updated_at timestamptz,
  add constraint area_map_whole check ((map_key is null) = (map_type is null) and (map_key is null) = (map_updated_at is null));

-- Set or replace an area's map (Admin, through the door). Returns the key it replaced, so the server deletes those bytes.
create function app.area_map_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_old text; v_name text;
begin
  if coalesce(p ->> 'content_type', '') not in ('image/png', 'image/jpeg', 'application/pdf') then raise exception 'Upload a PNG, a JPEG or a PDF.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'bytes')::integer, 0) > 25 * 1048576 then raise exception 'That file is too large.' using errcode = 'P0001'; end if;
  select map_key, name into v_old, v_name from app.area where id = (p ->> 'id')::uuid for update;
  if v_name is null then raise exception 'That area was not found.' using errcode = 'P0001'; end if;
  update app.area set map_key = p ->> 'storage_key', map_type = p ->> 'content_type',
    map_label = nullif(left(btrim(coalesce(p ->> 'label', '')), 120), ''), map_updated_at = now(), updated_at = now()
  where id = (p ->> 'id')::uuid;
  perform app.live_bump(array['settings']);
  return jsonb_build_object('ok', true, 'replaced', v_old);
end $$;

-- Take an area's map off the site. Returns the key, so the server deletes those bytes.
create function app.area_map_clear(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_old text;
begin
  select map_key into v_old from app.area where id = (p ->> 'id')::uuid for update;
  update app.area set map_key = null, map_type = null, map_label = null, map_updated_at = null, updated_at = now() where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That area was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['settings']);
  return jsonb_build_object('ok', true, 'replaced', v_old);
end $$;

-- The public map of an active area, by its address. Nothing for a switched-off area or an area without a map.
create function app.area_map_for(p_slug text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('storage_key', map_key, 'content_type', map_type, 'slug', slug)
  from app.area where slug = p_slug and active and map_key is not null $$;

revoke all on function app.area_map_set(jsonb), app.area_map_clear(jsonb), app.area_map_for(text) from public, anon, authenticated;
grant execute on function app.area_map_for(text) to service_role;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'admin_do:staff_active' then$o$,
  $n$when 'admin_do:area_map_set' then return app.area_map_set(p);
    when 'admin_do:area_map_clear' then return app.area_map_clear(p);
    when 'admin_do:staff_active' then$n$);

-- The public site data and the Admin settings read carry the map (never the storage key on the public side).
select pg_temp.patch_fn('app.site_data()'::regprocedure, $o$'updated_at', a.updated_at,$o$,
  $n$'updated_at', a.updated_at,
        'map', case when a.map_key is null then null else jsonb_build_object('type', a.map_type, 'label', a.map_label, 'v', extract(epoch from a.map_updated_at)::bigint) end,$n$);
select pg_temp.patch_fn('app.admin_settings()'::regprocedure, $o$'data_source', data_source, 'active', active)$o$,
  $n$'data_source', data_source, 'active', active, 'map_type', map_type, 'map_label', map_label, 'map_updated_at', map_updated_at)$n$);

update app.schema_marker set version = 31, applied_at = now();
