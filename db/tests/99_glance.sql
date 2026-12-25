select test.suite('99 glance');
-- 0114 (REQ-120): the phone that shows a person's widget and card is the signed-in person's; the facts are numbers, days and
-- states; a card is given once; a change is looked at on the next minute.
select test.mk_staff('gl_adm', 'admin'), test.mk_staff('gl_sal', 'sales');
insert into app.advertiser (id, business_name, contact_name, email, auth_user_id) values (test.id('adv:gl'), 'Glance Bakery', 'Gale Glance', 'gl-adv@example.test', '00000000-0000-0000-0000-0000000114a1');
insert into app.distributor (id, name, email, link_hash, rate_per_1000_cents) values (test.id('dist:gl'), 'Gus Glance', 'gl-dist@example.test', encode(sha256(convert_to(repeat('c', 64), 'UTF8')), 'hex'), 7000);
insert into app.area (id, slug, name, headline, intro, meta_title, meta_description) values (test.id('area:gl'), 'gl-secret-area', 'Secret Area', 'h', 'i', 't', 'd');
insert into app.run (id, area_id, run_date, status, capacity) select test.id('run:gl' || n), test.id('area:gl'), app.today() + n, case n when 0 then 'out' else 'planned' end, 8 from (values (0), (21)) v(n);
insert into app.slot_booking (id, number, advertiser_id, run_id, area_id, slot_type_id, status, artwork_status, quote_cents)
  select test.id('bk:gl' || n), 'AR-9900' || n, test.id('adv:gl'), r.id, r.area_id, (select id from app.slot_type order by id limit 1), 'booked', art, 987654
  from (values (0, 'approved'), (21, 'missing')) v(n, art) join app.run r on r.id = test.id('run:gl' || n);
insert into app.route (id, run_id, name, hood, doors_planned, due_from, due_to, distributor_id, status) values
  (test.id('route:gl'), test.id('run:gl0'), 'Secret North', 'Secret Hood', 600, app.today(), app.today(), test.id('dist:gl'), 'accepted');
create function pg_temp.adv(p jsonb default '{}') returns jsonb language sql as $$ select app.glance_open(jsonb_build_object('kind', 'advertiser', 'auth', '00000000-0000-0000-0000-0000000114a1', 'session', repeat('9', 64)) || p) $$;
create function pg_temp.dist(p jsonb default '{}') returns jsonb language sql as $$ select app.glance_open(jsonb_build_object('kind', 'distributor', 'link', repeat('c', 64)) || p) $$;
create function pg_temp.phone(p text) returns jsonb language sql as $$ select jsonb_build_object('token', repeat(p, 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32)) $$;
create function pg_temp.due() returns text language sql as $$ select coalesce(string_agg(left(x ->> 'token', 1), '' order by x ->> 'token'), '') from jsonb_array_elements(app.glance_due(50)) x $$;

insert into app.mobile_session (token_sha256, auth_id, platform, device) values (repeat('9', 64), '00000000-0000-0000-0000-0000000114a1', 'ios', 'Phone');
create temp table o as select pg_temp.adv(pg_temp.phone('g')) v;
select test.eq('an advertiser sees their drops, the one that is out first', (select string_agg((x ->> 'number') || ':' || (x ->> 'out'), ',') from o, jsonb_array_elements(v -> 'facts' -> 'drops') x), 'AR-99000:true,AR-990021:false');
select test.eq('and the artwork that is missing, with its day', (select v -> 'facts' -> 'artwork' from o), jsonb_build_array(jsonb_build_object('number', 'AR-990021', 'due', app.today() + 21 - app.setting_int('artwork_deadline_days', 10))));
select test.ok('no name, place, email or amount is in the facts', (select (v -> 'facts')::text !~* 'gale|bakery|secret|example|987654|cents' from o));
select test.eq('nothing is being delivered yet', (select v -> 'facts' -> 'walking' from o), '[]'::jsonb);
select test.eq('who the body names does not count', (select who from app.glance_phone where token = repeat('g', 40)), 'advertiser:00000000-0000-0000-0000-0000000114a1');
select test.throws('a made-up private link is nobody', $$select app.glance_open(jsonb_build_object('kind', 'distributor', 'link', repeat('d', 64)))$$, 'Sign in again');
select test.throws('nor is a kind we do not know', $$select app.glance_open('{"kind": "printer"}')$$, 'Sign in again');
select test.eq('a distributor sees their route with its doors and never its name or place', (select (v #>> '{facts,routes,0,doors}') || (v::text !~* 'secret')::text from (select pg_temp.dist(pg_temp.phone('d')) v) x), '600true');
select test.eq('staff see counts', (select v #>> '{facts,role}' from (select app.glance_open(jsonb_build_object('kind', 'staff', 'staff', test.id('staff:gl_adm')) || pg_temp.phone('s')) v) x), 'admin');
select test.ok('the late routes are counted', (select (v ->> 'late')::integer = (select count(*) from app.route where status in ('unassigned', 'offered', 'accepted', 'started', 'sent_back') and due_to < app.today()) from (select app.glance_facts('staff:' || test.id('staff:gl_adm')) v) x));
select test.ok('a staff phone is never given a card', (select start_token is null from app.glance_phone where token = repeat('s', 40)));

select test.eq('the tick is handed both phones', pg_temp.due(), 'dg');
select test.eq('and not again at once', pg_temp.due(), '');
select app.route_do(repeat('c', 64), jsonb_build_object('what', 'start', 'id', test.id('route:gl')));
select test.eq('the route starts: the distributor''s and the advertiser''s phone are looked at', pg_temp.due(), 'dg');
select test.eq('the advertiser''s drop is on, since the start', (select (x ->> 'run') || ':' || ((x ->> 'since')::timestamptz = (select started_at from app.route where id = test.id('route:gl'))) from jsonb_array_elements(app.glance_facts('advertiser:00000000-0000-0000-0000-0000000114a1') -> 'walking') x), test.id('run:gl0') || ':true');
select test.eq('the send is recorded', app.glance_result(jsonb_build_array(jsonb_build_object('token', repeat('g', 40), 'event', 'start', 'key', 'drop:x-1', 'hash', 'h', 'outcome', 'sent'))), 1);
select test.eq('the card is one the phone was given', pg_temp.adv(pg_temp.phone('g')) -> 'seen' ->> 0, 'drop:x-1');
select app.glance_card_of(jsonb_build_object('kind', 'advertiser', 'auth', '00000000-0000-0000-0000-0000000114a1', 'token', repeat('g', 40), 'over', 'swiped'));
select test.eq('swiped away, it is over and stays on the list', (select ended from app.glance_card where token = repeat('g', 40)), 'swiped');
select test.eq('another person cannot speak for this phone', app.glance_card_of(jsonb_build_object('kind', 'distributor', 'link', repeat('c', 64), 'token', repeat('g', 40), 'over', 'done')) ->> 'ok', 'false');
select pg_temp.due();
update app.route set status = 'finished', finished_at = now() where id = test.id('route:gl');
select test.eq('the route ends: both are looked at again', pg_temp.due(), 'dg');
select test.eq('and nothing is being delivered', app.glance_facts('advertiser:00000000-0000-0000-0000-0000000114a1') -> 'walking', '[]'::jsonb);

select pg_temp.dist(pg_temp.phone('g'));
select test.eq('another person signs in on the phone: it is theirs, with no cards of the one before', (select who || ':' || (select count(*) from app.glance_card where token = repeat('g', 40)) from app.glance_phone where token = repeat('g', 40)), 'distributor:' || test.id('dist:gl') || ':0');
-- a distributor's own card, with the link and the card's key side by side as the site sends them
select test.eq('a distributor''s card is kept with its key', app.glance_card_of(jsonb_build_object('kind', 'distributor', 'link', repeat('c', 64), 'token', repeat('d', 40), 'key', 'route:' || test.id('route:gl'), 'activity', 'a1', 'live', repeat('cd', 32))) ->> 'ok', 'true');
select app.distributor_phones_check(test.id('dist:gl'));
select test.eq('an alert about a route leaves the phone and its card', (select key from app.glance_phone where token = repeat('d', 40)), 'route:' || test.id('route:gl'));
insert into app.distributor_key (key_hash, distributor_id, expires_at) values (encode(sha256(convert_to(repeat('b', 64), 'UTF8')), 'hex'), test.id('dist:gl'), now() + interval '1 day');
select app.glance_open(jsonb_build_object('kind', 'distributor', 'link', repeat('b', 64)) || pg_temp.phone('k'));
update app.distributor_key set expires_at = now() - interval '1 minute' where key_hash = encode(sha256(convert_to(repeat('b', 64), 'UTF8')), 'hex');
select pg_temp.due();
select test.eq('a link that ran out takes only its own phone with it', (select string_agg(left(token, 1), '' order by token) from app.glance_phone where who = 'distributor:' || test.id('dist:gl')), 'dg');
select pg_temp.adv(pg_temp.phone('m')), pg_temp.adv(pg_temp.phone('n'));
select app.glance_card_of(jsonb_build_object('kind', 'advertiser', 'auth', '00000000-0000-0000-0000-0000000114a1', 'token', repeat('n', 40), 'key', 'drop:n-1', 'activity', 'n1', 'live', repeat('ef', 32)));
select app.mobile_sessions_end_all('00000000-0000-0000-0000-0000000114a1');
select test.eq('signed out everywhere: no phone of the advertiser is sent a card', (select count(*) from app.glance_phone where who like 'advertiser:%0114a1'), 0::bigint);
select test.eq('the phone with a card is handed out once more, as nobody''s and with nothing to start', (select string_agg((x ->> 'who') || '|' || coalesce(x ->> 'start', '-') || '|' || (x ->> 'key'), ',') from jsonb_array_elements(app.glance_due(50)) x where x ->> 'token' = repeat('n', 40)), 'nobody:00000000-0000-0000-0000-000000000000|-|drop:n-1');
select test.eq('nobody has nothing on, so the card is ended', app.glance_facts('nobody:00000000-0000-0000-0000-000000000000') ->> 'kind', 'none');
select app.glance_result(jsonb_build_array(jsonb_build_object('token', repeat('n', 40), 'event', 'end', 'key', 'drop:n-1', 'hash', '', 'outcome', 'sent')));
select pg_temp.due();
select test.eq('then the phone is gone', (select count(*) from app.glance_phone where token = repeat('n', 40)), 0::bigint);
insert into app.mobile_session (token_sha256, auth_id, platform, device) values (repeat('8', 64), '00000000-0000-0000-0000-0000000114a1', 'ios', 'Phone'), (repeat('7', 64), '00000000-0000-0000-0000-0000000114a1', 'ios', 'Phone 2');
select pg_temp.adv(pg_temp.phone('m') || jsonb_build_object('session', repeat('8', 64))), pg_temp.adv(pg_temp.phone('n') || jsonb_build_object('session', repeat('7', 64)));
select app.mobile_session_end(repeat('8', 64));
select test.eq('signed out on one phone: the other one stays', (select string_agg(left(token, 1), '') from app.glance_phone where who like 'advertiser:%0114a1'), 'n');
update app.mobile_session set created_at = now() - interval '91 days' where token_sha256 = repeat('7', 64);
select pg_temp.due();
select test.eq('a sign-in that ran out by itself lets its phone go', (select count(*) from app.glance_phone where who like 'advertiser:%0114a1'), 0::bigint);
select app.glance_forget(repeat('g', 40));
select test.eq('a phone nobody is signed in on is forgotten', (select count(*) from app.glance_phone where token = repeat('g', 40)), 0::bigint);
-- the tick asks with no session: whose access ended is shown nothing
update app.distributor set status = 'ended' where id = test.id('dist:gl');
select test.eq('a distributor who left is shown nothing', app.glance_facts('distributor:' || test.id('dist:gl')) ->> 'kind', 'none');
select test.eq('and their phones are forgotten', (select count(*) from app.glance_phone where who = 'distributor:' || test.id('dist:gl')), 0::bigint);
update app.advertiser set blocked = true where id = test.id('adv:gl');
select test.eq('nor is a closed account', app.glance_facts('advertiser:00000000-0000-0000-0000-0000000114a1') ->> 'kind', 'none');
update app.staff set active = false where id = test.id('staff:gl_adm');
select test.eq('nor a staff member who left', app.glance_facts('staff:' || test.id('staff:gl_adm')) ->> 'kind', 'none');
select app.glance_open(jsonb_build_object('kind', 'staff', 'staff', test.id('staff:gl_sal')) || pg_temp.phone(chr(97 + i))) from generate_series(1, 14) i;
select test.eq('a person keeps ten phones at most', (select count(*) from app.glance_phone where who = 'staff:' || test.id('staff:gl_sal')), 10::bigint);
