-- The places a distributor's phone sent with a route (0084) are proof for a claim, not a record to keep: they are cleared some
-- time after the route is approved or cancelled. The photos and their times stay.
insert into app.setting (key, value, label, section, is_public) values
  ('route_place_keep_days', '180', 'Days the places on a finished route''s photos are kept before they are cleared', 'runs', false)
on conflict (key) do nothing;
create function app.job_route_places_clear() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare v_old uuid[]; n integer;
begin
  select array_agg(id) into v_old from app.route where status in ('approved', 'cancelled') and updated_at < now() - make_interval(days => greatest(30, app.setting_int('route_place_keep_days', 180)));
  if v_old is null then return 0; end if;
  update app.route_photo set lat = null, lng = null, accuracy_m = null where route_id = any (v_old) and lat is not null;
  get diagnostics n = row_count;
  update app.route_problem set lat = null, lng = null where route_id = any (v_old) and lat is not null;
  update app.route set start_lat = null, start_lng = null where id = any (v_old) and start_lat is not null;
  return n;
end $$;
revoke all on function app.job_route_places_clear() from public, anon, authenticated;
grant execute on function app.job_route_places_clear() to service_role;
update app.schema_marker set version = 85, applied_at = now();
