-- Programmatic pages: unknown is 404 (null), a synonym redirects, and the quality gate decides what may be indexed.
select test.suite('13_seo');
select test.ok('an unknown term is null', app.seo_page('AR1', 'nope', 'oakville') is null);
select test.ok('an unknown place is null', app.seo_page('AR1', 'door-hangers', 'atlantis') is null);
select test.ok('a term that is off is null', app.seo_page('AR1', 'menu-drops', 'oakville') is null);
select test.eq('a synonym redirects to its term', app.seo_page('AR1', 'flyer-delivery', 'oakville') ->> 'redirect', '/distribution/flyer-distribution/oakville');
select test.ok('a synonym of an unknown place is null', app.seo_page('AR1', 'flyer-delivery', 'atlantis') is null);
select test.eq('with few facts the page is not indexable', (app.seo_page('AR1', 'door-hangers', 'oakville') ->> 'indexable')::boolean, false);
select test.ok('the page still carries its real facts', jsonb_array_length(app.seo_page('AR1', 'door-hangers', 'oakville') -> 'facts') >= 3);
select test.ok('no household fact is shown until one is loaded', not exists (select 1 from jsonb_array_elements(app.seo_page('AR1', 'door-hangers', 'oakville') -> 'facts') f where f ->> 'key' = 'households'));
select test.eq('nothing is in the sitemap list yet', jsonb_array_length(app.seo_indexable_json()), 0);
update app.area set households = 70000, dwellings_houses = 52000, data_source = 'test figures' where slug = 'oakville';
insert into app.area_fsa select id, f from app.area, unnest(array['L6H', 'L6J']) f where slug = 'oakville';
update app.setting set value = '5' where key = 'seo_min_facts';
-- migration 0059 loads the census facts; take Oakville's away to show the gate waits for them
update app.place set population = null, lat = null, lng = null, facts_source = null where slug = 'oakville';
select test.eq('a place page still waits for sourced place facts', (app.seo_page('AR1', 'door-hangers', 'oakville') ->> 'indexable')::boolean, false);
update app.place set population = 1, lat = 43.45, lng = -79.68, facts_source = 'Test fixture, not a real figure' where slug = 'oakville';
select test.eq('with real data and a run the page passes the gate', (app.seo_page('AR1', 'door-hangers', 'oakville') ->> 'indexable')::boolean, true);
select test.eq('a sibling area without data still fails', (app.seo_page('AR1', 'door-hangers', 'burlington') ->> 'indexable')::boolean, false);
select test.eq('only gated pages are listed', (select count(*) from app.seo_indexable() where path not like '%/oakville'), 0::bigint);
update app.run set status = 'printing' where area_id = (select id from app.area where slug = 'oakville');
select test.eq('without an open run the page is not indexable, however rich the data', (app.seo_page('AR1', 'door-hangers', 'oakville') ->> 'indexable')::boolean, false);
select test.eq('site data lists five areas', jsonb_array_length(app.site_data() -> 'areas'), 5);
select test.ok('site data shows no private setting', not (app.site_data() -> 'settings' ? 'from_email'));
-- Places (kit 0.1.3): the page address is a municipality; scope, service and the gate decide what it is.
select test.eq('the kit seeds 444 Ontario municipalities', (select count(*) from app.place), 444::bigint);
select test.ok('no place has a population or coordinates without a named source', (select bool_and((population is null and lat is null and lng is null) or facts_source is not null) from app.place));
select test.ok('the census facts are loaded for most places, none for upper tier', (select count(*) from app.place where population is not null and lat is not null) >= 400 and (select count(*) from app.place where tier = 'upper' and population is not null) = 0);
select test.eq('the four delivery areas that are municipalities are linked, and Toronto to its part', (select count(*) from app.place_area), 5::bigint);
select test.ok('Toronto has a page with Etobicoke''s runs, and says it is a part of the city (almash REQ-012)',
  (select (d ->> 'served')::boolean and d -> 'place' ->> 'name' = 'Toronto' and d -> 'area' ->> 'name' = 'Etobicoke' and (d -> 'area' ->> 'part')::boolean and d -> 'area' ->> 'area_slug' = 'etobicoke' from (select app.seo_page('AR1', 'flyer-distribution', 'toronto') d) q));
select test.ok('a place that is the area itself is not a part of one', (select not (d -> 'area' ->> 'part')::boolean from (select app.seo_page('AR1', 'door-hangers', 'oakville') d) q));
select test.ok('every area names flyers and door hangers in its title', (select bool_and(headline ~ 'Door Hanger and Flyer' and meta_title ~ 'Flyer and Door Hanger' and length(meta_title) between 20 and 60 and length(meta_description) between 70 and 160) from app.area));
select test.ok('a served place page carries the place and is served', (select (d ->> 'served')::boolean and d -> 'place' ->> 'official_name' = 'Oakville, Town of' from (select app.seo_page('AR1', 'door-hangers', 'oakville') d) q));
select test.ok('a delivery area that is not a municipality keeps its page', (app.seo_page('AR1', 'door-hangers', 'etobicoke') ->> 'served')::boolean);
select test.ok('a GTA place without delivery has a page for people, never indexed, with no invented fact',
  (select not (d ->> 'served')::boolean and not (d ->> 'indexable')::boolean and d -> 'facts' = '[]'::jsonb and d -> 'run' = 'null'::jsonb from (select app.seo_page('AR1', 'door-hangers', 'ajax') d) q));
select test.ok('outside the Core scope there is no page', app.seo_page('AR1', 'door-hangers', 'ottawa') is null);
update app.setting set value = '"full"' where key = 'search_scope';
select test.ok('the Full scope opens the rest of Ontario', app.seo_page('AR1', 'door-hangers', 'ottawa') is not null);
update app.setting set value = '"core"' where key = 'search_scope';
select test.eq('a synonym redirects on a place too', app.seo_page('AR1', 'flyer-delivery', 'ajax') ->> 'redirect', '/distribution/flyer-distribution/ajax');
-- the gate: open it fully for the area, and the page still waits for sourced place facts
update app.setting set value = '0' where key = 'seo_min_facts';
select test.ok('a delivery-area page with a run passes the gate', (app.seo_page('AR1', 'door-hangers', 'etobicoke') ->> 'indexable')::boolean);
update app.place set population = null, lat = null, lng = null, facts_source = null where slug = 'burlington';   -- migration 0059 loaded it; take it away for the gate test
select test.ok('a place page without sourced facts stays out of the index', not (app.seo_page('AR1', 'door-hangers', 'burlington') ->> 'indexable')::boolean);
select test.ok('and out of the sitemap', not exists (select 1 from app.seo_indexable() where path like '%/burlington'));
select test.throws('figures need a named source', $$select app.door('00000000-0000-0000-0000-0000000000b1', 'aal2', 'admin_do', 'place_set', '{"slug":"burlington","population":"1","lat":"43.7","lng":"-79.76","facts_source":""}')$$, 'Name the source');
select test.throws('the table refuses figures without a source too', $$update app.place set population = 1 where slug = 'burlington'$$, null);
select test.throws('only an Admin sets place facts', $$select app.door('00000000-0000-0000-0000-0000000000b2', 'aal2', 'admin_do', 'place_set', '{"slug":"burlington"}')$$, 'administrators');
select app.door('00000000-0000-0000-0000-0000000000b1', 'aal2', 'admin_do', 'place_set', '{"slug":"burlington","population":"1","lat":"43.7","lng":"-79.76","facts_source":"Test fixture, not a real figure"}');
select test.ok('with sourced facts, a run and the gate passed, the place page may be indexed', (app.seo_page('AR1', 'door-hangers', 'burlington') ->> 'indexable')::boolean);
select test.ok('and it is in the sitemap list', exists (select 1 from app.seo_indexable() where path = '/distribution/door-hangers/burlington'));
select app.door('00000000-0000-0000-0000-0000000000b1', 'aal2', 'admin_do', 'place_set', '{"slug":"burlington","population":"","lat":"","lng":"","facts_source":""}');
update app.setting set value = '8' where key = 'seo_min_facts';
select app.door('00000000-0000-0000-0000-0000000000b1', 'aal2', 'admin_do', 'place_set', jsonb_build_object('slug', 'ajax', 'area_id', (select id from app.area where slug = 'oakville')));
select test.ok('an Admin links a place to a delivery area, and its page is served from that area', (app.seo_page('AR1', 'door-hangers', 'ajax') ->> 'served')::boolean);
select app.door('00000000-0000-0000-0000-0000000000b1', 'aal2', 'admin_do', 'place_set', '{"slug":"ajax","area_id":""}');
select test.ok('every role reads the places list', (select (d -> 'counts' ->> 'all')::integer = 444 and (d -> 'counts' ->> 'in_scope')::integer = 29 from (select app.door('00000000-0000-0000-0000-0000000000a2', 'aal2', 'staff_read', 'places') d) q));
