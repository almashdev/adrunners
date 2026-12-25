-- The sold-out waitlist (0092): who may join, the order, the hold, its expiry, quotes that keep their place, and claiming.
select test.suite('90_waitlist');
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-0000000090a1', 'sales90@example.test', 'Suki Sales', 'sales', false);
create temp table rn as with i as (insert into app.run (area_id, run_date, capacity) select id, current_date + 91, 2 from app.area where slug = 'oakville' returning id) select id from i;
create function pg_temp.adv(e text) returns uuid language sql as $$ insert into app.advertiser (email, contact_name, business_name) values (e, 'Al', 'Al Co') returning id $$;
create function pg_temp.slot(p_ind text, p_status text) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, industry_id) select pg_temp.adv(gen_random_uuid() || '@example.test'), r.area_id, r.id, 'door_hanger', p_ind from app.run r where r.id = (select id from rn) returning id into v;
  alter table app.slot_booking disable trigger user;
  update app.slot_booking set status = p_status, quote_expires_at = now() + interval '5 days' where id = v;
  alter table app.slot_booking enable trigger user;
  return v;
end $$;
create function pg_temp.join(p_ind text, e text) returns jsonb language sql as $$ select app.waitlist_join(jsonb_build_object('run_id', (select id from rn), 'industry', p_ind, 'email', e, 'name', 'Wil Waiter', 'business_name', 'Waiter Co')) $$;
create function pg_temp.state(e text) returns text language sql as $$ select status from app.waitlist where email = e order by place desc limit 1 $$;
select test.throws('an open place is asked for, not waited for', $$select pg_temp.join('roofing', 'w0@example.test')$$, 'open place');
create temp table roof as select pg_temp.slot('roofing', 'booked') as id;
select test.eq('a taken industry has a line', pg_temp.join('roofing', 'w1@example.test') ->> 'position', '1');
select test.eq('the next is second', pg_temp.join('roofing', 'w2@example.test') ->> 'position', '2');
select test.eq('joining twice keeps the same place', pg_temp.join('roofing', 'W1@example.test') ->> 'position', '1');
select test.eq('nothing is offered while it is taken', app.waitlist_tick(), '[]'::jsonb);
-- the place frees up
update app.slot_booking set status = 'cancelled' where id = (select id from roof);
create temp table t1 as select app.waitlist_tick() as j;
select test.eq('only the first in line is told', (select jsonb_array_length(j) || ' ' || (j -> 0 ->> 'email') from t1), '1 w1@example.test');
select test.eq('an email that did not leave comes back with a new link', (select (app.waitlist_tick() -> 0 ->> 'token') <> (select j -> 0 ->> 'token' from t1)), true);
create temp table t2 as select app.waitlist_tick() as j;
select app.waitlist_mailed((select (j -> 0 ->> 'id')::uuid from t2));
select test.eq('a sent one is not sent again', app.waitlist_tick(), '[]'::jsonb);
create temp table k as select j -> 0 ->> 'token' as t from t2;
select test.ok('the link is kept as a hash', not exists (select 1 from app.waitlist where token_sha256 = (select t from k)));
select test.eq('the link shows the held place', app.waitlist_view((select t from k)) ->> 'status', 'offered');
select test.throws('the place is held against others', format($$select app.run_check('%s', 'roofing')$$, (select id from rn)), 'held for a business on the waitlist');
select test.eq('a held place is not open on the site', app.run_open_slots((select id from rn)), 1);
select test.ok('and its industry shows as taken', app.run_taken((select id from rn)) ? 'roofing');
-- it runs out: the next in line
update app.waitlist set hold_until = now() - interval '1 minute' where email = 'w1@example.test';
create temp table t3 as select app.waitlist_tick() as j;
select test.eq('the hold runs out and the next is told', (select pg_temp.state('w1@example.test') || ' ' || (j -> 0 ->> 'email') from t3), 'missed w2@example.test');
select app.waitlist_mailed((select (j -> 0 ->> 'id')::uuid from t3));
select test.eq('an old link says so', app.waitlist_view((select t from k)) ->> 'status', 'missed');
-- claiming
create function pg_temp.req(e text, h text) returns jsonb language sql as $$ select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Wil', 'business_name', 'W Co', 'email', e, 'area', 'oakville', 'run_id', (select id from rn), 'industry', 'roofing', 'hold', h)) $$;
select test.throws('someone else cannot use the place', $$select pg_temp.req('other90@example.test', null)$$, 'held for a business');
select test.throws('nor with the old link', $$select pg_temp.req('other90@example.test', (select t from k))$$, 'held for a business');
create temp table cl as select pg_temp.req('w2@example.test', (select j -> 0 ->> 'token' from t3)) as j;
select test.eq('the link books the place in', (select w.status || ' ' || (w.booking_id = (cl.j ->> 'booking_id')::uuid) from app.waitlist w, cl where w.email = 'w2@example.test'), 'claimed true');
select test.throws('it stays held while staff quote it', format($$select app.run_check('%s', 'roofing')$$, (select id from rn)), 'held for a business');
select app.door('00000000-0000-0000-0000-0000000090a1', 'aal2', 'staff_do', 'booking_quote', jsonb_build_object('id', (select j ->> 'booking_id' from cl), 'amount', '400'));
update app.waitlist set hold_until = now() - interval '1 hour' where email = 'w2@example.test';
select test.throws('and while the quote can be paid', format($$select app.run_check('%s', 'roofing')$$, (select id from rn)), 'held for a business');
-- a quote that can be paid keeps its place, and an expired one frees it
select pg_temp.join('roofing', 'w3@example.test');
select test.eq('the line waits for the quote', app.waitlist_tick(), '[]'::jsonb);
alter table app.slot_booking disable trigger user;
update app.slot_booking set quote_expires_at = now() - interval '1 minute' where id = (select (j ->> 'booking_id')::uuid from cl);
alter table app.slot_booking enable trigger user;
select test.eq('an expired quote frees the place', app.waitlist_tick() -> 0 ->> 'email', 'w3@example.test');
-- a full run: any industry waits, and more room frees places in order
update app.waitlist set status = 'left' where email = 'w3@example.test';
create temp table f as select pg_temp.slot('dental', 'booked') as a, pg_temp.slot('plumbing', 'booked') as b;
select pg_temp.join('hvac', 'w4@example.test'), pg_temp.join('dental', 'w5@example.test'), pg_temp.join('cleaning', 'w6@example.test');
select test.eq('a full run offers nothing', app.waitlist_tick(), '[]'::jsonb);
update app.run set capacity = 3 where id = (select id from rn);
create temp table t4 as select app.waitlist_tick() as j;
select test.eq('one more place goes to the first it fits', (select jsonb_array_length(j) || ' ' || (j -> 0 ->> 'email') from t4), '1 w4@example.test');
select app.waitlist_mailed((select (j -> 0 ->> 'id')::uuid from t4));
select app.waitlist_leave((select j -> 0 ->> 'token' from t4));
select test.eq('giving it back passes it on, past a taken industry', app.waitlist_tick() -> 0 ->> 'email', 'w6@example.test');
select test.eq('staff see who waits', (select count(*) from jsonb_array_elements(app.door('00000000-0000-0000-0000-0000000090a1', 'aal2', 'staff_read', 'waitlist')) x where x ->> 'status' = 'waiting' and x ->> 'email' = 'w5@example.test'), 1::bigint);
select app.door('00000000-0000-0000-0000-0000000090a1', 'aal2', 'staff_do', 'waitlist_remove', jsonb_build_object('id', (select id from app.waitlist where email = 'w5@example.test')));
select test.eq('and can take one off', pg_temp.state('w5@example.test'), 'left');
select pg_temp.join('dental', 'w7@example.test');
alter table app.run disable trigger user;
update app.run set status = 'printing' where id = (select id from rn);
alter table app.run enable trigger user;
select app.waitlist_tick();
select test.eq('a run that closes closes its line', pg_temp.state('w7@example.test'), 'closed');
update app.setting set value = 'false' where key = 'waitlist_on';
select test.throws('the switch closes joining', $$select pg_temp.join('auto', 'w8@example.test')$$, 'not open right now');
