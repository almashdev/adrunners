-- 0086: routes, the distributor's page, photo and place proof, the review and the advertiser's delivery proof.
select test.suite('83 routes');
select test.mk_staff('rt_adm', 'admin'), test.mk_staff('rt_ops', 'ops'), test.mk_staff('rt_ops2', 'ops'), test.mk_staff('rt_sal', 'sales'), test.mk_staff('rt_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.photo(p_tok text, p_route uuid, p_n integer, p_lat text default null, p_lng text default null, p_at text default null, p_sha text default null) returns text language sql as $$
  select app.route_photo_add(p_tok, jsonb_build_object('route', p_route, 'id', md5('photo' || p_n)::uuid, 'lat', p_lat, 'lng', p_lng, 'taken_at', p_at, 'storage_key', 'routes/' || p_n || '.jpg', 'bytes', 1000, 'sha256', coalesce(p_sha, md5('sha' || p_n)))) ->> 'state' $$;
create function pg_temp.mailtok(p jsonb) returns text language sql as $$ select p -> 'mail' -> 0 -> 'vars' ->> 'token' $$;

-- an advertiser with a price on the run: none of it may ever reach the distributor
insert into app.advertiser (business_name, contact_name, email, phone) values ('Secret Bakery Ltd', 'Sasha Secret', 'sasha.secret@example.test', '555-010-0199');
create temp table u as with r as (insert into app.run (area_id, run_date, status, capacity, notes) select id, app.today(), 'out', 8, 'Secret Bakery pays most' from app.area order by slug limit 1 returning id, area_id) select * from r;
insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status, quantity, quote_cents, tax_cents)
  select (select id from app.advertiser where email = 'sasha.secret@example.test'), u.area_id, u.id, (select id from app.slot_type order by id limit 1), 'booked', 5000, 987654, 128395 from u;
create temp table bk as select id, public_token as t from app.slot_booking where quote_cents = 987654;
create temp table dd as select (pg_temp.d('rt_ops', 'ops_do', 'distributor_save', '{"name": "Rowan Walks", "email": "rowan@example.test"}') ->> 'id')::uuid as a, (pg_temp.d('rt_ops', 'ops_do', 'distributor_save', '{"name": "Other Walker", "email": "other@example.test"}') ->> 'id')::uuid as b,
  (pg_temp.d('rt_ops', 'ops_do', 'distributor_save', '{"name": "No Email"}') ->> 'id')::uuid as c;

-- who may
select test.throws('Sales cannot read routes', $$select pg_temp.d('rt_sal', 'ops_read', 'routes')$$, 'operations staff');
select test.throws('Finance cannot make a route', $$select pg_temp.d('rt_fin', 'ops_do', 'route_save', '{}')$$, 'operations staff');

-- making a route
create function pg_temp.mk(p jsonb) returns jsonb language sql as $$ select pg_temp.d('rt_ops', 'ops_do', 'route_save', jsonb_build_object('run_id', (select id from u), 'name', 'North side', 'hood', 'L5B', 'doors_planned', '600', 'due_from', app.today()::text, 'due_to', app.today()::text) || p) $$;
select test.throws('a route needs doors', $$select pg_temp.mk('{"doors_planned": "0"}')$$, 'how many doors');
select test.throws('the last day is not before the first', $$select pg_temp.mk(jsonb_build_object('due_to', (app.today() - 1)::text))$$, 'before the first');
select test.throws('a bad date is refused in words', $$select pg_temp.mk('{"due_from": "soon"}')$$, 'YYYY-MM-DD');
select test.throws('a distributor with no email cannot be offered a route', $$select pg_temp.mk(jsonb_build_object('distributor_id', (select c from dd)))$$, 'email first');
create temp table r1 as select pg_temp.mk('{"instructions": "Start at the park", "streets": "Elm St\nOak Ave"}') as r;
create temp table rt as select (r ->> 'id')::uuid as id from r1;
select test.eq('a new route is unassigned and nobody is emailed', (select status from app.route where id = (select id from rt)) || (select r ->> 'mail' from r1), 'unassigned[]');
create temp table of1 as select pg_temp.d('rt_ops', 'ops_do', 'route_save', jsonb_build_object('id', (select id from rt), 'distributor_id', (select a from dd))) as r;
create temp table tok as select pg_temp.mailtok(r) as t from of1;
select test.eq('assigning offers it by email', (select r -> 'mail' -> 0 ->> 'code' from of1), 'distributor_route_offered');
select test.ok('only the hash of the link is stored', (select not exists (select 1 from app.distributor_key where key_hash = t) and exists (select 1 from app.distributor_key where key_hash = encode(sha256(convert_to(t, 'UTF8')), 'hex')) from tok));

-- the link
select test.ok('the link opens the routes', (select jsonb_array_length(app.distributor_routes(t) -> 'routes') = 1 from tok));
select test.ok('and the statement', (select app.distributor_portal(t) ->> 'name' = 'Rowan Walks' from tok));
select test.eq('a route link never opens the bank details', (select (app.distributor_portal(t) ->> 'bank_link') || ':' || (app.distributor_bank(t) is null) from tok), 'false:true');
select test.throws('and cannot change where the money goes', format($$select app.distributor_bank_save(%L, '{"account_holder":"X Y","institution_no":"001","transit_no":"00011","account_enc":"x","last4":"1111"}')$$, (select t from tok)), null);
select test.throws('Operations does not change the address the private link goes to', $$select pg_temp.d('rt_ops', 'ops_do', 'distributor_save', jsonb_build_object('id', (select a from dd), 'email', 'elsewhere@example.test'))$$, 'Only an administrator changes a distributor''s email');
select pg_temp.d('rt_adm', 'ops_do', 'distributor_save', jsonb_build_object('id', (select a from dd), 'email', 'rowan@example.test'));
select test.ok('a made-up link opens nothing', app.distributor_routes(repeat('a', 64)) is null and app.distributor_routes('x') is null);
create temp table tok2 as select pg_temp.mailtok(pg_temp.d('rt_ops', 'ops_do', 'route_save', jsonb_build_object('id', (select id from rt), 'instructions', 'Start at the school'))) as t;
select test.ok('a change is emailed with its own link and the first link stays open', (select tok2.t <> tok.t and app.distributor_routes(tok.t) is not null and app.distributor_routes(tok2.t) is not null from tok, tok2));

-- never the advertiser
select test.ok('the distributor never reads an advertiser, a price or a staff note', (select not (j ~* 'secret' or j ~ '987654' or j ~ '128395' or j ~* '0199' or j ~* 'advertiser|booking|quote|business_name|public_token' or j ~ bk.t) from (select app.distributor_routes(t)::text || app.distributor_portal(t)::text as j from tok) q, bk));
select test.ok('nor does the email', (select not (r::text ~* 'secret' or r::text ~ '987654') from of1));

-- decline, offer again, someone else
select test.throws('a decline needs a reason', format($$select app.route_do(%L, '{"what": "decline", "id": "%s"}')$$, (select t from tok), (select id from rt)), 'Tell us why');
select app.route_do((select t from tok), jsonb_build_object('what', 'decline', 'id', (select id from rt), 'reason', 'My car broke down'));
select test.eq('a decline gives the route back', (select status || ':' || coalesce(distributor_id::text, 'nobody') from app.route where id = (select id from rt)), 'unassigned:nobody');
select test.ok('with an alert that says why', exists (select 1 from app.alert where code = 'route_declined' and body = 'My car broke down' and staff_id = test.id('staff:rt_ops')));
select test.throws('a declined route is out of reach', format($$select app.route_do(%L, '{"what": "accept", "id": "%s"}')$$, (select t from tok), (select id from rt)), 'no longer yours');
update tok set t = pg_temp.mailtok(pg_temp.d('rt_ops', 'ops_do', 'route_save', jsonb_build_object('id', (select id from rt), 'distributor_id', (select a from dd))));
create temp table otok as select pg_temp.mailtok(pg_temp.mk(jsonb_build_object('name', 'South side', 'hood', 'L5C', 'distributor_id', (select b from dd)))) as t;
select test.throws('another distributor cannot act on it', format($$select app.route_do(%L, '{"what": "accept", "id": "%s"}')$$, (select t from otok), (select id from rt)), 'no longer yours');
select app.route_do((select t from tok), jsonb_build_object('what', 'accept', 'id', (select id from rt)));

-- photos
select test.eq('no photo before the start', (select pg_temp.photo(t, (select id from rt), 1) from tok), 'closed');
select app.route_do((select t from tok), jsonb_build_object('what', 'start', 'id', (select id from rt), 'lat', '43.5931', 'lng', '-79.6412'));
select test.eq('the start keeps its place', (select start_lat::text from app.route where id = (select id from rt)), '43.593100');
select app.route_do((select t from tok), jsonb_build_object('what', 'start', 'id', (select id from rt)));
select test.eq('starting twice changes nothing', (select count(*) from app.route_event where route_id = (select id from rt) and kind = 'started'), 1::bigint);
select test.eq('a photo is taken', (select pg_temp.photo(t, (select id from rt), 1, '43.59311', '-79.64121') from tok), 'ok');
select test.eq('a retry of the same photo is known', (select pg_temp.photo(t, (select id from rt), 1, '43.59311', '-79.64121') from tok), 'have');
select test.eq('the same picture under a new name is refused', (select pg_temp.photo(t, (select id from rt), 2, null, null, null, md5('sha1')) from tok), 'same');
select test.eq('another distributor cannot add a photo to it', (select pg_temp.photo(t, (select id from rt), 3) from otok), 'gone');
select test.eq('a photo with a bad place is kept without one', (select pg_temp.photo(t, (select id from rt), 4, '999', 'x; drop') from tok), 'ok');
select test.ok('it has no place', (select lat is null and lng is null from app.route_photo where id = md5('photo4')::uuid));
select pg_temp.photo(t, (select id from rt), 5, '43.5961', '-79.6452', '1999-01-01') from tok;
select test.ok('a time far outside the route becomes the server time', (select taken_at > now() - interval '1 minute' from app.route_photo where id = md5('photo5')::uuid));
select app.route_do((select t from tok), jsonb_build_object('what', 'problem', 'id', (select id from rt), 'item', md5('pr1')::uuid, 'kind', 'dog', 'note', 'Loose dog at the corner'));
select app.route_do((select t from tok), jsonb_build_object('what', 'problem', 'id', (select id from rt), 'item', md5('pr1')::uuid, 'kind', 'dog', 'note', 'Loose dog at the corner'));
select test.eq('a problem sent twice is one problem', (select count(*) from app.route_problem where route_id = (select id from rt)), 1::bigint);

-- finishing
create function pg_temp.fin(p jsonb) returns jsonb language sql as $$ select app.route_do((select t from tok), jsonb_build_object('what', 'finish', 'id', (select id from rt), 'doors', '590', 'rules', 'true') || p) $$;
select test.eq('photos needed: one for 100 doors, at least 5', app.route_photos_needed(90) || ':' || app.route_photos_needed(590) || ':' || app.route_photos_needed(99999), '5:6:200');
select test.throws('no finish without the doors', $$select pg_temp.fin('{"doors": ""}')$$, 'how many doors');
select test.throws('nor with many more doors than the plan', $$select pg_temp.fin('{"doors": "661"}')$$, 'planned for 600 doors');
select test.throws('no finish without the no flyers rule', $$select pg_temp.fin('{"rules": "false"}')$$, 'no junk mail');
select test.throws('no finish without the photos', $$select pg_temp.fin('{}')$$, 'needs 6 photos for 590 doors. You have 3');
select pg_temp.photo(t, (select id from rt), 6, '43.6011', '-79.6502'), pg_temp.photo(t, (select id from rt), 7, '43.6051', '-79.6402'), pg_temp.photo(t, (select id from rt), 8) from tok;
select pg_temp.fin('{"note": "All done"}');
select pg_temp.fin('{}');
create temp table dr as select drop_id as id from app.route where id = (select id from rt);
select test.eq('one recorded drop at the distributor''s rate, its proof is the route', (select count(*) || ':' || min(x.status) || ':' || min(x.amount_cents) || ':' || min(x.proof) from app.distributor_drop x where x.distributor_id = (select a from dd)), '1:recorded:4130:Route North side, L5B: 6 photos on the route page');
select test.ok('a To-do asks Operations to review it', exists (select 1 from app.todo where kind = 'distributor_drop' and subject_id = (select id from dr) and url = '/staff/routes/' || (select id from rt) and done_at is null));
select test.eq('no photo after the finish', (select pg_temp.photo(t, (select id from rt), 9) from tok), 'closed');
select test.throws('and none can be taken off', format($$select app.route_do(%L, '{"what": "photo_remove", "id": "%s", "item": "%s"}')$$, (select t from tok), (select id from rt), md5('photo1')::uuid), 'photos stay');
select test.ok('nothing for the advertiser before the review', app.delivery_proof((select t from bk)) is null);

-- the review: sent back, finished again, confirmed
select test.throws('sending back needs a reason', format($$select pg_temp.d('rt_ops', 'ops_do', 'route_review', '{"id": "%s", "what": "back"}')$$, (select id from rt)), 'what is missing');
create temp table bck as select pg_temp.d('rt_ops', 'ops_do', 'route_review', jsonb_build_object('id', (select id from rt), 'what', 'back', 'reason', 'Two photos are too dark')) as r;
select test.eq('sent back: the drop is void, the route is open again, the distributor is emailed', (select status from app.distributor_drop where id = (select id from dr)) || ':' || (select status || ':' || back_reason from app.route where id = (select id from rt)) || ':' || (select r -> 'mail' -> 0 ->> 'code' from bck), 'void:sent_back:Two photos are too dark:distributor_route_back');
select test.ok('the void drop''s To-do is closed', not exists (select 1 from app.todo where kind = 'distributor_drop' and subject_id = (select id from dr) and done_at is null));
select pg_temp.fin('{}');
select test.throws('Sales cannot confirm a route', format($$select pg_temp.d('rt_sal', 'ops_do', 'route_review', '{"id": "%s", "what": "confirm"}')$$, (select id from rt)), 'operations staff');
select test.throws('the person who gave out the route does not confirm it', format($$select pg_temp.d('rt_ops', 'ops_do', 'route_review', '{"id": "%s", "what": "confirm"}')$$, (select id from rt)), 'You gave out this route');
select test.throws('nor on the distributor page', format($$select pg_temp.d('rt_ops', 'ops_do', 'distributor_drop_act', '{"id": "%s", "what": "confirm"}')$$, (select drop_id from app.route where id = (select id from rt))), 'You gave out this route');
update app.route set planned_by = test.id('staff:rt_ops2') where id = (select id from rt);
select test.throws('nor who changed how many doors it has', format($$select pg_temp.d('rt_ops2', 'ops_do', 'route_review', '{"id": "%s", "what": "confirm"}')$$, (select id from rt)), 'changed its doors');
update app.route set planned_by = null where id = (select id from rt);
select pg_temp.d('rt_ops2', 'ops_do', 'route_review', jsonb_build_object('id', (select id from rt), 'what', 'confirm'));
select test.eq('confirming the route confirms its drop', (select r.status || ':' || x.status || ':' || (x.confirmed_by = test.id('staff:rt_ops2')) from app.route r join app.distributor_drop x on x.id = r.drop_id where r.id = (select id from rt)), 'approved:confirmed:true');
select test.throws('it cannot be confirmed twice', format($$select pg_temp.d('rt_ops', 'ops_do', 'route_review', '{"id": "%s", "what": "confirm"}')$$, (select id from rt)), 'not waiting');

-- the advertiser's delivery proof
create temp table pf as select app.delivery_proof((select t from bk)) as p;
select test.eq('doors, neighbourhood and dates', (select (p ->> 'doors') || ':' || (p -> 'hoods' -> 0 ->> 'hood') || ':' || (p ->> 'first_on') from pf), '590:L5B:' || app.today());
select test.eq('no photo is shown until Operations picks it', (select jsonb_array_length(p -> 'photos') from pf), 0);
select test.ok('a photo not picked does not open', app.delivery_photo((select t from bk), md5('photo1')::uuid) is null);
select pg_temp.d('rt_ops', 'ops_do', 'route_photo_share', jsonb_build_object('id', md5('photo1')::uuid, 'on', 'true'));
select test.ok('a picked photo is listed and opens', app.delivery_proof((select t from bk)) -> 'photos' -> 0 ->> 'id' = md5('photo1')::uuid::text and app.delivery_photo((select t from bk), md5('photo1')::uuid) is not null);
select test.ok('it does not open with another advertiser''s link', app.delivery_photo(repeat('b', 64), md5('photo1')::uuid) is null);
select test.eq('the picture has its points', (select jsonb_array_length(p -> 'points') from pf), 4);
select test.ok('every point is inside the picture', (select bool_and((e ->> 0)::numeric between 0 and 100 and (e ->> 1)::numeric between 0 and 100) from pf, jsonb_array_elements(p -> 'points') e));
select test.ok('no coordinate, storage key or distributor name reaches the advertiser', (select j !~ '43\.|79\.6' and j !~* 'lat|lng|storage_key|rowan|routes/' from (select app.delivery_proof((select t from bk))::text as j) q));
select pg_temp.d('rt_ops', 'ops_do', 'distributor_drop_act', jsonb_build_object('id', (select drop_id from app.route where id = (select id from rt)), 'what', 'void', 'reason', 'Wrong street'));
select test.ok('voiding the drop on the distributor page reopens the route and takes the proof down', (select status = 'sent_back' from app.route where id = (select id from rt)) and app.delivery_proof((select t from bk)) is null and app.delivery_photo((select t from bk), md5('photo1')::uuid) is null);

-- the daily job
create temp table late as select (pg_temp.mk('{"name": "Late one"}') ->> 'id')::uuid as id;
create temp table tmw as select (pg_temp.mk(jsonb_build_object('name', 'Tomorrow one', 'due_from', (app.today() + 1)::text, 'due_to', (app.today() + 2)::text, 'distributor_id', (select b from dd))) ->> 'id')::uuid as id;
select test.throws('a route cannot start before its first day', format($$select app.route_do(%L, '{"what": "start", "id": "%s"}')$$, (select t from otok), (select id from tmw)), 'starts on');
create temp table j1 as select app.job_routes() as r;
select test.eq('the reminder for tomorrow goes out', (select count(*) from j1, jsonb_array_elements(r -> 'mail') m where m ->> 'code' = 'distributor_route_tomorrow' and m -> 'vars' ->> 'route' = 'Tomorrow one'), 1::bigint);
select test.eq('once', jsonb_array_length(app.job_routes() -> 'mail'), 0);
update app.run set run_date = app.today() - 1 where id = (select id from u);
update app.route set due_from = app.today() - 1, due_to = app.today() - 1 where id = (select id from late);
select app.job_routes(), app.job_routes();
select test.eq('a late route raises one alert, once', (select count(*) from app.alert where code = 'route_late' and staff_id = test.id('staff:rt_ops') and url = '/staff/routes/' || (select id from late)), 1::bigint);
select test.eq('a run past its date raises one alert, once', (select count(*) from app.alert where code = 'run_late' and staff_id = test.id('staff:rt_ops') and url like '%' || (select id from u)), 1::bigint);
update app.run set status = 'done' where id = (select id from u);
select test.ok('its To-do closes when the run is done', not exists (select 1 from app.todo where kind = 'run_late' and subject_id = (select id from u) and done_at is null));
select test.throws('a done run takes no new route', $$select pg_temp.mk('{}')$$, 'run is done');

-- places are cleared after a while, the photos stay (0087)
update app.route set status = 'cancelled', updated_at = now() - interval '181 days' where id = (select id from rt);
select test.ok('the daily job clears old places', app.job_route_places_clear() > 0);
select test.ok('none is left', not exists (select 1 from app.route_photo where route_id = (select id from rt) and lat is not null) and (select start_lat is null from app.route where id = (select id from rt)));
select test.eq('the photos stay', (select count(*) from app.route_photo where route_id = (select id from rt)), 6::bigint);

-- cancel, lost links, phone alerts, the browser roles
select test.eq('a cancelled route tells the distributor', pg_temp.d('rt_ops', 'ops_do', 'route_cancel', jsonb_build_object('id', (select id from tmw))) -> 'mail' -> 0 ->> 'code', 'distributor_route_changed');
select test.ok('a phone registers with a link and not without one', app.distributor_device_save((select t from tok), repeat('rowan', 10), 'ios', 'Phone') and not app.distributor_device_save(repeat('c', 64), repeat('other', 10), 'ios', 'Phone'));
select app.route_tell((select id from rt), (select a from dd), 'distributor_route_changed', null, 'x1');
select test.ok('a phone alert carries no link', (select payload::text !~ '[0-9a-f]{64}' from app.push_outbox where token = repeat('rowan', 10)));
select pg_temp.d('rt_adm', 'admin_do', 'distributor_link', jsonb_build_object('id', (select a from dd)));
select test.ok('a new private link from the office closes every earlier one', app.distributor_routes((select t from tok)) is null and app.distributor_routes((select t from tok2)) is null);
update app.distributor_key set expires_at = now() - interval '1 minute' where distributor_id = (select b from dd);
select test.ok('an old route link stops working', app.distributor_routes((select t from otok)) is null);
set role anon;
select test.throws('a browser cannot read photos', 'select * from app.route_photo', 'permission denied');
reset role;
set role service_role;
select test.throws('nor can the web server read the table', 'select * from app.route_photo', 'permission denied');
reset role;
