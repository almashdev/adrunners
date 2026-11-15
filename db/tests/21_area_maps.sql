-- Area coverage maps: only an Admin sets or takes off a map, the type is limited, a replaced key comes back so the
-- server deletes those bytes, and the public read shows only an active area's map (never the key in site data).
select test.suite('21_area_maps');
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-0000000000d1', 'maps-admin@example.test', 'Mia Maps', 'admin', false),
  ('00000000-0000-0000-0000-0000000000d2', 'maps-sales@example.test', 'Sam Maps', 'sales', false) on conflict (id) do nothing;
create function pg_temp.m(p_staff text, p_name text, p jsonb) returns jsonb language sql as $$
  select app.door(('00000000-0000-0000-0000-0000000000' || p_staff)::uuid, 'aal2', 'admin_do', p_name, p) $$;
create function pg_temp.f(n integer, p_type text default 'image/png') returns jsonb language sql as $$
  select jsonb_build_object('id', (select id from app.area where slug = 'oakville'), 'storage_key', 'area-maps/2026/11/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || case p_type when 'application/pdf' then '.pdf' when 'image/jpeg' then '.jpg' else '.png' end,
    'content_type', p_type, 'bytes', 4096, 'label', 'Oakville north of the QEW') $$;

select test.throws('Sales cannot set a map', $$select pg_temp.m('d2', 'area_map_set', pg_temp.f(1))$$, 'administrators');
select test.throws('an SVG is refused', $$select pg_temp.m('d1', 'area_map_set', pg_temp.f(1, 'image/svg+xml'))$$, 'PNG, a JPEG or a PDF');
select test.throws('a key the server did not build is refused', $$select pg_temp.m('d1', 'area_map_set', pg_temp.f(1) || '{"storage_key":"../etc/passwd"}')$$, null);
select test.throws('an unknown area is refused', $$select pg_temp.m('d1', 'area_map_set', pg_temp.f(1) || '{"id":"00000000-0000-4000-8000-0000000000ff"}')$$, 'not found');
select test.ok('an Admin sets a map; nothing was replaced', (pg_temp.m('d1', 'area_map_set', pg_temp.f(1)) -> 'replaced') = 'null'::jsonb);
select test.eq('the public read gives the key of an active area', app.area_map_for('oakville') ->> 'storage_key', 'area-maps/2026/11/00000000-0000-4000-8000-000000000001.png');
select test.ok('site data shows the map without its key', (select (a -> 'map') ? 'type' and not (a -> 'map') ? 'storage_key' and a -> 'map' ->> 'label' = 'Oakville north of the QEW'
  from jsonb_array_elements(app.site_data() -> 'areas') a where a ->> 'slug' = 'oakville'));
select test.ok('an area without a map has none in site data', (select a -> 'map' = 'null'::jsonb from jsonb_array_elements(app.site_data() -> 'areas') a where a ->> 'slug' = 'brampton'));
select test.eq('a new upload hands back the key it replaced', pg_temp.m('d1', 'area_map_set', pg_temp.f(2, 'application/pdf')) ->> 'replaced', 'area-maps/2026/11/00000000-0000-4000-8000-000000000001.png');
select test.eq('the PDF is the map now', app.area_map_for('oakville') ->> 'content_type', 'application/pdf');
select test.ok('Admin settings list the map', (select a ->> 'map_type' = 'application/pdf' from jsonb_array_elements(app.door('00000000-0000-0000-0000-0000000000d1', 'aal2', 'admin_read', 'settings', '{}') -> 'areas') a where a ->> 'slug' = 'oakville'));
update app.area set active = false where slug = 'oakville';
select test.ok('a switched-off area shows no map', app.area_map_for('oakville') is null);
update app.area set active = true where slug = 'oakville';
select test.throws('Sales cannot take a map off', $$select pg_temp.m('d2', 'area_map_clear', jsonb_build_object('id', (select id from app.area where slug = 'oakville')))$$, 'administrators');
select test.eq('taking it off hands back the key', pg_temp.m('d1', 'area_map_clear', jsonb_build_object('id', (select id from app.area where slug = 'oakville'))) ->> 'replaced', 'area-maps/2026/11/00000000-0000-4000-8000-000000000002.pdf');
select test.ok('no map after it is taken off', app.area_map_for('oakville') is null);
select test.throws('a half-set map cannot be stored', $$update app.area set map_key = 'area-maps/2026/11/00000000-0000-4000-8000-000000000003.png' where slug = 'oakville'$$, null);
select test.ok('every change was audited', (select count(*) >= 3 from app.audit_log where subject in ('area_map_set', 'area_map_clear')));
