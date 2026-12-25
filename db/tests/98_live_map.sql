-- 0102: the Live map and the Visitors page (REQ-112). Who may read them, what a visit keeps, and the leads and bookings on the map.
select test.suite('98_live_map');
insert into app.staff (id, email, name, role, owner, active) values ('00000000-0000-0000-0000-0000000098a1', 'sales98@example.test', 'Sol Sales', 'sales', false, true),
  ('00000000-0000-0000-0000-0000000098b1', 'admin98@example.test', 'Ada Admin', 'admin', false, true), ('00000000-0000-0000-0000-0000000098c1', 'ops98@example.test', 'Olly Ops', 'ops', false, true),
  ('00000000-0000-0000-0000-0000000098d1', 'fin98@example.test', 'Fern Finance', 'finance', false, true), ('00000000-0000-0000-0000-0000000098e1', 'gone98@example.test', 'Gale Gone', 'sales', false, false);
create function pg_temp.map(p_n text, p_aal text default 'aal2') returns jsonb language sql as $$ select app.live_map(jsonb_build_object('by', '00000000-0000-0000-0000-0000000098' || p_n, 'aal', p_aal)) $$;
create function pg_temp.list(p_n text, p_aal text default 'aal2') returns jsonb language sql as $$ select app.door(('00000000-0000-0000-0000-0000000098' || p_n)::uuid, p_aal, 'staff_read', 'visitors') $$;
create function pg_temp.pin(p_id text) returns jsonb language sql as $$ select x from jsonb_array_elements(app.live_map_data() -> 'pins') x where x ->> 'id' = p_id $$;

select test.ok('Sales and Admin open the map and the list', pg_temp.map('a1') ? 'pins' and pg_temp.map('b1') ? 'pins' and pg_temp.list('a1') is not null and pg_temp.list('b1') is not null);
select test.throws('Operations does not open the map', $$select pg_temp.map('c1')$$, 'do not have access');
select test.throws('nor the list', $$select pg_temp.list('c1')$$, 'Sales and Admin');
select test.throws('Finance does not open the map', $$select pg_temp.map('d1')$$, 'do not have access');
select test.throws('nor the list, by its door name', $$select pg_temp.list('d1')$$, 'Sales and Admin');
select test.throws('a person whose access ended does not', $$select pg_temp.map('e1')$$, 'do not have access');
select test.throws('nor anyone before the second step', $$select pg_temp.map('a1', 'aal1')$$, 'second step');

select test.ok('Finance marks What''s new as seen', app.door('00000000-0000-0000-0000-0000000098d1', 'aal2', 'staff_do', 'release_seen_mark', '{"release":"p2026-12-24-live-map"}') is not null);

create temp table v98 as select coalesce((select version from app.live_topic where topic = 'visitors'), 0) as version;
select app.visit_seen('{"event":"page","session":"session98a","visitor":"visitor98a","path":"/pricing?x=1","device":"phone","source":"google","country":"CA","region":"QC","city":"Montréal","lat":"45.50884","lng":"-73.58781"}');
select test.ok('a new visit tells the open Visitors page', (select version from app.live_topic where topic = 'visitors') > (select version from v98));
select test.ok('a visit keeps the place to about 1 km and the page without its query', (select lat = 45.51 and lng = -73.59 and path = '/pricing' and city = 'Montréal' from app.visit_live where session = 'session98a'));
create temp table l98 as select app.capture('{"kind":"contact","name":"Robin Example","business_name":"Example Bakery","email":"robin98@example.test","message":"Hello","visitor":"visitor98a"}') r;
select test.ok('a lead stands where its visit is, live, on its page', (select p ->> 'city' = 'Montréal' and (p ->> 'live')::boolean and p ->> 'path' = '/pricing' and p ->> 'title' = 'Contact message' from (select pg_temp.pin('lead:' || (r ->> 'lead_id')) p from l98) x));
create temp table b98 as select app.capture('{"kind":"slot_request","name":"Lee Example","business_name":"Example Roofing","email":"lee98@example.test","area":"oakville","visitor":"visitor98b"}') r;
select test.ok('a slot request is one pin in place of its lead, on the town it is for', (select pg_temp.pin('lead:' || (r ->> 'lead_id')) is null and p ->> 'city' = 'Oakville' and p ->> 'title' = 'Door hanger, Oakville'
  from (select r, pg_temp.pin('order:' || (r ->> 'booking_id')) p from b98) x));
select test.ok('no name, business, email or message is in the answer', app.live_map_data()::text !~* 'robin|lee|bakery|roofing|example\.test|hello');
select test.ok('who is on the site now: the visitor under their lead''s pin, and nothing personal (0130)', (select d ->> 'mark' <> '' and (d ->> 'live_now')::int >= 1 and d::text !~* 'robin|lee|bakery|roofing|example\.test|hello'
  and exists (select 1 from jsonb_array_elements(d -> 'now') n where n ->> 'id' = 'lead:' || (select r ->> 'lead_id' from l98) and n ->> 'city' = 'Montréal') from (select app.live_map('{"by":"00000000-0000-0000-0000-0000000098a1","aal":"aal2","part":"now"}') d) x));
select test.throws('the small read checks the person too', $$select app.live_map('{"by":"00000000-0000-0000-0000-0000000098c1","aal":"aal2","part":"now"}')$$, 'do not have access');
update app.lead set status = 'spam' where id = (select (r ->> 'lead_id')::uuid from l98);
select test.ok('spam is not on the map', pg_temp.pin('lead:' || (select r ->> 'lead_id' from l98)) is null);
update app.visit_live set last_seen = now() - interval '9 days', first_seen = now() - interval '9 days' where session = 'session98a';
select app.job_visitor_purge();
select test.ok('the daily job forgets a visit after 8 days', not exists (select 1 from app.visit_live where session = 'session98a'));
