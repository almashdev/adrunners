-- Search Console sync, IndexNow and the SEO page.
select test.suite('16_seo_admin');
select test.ok('not connected: no sync is due', not (app.gsc_sync_begin() ->> 'due')::boolean);
select test.ok('without a vault the token cannot be stored, and the link stays as it was',
  to_regnamespace('vault') is not null or (select status from app.gsc_link) = 'not_connected');
select test.throws('only an Admin connects Google', $$select app.gsc_connect('tok', 'seo@example.test', '00000000-0000-0000-0000-0000000000b2')$$, 'administrators');
update app.gsc_link set status = 'connected', account_email = 'seo@example.test';
create temp table g as select app.gsc_sync_begin('[{"path":"/pricing"},{"path":"/areas"}]') as r;
select test.ok('connected: the day''s sync is due, with the pages to inspect', (select (r ->> 'due')::boolean and jsonb_array_length(r -> 'pages') = 2 from g));
select test.ok('a second try inside the hour is not due', not (app.gsc_sync_begin() ->> 'due')::boolean);
select app.gsc_sync_finish('{"ok":true,"property":"sc-domain:adrunners.ca","window_start":"2026-10-14","window_end":"2026-11-10","totals":{"clicks":12,"impressions":480,"ctr":0.025,"position":14.2},
  "pages":[{"path":"/pricing","clicks":9,"impressions":300,"ctr":0.03,"position":11},{"path":"not a path","clicks":1,"impressions":1},{"path":"/advertise/flyers/in/canada-ontario-barrie","clicks":0,"impressions":5,"position":20},{"path":"/advertise/flyers/in/canada-ontario-orillia","clicks":0,"impressions":4,"position":3}],
  "rows":[{"path":"/pricing","query":"door hanger prices","clicks":9,"impressions":300,"ctr":0.03,"position":11}],
  "candidates":[{"path":"/pricing","reason":"position","impressions":300,"position":11,"queries":[{"query":"Door Hanger <b>Prices</b>","impressions":300}]},{"path":"/x","reason":"made up"}],
  "inspected":[{"path":"/areas","state":"Crawled - currently not indexed","bucket":"crawled"},{"path":"/pricing","state":"Submitted and indexed","bucket":"indexed"}],
  "sitemap":{"path":"https://adrunners.ca/sitemap.xml","ok":true}}');
select test.eq('page figures are stored, a bad path is dropped', (select count(*) from app.gsc_page_totals), 3::bigint);
select test.eq('pages people found are remembered: a click, or 5 showings at place 20 or better (0149)', app.seo_earned_paths(), array['/pricing', '/advertise/flyers/in/canada-ontario-barrie']);
select test.eq('the totals are on the link', (select clicks || '/' || impressions from app.gsc_link), '12/480');
select test.eq('one page is worth writing again, and its searches are cleaned', (select queries -> 0 ->> 'query' from app.gsc_rewrite_queue), 'door hanger  b prices  b');
select test.ok('done for today: not due again', not (app.gsc_sync_begin() ->> 'due')::boolean);
select app.gsc_sync_finish('{"ok":false,"error":"Google no longer accepts the connection","reconnect":true}');
select test.eq('a refused connection is marked for reconnecting', (select status from app.gsc_link), 'error');
create temp table s as select app.door('00000000-0000-0000-0000-0000000000a2', 'aal2', 'staff_read', 'seo') as r;
select test.ok('every role reads the SEO page', (select r -> 'coverage' ->> 'crawled' = '1' and jsonb_array_length(r -> 'pages') = 3 and (r ->> 'indexable')::integer >= 0 and (r -> 'indexnow' ->> 'sent') is not null from s));
select test.throws('only an Admin disconnects Google', $$select app.door('00000000-0000-0000-0000-0000000000b2', 'aal2', 'admin_do', 'gsc_disconnect')$$, 'administrators');
select app.door('00000000-0000-0000-0000-0000000000b1', 'aal2', 'admin_do', 'gsc_disconnect');
select test.eq('an Admin disconnects Google', (select status from app.gsc_link), 'not_connected');
-- IndexNow
select test.ok('each database has its own key', app.setting_text('indexnow_key') ~ '^[0-9a-f]{32}$');
create temp table ix as select app.indexnow_due('[{"path":"/pricing","lastmod":"2026-11-01T00:00:00Z"},{"path":"/areas","lastmod":null},{"path":"not a path"},{"path":"/pricing","lastmod":"2026-11-01T00:00:00Z"}]') as r;
select test.eq('every page of the sitemap waits at first, once each, bad paths dropped', (select jsonb_array_length(r -> 'urls') from ix), 2);
select app.indexnow_done(jsonb_build_object('urls', (select r -> 'urls' from ix), 'ok', false, 'status', 429, 'note', 'Too many requests'));
select test.eq('a run that was not taken leaves the pages waiting', jsonb_array_length(app.indexnow_due('[{"path":"/pricing","lastmod":"2026-11-01T00:00:00Z"},{"path":"/areas"}]') -> 'urls'), 2);
select app.indexnow_done(jsonb_build_object('urls', (select r -> 'urls' from ix), 'ok', true, 'status', 202));
select test.eq('once taken, nothing waits', jsonb_array_length(app.indexnow_due('[{"path":"/pricing","lastmod":"2026-11-01T00:00:00Z"},{"path":"/areas"}]') -> 'urls'), 0);
select test.eq('a changed page waits again, an unchanged one does not', app.indexnow_due('[{"path":"/pricing","lastmod":"2026-11-05T00:00:00Z"},{"path":"/areas"}]') -> 'urls' -> 0 ->> 'path', '/pricing');
update app.setting set value = '1' where key = 'indexnow_daily_max';
select test.eq('the day''s allowance holds the rest back', jsonb_array_length(app.indexnow_due('[{"path":"/new-page"}]') -> 'urls'), 0);
update app.setting set value = '500' where key = 'indexnow_daily_max';
grant usage on schema test to service_role;
set role service_role;
select test.throws('the web role cannot read the Search Console tables directly', 'select * from app.gsc_link', 'permission denied');
reset role;
