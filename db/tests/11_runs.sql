-- Runs: a full run cannot be requested, one advertiser per industry per run, the status flow, and To-dos that
-- open and close themselves.
select test.suite('11_runs');
create temp table run1 as select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'brampton' order by run_date limit 1;
update app.run set capacity = 2 where id = (select id from run1);
create function pg_temp.req(p_email text, p_industry text) returns uuid language sql as $$
  select (app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Test Person', 'email', p_email, 'area', 'brampton', 'industry', p_industry, 'run_id', (select id from run1))) ->> 'booking_id')::uuid $$;
create temp table b as select pg_temp.req('one@example.test', 'roofing') as one, pg_temp.req('two@example.test', 'roofing') as two, pg_temp.req('three@example.test', 'hvac') as three;
select test.eq('three slots open before anything is booked (requests hold nothing)', app.run_open_slots((select id from run1)), 2);
select test.throws('booked cannot be skipped to printed', format($$update app.slot_booking set status = 'printed' where id = %L$$, (select one from b)), 'cannot go from requested to printed');
update app.slot_booking set status = 'booked' where id = (select one from b);
select test.eq('booking takes a slot', app.run_open_slots((select id from run1)), 1);
select test.eq('a slot booked without artwork opens the To-do', (select count(*) from app.todo where kind = 'artwork_missing' and subject_id = (select one from b) and done_at is null), 1::bigint);
select test.eq('the reply To-do closed itself', (select count(*) from app.todo where kind = 'slot_request_reply' and subject_id = (select one from b) and done_at is null), 0::bigint);
select test.throws('a second roofer cannot book the same run', format($$update app.slot_booking set status = 'booked' where id = %L$$, (select two from b)), 'Another business in your industry');
select test.throws('a new roofer cannot request that run', $$select pg_temp.req('four@example.test', 'roofing')$$, 'Another business in your industry');
select test.throws('artwork cannot be approved while missing', format($$update app.slot_booking set status = 'artwork_ok' where id = %L$$, (select one from b)), 'Add the artwork');
update app.slot_booking set artwork_status = 'received' where id = (select one from b);
select test.eq('the artwork To-do closes itself when artwork arrives', (select count(*) from app.todo where kind = 'artwork_missing' and subject_id = (select one from b) and done_at is null), 0::bigint);
update app.slot_booking set status = 'artwork_ok' where id = (select one from b);
select test.eq('approving sets the artwork to approved', (select artwork_status from app.slot_booking where id = (select one from b)), 'approved');
update app.slot_booking set status = 'booked' where id = (select three from b);
select test.eq('the run is now full', app.run_open_slots((select id from run1)), 0);
select test.throws('a full run cannot be requested', $$select pg_temp.req('five@example.test', 'dental')$$, 'This run is full');
select test.throws('a full run cannot be booked', format($$update app.slot_booking set industry_id = 'dental', status = 'booked' where id = %L$$, (select two from b)), 'This run is full');
select test.eq('status changes are in the history', (select count(*) from app.status_history where entity = 'slot_booking' and entity_id = (select one from b)), 2::bigint);
update app.slot_booking set status = 'cancelled' where id = (select three from b);
select test.eq('cancelling frees the slot', app.run_open_slots((select id from run1)), 1);
select test.eq('cancelling closes its artwork To-do', (select count(*) from app.todo where kind = 'artwork_missing' and subject_id = (select three from b) and done_at is null), 0::bigint);
select test.throws('a cancelled booking stays cancelled', format($$update app.slot_booking set status = 'booked' where id = %L$$, (select three from b)), 'cannot go from cancelled');
create temp table norun as select (app.capture('{"kind":"estimate","name":"N","email":"six@example.test"}') ->> 'booking_id')::uuid as id;
select test.throws('booking needs a run', format($$update app.slot_booking set status = 'booked' where id = %L$$, (select id from norun)), 'Pick a run');
-- run due
select test.eq('a close run with bookings opens the run due To-do', app.job_run_due((select run_date - 3 from app.run where id = (select id from run1))), 1);
select test.eq('it opens once', app.job_run_due((select run_date - 3 from app.run where id = (select id from run1))), 0);
update app.run set status = 'printing' where id = (select id from run1);
select test.eq('the run due To-do closes when the run moves on', (select count(*) from app.todo where kind = 'run_due' and done_at is null), 0::bigint);
select test.throws('a run cannot skip a step', format($$update app.run set status = 'done' where id = %L$$, (select id from run1)), 'cannot go from printing to done');
select test.throws('a run that left planned takes no new request', $$select pg_temp.req('seven@example.test', 'dental')$$, 'That run is closed');
select test.eq('planning runs twice adds nothing', app.job_runs_plan('2026-11-13'), 0);
select test.eq('one run per area per month', (select count(*) from (select area_id, date_trunc('month', run_date) from app.run group by 1, 2 having count(*) > 1) d), 0::bigint);
