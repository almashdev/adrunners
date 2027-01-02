-- 0197: calls people book from set weekly hours, and the calendar entry of a call, a run day and a route day (almash REQ-150).
select test.suite('calls and calendar');
insert into app.staff (id, email, name, role, active) values (test.id('cb:sal'), 'cb-sal@example.test', 'Sol Sales', 'sales', true), (test.id('cb:sal2'), 'cb-sal2@example.test', 'Sid Sales', 'sales', true), (test.id('cb:ops'), 'cb-ops@example.test', 'Oda Ops', 'ops', true),
  (test.id('cb:fin'), 'cb-fin@example.test', 'Fay Finance', 'finance', true), (test.id('cb:adm'), 'cb-adm@example.test', 'Ade Admin', 'admin', true);
insert into app.advertiser (id, email, contact_name, phone, auth_user_id) values (test.id('cb:a'), 'cb-a@people.example', 'Nora North', '+1 555 010 0143', test.id('cb:auth'));
insert into app.lead (id, name, email, phone, kind, status, owner_id, wants, advertiser_id) values (test.id('cb:l1'), 'Nora North', 'cb-a@people.example', null, 'contact', 'new', null, null, test.id('cb:a')),
  (test.id('cb:l2'), 'Ola Open', 'cb-l2@people.example', '416 555 0144', 'contact', 'new', test.id('cb:sal2'), null, null), (test.id('cb:l3'), 'Dee Driver', 'cb-l3@people.example', '416 555 0145', 'contact', 'new', null, 'deliver', null),
  (test.id('cb:l4'), 'Nell Nomail', null, '416 555 0146', 'contact', 'new', null, null, null), (test.id('cb:l5'), 'Sam Spam', 'cb-l5@people.example', null, 'contact', 'spam', null, null, null);
insert into app.slot_booking (id, number, public_token, advertiser_id, lead_id, slot_type_id, status, quantity) values (test.id('cb:b'), 'AR-CB001', md5('cb') || md5('b'), test.id('cb:a'), test.id('cb:l1'), 'door_hanger', 'requested', 2500);
update app.advertiser set phone = '416 555 0143' where id = test.id('cb:a');
update app.setting set value = '"team@people.example"' where key = 'staff_alert_email';
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id(p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.hours(p_from text, p_to text, p_off text default '') returns jsonb language sql as $$ select app.door(test.id('cb:sal'), 'aal2', 'staff_do', 'call_hours_set',
  (select jsonb_object_agg('d' || n || '_from', p_from) || jsonb_object_agg('d' || n || '_to', p_to) from generate_series(1, 7) n) || jsonb_build_object('minutes', '30', 'off', p_off)) $$;
create function pg_temp.at(p_days integer, p_time time) returns timestamptz language sql as $$ select (app.today() + p_days + p_time) at time zone 'America/Toronto' $$;
create function pg_temp.book(p_token text, p_at timestamptz, p_phone text default null, p_about text default null) returns jsonb language sql as $$ select app.call_book(p_token, jsonb_build_object('at', p_at, 'phone', p_phone, 'about', p_about)) $$;
create function pg_temp.token(p_who text) returns text language sql as $$ select app.call_link(test.id(p_who)) $$;

-- the hours
select test.throws('Operations do not set the hours', $$select pg_temp.d('cb:ops', 'staff_do', 'call_hours_set', '{"minutes": "15"}')$$, '%for Sales and administrators%');
select test.throws('Finance does not either', $$select pg_temp.d('cb:fin', 'staff_do', 'call_hours_set', '{"minutes": "15"}')$$, '%Finance staff%');
select test.throws('a day needs both ends', $$select pg_temp.d('cb:sal', 'staff_do', 'call_hours_set', '{"minutes": "15", "d1_from": "10:00"}')$$, '%both a start and an end%');
select test.throws('and an end after its start', $$select pg_temp.hours('12:00', '11:00')$$, '%before one call fits%');
select test.throws('a day off is a date', $$select pg_temp.hours('10:00', '12:00', 'Monday')$$, '%each day off as%');
select pg_temp.hours('10:00', '12:00', (app.today() + 3)::text || E'\n2020-01-01');
select test.eq('a day off that is over is dropped', (select jsonb_array_length(value -> 'off') from app.setting where key = 'call_hours'), 1);
select test.ok('the plain list of settings leaves the hours out', not (app.admin_settings() -> 'settings')::text like '%call_hours%');
select test.eq('two hours of half hours are four times a day', (select string_agg(to_char(s at time zone 'America/Toronto', 'HH24:MI'), ' ' order by s) from app.call_slots() s where (s at time zone 'America/Toronto')::date = app.today() + 2), '10:00 10:30 11:00 11:30');
select test.eq('none on the day off', (select count(*) from app.call_slots() s where (s at time zone 'America/Toronto')::date = app.today() + 3), 0::bigint);
select test.ok('none within two hours', not exists (select 1 from app.call_slots() s where s < now() + interval '2 hours'));

-- a slot request books from its own private link
select test.ok('a wrong link opens nothing', app.call_page(repeat('0', 64)) is null and app.call_page('') is null);
select test.ok('the page shows the end of the number and never the number', app.call_page(md5('cb') || md5('b')) ->> 'phone_end' = '43' and app.call_page(md5('cb') || md5('b'))::text not like '%0143%');
select test.throws('a time outside the hours', $$select pg_temp.book(md5('cb') || md5('b'), pg_temp.at(2, '09:00'))$$, '%taken or over%');
select test.throws('a time between the slots', $$select pg_temp.book(md5('cb') || md5('b'), pg_temp.at(2, '10:10'))$$, '%taken or over%');
select test.throws('no number, no call', $$select pg_temp.book(md5('cb') || md5('b'), pg_temp.at(2, '10:00'), '12')$$, '%phone number with its area code%');
select pg_temp.book(md5('cb') || md5('b'), pg_temp.at(2, '10:00'), null, 'Two areas') as b \gset
select test.eq('booked: one email to them, one to the team', (select string_agg(m ->> 'code' || ' ' || (m ->> 'to'), ' | ' order by m ->> 'code') from jsonb_array_elements(:'b'::jsonb -> 'mail') m), 'call_booked cb-a@people.example | staff_call_booked team@people.example');
select test.ok('the email to the team holds no number and no address of theirs', (select m::text from jsonb_array_elements(:'b'::jsonb -> 'mail') m where m ->> 'code' = 'staff_call_booked') not similar to '%(0143|cb-a@|North)%');
select id as call from app.call_booking where booking_id = test.id('cb:b') \gset
select test.eq('a To do for Sales that opens the exact call', (select role || ' ' || url || ' ' || due from app.todo where kind = 'call_booked' and subject_id = :'call' and done_at is null), 'sales /staff/phone?call=' || :'call' || ' ' || (app.today() + 2));
select test.eq('Sales and the Admin are alerted, Operations are not', (select string_agg(s.name, ', ' order by s.name) from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'call_booked' and a.url like '%' || :'call' and s.email like 'cb-%'), 'Ade Admin, Sid Sales, Sol Sales');
select test.ok('the request page shows it', (app.my_request(md5('cb') || md5('b')) ->> 'call_at')::timestamptz = pg_temp.at(2, '10:00') and (app.my_request(md5('cb') || md5('b')) ->> 'can_call')::boolean);
select test.ok('the same tap twice is one call', (pg_temp.book(md5('cb') || md5('b'), pg_temp.at(2, '10:00')) ->> 'again')::boolean);

-- no double booking: the function says it in words, and the table refuses whoever goes around it
select pg_temp.token('cb:l2') as t2, pg_temp.token('cb:l3') as t3 \gset
select test.throws('the time is taken', format('select pg_temp.book(%L, pg_temp.at(2, ''10:00''))', :'t2'), '%taken or over%');
select test.throws('the table refuses a second call over the same minutes', $$insert into app.call_booking (kind, lead_id, starts_at, ends_at) values ('advertiser', test.id('cb:l2'), pg_temp.at(2, '10:15'), pg_temp.at(2, '10:45'))$$, '%call_booking_one_line%');
select test.ok('the link of a lead stays the same', pg_temp.token('cb:l2') = :'t2' and pg_temp.token('cb:l5') is null);

-- a lead with an owner: that person alone hears of it
select pg_temp.book(:'t2', pg_temp.at(2, '10:30')) as b2 \gset
select id as call2 from app.call_booking where lead_id = test.id('cb:l2') \gset
select test.eq('the owner alone is alerted, and gets the email', (select string_agg(s.name, ', ') from app.alert a join app.staff s on s.id = a.staff_id where a.url like '%' || :'call2') || ' ' || (select m ->> 'to' from jsonb_array_elements(:'b2'::jsonb -> 'mail') m where m ->> 'code' = 'staff_call_booked'), 'Sid Sales cb-sal2@example.test');
-- somebody who wants to deliver: Operations
select pg_temp.book(:'t3', pg_temp.at(2, '11:00')) as b3 \gset
select id as call3 from app.call_booking where lead_id = test.id('cb:l3') \gset
select test.eq('Operations and the Admin are alerted for an applicant', (select string_agg(s.name, ', ' order by s.name) from app.alert a join app.staff s on s.id = a.staff_id where a.url like '%' || :'call3' and s.email like 'cb-%') || ' ' || (select role from app.todo where subject_id = :'call3'), 'Ade Admin, Oda Ops ops');
create function pg_temp.sees(p text) returns text language sql as $$ select coalesce(string_agg(c ->> 'name', ', ' order by c ->> 'starts_at'), '') from jsonb_array_elements(pg_temp.d(p, 'staff_read', 'call_bookings') -> 'calls') c $$;
select test.eq('who sees which calls', concat_ws(' | ', pg_temp.sees('cb:adm'), pg_temp.sees('cb:sal'), pg_temp.sees('cb:sal2'), pg_temp.sees('cb:ops'), pg_temp.sees('cb:fin')), 'Nora North, Ola Open, Dee Driver | Nora North | Nora North, Ola Open | Dee Driver | ');
select test.eq('the Call button rings the number they gave', pg_temp.d('cb:sal', 'staff_read', 'call_target', jsonb_build_object('kind', 'call', 'id', :'call')) ->> 'phone', '416 555 0143');
select test.throws('not the call of a colleague', format('select pg_temp.d(''cb:sal'', ''staff_read'', ''call_target'', %L)', jsonb_build_object('kind', 'call', 'id', :'call2')), '%no phone number%');

-- moved and cancelled by the same link
select pg_temp.book(md5('cb') || md5('b'), pg_temp.at(4, '11:30'), '416 555 0202') as m \gset
select test.eq('moved: the same call, its To do has the new day', (select count(*) || ' ' || max(t.due) || ' ' || bool_or((:'m'::jsonb ->> 'moved')::boolean) from app.todo t where t.subject_id = :'call'), '1 ' || (app.today() + 4) || ' true');
select test.ok('its old time is free again', pg_temp.at(2, '10:00') in (select app.call_slots()));
select test.eq('no reminder yet', jsonb_array_length(app.job_call_reminders(pg_temp.at(3, '11:00')) -> 'mail'), 0);
update app.call_booking set picked_at = now() - interval '1 day' where id = :'call';
select app.job_call_reminders(pg_temp.at(3, '12:00')) as r \gset
select test.eq('one reminder a day before, to them alone', (select string_agg(m ->> 'code' || ' ' || (m ->> 'to'), ' | ') from jsonb_array_elements(:'r'::jsonb -> 'mail') m where m ->> 'to' like 'cb-a@%' or m ->> 'code' like 'staff%'), 'call_reminder cb-a@people.example');
select test.eq('and never a second', (select count(*) from jsonb_array_elements(app.job_call_reminders(pg_temp.at(3, '13:00')) -> 'mail') m where m ->> 'to' like 'cb-a@%'), 0::bigint);
select app.call_cancel(md5('cb') || md5('b')) as c \gset
select test.eq('cancelled by them: both are told, the To do is closed, the team is alerted', (select string_agg(m ->> 'code', ' ' order by m ->> 'code') from jsonb_array_elements(:'c'::jsonb -> 'mail') m) || ' ' || (select count(*) from app.todo where subject_id = :'call' and done_at is null) || ' ' || (select count(*) from app.alert where url like '%' || :'call' and title like '%cancelled the call%' and staff_id = test.id('cb:sal')), 'call_cancelled staff_call_cancelled 0 1');
select test.eq('cancelling again does nothing', app.call_cancel(md5('cb') || md5('b')), '{"ok": true}'::jsonb);

-- staff settle a call
select test.throws('a cancellation by staff has a reason', format('select pg_temp.d(''cb:sal2'', ''staff_do'', ''call_act'', %L)', jsonb_build_object('id', :'call2', 'what', 'cancel')), '%Write why%');
select test.throws('a call to come is not done', format('select pg_temp.d(''cb:sal2'', ''staff_do'', ''call_act'', %L)', jsonb_build_object('id', :'call2', 'what', 'done')), '%still to come%');
select test.throws('Operations do not touch a call of Sales', format('select pg_temp.d(''cb:ops'', ''staff_do'', ''call_act'', %L)', jsonb_build_object('id', :'call2', 'what', 'cancel', 'reason', 'We are out')), '%not found%');
select test.eq('they read why', (select m -> 'vars' ->> 'reason' from jsonb_array_elements(pg_temp.d('cb:sal2', 'staff_do', 'call_act', jsonb_build_object('id', :'call2', 'what', 'cancel', 'reason', 'We are out that day')) -> 'mail') m where m ->> 'code' = 'call_cancelled'), 'We are out that day');
update app.call_booking set starts_at = now() - interval '1 hour', ends_at = now() - interval '30 minutes' where id = :'call3';
select pg_temp.d('cb:ops', 'staff_do', 'call_act', jsonb_build_object('id', :'call3', 'what', 'done'));
select test.ok('done: the To do is closed and the lead was spoken to', not exists (select 1 from app.todo where subject_id = :'call3' and done_at is null) and (select last_contact_at > now() - interval '1 minute' from app.lead where id = test.id('cb:l3')));

-- the link Sales send
select test.eq('the link goes out by email', pg_temp.d('cb:sal2', 'staff_do', 'call_link_send', jsonb_build_object('id', test.id('cb:l2'))) -> 'mail' -> 0 ->> 'code', 'call_link');
select test.throws('once a day', format('select pg_temp.d(''cb:sal2'', ''staff_do'', ''call_link_send'', %L)', jsonb_build_object('id', test.id('cb:l2'))), '%went out today%');
select test.throws('not to a lead with no address', format('select pg_temp.d(''cb:sal'', ''staff_do'', ''call_link_send'', %L)', jsonb_build_object('id', test.id('cb:l4'))), '%no email address%');
select test.throws('Sales leave applicants to Operations', format('select pg_temp.d(''cb:sal'', ''staff_do'', ''call_link_send'', %L)', jsonb_build_object('id', test.id('cb:l3'))), '%Operations send this%');
update app.setting set value = value || '{"days": {}}' where key = 'call_hours';
select test.ok('no hours: no times, no link and no way in', not exists (select 1 from app.call_slots()) and pg_temp.token('cb:l2') is null and not (app.my_request(md5('cb') || md5('b')) ->> 'can_call')::boolean);
select pg_temp.hours('10:00', '12:00');
update app.slot_booking set status = 'cancelled' where id = test.id('cb:b');
select test.throws('a closed request books no call', $$select pg_temp.book(md5('cb') || md5('b'), pg_temp.at(5, '10:00'))$$, '%closed%');

-- the calendar entry: an invite, the same answer on a retry, nothing when nothing changed, an update, one cancellation
create function pg_temp.cal(p_by text, p_start text, p_off boolean default false, p_only boolean default false) returns text language sql as $$ select case when v is null then 'none' else (case when (v ->> 'off')::boolean then 'off ' else 'on ' end) || (v ->> 'sequence') || ' ' || (v ->> 'starts') end
  from app.calendar_next(jsonb_build_object('key', 'run:' || test.id('cb:b'), 'email', 'Cb-A@people.example', 'by', p_by, 'starts', p_start, 'ends', p_start, 'title', 'Your ads go out', 'off', p_off, 'update_only', p_only)) v $$;
select test.eq('an update finds nobody invited', pg_temp.cal('n0', '2027-03-01', false, true), 'none');
select test.eq('a cancellation neither', pg_temp.cal('n0', '2027-03-01', true), 'none');
select test.eq('the invite', pg_temp.cal('n1', '2027-03-01'), 'on 0 2027-03-01');
select test.eq('the same email again', pg_temp.cal('n1', '2027-03-01'), 'on 0 2027-03-01');
select test.eq('another email, the same day: no file', pg_temp.cal('n2', '2027-03-01', false, true), 'none');
select test.eq('a new day is an update', pg_temp.cal('n3', '2027-03-08', false, true), 'on 1 2027-03-08');
select test.eq('called off', pg_temp.cal('n4', '2027-03-08', true), 'off 2 2027-03-08');
select test.eq('once', pg_temp.cal('n5', '2027-03-08', true), 'none');
select app.email_queue('cb-a@people.example', 'call_booked', 'S', '<p>x</p>', 'x', 'transactional', null, 'cb:file', '[{"filename": "invite.ics"}]');
select test.eq('the outbox hands the file to the sender', (select r -> 'files' -> 0 ->> 'filename' from jsonb_array_elements(app.outbox_due(200) -> 'rows') r where r ->> 'to' = 'cb-a@people.example'), 'invite.ics');

-- a route day
insert into app.area (id, slug, name, headline, intro, meta_title, meta_description) values (test.id('cb:area'), 'cb-area', 'Callville', 'h', 'i', 't', 'd');
insert into app.run (id, area_id, run_date, capacity) values (test.id('cb:run'), test.id('cb:area'), app.today() + 30, 10);
insert into app.distributor (id, name, email, status, rate_per_1000_cents) values (test.id('cb:d'), 'Dan Door', 'cb-d@people.example', 'active', 5000);
insert into app.route (id, run_id, name, hood, doors_planned, due_from, due_to, distributor_id, status) values (test.id('cb:r'), test.id('cb:run'), 'North side', 'L5B', 500, app.today() + 30, app.today() + 31, test.id('cb:d'), 'offered');
create function pg_temp.ev(p jsonb) returns text language sql as $$ select (p -> 0 -> 'event' ->> 'off') || ' ' || (p -> 0 -> 'event' ->> 'starts') || ' ' || (p -> 0 -> 'event' ->> 'ends') || ' ' || (p -> 0 -> 'vars' ? 'event') $$;
select test.eq('the offer carries the days of the route', pg_temp.ev(app.route_tell(test.id('cb:r'), test.id('cb:d'), 'distributor_route_offered', null, 'cb1')), 'false ' || (app.today() + 30) || ' ' || (app.today() + 31) || ' false');
select test.ok('the day before carries none', (app.route_tell(test.id('cb:r'), test.id('cb:d'), 'distributor_route_tomorrow', null, 'cb2') -> 0 -> 'event') = 'null'::jsonb);
select app.distributor_key_new(test.id('cb:d')) as dk \gset
select test.eq('a route given back leaves the calendar', pg_temp.ev(app.route_do(:'dk', jsonb_build_object('what', 'decline', 'id', test.id('cb:r'), 'reason', 'Away that week')) -> 'mail'), 'true ' || (app.today() + 30) || ' ' || (app.today() + 31) || ' false');

-- their own data
select test.ok('the copy of their data has their calls', (app.advertiser_export(test.id('cb:auth')) -> 'calls')::text like '%416 555 0202%');
update app.call_booking set status = 'booked' where id = :'call';
select app.account_delete(test.id('cb:auth'), '{"confirm": "DELETE"}');
select test.eq('a deleted account leaves no number, no open call and no invite', (select status || ' ' || (phone is null and email is null and about is null) from app.call_booking where id = :'call') || ' ' || (select count(*) from app.calendar_invite where email = 'cb-a@people.example'), 'cancelled true 0');

-- no reminder to a closed request or to spam
insert into app.lead (id, name, email, phone, kind, status) values (test.id('cb:l8'), 'Sly Spam', 'cb-l8@people.example', '416 555 0148', 'contact', 'new'), (test.id('cb:l9'), 'Cy Closed', 'cb-l9@people.example', '416 555 0149', 'contact', 'new');
insert into app.advertiser (id, email, contact_name, phone) values (test.id('cb:a9'), 'cb-l9@people.example', 'Cy Closed', '416 555 0149');
insert into app.slot_booking (id, number, public_token, advertiser_id, lead_id, slot_type_id, status, quantity) values (test.id('cb:b9'), 'AR-CB009', md5('cb9') || md5('b9'), test.id('cb:a9'), test.id('cb:l9'), 'door_hanger', 'requested', 2500);
select pg_temp.book(pg_temp.token('cb:l8'), pg_temp.at(6, '10:00')), pg_temp.book(md5('cb9') || md5('b9'), pg_temp.at(6, '11:00'));
update app.call_booking set picked_at = now() - interval '1 day' where lead_id in (test.id('cb:l8'), test.id('cb:l9'));
update app.lead set status = 'spam' where id = test.id('cb:l8');
update app.slot_booking set status = 'cancelled' where id = test.id('cb:b9');
select test.eq('a lead marked spam and a cancelled request get no reminder', (select count(*) from jsonb_array_elements(app.job_call_reminders(pg_temp.at(5, '12:00')) -> 'mail') m where m ->> 'to' in ('cb-l8@people.example', 'cb-l9@people.example')), 0::bigint);
