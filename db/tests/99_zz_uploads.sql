-- Files sent in the background (0127): one key is stored once for one person, and a pick of several files is one alert.
select test.suite('99_zz_uploads');
\set key 0f8fad5b-d9cb-469f-a165-70867728950e
select test.eq('the first try stores', app.upload_claim('person-a', 'artwork', :'key') ->> 'state', 'new');
select test.eq('a second try at the same time waits', app.upload_claim('person-a', 'artwork', :'key') ->> 'state', 'busy');
select app.upload_done('person-a', 'artwork', :'key', '{"id":"one"}');
select test.eq('a retry gets the first answer', app.upload_claim('person-a', 'artwork', :'key') -> 'answer' ->> 'id', 'one');
select test.eq('another person with the same key starts their own', app.upload_claim('person-b', 'artwork', :'key') ->> 'state', 'new');

create temp table ub as select b.id, b.number, b.public_token from app.slot_booking b where b.status = 'requested' and not exists (select 1 from app.artwork_file f where f.booking_id = b.id) order by b.created_at limit 1;
create function pg_temp.two(n int) returns jsonb language sql as $$
  select jsonb_build_object('storage_key', 'artwork/2026/12/' || gen_random_uuid() || '.png', 'content_type', 'image/png', 'bytes', 100, 'sha256', encode(sha256(('uploads' || n)::bytea), 'hex'), 'label', 'side ' || n) $$;
select app.artwork_add(pg_temp.two(n), p_token => (select public_token from ub)) from generate_series(1, 3) n;
select test.eq('three files from one pick are three files', (select count(*) from app.artwork_file where booking_id = (select id from ub)), 3::bigint);
select test.eq('and one line in the activity', (select count(*) from app.activity where kind = 'artwork' and url = '/staff/bookings/' || (select id from ub)), 1::bigint);
