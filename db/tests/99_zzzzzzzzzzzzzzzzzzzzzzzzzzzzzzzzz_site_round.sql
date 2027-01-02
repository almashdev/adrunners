-- 0214 to 0216: new run dates by email, the promo calendar, published reviews, a search of your own records, and phone numbers by role (almash REQ-150).
select test.suite('site round');
insert into app.staff (id, email, name, role, active) values (test.id('sr:ops'), 'sr-ops@example.test', 'Oda Ops', 'ops', true), (test.id('sr:sal'), 'sr-sal@example.test', 'Sol Sales', 'sales', true), (test.id('sr:sa2'), 'sr-sa2@example.test', 'Sam Sales', 'sales', true),
  (test.id('sr:adm'), 'sr-adm@example.test', 'Ade Admin', 'admin', true), (test.id('sr:fin'), 'sr-fin@example.test', 'Fay Finance', 'finance', true);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('sr:' || p_who), 'aal2', p_call, p_name, p) $$;
create temp table t1 as select (app.today() + time '11:00') at time zone 'America/Toronto' as am;
create function pg_temp.am(p_days int default 0, p_plus interval default '0') returns timestamptz language sql as $$ select am + make_interval(days => p_days) + p_plus from t1 $$;

-- ---- new run dates by email
update app.setting set value = '"https://ads.example.test"' where key = 'site_origin'; update app.setting set value = '"1 Sample Street, Toronto, ON"' where key = 'mail_address';
select app.text_stops_set('[]');
select test.eq('off until an Admin switches it on', (select value::text from app.setting where key = 'run_news_on') || app.run_news_open(), 'falsefalse');
select test.throws('and nobody can ask yet', $$select app.run_news_ask('{"email": "nora@rn.example.ca", "areas": ["oakville"]}')$$, 'not open yet');
update app.setting set value = 'true' where key = 'run_news_on';
update app.setting set value = '""' where key = 'mail_address';
select test.ok('on, and still shut without our mailing address', not app.run_news_open());
update app.setting set value = '"1 Sample Street, Toronto, ON"' where key = 'mail_address';
select test.ok('the site knows it is open', (app.site_data() #>> '{settings,run_news_open}')::boolean);
select test.throws('an area or new areas', $$select app.run_news_ask('{"email": "nora@rn.example.ca", "areas": ["nowhere"]}')$$, 'Pick an area');
select test.throws('a real address', $$select app.run_news_ask('{"email": "nora", "areas": ["oakville"]}')$$, 'valid email');
create temp table n1 as select (app.run_news_ask('{"email": " Nora@RN.example.ca ", "areas": ["oakville"], "new_areas": true}') ->> 'id')::uuid as id;
select test.eq('asked, not confirmed', (select app.run_news_view(id) ->> 'state' from n1), 'asked');
create function pg_temp.due(p_at timestamptz default pg_temp.am()) returns text language sql as $$ select coalesce(string_agg((x ->> 'email') || ' ' || jsonb_array_length(x -> 'runs') || ' ' || jsonb_array_length(x -> 'areas'), ', ' order by x ->> 'email'), '') from jsonb_array_elements(app.run_news_due(p_at)) x $$;
create function pg_temp.send(p_subjects uuid[], p_at timestamptz default pg_temp.am(), p_link text default 'https://ads.example.test/u') returns boolean language sql as $$ select app.run_news_queue((select id from n1), to_jsonb(p_subjects), 'S', '<p>x</p>', 'x', p_link, p_at) $$;
insert into app.run (id, area_id, run_date, capacity, status, created_at) select test.id('sr:old'), id, app.today() + 200, 20, 'planned', now() - interval '2 days' from app.area where slug = 'oakville';
insert into app.run (id, area_id, run_date, capacity, status, created_at) select test.id('sr:new'), id, app.today() + 201, 20, 'planned', now() + interval '1 minute' from app.area where slug = 'oakville';
insert into app.run (id, area_id, run_date, capacity, status, created_at) select test.id('sr:new2'), id, app.today() + 202, 20, 'planned', now() + interval '1 minute' from app.area where slug = 'oakville';
select test.eq('without the press of the button nothing goes', pg_temp.due(), '');
select test.eq('confirmed', (select app.run_news_set(id, '{"what": "save", "areas": ["oakville"], "new_areas": true}') ->> 'state' from n1), 'on');
select test.ok('this is no yes to offers', not exists (select 1 from app.contact_consent where email = 'nora@rn.example.ca') and not app.greeting_may('nora@rn.example.ca'));
select test.eq('two new dates in one email; the date from before they asked is not news', pg_temp.due(), 'nora@rn.example.ca 2 0');
select test.eq('not at night', pg_temp.due(pg_temp.am(0, '9 hours')), '');
select test.ok('no one-click stop, no email', not pg_temp.send(array[test.id('sr:new'), test.id('sr:new2')], pg_temp.am(), null));
select test.ok('once it is queued', pg_temp.send(array[test.id('sr:new'), test.id('sr:new2')]));
select test.ok('it is in the outbox as marketing', (select category = 'marketing' and unsubscribe_url is not null and status = 'queued' from app.notification_outbox where to_address = 'nora@rn.example.ca' and code = 'advertiser_run_news'));
select test.ok('each run once, also on another day', not pg_temp.send(array[test.id('sr:new')], pg_temp.am(3)) and pg_temp.due(pg_temp.am(3)) = '');
insert into app.area (slug, name, headline, intro, meta_title, meta_description, active) values ('sr-newtown', 'Newtown', 'Door hangers in Newtown', 'A new area.', 'Newtown', 'A new area.', false);
select test.eq('an area that is not open is no news', pg_temp.due(pg_temp.am(3)), '');
update app.area set active = true, opened_at = now() + interval '1 minute' where slug = 'sr-newtown';
select test.eq('a new area is', pg_temp.due(pg_temp.am(3)), 'nora@rn.example.ca 0 1');
select test.eq('at most one a day', pg_temp.due(pg_temp.am()), '');
select app.unsubscribe('nora@rn.example.ca');
select test.eq('one click stops it', pg_temp.due(pg_temp.am(3)) || (select app.run_news_view(id) ->> 'state' from n1), 'off');
select test.ok('a stopped address may ask again', app.run_news_ask('{"email": "nora@rn.example.ca", "areas": ["mississauga"]}') is not null);
select app.run_news_set(id, '{"what": "save", "areas": ["oakville"]}') from n1;
select test.ok('the stop for every other email stays', exists (select 1 from app.email_suppression where address = 'nora@rn.example.ca') and not app.email_may_send('nora@rn.example.ca', 'marketing'));
select app.email_queue('nora@rn.example.ca', 'advertiser_run_news', 'S', '<p>x</p>', 'x', 'marketing', 'https://ads.example.test/u', 'sr-rn-yes'), app.email_queue('nora@rn.example.ca', 'advertiser_birthday_credit', 'S', '<p>x</p>', 'x', 'transactional', null, 'sr-rn-no');
select test.eq('the run dates go, nothing else does', (select string_agg(status, ' ' order by dedupe_key desc) from app.notification_outbox where dedupe_key like 'sr-rn-%'), 'queued suppressed');
select test.ok('on again for run dates, still out of offers and outreach', (select app.run_news_may(n) from app.run_news n join n1 using (id)) and not app.greeting_may('nora@rn.example.ca') and app.email_said_no('nora@rn.example.ca'));
select test.throws('nothing picked is a stop, and says so', $$select app.run_news_set((select id from n1), '{"what": "save", "areas": []}')$$, 'press Stop');
select app.run_news_set(id, '{"what": "stop"}') from n1;
select test.ok('the stop on the page', (select stopped_at is not null from app.run_news join n1 using (id)));
select test.eq('three times a day for one address, then quietly nothing', (select string_agg(coalesce((app.run_news_ask('{"email": "often@rn.example.ca", "areas": ["oakville"]}') is not null)::text, '?'), ' ') from generate_series(1, 4)), 'true true true false');

-- ---- the promo calendar
create function pg_temp.plan(p_who text, p jsonb default '{}') returns uuid language sql as $$ select (pg_temp.d(p_who, 'staff_do', 'promo_event_save', jsonb_build_object('kind', 'sale', 'name', 'Spring sale', 'subject', 'Spring runs are open', 'message', 'Book your area while it is open.', 'send_on', app.today() + 40, 'percent', '10', 'most', '100') || p) ->> 'id')::uuid $$;
update app.greeting_settings set enabled = false where id;
select test.throws('Operations do not see it', $$select pg_temp.d('ops', 'staff_read', 'promo_calendar')$$, 'Sales and administrators');
select test.throws('over the limit', $$select pg_temp.plan('sal', '{"percent": "21"}')$$, 'between 1 and 20');
update app.setting set value = '500' where key = 'discount_cap_bp';
select test.throws('the cap in Settings counts too', $$select pg_temp.plan('sal')$$, 'between 1 and 5');
update app.setting set value = '3000' where key = 'discount_cap_bp';
select test.throws('a sale has a percent', $$select pg_temp.plan('sal', '{"percent": "", "most": ""}')$$, 'needs a percent');
select test.throws('not today', $$select pg_temp.plan('sal', jsonb_build_object('send_on', app.today()))$$, 'from tomorrow on');
create temp table e1 as select pg_temp.plan('sal') as id;
select test.throws('one a day', $$select pg_temp.plan('sal')$$, 'Another email is planned');
create function pg_temp.act(p_who text, p_what text, p_version int default 1) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'promo_event_act', jsonb_build_object('id', (select id from e1), 'what', p_what, 'version', p_version)) $$;
select test.ok('an Admin has a To do that opens the row', exists (select 1 from app.todo t where t.subject_id = (select id from e1) and t.done_at is null and t.url like '/staff/promo-calendar?on=%#e-%'));
select test.throws('Sales do not approve', $$select pg_temp.act('sal', 'approve')$$, 'An Admin approves');
insert into app.advertiser (email, contact_name) values ('yes@pc.example.ca', 'Yara Yes'), ('no@pc.example.ca', 'Nils No');
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('yes@pc.example.ca', 'adrunners', 'email', 'granted', 'express');
create function pg_temp.next(p_days int, p_plus interval default '0') returns text language sql as $$ select coalesce(string_agg(x ->> 'email', ',') filter (where x ->> 'email' like '%@pc.example.ca'), '') from jsonb_array_elements(app.promo_event_next(200, pg_temp.am(p_days, p_plus))) x $$;
select test.eq('not approved: nothing goes on its day', pg_temp.next(40), '');
select pg_temp.d('sal', 'staff_do', 'promo_event_save', jsonb_build_object('id', (select id from e1), 'kind', 'sale', 'name', 'Spring sale', 'subject', 'Spring runs are open now', 'message', 'Book your area while it is open.', 'send_on', app.today() + 40, 'percent', '10', 'most', '100'));
select test.throws('approved are the words that were read', $$select pg_temp.act('adm', 'approve', 1)$$, 'changed while you were looking');
select pg_temp.act('adm', 'approve', 2);
select test.eq('approved, and the To do is closed', (select status from app.promo_event where id = (select id from e1)) || (select count(*) from app.todo where subject_id = (select id from e1) and done_at is null), 'approved0');
select test.eq('not the day before, not at night', pg_temp.next(39) || pg_temp.next(40, '-9 hours'), '');
update app.setting set value = '""' where key = 'mail_address';
select test.eq('not without our mailing address', pg_temp.next(40), '');
update app.setting set value = '"1 Sample Street, Toronto, ON"' where key = 'mail_address';
create temp table stops as select * from app.text_stop_sync;
delete from app.text_stop_sync where true;
select test.eq('not before the STOP list is known', pg_temp.next(40), '');
insert into app.text_stop_sync select * from stops;
-- two days between emails with offers (0226)
begin;
insert into app.notification_outbox (to_address, subject, html, body_text, category, code, unsubscribe_url, created_at) values ('yes@pc.example.ca', 's', 'h', 't', 'transactional', 'advertiser_birthday_credit', 'https://ads.example.test/u', pg_temp.am(39));
select pg_temp.next(40) as gap_near \gset
rollback;
begin;
insert into app.notification_outbox (to_address, subject, html, body_text, category, code, unsubscribe_url, created_at) values ('yes@pc.example.ca', 's', 'h', 't', 'transactional', 'advertiser_birthday_credit', 'https://ads.example.test/u', pg_temp.am(37));
select pg_temp.next(40) as gap_far \gset
rollback;
select test.eq('an offer went out the day before: this one leaves them out', :'gap_near', '');
select test.eq('three days before is long enough', :'gap_far', 'yes@pc.example.ca');
select test.eq('on its day: only who agreed to offers', pg_temp.next(40), 'yes@pc.example.ca');
select test.eq('the code: the percent, once a person, never added to another saving', (select p.percent_bp || ' ' || p.max_off_cents || ' ' || p.source from app.promo_code p join app.promo_event e on e.code = p.code where e.id = (select id from e1)), '1000 10000 greeting');
select test.ok('once in the outbox', app.promo_event_queue((select id from e1), 'yes@pc.example.ca', 'S', '<p>x</p>', 'x', 'https://ads.example.test/u') and not app.promo_event_queue((select id from e1), 'yes@pc.example.ca', 'S', '<p>x</p>', 'x', 'https://ads.example.test/u'));
select test.eq('and not offered again', pg_temp.next(40), '');
select test.throws('what is over stays', $$select pg_temp.d('sal', 'staff_do', 'promo_event_save', jsonb_build_object('id', (select id from e1)))$$, 'is over');
create temp table e2 as select pg_temp.plan('sal', jsonb_build_object('kind', 'event', 'percent', '', 'most', '', 'send_on', app.today() + 50)) as id;
select test.throws('another Sales person does not cancel it', $$select pg_temp.d('sa2', 'staff_do', 'promo_event_act', jsonb_build_object('id', (select id from e2), 'what', 'cancel'))$$, 'person who planned it');
select pg_temp.next(51);
select test.eq('never approved: closed the day after', (select status from app.promo_event where id = (select id from e2)), 'missed');

-- ---- reviews, records, phone numbers
insert into app.advertiser (id, email, contact_name, business_name, phone, auth_user_id) values (test.id('sr:a'), 'ann@sr.example.ca', 'Ann Able', 'Able Roofs', '+15555550142', test.id('sr:ua')), (test.id('sr:b'), 'bob@sr.example.ca', 'Bob Bold', 'Bold Taps', '+15555550177', test.id('sr:ub'));
insert into app.slot_booking (id, advertiser_id, area_id, run_id, slot_type_id, status) select test.id('sr:ba'), test.id('sr:a'), r.area_id, r.id, (select id from app.slot_type order by id limit 1), 'requested' from app.run r where r.id = test.id('sr:new');
insert into app.slot_booking (id, advertiser_id, area_id, run_id, slot_type_id, status) select test.id('sr:bb'), test.id('sr:b'), r.area_id, r.id, (select id from app.slot_type order by id limit 1), 'requested' from app.run r where r.id = test.id('sr:new2');
insert into app.slot_booking (id, advertiser_id, area_id, slot_type_id, status) select test.id('sr:bc'), test.id('sr:b'), (select id from app.area where slug = 'mississauga'), (select id from app.slot_type order by id limit 1), 'requested';
delete from app.review where true;
insert into app.slot_booking (id, advertiser_id, slot_type_id, status, public_token) values (test.id('sr:rv'), test.id('sr:a'), (select id from app.slot_type order by id limit 1), 'delivered', repeat('9', 64));
select app.review_submit(repeat('9', 64), '{"rating": "5", "body": "Great"}');
select test.ok('five stars waits for an Admin before it shows', app.reviews_public() is null);
delete from app.review where true;
delete from app.slot_booking where id = test.id('sr:rv');
select test.ok('no published review: nothing at all', app.reviews_public() is null and not (app.site_data() #>> '{settings,reviews_shown}')::boolean);
insert into app.review (booking_id, rating, body, status) values (test.id('sr:ba'), 2, 'Late.', 'private');
select test.ok('a private one is not shown', app.reviews_public() is null);
insert into app.review (booking_id, rating, body, status) values (test.id('sr:bb'), 5, 'Ten calls in a week.', 'published'), (test.id('sr:bc'), 4, 'Call me at 555 555 0177 or bob@sr.example.ca', 'published');
select test.eq('the average counts every review', (select (r ->> 'average') || ' ' || (r ->> 'count') || ' ' || (r ->> 'shown') from app.reviews_public() r), '3.7 3 2');
select test.ok('no name, no number, no address', app.reviews_public()::text !~* 'bold|bob|0177|ten calls.*late' and app.reviews_public()::text like '%Ten calls in a week%');

create function pg_temp.find(p_who text, p_q text) returns text language sql as $$ select coalesce(string_agg(distinct x ->> 'kind', ',' order by x ->> 'kind'), '') from jsonb_array_elements(app.account_search(test.id('sr:' || p_who), p_q)) x $$;
select test.eq('their own request and run, by area', pg_temp.find('ua', 'oakville'), 'requests,runs');
select test.eq('by number', pg_temp.find('ua', (select number from app.slot_booking where id = test.id('sr:ba'))), 'requests,runs');
select test.ok('nobody else''s, by number, by area or by a wild card', pg_temp.find('ua', (select number from app.slot_booking where id = test.id('sr:bb'))) = '' and pg_temp.find('ua', 'mississauga') = '' and pg_temp.find('ua', '%%') = '' and pg_temp.find('ua', '__') = '');
select test.ok('every link is their own', not exists (select 1 from jsonb_array_elements(app.account_search(test.id('sr:ua'), 'request')) x where x ->> 'href' not like '/my-request/' || (select public_token from app.slot_booking where id = test.id('sr:ba')) || '%'));
insert into app.invoice (bill_to, email, advertiser_id, status, sent_at, total_cents) select 'Bold Taps', 'bob@sr.example.ca', test.id('sr:b'), 'open', now(), 1000 where false;
update app.advertiser set blocked = true where id = test.id('sr:a');
select test.eq('a closed account finds nothing', pg_temp.find('ua', 'oakville'), '');
update app.advertiser set blocked = false where id = test.id('sr:a');
select test.eq('nobody signed in: nothing', app.account_search(null, 'oakville')::text, '[]');

create function pg_temp.phone(p_who text, p_booking text default 'ba') returns text language sql as $$ select pg_temp.d(p_who, 'staff_read', 'booking', jsonb_build_object('id', test.id('sr:' || p_booking))) ->> 'phone' $$;
select test.eq('Admin and Sales read the number', pg_temp.phone('adm') || pg_temp.phone('sal'), '+15555550142+15555550142');
select test.eq('Finance and Operations read its end', pg_temp.phone('fin') || '|' || pg_temp.phone('ops'), 'Ends in 0142|Ends in 0142');
select test.eq('in the list of advertisers and on the page too', (select string_agg(distinct x ->> 'phone', ',') from jsonb_array_elements(case when jsonb_typeof(pg_temp.d('fin', 'staff_read', 'advertisers')) = 'array' then pg_temp.d('fin', 'staff_read', 'advertisers') else pg_temp.d('fin', 'staff_read', 'advertisers') -> 'rows' end) x where x ->> 'id' = test.id('sr:a')::text)
  || '|' || (pg_temp.d('fin', 'staff_read', 'advertiser', jsonb_build_object('id', test.id('sr:a'))) ->> 'phone'), 'Ends in 0142|Ends in 0142');
update app.slot_booking set assignee_staff_id = test.id('sr:fin') where id = test.id('sr:ba');
select test.eq('the one it is given to reads it', pg_temp.phone('fin'), '+15555550142');
update app.slot_booking set status = 'booked' where id = test.id('sr:ba');
select test.eq('Operations read it on a run they work on, and only there', pg_temp.phone('ops') || '|' || pg_temp.phone('ops', 'bb'), '+15555550142|Ends in 0177');
insert into app.lead (id, name, phone, kind) values (test.id('sr:l'), 'Lee Lead', '+15555550188', 'contact');
select test.ok('leads: masked for Finance, whole for Sales', (pg_temp.d('fin', 'staff_read', 'leads'))::text !~ '5555550188' and (pg_temp.d('sal', 'staff_read', 'leads'))::text ~ '5555550188');
select test.eq('asked for, it shows', pg_temp.d('fin', 'staff_do', 'phone_show', jsonb_build_object('kind', 'booking', 'id', test.id('sr:bb'))) ->> 'message', '(555) 555-0177');
select test.ok('and the log says who and which, without the number', exists (select 1 from app.audit_log where actor = test.id('sr:fin')::text and action = 'phone.show' and subject = 'booking:' || test.id('sr:bb')) and not exists (select 1 from app.audit_log where action = 'phone.show' and (subject || detail::text) like '%0177%'));
insert into app.phone_thread (phone) values ('+15555550177'), ('+15555550188') on conflict do nothing;
select test.ok('no other read gives a number away', not exists (select 1 from unnest(array['ops', 'fin']) w cross join unnest(array['leads', 'advertisers', 'waitlist', 'threads', 'calls', 'bookings', 'desk', 'overview', 'data_checks', 'changes', 'alerts', 'todos', 'inbox', 'jump', 'results', 'call_bookings']) r where pg_temp.d(w, 'staff_read', r, '{"q": "Bold"}')::text ~ '5555550(177|188)'));
create function pg_temp.box(p_who text, p_more jsonb default '{}') returns text language sql as $$ select x ->> 'phone' || '|' || (x ->> 'name') || '|' || (x #>> '{card,phone}') from app._inbox_phones(test.id('sr:' || p_who), jsonb_build_object('person', 'customer:' || test.id('sr:b'), 'name', '+15555550177', 'phone', '+15555550177', 'card', jsonb_build_object('phone', '+15555550177', 'label', 'Bold Taps')) || p_more) x $$;
select test.eq('one conversation: its end for Finance, whole for Sales and for who took it', pg_temp.box('fin') || ' / ' || pg_temp.box('sal') || ' / ' || pg_temp.box('fin', '{"mine": true}'),
  'Ends in 0177|Ends in 0177|Ends in 0177 / +15555550177|+15555550177|+15555550177 / +15555550177|+15555550177|+15555550177');
select test.ok('the text way to answer names no more than the end', (app._inbox_phones(test.id('sr:fin'), jsonb_build_object('person', 'customer:' || test.id('sr:b'), 'ways', '[{"channel": "text", "id": "text:x", "to": "+15555550177"}]'::jsonb)) #>> '{ways,0,to}') = 'Ends in 0177');
