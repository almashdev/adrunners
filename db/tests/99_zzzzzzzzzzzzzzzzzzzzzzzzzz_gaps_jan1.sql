-- 0189: mail that is too late, sign-ins from a new device, joined accounts, problems reported by the advertiser, the quote before it goes, the name in the chat (almash REQ-150).
select test.suite('gaps jan1');
insert into app.staff (id, email, name, role, active) values (test.id('gj:sal'), 'gj-sal@example.test', 'Sol Sales', 'sales', true), (test.id('gj:ops'), 'gj-ops@example.test', 'Oda Ops', 'ops', true),
  (test.id('gj:fin'), 'gj-fin@example.test', 'Fay Finance', 'finance', true), (test.id('gj:adm'), 'gj-adm@example.test', 'Ade Admin', 'admin', true);
insert into app.advertiser (id, email, contact_name, auth_user_id) values (test.id('gj:a'), 'gj-old@people.example', 'Nora North', test.id('gj:auth-a')), (test.id('gj:b'), 'gj-new@people.example', 'Nora North', test.id('gj:auth-b')),
  (test.id('gj:c'), 'gj-typed@people.example', 'Tia Typed', null), (test.id('gj:d'), 'gj-kept@people.example', 'Kai Kept', test.id('gj:auth-d'));
insert into app.area (id, slug, name, headline, intro, meta_title, meta_description) values (test.id('gj:area'), 'gj-area', 'Gapsville', 'h', 'i', 't', 'd');
insert into app.run (id, area_id, run_date, capacity) values (test.id('gj:run'), test.id('gj:area'), (now() at time zone 'America/Toronto')::date + 30, 10);
insert into app.slot_booking (id, number, public_token, advertiser_id, slot_type_id, status, quantity, run_id, industry_id) select test.id('gj:k'), 'AR-GJ001', md5('gj') || md5('k'), test.id('gj:a'), 'door_hanger', 'booked', 2500, test.id('gj:run'), (select id from app.industry order by id limit 1);
insert into app.slot_booking (id, number, public_token, advertiser_id, slot_type_id, status, quantity, run_id, industry_id) select test.id('gj:q'), 'AR-GJ002', md5('gj') || md5('q'), test.id('gj:a'), 'door_hanger', 'requested', 2500, test.id('gj:run'), (select id from app.industry order by id offset 1 limit 1);

-- 1. mail for a moment that is over
delete from app.notification_outbox;
create function pg_temp.mail(p_code text, p_book text, p_age interval default '0') returns uuid language plpgsql as $$ declare v uuid := gen_random_uuid(); begin
  insert into app.notice (id, audience, advertiser_id, booking_id, code, created_at, dedupe) values (v, 'advertiser', test.id('gj:a'), test.id(p_book), p_code, now() - p_age, v::text);
  perform app.email_queue('gj-old@people.example', p_code, 'S', '<p>x</p>', 'x', 'transactional', null, 'notice:' || v); return v; end $$;
create function pg_temp.out(p_notice uuid) returns text language sql as $$ select concat_ws(' ', status, last_error) from app.notification_outbox where dedupe_key = 'notice:' || p_notice $$;
update app.slot_booking set artwork_status = 'missing' where id = test.id('gj:k');
select pg_temp.mail('advertiser_artwork_reminder', 'gj:k') as art, pg_temp.mail('advertiser_quote_ready', 'gj:q') as quote \gset
select test.eq('a reminder that is still true stays', app.outbox_expire(), 0);
update app.slot_booking set artwork_status = 'received' where id = test.id('gj:k');
select test.eq('the artwork arrived before the reminder went: it is dropped', app.outbox_expire(), 1);
select test.eq('and says why', pg_temp.out(:'art'), 'suppressed Not sent: it was settled before the email could go.');
select test.eq('a quote is never too late', pg_temp.out(:'quote'), 'queued');
select pg_temp.mail('advertiser_quote_reminder', 'gj:q') as rem, pg_temp.mail('advertiser_balance_overdue', 'gj:k') as bal \gset
select app.outbox_expire();
select test.eq('a reminder of a quote that is not open, and of a balance that is paid', pg_temp.out(:'rem') || ' | ' || pg_temp.out(:'bal'), 'suppressed Not sent: it was settled before the email could go. | suppressed Not sent: it was settled before the email could go.');
select pg_temp.mail('advertiser_run_soon', 'gj:k') as soon \gset
select app.outbox_expire();
select test.eq('the run is still ahead: it stays', pg_temp.out(:'soon'), 'queued');
update app.notification_outbox set claimed_at = now() where dedupe_key = 'notice:' || :'soon';
update app.run set run_date = (now() at time zone 'America/Toronto')::date - 1 where id = test.id('gj:run');
select app.outbox_expire();
select test.eq('one that is being sent now is left alone', pg_temp.out(:'soon'), 'queued');
update app.notification_outbox set claimed_at = null where dedupe_key = 'notice:' || :'soon';
select app.outbox_expire();
select test.eq('the run was yesterday: it is dropped', pg_temp.out(:'soon'), 'suppressed Not sent: it was settled before the email could go.');
update app.run set run_date = (now() at time zone 'America/Toronto')::date + 30 where id = test.id('gj:run');
select pg_temp.mail('advertiser_run_soon', 'gj:k', interval '30 days') as old \gset
select app.outbox_expire();
select test.ok('the age counts from the moment, not from the queue', pg_temp.out(:'old') like 'suppressed Not sent: it waited too long%');

-- 2. a device the account never used
select test.eq('words for a browser', app.device_words('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36') || ' | ' || app.device_words('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Version/18 Mobile Safari/604.1')
  || ' | ' || app.device_words('Pixel 9', 'android') || ' | ' || app.device_words('Phone', 'ios') || ' | ' || app.device_words(''), 'Chrome on Windows | Safari on iPhone | the AdRunners app on Android (Pixel 9) | the AdRunners app on iPhone | a device we do not know');
select test.ok('the first device says nothing', app.account_device_seen(test.id('gj:auth-a'), 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0') is null);
select test.ok('nor does the same one again', app.account_device_seen(test.id('gj:auth-a'), 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0') is null);
select test.eq('a second one is told', (select concat_ws(' ', x ->> 'email', x ->> 'device') from app.account_device_seen(test.id('gj:auth-a'), 'Pixel 9', 'android') x), 'gj-old@people.example the AdRunners app on Android (Pixel 9)');
select test.ok('once', app.account_device_seen(test.id('gj:auth-a'), 'Pixel 9', 'android') is null);
-- a phone that was signed in before we kept devices
insert into app.advertiser_device (advertiser_id, device, seeded) values (test.id('gj:d'), 'the AdRunners app on iPhone', true);
select test.ok('the first browser after that is no news', app.account_device_seen(test.id('gj:auth-d'), 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0') is null);
select test.ok('the phone we knew is none either', app.account_device_seen(test.id('gj:auth-d'), 'Phone', 'ios') is null);
select test.eq('another phone and a second browser are', (app.account_device_seen(test.id('gj:auth-d'), 'Pixel 9', 'android') ->> 'device') || ', ' || (app.account_device_seen(test.id('gj:auth-d'), 'Mozilla/5.0 (X11; Linux x86_64) Firefox/130.0') ->> 'device'), 'the AdRunners app on Android (Pixel 9), Firefox on Linux');
select test.ok('a person without an account: nothing', app.account_device_seen(gen_random_uuid(), 'x') is null);

-- 4. a problem reported by the advertiser
select test.throws('not before the slot is booked', format($$select app.incident_report(%L, '{"kind":"other","body":"Hello"}')$$, md5('gj') || md5('q')), 'You can report a problem once your slot is booked. Until then, write to us.');
select test.throws('not with a wrong link', $$select app.incident_report(repeat('0', 64), '{"kind":"other","body":"Hello"}')$$, 'That request was not found.');
insert into app.distributor (id, name, email, rate_per_1000_cents, status) values (test.id('gj:dis'), 'Dee Distributor', 'gj-dee@people.example', 6000, 'active');
insert into app.route (id, run_id, name, hood, doors_planned, due_from, due_to, distributor_id, status) values (test.id('gj:r1'), test.id('gj:run'), 'Gaps North', 'North', 500, (now() at time zone 'America/Toronto')::date - 2, (now() at time zone 'America/Toronto')::date - 1, test.id('gj:dis'), 'finished'),
  (test.id('gj:r2'), test.id('gj:run'), 'Gaps South', 'South', 500, (now() at time zone 'America/Toronto')::date + 2, (now() at time zone 'America/Toronto')::date + 3, test.id('gj:dis'), 'accepted');
select app.incident_report(md5('gj') || md5('k'), '{"kind":"missed_doors","body":"Maple Street got nothing"}') as rep \gset
select (:'rep'::jsonb ->> 'id') as inc \gset
select test.eq('the distributor who did the work hears the kind of problem, not the words: written in the same step as the report', (select count(*) || ' ' || max(code) || ' ' || max(vars #>> '{mail,code}') || ' ' || max(vars #>> '{mail,to}') || ' ' || max(vars #>> '{mail,vars,reason}') || ' ' || max(vars #>> '{mail,vars,route}') || ' ' || bool_or(vars::text like '%Maple%') from app.notice where audience = 'distributor' and dedupe like 'route-problem:' || test.id('gj:r1') || '%'),
  '1 distributor_route_problem distributor_route_problem gj-dee@people.example Doors we missed Gaps North false');
select test.ok('the answer to the browser holds no email', not (:'rep'::jsonb ? 'mail'));
select id as disn from app.notice where audience = 'distributor' and dedupe like 'route-problem:' || test.id('gj:r1') || '%' \gset
update app.notice set created_at = now() - interval '20 years' where id = :'disn';
select test.eq('the tick gets it with the whole email', (select (x ->> 'audience') || ' ' || (x #>> '{vars,mail,to}') from jsonb_array_elements(app.notices_due(200)) x where x ->> 'id' = :'disn'), 'distributor gj-dee@people.example');
select app.notices_sent(jsonb_build_array(jsonb_build_object('id', :'disn', 'ok', true)));
select test.eq('once sent, the private link of the distributor is gone', (select state || vars::text from app.notice where id = :'disn'), 'done{}');
select test.eq('the advertiser and the team each get one email', (select string_agg(audience || ' ' || code || coalesce(' ' || (vars ->> 'kind'), ''), ', ' order by code) from app.notice where booking_id = test.id('gj:k') and code like '%problem%'), 'advertiser advertiser_problem_received missed_doors, staff staff_problem_reported');
select test.eq('Operations has one To do that opens this report', (select string_agg(role || ' ' || url, ',') from app.todo where kind = 'advertiser_problem' and done_at is null), 'ops /staff/incidents#i-' || :'inc');
select test.ok('the alert opens it too', (select count(*) > 0 and bool_and(url = '/staff/incidents#i-' || :'inc') from app.alert where title like 'New incident: missed doors%' and body like '%Maple Street%'));
select test.ok('the same words again are the same report', (app.incident_report(md5('gj') || md5('k'), '{"kind":"missed_doors","body":"Maple Street got nothing"}') ->> 'again')::boolean);
select app.incident_report(md5('gj') || md5('k'), '{"kind":"other","body":"A question on the map"}') as rep2 \gset
select test.eq('another kind goes to the team only, and the same route hears once a day', (select count(*) from app.notice where audience = 'distributor' and dedupe like 'route-problem:' || test.id('gj:r1') || '%'), 1::bigint);
select app.incident_report(md5('gj') || md5('k'), '{"kind":"complaint","body":"The third one"}');
select test.throws('three a day', format($$select app.incident_report(%L, '{"kind":"other","body":"The fourth"}')$$, md5('gj') || md5('k')), 'We have your reports of today. A person on our team answers those first.');
select test.throws('staff cannot settle it without an answer', format($$select app.door(%L, 'aal2', 'staff_do', 'incident_resolve', '{"id":"%s","resolution":"Crew went back"}')$$, test.id('gj:ops'), :'inc'), 'The advertiser reads about this one. Write what they should read about how it ended.');
select app.door(test.id('gj:ops'), 'aal2', 'staff_do', 'incident_resolve', jsonb_build_object('id', :'inc', 'resolution', 'Crew went back, inside note', 'answer', 'Maple Street got its flyers on Tuesday.'));
select test.eq('settled: one email with the answer, never the inside note', (select count(*) || ' ' || max(vars ->> 'answer') || ' ' || bool_or(vars::text like '%inside note%') from app.notice where code = 'advertiser_problem_settled' and booking_id = test.id('gj:k')), '1 Maple Street got its flyers on Tuesday. false');
select test.eq('the To do is done', (select count(*) from app.todo where kind = 'advertiser_problem' and subject_id::text = :'inc' and done_at is null), 0::bigint);
select test.eq('the request page shows the report and the answer', (select (r ->> 'can_report') || ' ' || jsonb_array_length(r -> 'problems') || ' ' || (select x ->> 'answer' from jsonb_array_elements(r -> 'problems') x where x ->> 'id' = :'inc') || ' ' || (r::text like '%inside note%') from (select app.my_request(md5('gj') || md5('k')) r) z), 'true 3 Maple Street got its flyers on Tuesday. false');
select test.eq('staff read who reported it', (select x ->> 'reporter' from jsonb_array_elements(app.door(test.id('gj:sal'), 'aal2', 'staff_read', 'incidents', '{}') -> 'rows') x where x ->> 'id' = :'inc'), 'The advertiser');

-- 5. the quote before it goes
select test.throws('Finance does not write quotes', format($$select app.door(%L, 'aal2', 'staff_read', 'quote_preview', '{"id":"%s","amount":"400"}')$$, test.id('gj:fin'), test.id('gj:q')), 'Finance staff can read here. Ask Sales or Operations to make this change.');
select test.throws('the same refusal as sending', format($$select app.door(%L, 'aal2', 'staff_read', 'quote_preview', '{"id":"%s","amount":"free"}')$$, test.id('gj:sal'), test.id('gj:q')), 'Enter the price');
create temp table gj_before as select status, quote_cents, updated_at, (select count(*) from app.notice) as n from app.slot_booking where id = test.id('gj:q');
select app.door(test.id('gj:sal'), 'aal2', 'staff_read', 'quote_preview', jsonb_build_object('id', test.id('gj:q'), 'amount', '400', 'note', 'Two sides.')) as pre \gset
select test.eq('400 dollars: 52 HST, 452 in all', (select concat_ws(' ', x ->> 'code', x ->> 'to', x #>> '{vars,quote_cents}', x #>> '{vars,tax_cents}', x #>> '{vars,total_cents}', x #>> '{vars,quote_note}') from (select :'pre'::jsonb x) z), 'advertiser_quote_ready gj-old@people.example 40000 5200 45200 Two sides.');
select test.ok('the private link is not in it', :'pre'::jsonb #> '{vars,token}' is null and position(md5('gj') || md5('q') in :'pre') = 0);
select test.ok('nothing was sent and nothing changed', (select b.status = s.status and b.quote_cents is not distinct from s.quote_cents and b.updated_at is not distinct from s.updated_at and s.n = (select count(*) from app.notice) from app.slot_booking b, gj_before s where b.id = test.id('gj:q')));

-- 6. a chat belongs to the advertiser who wrote it
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000189e1", "page": "/"}') ->> 'token' as tok \gset
select test.ok('a visitor goes on with a chat that nobody owns', app.chat_mine(:'tok', null));
select test.ok('the one they began before the sign-in goes on after it', app.chat_mine(:'tok', test.id('gj:auth-a')));
select test.eq('and takes the name and the address of the account', (select concat_ws(' ', name, email) from app.chat_conversation where token = :'tok'), 'Nora North gj-old@people.example');
select test.ok('signed out, or another person on the same computer: its key opens nothing', not app.chat_mine(:'tok', null) and not app.chat_mine(:'tok', test.id('gj:auth-d')));
select test.ok('the advertiser who wrote it reads on', app.chat_mine(:'tok', test.id('gj:auth-a')));
select test.ok('a wrong key opens nothing', not app.chat_mine(repeat('0', 64), null));
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000189e2", "page": "/", "name": "Olive Other", "email": "gj-olive@people.example"}') ->> 'token' as tok2 \gset
select test.ok('a chat with the address of another person is not taken over', not app.chat_mine(:'tok2', test.id('gj:auth-a')));
select test.eq('and keeps its name', (select concat_ws(' ', name, email) from app.chat_conversation where token = :'tok2'), 'Olive Other gj-olive@people.example');
select test.ok('the visitor who wrote it reads on', app.chat_mine(:'tok2', null));

-- 3. two accounts joined
insert into app.mobile_session (token_sha256, auth_id, platform, device) values (md5('gj-phone') || md5('8'), test.id('gj:auth-a'), 'ios', 'Phone');
select test.throws('two people who sign in are shown, and need a yes', format($$select app.advertiser_merge('{"from":"%s","into":"%s"}', %L)$$, test.id('gj:a'), test.id('gj:b'), test.id('gj:adm')),
  'Both accounts have a sign-in: Nora North (gj-old@people.example) and Nora North (gj-new@people.example). If this is the same person, turn on "They are the same person" and press again. Both can then open the account you keep.');
select app.advertiser_merge(jsonb_build_object('from', test.id('gj:a'), 'into', test.id('gj:b'), 'confirm', 'yes'), test.id('gj:adm'));
select test.ok('the chat of the closed account came along', app.chat_mine(:'tok', test.id('gj:auth-b')));
select test.eq('a security email goes to both addresses that sign in, the main one first', app.account_proven(test.id('gj:auth-b')), '["gj-new@people.example", "gj-old@people.example"]'::jsonb);
-- the older address finds the account that was kept
select app.capture('{"kind": "slot_request", "name": "Nora North", "email": "GJ-old@people.example", "area": "gj-area"}') as cap \gset
select test.eq('a request from it lands there, and no second account is made', (select count(*) from app.advertiser where email = 'gj-old@people.example') || ' ' || (select count(*) from app.slot_booking where advertiser_id = test.id('gj:b') and id not in (test.id('gj:k'), test.id('gj:q'))), '0 1');
select app.game_claim('{"email": "gj-old@people.example", "name": "Nora North", "visitor": "gj-game"}');
select test.eq('a game from it lands there', (select count(*) || ' ' || bool_and(advertiser_id = test.id('gj:b')) from app.game_play where email = 'gj-old@people.example'), '1 true');
insert into app.lead (id, name, email, source, brand_id, kind, owner_id) values (test.id('gj:lead'), 'Nora North', 'gj-old@people.example', 'contact', 'adrunners', 'contact', test.id('gj:sal'));
select app.door(test.id('gj:sal'), 'aal2', 'staff_do', 'lead_request', jsonb_build_object('id', test.id('gj:lead'), 'area', 'gj-area'));
select test.eq('a request made from a lead lands there', (select advertiser_id from app.slot_booking where lead_id = test.id('gj:lead')), test.id('gj:b'));
select test.eq('an email from it is that account in the inbox', (select string_agg(person, ',') from app._mail_people('gj-old@people.example')), 'customer:' || test.id('gj:b'));
select test.eq('no second account was made on the way', (select count(*) from app.advertiser where email = 'gj-old@people.example'), 0::bigint);
select test.throws('a new sign-up with it is told to sign in', $$select app.advertiser_link(gen_random_uuid(), 'gj-old@people.example', 'Nora North')$$, 'That address already has an account. Sign in with it.');
select test.eq('the hub finds it', app.internal_customer('{"email": "gj-old@people.example"}')::text like '%' || test.id('gj:b') || '%', true);
select test.eq('both addresses hear of it, once', (select count(*) || ' ' || max(vars ->> 'send_to') || ' ' || max(vars ->> 'also_to') || ' ' || max(vars ->> 'both') from app.notice where code = 'account_joined' and advertiser_id = test.id('gj:b')), '1 gj-new@people.example gj-old@people.example yes');
update app.notice set created_at = now() - interval '10 years' where code = 'account_joined' and advertiser_id = test.id('gj:b');
select test.eq('it goes to the address that signs in', (select x ->> 'to' from jsonb_array_elements(app.notices_due(200)) x where x #>> '{vars,also_to}' = 'gj-old@people.example'), 'gj-new@people.example');
select app.advertiser_link(test.id('gj:auth-a'), 'gj-old@people.example', 'Nora North') as link \gset
select test.eq('the old way to sign in opens the account that was kept', (:'link'::jsonb ->> 'id') || (:'link'::jsonb ->> 'auth') || (:'link'::jsonb ->> 'new'), test.id('gj:b')::text || test.id('gj:auth-b') || 'false');
select test.ok('the phone of the closed account signs in again', (select revoked_at is not null from app.mobile_session where token_sha256 = md5('gj-phone') || md5('8')));
select app.advertiser_merge(jsonb_build_object('from', test.id('gj:c'), 'into', test.id('gj:d')), test.id('gj:adm'));
select test.eq('an address that was only typed hears nothing', (select (vars ->> 'send_to') || coalesce(vars ->> 'also_to', '') || coalesce(vars ->> 'both', '') from app.notice where code = 'account_joined' and advertiser_id = test.id('gj:d')), 'gj-kept@people.example');
select test.eq('the copy of the data holds the reports', jsonb_array_length(app.advertiser_export(test.id('gj:auth-b')) -> 'problems_reported')::text, '3');
-- a block takes every way in, and opening the account gives them back
select app.door(test.id('gj:adm'), 'aal2', 'admin_do', 'advertiser_block', jsonb_build_object('id', test.id('gj:b'), 'blocked', true, 'reason', 'Test of the block'));
select test.eq('blocked: no sign-in is left', (select count(*) from app.advertiser_sign_in where advertiser_id = test.id('gj:b')), 0::bigint);
select test.throws('the second sign-in makes no fresh account', format($$select app.advertiser_link(%L, 'gj-old@people.example', 'Nora North')$$, test.id('gj:auth-a')), 'This account is closed. Write to us and we will help.');
select test.ok('and hears nothing', app.account_proven(test.id('gj:auth-b')) is null);
select app.door(test.id('gj:adm'), 'aal2', 'admin_do', 'advertiser_block', jsonb_build_object('id', test.id('gj:b'), 'blocked', false, 'reason', 'Test of the block'));
select test.eq('open again: both sign in', app.advertiser_link(test.id('gj:auth-a'), 'gj-old@people.example', 'Nora North') ->> 'id', test.id('gj:b')::text);
-- a blocked account that is joined hands over no way in
insert into app.advertiser (id, email, contact_name, auth_user_id, blocked) values (test.id('gj:e'), 'gj-shut@people.example', 'Sid Shut', test.id('gj:auth-e'), true);
select app.advertiser_merge(jsonb_build_object('from', test.id('gj:e'), 'into', test.id('gj:d')), test.id('gj:adm'));
select test.eq('the sign-in of a blocked account opens nothing', (select count(*) from app.advertiser_sign_in where auth_id = test.id('gj:auth-e')), 0::bigint);
-- deleting takes the second sign-in with it
update app.slot_booking set status = 'cancelled' where advertiser_id = test.id('gj:b');
select app.account_delete(test.id('gj:auth-b'), '{"confirm":"DELETE"}') as gone \gset
select test.eq('the other sign-in is handed back to be removed', :'gone'::jsonb -> 'also', jsonb_build_array(test.id('gj:auth-a')));
select test.ok('no device, sign-in, address or words stay', not exists (select 1 from app.advertiser_device where advertiser_id = test.id('gj:b')) and not exists (select 1 from app.advertiser_sign_in where advertiser_id = test.id('gj:b'))
  and not exists (select 1 from app.notice where advertiser_id = test.id('gj:b') and vars ? 'send_to') and not exists (select 1 from app.incident where booking_id = test.id('gj:k') and body like '%Maple%'));
select test.eq('their chat is closed, has no name, and its key opens nothing', (select count(*) from app.chat_conversation where token = :'tok' or advertiser_id = test.id('gj:b') or email in ('gj-old@people.example', 'gj-new@people.example')), 0::bigint);

-- 7. a job that failed
insert into app.heal_tick_run (job, ok, at, error) values ('gj_daily', false, now() - interval '20 hours', 'it broke'), ('gj_gone', false, now() - interval '20 hours', 'it broke');
select test.ok('a daily job that failed 20 hours ago is still on the list', exists (select 1 from app.heal_signals(now()) h where h::text like '%gj_daily%'));
select app.heal_tick_report('[{"plan": ["gj_daily", "notices"]}]', now());
select test.eq('a job that is no longer in the plan is forgotten', (select string_agg(job, ',') from app.heal_tick_run where job like 'gj\_%'), 'gj_daily');
select app.heal_tick_report('[{"name": "gj_daily", "ok": true}]', now());
select test.ok('a good run ends it', not exists (select 1 from app.heal_signals(now()) h where h::text like '%gj_daily%'));
delete from app.heal_tick_run where job like 'gj\_%';
select test.eq('a browser role runs none of it', has_function_privilege('anon', 'app.incident_report(text, jsonb)', 'execute') or has_function_privilege('authenticated', 'app.account_device_seen(uuid, text, text)', 'execute') or has_function_privilege('service_role', 'app.quote_preview(jsonb)', 'execute'), false);
-- rows that later files read
delete from app.notification_outbox where to_address like 'gj-%';
