-- Scan tracking and results (0089, 0091): the code, what counts, unique visitors, the address rules, the change log, the
-- cost lines, the two emails and staff figures.
select test.suite('87_scan_tracking');
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-0000000087a1', 'sales87@example.test', 'Sia Sales', 'sales', false), ('00000000-0000-0000-0000-0000000087f1', 'fin87@example.test', 'Finn Finance', 'finance', false);
insert into app.run (area_id, run_date, capacity) select id, current_date + 80, 10 from app.area where slug = 'oakville' on conflict do nothing;
create temp table adv as with i as (insert into app.advertiser (email, contact_name, business_name, phone) values ('scan87@example.test', 'Sam Scan', 'Scan Plumbing', '905 555 0187') returning id) select id from i;
create temp table bk as with i as (insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, industry_id, quantity)
  select (select id from adv), a.id, r.id, 'door_hanger', 'plumbing', 2000 from app.area a join app.run r on r.area_id = a.id and r.run_date = current_date + 80 where a.slug = 'oakville' returning id, public_token) select * from i;
create temp table co as select code from app.scan_link where booking_id = (select id from bk);
select test.eq('every slot booking has a code', (select count(*) from app.slot_booking b where not exists (select 1 from app.scan_link l where l.booking_id = b.id)), 0::bigint);
select test.ok('the code is seven clear characters', (select code ~ '^[2-9a-hjkmnp-z]{7}$' from co));
select test.ok('a code nobody has leads nowhere', app.scan_go('zzzzzzz', true, 'phone', repeat('a', 32)) is null);
select test.ok('before an address is set the scan leads nowhere but knows the business', (select x ->> 'url' is null and x ->> 'business' = 'Scan Plumbing' from app.scan_go((select code from co), false, 'phone', null) x));
-- the address rules
create function pg_temp.set_url(u text) returns void language sql as $$ select app.tracking_set((select public_token from bk), jsonb_build_object('url', u)) $$;
select test.throws('http is refused', $$select pg_temp.set_url('http://scan.example.test')$$, 'must start with https');
select test.throws('a script address is refused', $$select pg_temp.set_url('javascript:alert(1)')$$, 'must start with https');
select test.throws('a sign-in part is refused', $$select pg_temp.set_url('https://good.example.test@evil.example.test/')$$, 'does not look right');
select test.throws('a number address is refused', $$select pg_temp.set_url('https://127.0.0.1/x')$$, 'does not look right');
select test.throws('a port is refused', $$select pg_temp.set_url('https://scan.example.test:8443/')$$, 'does not look right');
select test.throws('a local name is refused', $$select pg_temp.set_url('https://printer.local/')$$, 'not on the public web');
select test.throws('this site is refused, so no loop', $$select pg_temp.set_url('https://www.adrunners.ca/q/abc')$$, 'your own web address');
select test.throws('a short link is refused', $$select pg_temp.set_url('https://bit.ly/abc')$$, 'not a short link');
select test.throws('a site under a blocked one is refused', $$select pg_temp.set_url('https://x.bit.ly/abc')$$, 'not a short link');
select test.throws('a line break is refused', $$select pg_temp.set_url(E'https://scan.example.test/\r\nSet-Cookie: a=b')$$, 'not allowed');
select test.throws('a wrong token sets nothing', $$select app.tracking_set(repeat('0', 64), '{"url":"https://scan.example.test"}')$$, 'not found');
select pg_temp.set_url('https://Scan.Example.test/Offer');
select test.eq('a good address is kept, the site name in small letters', (select url from app.scan_link where booking_id = (select id from bk)), 'https://scan.example.test/Offer');
-- counting
select test.eq('a scan goes to it', app.scan_go((select upper(code) from co), true, 'phone', repeat('a', 32)) ->> 'url', 'https://scan.example.test/Offer');
select app.scan_go((select code from co), true, 'phone', repeat('a', 32)), app.scan_go((select code from co), true, 'tablet', repeat('b', 32)), app.scan_go((select code from co), false, 'other', repeat('c', 32));
select test.eq('scans count, a robot does not, a person counts once a day', (select sum(hits) || ' ' || sum(visitors) from app.result_day where booking_id = (select id from bk) and kind = 'scan'), '3 2');
select app.result_hit((select id from bk), 'view', 'fridge', repeat('a', 32));
select test.eq('an unknown device type is other', (select (select device from app.result_day where booking_id = (select id from bk) and kind = 'view')), 'other');
-- the block list stops an address already set
update app.setting set value = '["example.test"]' where key = 'scan_blocked_hosts';
select test.ok('an address blocked later stops at once', app.scan_go((select code from co), false, 'phone', null) ->> 'url' is null);
update app.setting set value = '["bit.ly"]' where key = 'scan_blocked_hosts';
-- staff
select app.door('00000000-0000-0000-0000-0000000087a1', 'aal2', 'staff_do', 'tracking_set', jsonb_build_object('id', (select id from bk), 'url', 'https://two.example.test'));
create temp table sv as select app.door('00000000-0000-0000-0000-0000000087a1', 'aal2', 'staff_read', 'booking_results', jsonb_build_object('id', (select id from bk))) as j;
select test.eq('each change is logged with who and both addresses', (select (j -> 'log' -> 0 ->> 'from') || ' ' || (j -> 'log' -> 0 ->> 'to') || ' ' || (j -> 'log' -> 0 ->> 'by') || ' ' || (j -> 'log' -> 1 ->> 'by') from sv), 'https://scan.example.test/Offer https://two.example.test Sia Sales The advertiser');
select test.throws('Finance reads, it does not change the address', format($$select app.door('00000000-0000-0000-0000-0000000087f1', 'aal2', 'staff_do', 'tracking_set', '{"id":"%s","url":"https://x.example.test"}')$$, (select id from bk)), 'Finance staff can read');
-- results and cost
insert into app.payment (kind, status, amount_cents, captured_cents, reference, party_id) select 'charge', 'succeeded', 30000, 30000, number, advertiser_id from app.slot_booking where id = (select id from bk);
select test.eq('cost per scan is what was paid over the scans', app.my_results((select public_token from bk)) -> 'results' ->> 'cost_per_scan_cents', '10000');
select test.ok('no enquiry yet, so no cost per enquiry', app.my_results((select public_token from bk)) -> 'results' ->> 'cost_per_enquiry_cents' is null);
select test.throws('jobs are counted after delivery', $$select app.outcome_set((select public_token from bk), '{"jobs":"3","value":"400"}')$$, 'once your piece is delivered');
alter table app.slot_booking disable trigger user;
update app.slot_booking set status = 'delivered' where id = (select id from bk);
alter table app.slot_booking enable trigger user;
insert into app.status_history (entity, entity_id, from_status, to_status, at) select 'slot_booking', id, 'printed', 'delivered', now() - interval '8 days' from bk;
select test.throws('a word is not a number of jobs', $$select app.outcome_set((select public_token from bk), '{"jobs":"many","value":"400"}')$$, 'number of jobs');
select app.outcome_set((select public_token from bk), '{"jobs":"3","value":"12,50"}');
select test.eq('a comma before two digits is the point', (select job_value_cents from app.booking_outcome where booking_id = (select id from bk)), 1250::bigint);
select app.outcome_set((select public_token from bk), '{"jobs":"3","value":"$1,400.50"}');
select test.eq('jobs times their value', app.my_results((select public_token from bk)) -> 'results' ->> 'earned_cents', '420150');
select test.eq('the next run is filled in with the same details', (select (x ->> 'area') || ' ' || (x ->> 'industry') || ' ' || (x ->> 'quantity') || ' ' || (x ->> 'email') from app.request_again((select public_token from bk)) x), 'oakville plumbing 2000 scan87@example.test');
select test.ok('the run it was on is not offered again', (select x ->> 'run_id' is distinct from (select run_id::text from app.slot_booking where id = (select id from bk)) from app.request_again((select public_token from bk)) x));
-- the emails: once each, seven and twenty-one days after
select app.results_job(), app.results_job();
select test.eq('the first results email goes once', (select string_agg(code, ',') from app.notice where booking_id = (select id from bk) and code like 'advertiser_results%'), 'advertiser_results_first');
update app.status_history set at = now() - interval '22 days' where entity_id = (select id from bk) and to_status = 'delivered';
select app.results_job(), app.results_job();
select test.eq('the second goes once', (select count(*) from app.notice where booking_id = (select id from bk) and code = 'advertiser_results_second'), 1::bigint);
update app.status_history set at = now() - interval '60 days' where entity_id = (select id from bk) and to_status = 'delivered';
delete from app.notice where booking_id = (select id from bk);
select app.results_job();
select test.eq('old work is left alone', (select count(*) from app.notice where booking_id = (select id from bk)), 0::bigint);
select test.eq('an advertiser may switch results emails off', (select topic || ' ' || locked from app.notify_class('advertiser_results_first')), 'results false');
-- staff figures
update app.setting set value = '1' where key = 'results_min_bookings';
select test.eq('staff see scans per 1,000 doors by industry', (select x ->> 'per_1000' from jsonb_array_elements(app.staff_results() -> 'industries') x where x ->> 'name' = 'Plumbing'), '1.5');
update app.setting set value = '3' where key = 'results_min_bookings';
select test.eq('too few slots are not ranked', (select count(*) from jsonb_array_elements(app.staff_results() -> 'industries') x where x ->> 'name' = 'Plumbing'), 0::bigint);
-- daily keys do not stay
update app.result_seen set day = day - 5;
select app.results_job();
select test.eq('daily visitor keys are deleted', (select count(*) from app.result_seen), 0::bigint);
-- artwork by the private link
create temp table b2 as with i as (insert into app.slot_booking (advertiser_id, slot_type_id) values ((select id from adv), 'flyer') returning id, public_token) select * from i;
create function pg_temp.art() returns jsonb language sql as $$ select jsonb_build_object('storage_key', 'artwork/2026/12/' || gen_random_uuid() || '.pdf', 'content_type', 'application/pdf', 'bytes', 1000, 'sha256', repeat('a', 64), 'label', 'Designer') $$;
select app.artwork_add(pg_temp.art(), p_token => (select public_token from b2));
select test.eq('designer artwork goes in by the request link', (select artwork_status || ' ' || (select count(*) from app.artwork_file f where f.booking_id = b.id and f.by_advertiser = b.advertiser_id) from app.slot_booking b where id = (select id from b2)), 'received 1');
select test.throws('a wrong link adds nothing', $$select app.artwork_add(pg_temp.art(), p_token => repeat('0', 64))$$, 'not found');
select test.throws('two kinds of sender are refused', $$select app.artwork_add(pg_temp.art(), p_auth => gen_random_uuid(), p_token => repeat('0', 64))$$, 'Sign in again');
-- a closed request
update app.slot_booking set status = 'cancelled' where id = (select id from b2);
select test.throws('a cancelled request has no address to set', $$select app.tracking_set((select public_token from b2), '{"url":"https://scan.example.test"}')$$, 'cancelled');
