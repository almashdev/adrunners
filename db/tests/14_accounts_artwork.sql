-- Advertiser accounts and artwork files: an account sees only its own slot bookings, a file is added only by the
-- booking's advertiser or by staff, and the first file closes the "artwork missing" To-do by itself.
select test.suite('14_accounts_artwork');
create temp table acct as select app.advertiser_link('00000000-0000-0000-0000-00000000c001', 'Pat@Example.test', 'Pat Example') as r;
select test.ok('the account takes over the advertiser a form made earlier', (select (r ->> 'new')::boolean and r ->> 'email' = 'pat@example.test' from acct));
select test.eq('still one advertiser with that address', (select count(*) from app.advertiser where email = 'pat@example.test'), 1::bigint);
select test.ok('a second sign-in is not new', not (app.advertiser_link('00000000-0000-0000-0000-00000000c001', 'pat@example.test') ->> 'new')::boolean);
select test.throws('another auth user cannot take the same address', $$select app.advertiser_link('00000000-0000-0000-0000-00000000c0ff', 'pat@example.test')$$, 'already has an account');
select app.advertiser_link('00000000-0000-0000-0000-00000000c002', 'other@example.test', 'Olive Other');
select test.ok('the account page lists the person''s own slot bookings', jsonb_array_length(app.account_data('00000000-0000-0000-0000-00000000c001') -> 'bookings') >= 1);
select test.eq('a new account has no slot bookings', jsonb_array_length(app.account_data('00000000-0000-0000-0000-00000000c002') -> 'bookings'), 0);
select test.ok('an unknown auth user has no account', app.account_data('00000000-0000-0000-0000-00000000c0ee') is null);
select app.account_update('00000000-0000-0000-0000-00000000c002', '{"name":"Olive O","business_name":"Olive Bakery","phone":"+1 555 0142"}');
select test.eq('the holder changes their own details', (select business_name from app.advertiser where email = 'other@example.test'), 'Olive Bakery');
select test.throws('a name is needed', $$select app.account_update('00000000-0000-0000-0000-00000000c002', '{"name":" "}')$$, 'Add your name');

-- a booking of Pat's, booked without artwork: the To-do is open
create temp table bk as select b.id, b.number from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = 'pat@example.test' and b.status in ('requested', 'quoted', 'booked') and b.artwork_status = 'missing' order by b.created_at limit 1;
select test.ok('there is a booking to add artwork to', exists (select 1 from bk));
create function pg_temp.file(p_booking uuid, n integer, p_bytes integer default 2048) returns jsonb language sql as $$
  select jsonb_build_object('booking_id', p_booking, 'storage_key', 'artwork/2026/11/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.png', 'content_type', 'image/png', 'bytes', p_bytes, 'sha256', lpad(n::text, 64, 'a'), 'label', 'door hanger front.png') $$;
select test.throws('someone else''s account cannot add a file', format($$select app.artwork_add(pg_temp.file('%s', 1), '00000000-0000-0000-0000-00000000c002')$$, (select id from bk)), 'was not found');
select test.throws('nobody at all cannot add a file', format($$select app.artwork_add(pg_temp.file('%s', 1))$$, (select id from bk)), 'Sign in again');
select test.throws('a file over the size cap is refused', format($$select app.artwork_add(pg_temp.file('%s', 1, 26214401), '00000000-0000-0000-0000-00000000c001')$$, (select id from bk)), 'too large');
select test.throws('a key the server did not build is refused', format($$select app.artwork_add(pg_temp.file('%s', 1) || '{"storage_key":"../etc/passwd"}', '00000000-0000-0000-0000-00000000c001')$$, (select id from bk)), null);
select test.throws('an SVG is not a type the table takes', format($$select app.artwork_add(pg_temp.file('%s', 1) || '{"content_type":"image/svg+xml"}', '00000000-0000-0000-0000-00000000c001')$$, (select id from bk)), null);
create temp table f1 as select app.artwork_add(pg_temp.file((select id from bk), 1), '00000000-0000-0000-0000-00000000c001') as r;
select test.eq('the first file moves artwork to received', (select artwork_status from app.slot_booking where id = (select id from bk)), 'received');
select test.eq('no artwork To-do stays open for it', (select count(*) from app.todo where kind = 'artwork_missing' and subject_id = (select id from bk) and done_at is null), 0::bigint);
select test.ok('the owner may open the file', app.artwork_file_for((select (r ->> 'id')::uuid from f1), '00000000-0000-0000-0000-00000000c001') ->> 'storage_key' like 'artwork/%');
select test.ok('another account may not', app.artwork_file_for((select (r ->> 'id')::uuid from f1), '00000000-0000-0000-0000-00000000c002') is null);
select test.ok('active staff may', app.artwork_file_for((select (r ->> 'id')::uuid from f1), null, '00000000-0000-0000-0000-0000000000b1') is not null);
select test.ok('suspended staff may not', app.artwork_file_for((select (r ->> 'id')::uuid from f1), null, '00000000-0000-0000-0000-0000000000a1') is null);
select test.ok('nobody may', app.artwork_file_for((select (r ->> 'id')::uuid from f1)) is null);
select test.ok('staff add a file through the door', app.door('00000000-0000-0000-0000-0000000000b2', 'aal2', 'staff_do', 'artwork_add', pg_temp.file((select id from bk), 2)) ? 'id');
select test.eq('staff see both files', jsonb_array_length(app.door('00000000-0000-0000-0000-0000000000b2', 'aal2', 'staff_read', 'artwork', jsonb_build_object('id', (select id from bk)))), 2);
select test.throws('Finance cannot add a file', format($$select app.door('00000000-0000-0000-0000-0000000000a2', 'aal2', 'staff_do', 'artwork_add', pg_temp.file('%s', 3))$$, (select id from bk)), 'Finance staff can read');
select test.eq('the same file sent again is the first one', app.artwork_add(pg_temp.file((select id from bk), 1), '00000000-0000-0000-0000-00000000c001') ->> 'id', (select r ->> 'id' from f1));
update app.setting set value = '2' where key = 'artwork_max_files';
select test.throws('the file count is capped by a setting', format($$select app.artwork_add(pg_temp.file('%s', 4), '00000000-0000-0000-0000-00000000c001')$$, (select id from bk)), 'most files');
update app.setting set value = '10' where key = 'artwork_max_files';
select test.throws('Operations cannot close an account', format($$select app.door('00000000-0000-0000-0000-0000000000b2', 'aal2', 'admin_do', 'advertiser_block', '{"id":"%s","blocked":"true"}')$$, (select id from app.advertiser where email = 'other@example.test')), 'administrators');
select app.door('00000000-0000-0000-0000-0000000000b1', 'aal2', 'admin_do', 'advertiser_block', jsonb_build_object('id', (select id from app.advertiser where email = 'other@example.test'), 'blocked', 'true'));
select test.ok('a closed account reads nothing at once', app.account_data('00000000-0000-0000-0000-00000000c002') is null);
select test.throws('and cannot sign in again', $$select app.advertiser_link('00000000-0000-0000-0000-00000000c002', 'other@example.test')$$, 'account is closed');
