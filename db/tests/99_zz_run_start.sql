-- 0134: the nearest free dates, Good to go or Not yet, the watch near a run, and delivery photos of doors with no route.
select test.suite('99 run start');
select test.mk_staff('rs_adm', 'admin'), test.mk_staff('rs_ops', 'ops'), test.mk_staff('rs_sal', 'sales'), test.mk_staff('rs_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.area (id, slug, name, headline, intro, meta_title, meta_description) values (test.id('area:rs'), 'rs-town', 'Rs Town', 'h', 'i', 't', 'd');
insert into app.run (id, area_id, run_date, capacity, status) select test.id('run:rs' || n), test.id('area:rs'), app.today() + n, 1, 'planned' from (values (1), (5), (9), (30), (60)) v(n);
insert into app.advertiser (business_name, contact_name, email, phone) values ('Rs Shop', 'Robin Shop', 'rs.shop@example.test', '+15550100177');
create function pg_temp.bk(p_run text, p_status text, p_industry text, p_signed boolean default true) returns uuid language sql as $$
  insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, industry_id, status, quantity, quote_cents, tax_cents, paid_at, terms_accepted_at, proof_status, artwork_status)
  select (select id from app.advertiser where email = 'rs.shop@example.test'), test.id('area:rs'), test.id('run:' || p_run), (select id from app.slot_type order by id limit 1), p_industry, p_status, 1000, 30000, 3900,
    case when p_status <> 'quoted' then now() end, case when p_signed then now() end, 'approved', 'approved' returning id $$;
create temp table i as select (array_agg(id order by id))[1] as a, (array_agg(id order by id))[2] as b from app.industry where active and id <> 'other';
create temp table b1 as select pg_temp.bk('rs5', 'booked', (select a from i)) as id;

-- 102: the nearest free dates
select test.throws('a full run is refused with the nearest free dates', format($$select app.run_check(%L, null)$$, test.id('run:rs5')),
  'This run is full. Pick another run date. Available close to it: ' || to_char(app.today() + 1, 'FMMonth FMDD') || ', ' || to_char(app.today() + 9, 'FMMonth FMDD') || ', ' || to_char(app.today() + 30, 'FMMonth FMDD') || '.');
create temp table b2 as select pg_temp.bk('rs5', 'quoted', (select b from i), false) as id;
create temp table s2 as select pg_temp.d('rs_sal', 'staff_read', 'booking', jsonb_build_object('id', (select id from b2))) as v;
select test.eq('the staff page says the run is full', (select v ->> 'no_room' from s2), 'full');
select test.eq('and offers the nearest first', (select v -> 'free_runs' -> 0 ->> 'id' from s2), test.id('run:rs1')::text);
select test.eq('at most three', (select jsonb_array_length(v -> 'free_runs') from s2), 3);
update app.run set capacity = 4 where id in (test.id('run:rs5'), test.id('run:rs1'));
create temp table b3 as select pg_temp.bk('rs1', 'booked', (select b from i)) as id;
select test.eq('a run with room is no problem', pg_temp.d('rs_sal', 'staff_read', 'booking', jsonb_build_object('id', (select id from b2))) ->> 'no_room', null);
select test.ok('a run where the industry is taken is not offered', not exists (select 1 from app.run_near_free(test.id('area:rs'), (select b from i), app.today(), null, 9) where id = test.id('run:rs1')));
update app.slot_booking set run_id = test.id('run:rs1') where id = (select id from b2);
select test.eq('a taken industry is said as such', pg_temp.d('rs_sal', 'staff_read', 'booking', jsonb_build_object('id', (select id from b2))) ->> 'no_room', 'taken');
update app.slot_booking set run_id = test.id('run:rs30') where id = (select id from b2);
select test.ok('the advertiser is not offered a date that would be refused', not (app.booking_money_public((select id from b2)) -> 'runs') @> jsonb_build_array(jsonb_build_object('id', test.id('run:rs1'))));
select test.ok('and is offered the free ones', (app.booking_money_public((select id from b2)) -> 'runs') @> jsonb_build_array(jsonb_build_object('id', test.id('run:rs9'))));

-- 109: Good to go or Not yet
create function pg_temp.line(p_run text, p_key text) returns jsonb language sql as $$ select l from jsonb_array_elements(app.run_ready(test.id('run:' || p_run))) l where l ->> 'key' = p_key $$;
select test.ok('an empty run is not ready', not (pg_temp.line('rs60', 'slots') ->> 'done')::boolean);
select test.eq('without a print order the prints are not here', pg_temp.line('rs1', 'prints') ->> 'done', 'false');
update app.run set status = 'printing' where id = test.id('run:rs1');
select test.eq('a run with everything done has nothing in the way', app.run_not_ready(test.id('run:rs1')), null);
select test.eq('routes are good to do and never in the way', pg_temp.line('rs1', 'routes') ->> 'optional', 'true');
update app.slot_booking set terms_accepted_at = null, paid_at = null where id = (select id from b3);
select test.eq('an unpaid slot is said and does not stop the run', (pg_temp.line('rs1', 'paid') ->> 'done') || (pg_temp.line('rs1', 'paid') ->> 'optional'), 'falsetrue');
select test.eq('a slot staff booked with no signature is said and does not stop the run', (pg_temp.line('rs1', 'signed') ->> 'done') || (pg_temp.line('rs1', 'signed') ->> 'optional') || coalesce(app.run_not_ready(test.id('run:rs1')), ''), 'falsetrue');
update app.slot_booking set paid_at = now() where id = (select id from b3);
select test.eq('a slot paid by hand needs no signature', pg_temp.line('rs1', 'signed') ->> 'done', 'true');
update app.slot_booking set paid_at = null where id = (select id from b3);
insert into app.route (run_id, name, hood, doors_planned, due_from, due_to) values (test.id('run:rs1'), 'Rs North', 'Rs', 100, app.today() + 1, app.today() + 2);
select test.ok('a route nobody accepted is in the way', app.run_not_ready(test.id('run:rs1')) like '%Still waiting: Rs North.%');
select test.throws('and the run does not go out', format($$select pg_temp.d('rs_ops', 'ops_do', 'run_move', '{"id": "%s", "to": "out"}')$$, test.id('run:rs1')), 'Not yet. Still waiting: Rs North');
select test.ok('Finance and Sales see the same list', (pg_temp.d('rs_sal', 'staff_read', 'run', jsonb_build_object('id', test.id('run:rs1'))) -> 'ready') = app.run_ready(test.id('run:rs1')));

-- 110: the watch
create function pg_temp.at(p_hour integer, p_days integer default 0) returns timestamptz language sql as $$ select ((app.today() + p_days) + make_time(p_hour, 0, 0)) at time zone 'America/Toronto' $$;
create function pg_temp.n(p_code text, p_url text) returns bigint language sql as $$ select count(*) from app.alert where code = p_code and url like p_url || '%' and staff_id in (test.id('staff:rs_ops'), test.id('staff:rs_sal')) $$;
create function pg_temp.open(p_kind text, p_url text) returns bigint language sql as $$ select count(*) from app.todo where kind = p_kind and url like p_url || '%' and done_at is null $$;
update app.slot_booking set run_id = test.id('run:rs9') where id = (select id from b2);
select app.run_start_watch(pg_temp.at(6));
select test.eq('before 8 the To do stands and nobody is called', pg_temp.open('booking_unsigned', '/staff/bookings/' || (select id from b2)) || ':' || pg_temp.n('booking_unsigned', '/staff/bookings/' || (select id from b2)), '1:0');
select app.run_start_watch(pg_temp.at(9)), app.run_start_watch(pg_temp.at(10));
select test.eq('a slot staff booked and nobody paid is asked about too', pg_temp.open('booking_unsigned', '/staff/bookings/' || (select id from b3)), 1::bigint);
update app.slot_booking set paid_at = now() where id = (select id from b3);
select app.run_start_watch(pg_temp.at(11));
select test.eq('paid by hand: it closes, signed or not', pg_temp.open('booking_unsigned', '/staff/bookings/' || (select id from b3)), 0::bigint);
select test.eq('a quote that is not signed near its run tells Sales once', pg_temp.n('booking_unsigned', '/staff/bookings/' || (select id from b2)), 1::bigint);
select test.eq('it is work for Sales', (select role || ':' || (title like 'Not signed yet: AR-%, Rs Town on %') from app.todo where kind = 'booking_unsigned' and url like '%' || (select id from b2) || '%' and done_at is null), 'sales:true');
select test.eq('a run near its day that is not ready tells Operations', pg_temp.n('run_not_ready', '/staff/runs/' || test.id('run:rs1')), 1::bigint);
select app.run_start_watch(pg_temp.at(14));
select test.eq('and again four hours later', pg_temp.n('run_not_ready', '/staff/runs/' || test.id('run:rs1')), 2::bigint);
select test.eq('a run further away is quiet', pg_temp.open('run_not_ready', '/staff/runs/' || test.id('run:rs5')), 0::bigint);
update app.slot_booking set terms_accepted_at = now() where id = (select id from b2);
select app.run_start_watch(pg_temp.at(15));
select test.ok('signed and not paid is said as such', exists (select 1 from app.todo where kind = 'booking_unsigned' and url like '%' || (select id from b2) || '%' and title like 'Signed, not paid: %'));
update app.slot_booking set status = 'cancelled' where id = (select id from b2);
update app.todo set done_at = now() where kind = 'run_not_ready' and url like '%' || test.id('run:rs1');
select app.run_start_watch(pg_temp.at(19));
select test.eq('it closes by itself', pg_temp.open('booking_unsigned', '/staff/bookings/' || (select id from b2)), 0::bigint);
select test.eq('a To do somebody closed is not opened again', pg_temp.open('run_not_ready', '/staff/runs/' || test.id('run:rs1')) || ':' || pg_temp.n('run_not_ready', '/staff/runs/' || test.id('run:rs1')), '0:2');
select test.eq('a run may go out when somebody says so', pg_temp.d('rs_ops', 'ops_do', 'run_move', jsonb_build_object('id', test.id('run:rs1'), 'to', 'out', 'anyway', 'true')) ->> 'ok', 'true');

-- 112: delivery photos of doors with no route
update app.run set run_date = app.today() - 1 where id = test.id('run:rs1');
create function pg_temp.photos() returns jsonb language sql as $$ select app.run_photos(test.id('run:rs1')) $$;
select test.eq('nothing is owed before doors are recorded', pg_temp.photos() ->> 'need', '0');
create temp table dd as select (pg_temp.d('rs_ops', 'ops_do', 'distributor_save', '{"name": "Rs Walker", "email": "rs.walker@example.test"}') ->> 'id')::uuid as id;
select pg_temp.d('rs_ops', 'ops_do', 'distributor_drop_add', jsonb_build_object('distributor_id', (select id from dd), 'run_id', test.id('run:rs1'), 'drop_on', app.today() - 1, 'doors', '700', 'proof', 'Counted by hand'));
select test.eq('doors typed by hand owe photos like a route', pg_temp.photos() ->> 'need', app.route_photos_needed(700)::text);
select app.run_start_watch(pg_temp.at(8));
select test.eq('a run from before this release is not asked for', pg_temp.open('run_photos_missing', '/staff/runs/' || test.id('run:rs1')), 0::bigint);
update app.setting set value = to_jsonb(to_char(app.today() - 1, 'YYYY-MM-DD')) where key = 'run_photo_watch_from';
select app.run_start_watch(pg_temp.at(9)), app.run_start_watch(pg_temp.at(9, 1));
select test.eq('Operations is asked each morning', pg_temp.open('run_photos_missing', '/staff/runs/' || test.id('run:rs1')) || ':' || pg_temp.n('run_photos_missing', '/staff/runs/' || test.id('run:rs1')), '1:2');
create function pg_temp.add(p_n integer, p_who text default 'rs_ops') returns jsonb language sql as $$ select pg_temp.d(p_who, 'ops_do', 'run_photo_add', jsonb_build_object('run_id', test.id('run:rs1'), 'storage_key', 'run-photos/rs' || p_n || '.jpg', 'bytes', '1000', 'sha256', md5('rs' || p_n))) $$;
select test.throws('Sales cannot add a photo', $$select pg_temp.add(1, 'rs_sal')$$, 'operations staff');
select count(pg_temp.add(n)) from generate_series(1, 7) n;
select test.throws('the same photo twice is refused', $$select pg_temp.add(1)$$, 'on the run already');
select test.throws('a planned run takes none', format($$select app.run_photo_add('{"run_id": "%s", "storage_key": "x", "bytes": "1", "sha256": "x"}', null)$$, test.id('run:rs30')), 'out or done');
select app.run_start_watch(pg_temp.at(10, 1));
select test.eq('with its photos the To do closes', (pg_temp.photos() ->> 'missing') || ':' || pg_temp.open('run_photos_missing', '/staff/runs/' || test.id('run:rs1')), '0:0');
create temp table ph as select id from app.run_photo where run_id = test.id('run:rs1') order by storage_key limit 1;
create temp table tk as select public_token as t from app.slot_booking where id = (select id from b3);
update app.distributor_drop set status = 'confirmed' where run_id = test.id('run:rs1');
select test.eq('the advertiser sees how many there are and none that staff did not pick', (select (app.delivery_proof(t) ->> 'photo_count') || ':' || jsonb_array_length(app.delivery_proof(t) -> 'photos') || ':' || (app.delivery_photo(t, (select id from ph)) is null) from tk), '7:0:true');
select pg_temp.d('rs_ops', 'ops_do', 'run_photo_share', jsonb_build_object('id', (select id from ph), 'on', 'true'));
select test.eq('and then the one they picked', (select (app.delivery_proof(t) -> 'photos' -> 0 ->> 'id') || ':' || (app.delivery_photo(t, (select id from ph)) ->> 'storage_key') from tk), (select id || ':run-photos/rs1.jpg' from ph));
select test.eq('staff open the file', pg_temp.d('rs_ops', 'ops_read', 'route_file', jsonb_build_object('what', 'run', 'id', (select id from ph))) ->> 'storage_key', 'run-photos/rs1.jpg');
select test.eq('a removed photo names its file', pg_temp.d('rs_ops', 'ops_do', 'run_photo_remove', jsonb_build_object('id', (select id from ph))) ->> 'removed', 'run-photos/rs1.jpg');
select test.eq('and is owed again', pg_temp.photos() ->> 'missing', '1');
