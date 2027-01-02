-- 0217 to 0223: problems with steps, photos from the gallery, the days, undoing a step, the forecast, program terms, and files past their date (almash REQ-150).
select test.suite('supply jan2');
select test.mk_staff('sj_adm', 'admin'), test.mk_staff('sj_ops', 'ops'), test.mk_staff('sj_sal', 'sales'), test.mk_staff('sj_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:sj_' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.advertiser (business_name, contact_name, email, phone) values ('Maple Muffins', 'Mia Maple', 'sj-mia@example.test', '555-010-0177');
create temp table u as with r as (insert into app.run (area_id, run_date, status, capacity) select id, app.today(), 'out', 8 from app.area order by slug limit 1 returning id, area_id) select * from r;
insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status, quantity, quote_cents, tax_cents)
  select (select id from app.advertiser where email = 'sj-mia@example.test'), u.area_id, u.id, (select id from app.slot_type order by id limit 1), 'booked', 5000, 765432, 99506 from u;
create temp table b as select id, number, public_token as t from app.slot_booking where quote_cents = 765432;
create temp table w as select (pg_temp.d('ops', 'ops_do', 'distributor_save', '{"name": "Wes Walker", "email": "sj-wes@example.test"}') ->> 'id')::uuid as id;
create temp table tok as select pg_temp.d('ops', 'ops_do', 'route_save', jsonb_build_object('run_id', (select id from u), 'name', 'East side', 'hood', 'L5B', 'doors_planned', '600', 'due_from', app.today()::text, 'due_to', (app.today() + 1)::text, 'distributor_id', (select id from w))) as r;
create temp table rt as select (r ->> 'id')::uuid as id, r #>> '{mail,0,vars,token}' as t from tok;

-- 1. a problem: a status, dated notes, and words to each side
insert into app.incident (kind, body, run_id, booking_id) select 'complaint', 'Internal: the dog on Elm St', u.id, b.id from u, b;
create temp table i as select id from app.incident where body like 'Internal: the dog%';
create function pg_temp.step(p jsonb) returns jsonb language sql as $$ select pg_temp.d('ops', 'ops_do', 'incident_step', jsonb_build_object('id', (select id from i)) || p) $$;
select test.throws('a status we do not know', $$select pg_temp.step('{"stage": "lost"}')$$, 'from the list');
select test.throws('nothing new is refused', $$select pg_temp.step('{}')$$, 'new status or write a note');
select test.throws('words for a distributor need the distributor', $$select pg_temp.step('{"tell_distributor": "Please check Elm St."}')$$, 'Choose the distributor');
select pg_temp.step(jsonb_build_object('stage', 'looking', 'note', 'Called the walker, secret', 'distributor_id', (select id from w), 'tell_advertiser', 'We are checking the street.', 'tell_distributor', 'Please check Elm St again.')) as s \gset
select test.eq('the distributor gets their words, with their own link', (:'s'::jsonb #>> '{mail,0,code}') || ' ' || (:'s'::jsonb #>> '{mail,0,to}') || ' ' || (:'s'::text like '%check Elm St again%'), 'distributor_problem_update sj-wes@example.test true');
select test.eq('the advertiser gets one email', (select count(*) from app.notice where dedupe like 'problem-step:%' and code = 'advertiser_problem_update' and booking_id = (select id from b)), 1::bigint);
select test.ok('neither side reads the note of staff', :'s'::text not like '%secret%' and not exists (select 1 from app.notice where dedupe like 'problem-step:%' and vars::text like '%secret%') and app.my_request((select t from b))::text not like '%secret%' and app.my_request((select t from b))::text not like '%the dog%');
select test.ok('their request page shows the words', app.my_request((select t from b))::text like '%We are checking the street.%');
select test.eq('the log holds the day, the status and who wrote', (select stage || ' ' || (staff_id = test.id('staff:sj_ops')) from app.incident_note where incident_id = (select id from i)), 'looking true');

-- 3. the days
select test.ok('the route is under starts today and ends tomorrow', exists (select 1 from jsonb_array_elements(app.day_schedule() -> 0 -> 'starts') e where e ->> 'id' = (select id::text from rt) and e ->> 'who' = 'Wes Walker') and exists (select 1 from jsonb_array_elements(app.day_schedule() -> 1 -> 'ends') e where e ->> 'id' = (select id::text from rt)));
select test.eq('Operations and Admin see the days, Sales and Finance do not', concat_ws(' ', jsonb_typeof(pg_temp.d('ops', 'staff_read', 'desk') -> 'days'), jsonb_typeof(pg_temp.d('adm', 'staff_read', 'desk') -> 'days'), jsonb_typeof(pg_temp.d('sal', 'staff_read', 'desk') -> 'days'), jsonb_typeof(pg_temp.d('fin', 'staff_read', 'desk') -> 'days')), 'array array null null');

-- 5. the forecast
select test.eq('an offer is not yours yet', (select (f ->> 'yours_cents') || ' ' || ((f ->> 'offered_cents')::int > 0) from (select app.distributor_routes((select t from rt)) -> 'forecast' as f) q), '0 true');
select app.route_do((select t from rt), jsonb_build_object('what', 'accept', 'id', (select id from rt))) as x \gset
select app.route_do((select t from rt), jsonb_build_object('what', 'start', 'id', (select id from rt))) as x \gset
select test.eq('taken: 600 doors at their rate', (select (f ->> 'yours_cents')::bigint from (select app.distributor_routes((select t from rt)) -> 'forecast' as f) q), (select round(600 * app.distributor_rate_on(d, app.today() + 1) / 1000.0)::bigint from app.distributor d where d.id = (select id from w)));

-- 2. photos from the gallery
create function pg_temp.photo(n integer, p jsonb) returns text language sql as $$ select app.route_photo_add((select t from rt), jsonb_build_object('route', (select id from rt), 'id', md5('sj' || n)::uuid, 'storage_key', 'routes/sj' || n || '.jpg', 'bytes', 1000, 'sha256', repeat(n::text, 64)) || p) ->> 'state' $$;
select test.eq('an old photo from the gallery is refused, a new one is kept and named, and the camera works as before', concat_ws(' ', pg_temp.photo(1, jsonb_build_object('picked', 'true', 'taken_at', now() - interval '3 days')), pg_temp.photo(2, jsonb_build_object('picked', 'true', 'taken_at', now())), pg_temp.photo(3, jsonb_build_object('taken_at', now() - interval '3 days'))), 'early ok ok');
select test.eq('staff see which one came from the gallery', (select string_agg(picked::text, ',' order by storage_key) from app.route_photo where route_id = (select id from rt)), 'true,false');

-- 4. the last step
create function pg_temp.fix(p_who text, p jsonb) returns jsonb language sql as $$ select pg_temp.d(p_who, 'ops_do', 'booking_step_fix', jsonb_build_object('id', (select id from b), 'step', (select status from app.slot_booking where id = (select id from b))) || p) $$;
select test.throws('a step about money is never undone here', $$select pg_temp.fix('ops', '{"what": "undo", "reason": "a slip"}')$$, 'about a quote or money');
update app.slot_booking set status = 'artwork_ok', artwork_status = 'approved' where id = (select id from b);
update app.slot_booking set status = 'printed' where id = (select id from b);
select test.throws('Sales do not', $$select pg_temp.fix('sal', '{"what": "undo", "reason": "a slip"}')$$, 'operations staff');
select test.throws('a reason is needed', $$select pg_temp.fix('ops', '{"what": "undo"}')$$, 'Say why');
select test.throws('not a day to come', $$select pg_temp.fix('ops', jsonb_build_object('what', 'date', 'reason', 'late entry', 'on', app.today() + 1))$$, 'still to come');
select count(*) as before from app.notice \gset
select test.ok('undone, and nobody was told', pg_temp.fix('ops', '{"what": "undo", "reason": "pressed by mistake"}') ->> 'message' like '%Nobody was told%');
select test.eq('one step back, one line in the log, no email', (select status from app.slot_booking where id = (select id from b)) || ' ' || (select what || ' ' || from_status || ' ' || to_status || ' ' || told from app.step_fix where booking_id = (select id from b)) || ' ' || ((select count(*) from app.notice) - :before), 'artwork_ok undo printed artwork_ok false 0');
select pg_temp.fix('adm', jsonb_build_object('what', 'date', 'reason', 'entered a day late', 'on', app.today(), 'tell', 'true')) as x \gset
select test.eq('told when asked', (select count(*) from app.notice where code = 'advertiser_step_corrected' and booking_id = (select id from b)), 1::bigint);

-- 6. program terms: nothing before an Admin publishes. The walkers of other tests are out of the way: the job takes 20 at a time.
update app.distributor set status = 'ended' where id <> (select id from w) and status <> 'ended';
select test.throws('Operations do not publish', $$select pg_temp.d('ops', 'admin_do', 'program_terms_save', '{"body": "x"}')$$, null);
select test.eq('a draft sends nothing', app.job_program_terms(), '[]'::jsonb);
update app.setting set value = '"5 Test Street, Testville"' where key = 'mail_address';
create function pg_temp.publish() returns jsonb language sql as $$
  select pg_temp.d('adm', 'admin_do', 'program_terms_publish', jsonb_build_object('body', pg_temp.d('adm', 'admin_read', 'program_terms') #>> '{draft,body}', 'file_key', 'sign/2027/01/' || gen_random_uuid() || '.pdf', 'file_sha256', repeat('a', 64), 'bytes', 1000, 'pages', 1,
    'fields', '[{"id": "sign", "kind": "signature", "who": "signer", "n": 0, "page": 1, "x": 0.1, "y": 0.8, "w": 0.3, "h": 0.04, "label": "Signature", "required": true}]'::jsonb)) $$;
select test.throws('words that changed meanwhile are not published', $$select pg_temp.d('adm', 'admin_do', 'program_terms_publish', '{"body": "other words"}')$$, null);
select pg_temp.publish() as x \gset
select app.job_program_terms() as m \gset
select test.ok('published: the distributor gets their own link', exists (select 1 from jsonb_array_elements(:'m'::jsonb) e where e ->> 'to' = 'sj-wes@example.test' and e ->> 'code' = 'document_to_sign' and e #>> '{vars,path}' like '/sign/%'));
select test.eq('once', (select count(*) from jsonb_array_elements(app.job_program_terms()) e where e ->> 'to' = 'sj-wes@example.test'), 0::bigint);
select test.ok('their page says so and opens the copy', (app.distributor_routes((select t from rt)) ->> 'terms_to_sign')::boolean and app.program_terms_link((select t from rt)) like '/sign/%' and app.program_terms_link(repeat('0', 64)) is null);
select test.eq('a reminder after 3 days, one more after 4, then Operations call', (select string_agg(x, ' ') from (select coalesce((select string_agg(e ->> 'code', ',') from jsonb_array_elements(app.job_program_terms(now() + interval '3 days 1 hour')) e where e ->> 'to' = 'sj-wes@example.test'), 'none') as x) q), 'document_reminder');
update app.sign_doc_signer set told_count = 3, told_at = now() - interval '4 days' where email = 'sj-wes@example.test';
select app.job_program_terms() as x \gset
select test.eq('the To do is for Operations', (select role from app.todo where kind = 'program_terms_unsigned' and subject_id = (select id from w) and done_at is null), 'ops');
select pg_temp.d('adm', 'admin_do', 'program_terms_save', jsonb_build_object('body', repeat('A new rule about the doors. ', 10))) as x \gset
select test.eq('a new draft asks nobody', (select count(*) from jsonb_array_elements(app.job_program_terms()) e where e ->> 'to' = 'sj-wes@example.test'), 0::bigint);
select pg_temp.publish() as x \gset
select app.job_program_terms() as m \gset
select test.eq('new terms: signed again, and the older copy is withdrawn', (select count(*) from jsonb_array_elements(:'m'::jsonb) e where e ->> 'to' = 'sj-wes@example.test') || ' ' || (select string_agg(s.status, ' ' order by q.version) from app.program_terms_doc q join app.sign_doc s on s.id = q.doc_id where q.distributor_id = (select id from w)), '1 withdrawn sent');

-- 7. files past their date
update app.incident set status = 'resolved', stage = 'settled', resolution = 'Done', resolved_at = now() where id = (select id from i);
update app.slot_booking set status = 'printed' where id = (select id from b);
update app.slot_booking set status = 'delivered' where id = (select id from b);
update app.run set run_date = app.today() - 500 where id = (select id from u);
insert into app.artwork_file (booking_id, storage_key, content_type, bytes, sha256, created_at) select b.id, 'artwork/2025/01/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000, repeat('5e', 32), now() - interval '510 days' from b;
select id as f from app.artwork_file where sha256 = repeat('5e', 32) \gset
select test.eq('off: nothing is past its date', app.job_files_past(), 0);
update app.setting set value = '12' where key = 'keep_artwork_months';
select app.job_files_past() > 0 as x \gset
select test.ok('on: one To do for an Admin, and the file is still there', :'x'::boolean and exists (select 1 from app.todo where kind = 'files_past' and role = 'admin' and done_at is null) and exists (select 1 from app.artwork_file where id = :'f'));
select test.throws('only an Admin confirms', format('select pg_temp.d(''ops'', ''admin_do'', ''files_past_remove'', %L)', jsonb_build_object('lines', :'f', 'sure', 'yes')), null);
select test.throws('the box must be ticked', format('select pg_temp.d(''adm'', ''admin_do'', ''files_past_remove'', %L)', jsonb_build_object('lines', :'f')), 'Tick the box');
update app.incident set status = 'open' where id = (select id from i);
select test.throws('an open problem keeps the file', format('select pg_temp.d(''adm'', ''admin_do'', ''files_past_remove'', %L)', jsonb_build_object('lines', :'f', 'sure', 'yes')), 'not past their date');
update app.incident set status = 'resolved' where id = (select id from i);
select pg_temp.d('adm', 'admin_do', 'files_past_remove', jsonb_build_object('lines', :'f', 'sure', 'yes')) as x \gset
select test.ok('deleted, logged with who, and the storage is asked until it let go', not exists (select 1 from app.artwork_file where id = :'f') and (select removed_by = test.id('staff:sj_adm') and gone_at is null from app.file_removed where id = :'f') and app.files_removed_open()::text like '%' || :'f' || '%');
select test.ok('gone is gone', app.files_removed_open(array[:'f'::uuid])::text not like '%' || :'f' || '%');

-- 8. review: the faults found on the second read
-- a document that could not be made opens one To do, and the next ticks keep that one
create temp table bo as with r as (insert into app.distributor (name, email, rate_per_1000_cents) values ('Bo Bracket', 'bo@<sj>.example.test', 5000) returning id) select * from r;
select app.job_program_terms() as x \gset
select app.job_program_terms() as x \gset
select app.job_program_terms() as x \gset
select test.eq('one To do, not one for each tick', (select count(*) || ' ' || count(*) filter (where done_at is null) from app.todo where kind = 'program_terms_unsigned' and subject_id = (select id from bo)), '1 1');
update app.distributor set email = 'sj-bo@example.test' where id = (select id from bo);
select app.job_program_terms() as x \gset
select test.eq('it closes once the document went out', (select count(*) from app.todo where kind = 'program_terms_unsigned' and subject_id = (select id from bo) and done_at is null), 0::bigint);
-- an email that never left goes again once the site has an address of its own
create temp table so as select value from app.setting where key = 'site_origin';
update app.setting set value = '""' where key = 'site_origin';
update app.sign_doc_signer set told_at = null, told_count = 0 where email = 'sj-bo@example.test';
select test.eq('no address yet: nothing is tried again and again', (select count(*) from jsonb_array_elements(app.job_program_terms()) e where e ->> 'to' = 'sj-bo@example.test'), 0::bigint);
update app.setting set value = '"https://ads.example.test"' where key = 'site_origin';
select test.eq('with an address it goes', (select string_agg(e ->> 'code', ',') from jsonb_array_elements(app.job_program_terms()) e where e ->> 'to' = 'sj-bo@example.test'), 'document_to_sign');
update app.setting set value = (select value from so) where key = 'site_origin';

-- artwork approved by mistake is undone also when the run takes no new requests any more
insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status, quantity, quote_cents, tax_cents, artwork_status)
  select (select id from app.advertiser where email = 'sj-mia@example.test'), u.area_id, u.id, (select id from app.slot_type order by id limit 1), 'booked', 5000, 111100, 14443, 'received' from u;
create temp table b2 as select id from app.slot_booking where quote_cents = 111100;
update app.slot_booking set status = 'artwork_ok' where id = (select id from b2);
create function pg_temp.fix2(p_id uuid, p jsonb) returns jsonb language sql as $$ select pg_temp.d('ops', 'ops_do', 'booking_step_fix', jsonb_build_object('id', p_id, 'what', 'undo', 'reason', 'a slip', 'step', (select status from app.slot_booking where id = p_id)) || p) $$;
select pg_temp.fix2((select id from b2), '{}') as x \gset
select test.eq('undone to booked on a run that already went out', (select status from app.slot_booking where id = (select id from b2)), 'booked');
-- printed because the print order came in: the pieces are there, so the step stays
update app.slot_booking set status = 'artwork_ok' where id = (select id from b2);
update app.slot_booking set status = 'printed' where id = (select id from b2);
create temp table po as with s as (insert into app.supplier (name, email) values ('SJ Print', 'sj-print@example.test') returning id), o as (insert into app.print_order (run_id, supplier_id, status, due_on) select u.id, s.id, 'received', app.today() from u, s returning id) select * from o;
insert into app.print_order_line (order_id, booking_id, label, quantity) select po.id, b2.id, 'Maple Muffins', 100 from po, b2;
select test.throws('received prints keep the step', format('select pg_temp.fix2(%L, ''{}'')', (select id from b2)), 'print order');
-- a tip was paid after the delivery: that is money behind the step
insert into app.tip (booking_id, reference, status, amount_cents, sales_share_bp, paid_at) select b.id, 'TIP-SJ1', 'paid', 500, 0, now() from b;
select test.throws('a paid tip keeps the delivery', format('select pg_temp.fix2(%L, ''{}'')', (select id from b)), 'tip');

-- a route taken away after a problem does not lock the problem
insert into app.incident (kind, body, run_id, distributor_id) select 'other', 'Internal: gate locked', u.id, w.id from u, w;
update app.route set status = 'cancelled' where id = (select id from rt);
select pg_temp.d('ops', 'ops_do', 'incident_step', jsonb_build_object('id', (select id from app.incident where body = 'Internal: gate locked'), 'note', 'Talked to them')) as x \gset
select test.eq('the note is kept', (select count(*) from app.incident_note where body = 'Talked to them'), 1::bigint);

-- a signed form stays, and an open problem of the run keeps the artwork of its requests
update app.setting set value = '12' where key in ('keep_artwork_months', 'keep_document_months');
insert into app.distributor_doc (distributor_id, kind_id, storage_key, content_type, bytes, sha256, status, created_at)
  select w.id, k.id, 'distributor-docs/2025/01/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000, repeat(case when k.needs_end then 'd' else 'e' end, 64), x.status, now() - make_interval(days => x.age)
    from w, app.distributor_doc_kind k, (values ('replaced', 900), ('approved', 800)) x(status, age) where k.name in ('Insurance', 'Signed form');
select test.eq('an ended insurance page is listed, a signed form is not', (select string_agg(left(f.sha256, 1), ',' order by 1) from app.files_past(app.today()) f where f.kind = 'document'), 'd');
insert into app.artwork_file (booking_id, storage_key, content_type, bytes, sha256, created_at) select b.id, 'artwork/2025/01/' || gen_random_uuid() || '.pdf', 'application/pdf', 1000, repeat('6f', 32), now() - interval '510 days' from b;
insert into app.incident (kind, body, run_id) select 'missed_doors', 'Internal: a whole street', u.id from u;
select test.eq('kept while the problem of the run is open', (select count(*) from app.files_past(app.today()) f where f.sha256 = repeat('6f', 32)), 0::bigint);
update app.incident set status = 'resolved', resolved_at = now(), resolution = 'Done' where status = 'open' and run_id = (select id from u);
select test.eq('and listed once it is settled', (select count(*) from app.files_past(app.today()) f where f.sha256 = repeat('6f', 32)), 1::bigint);
