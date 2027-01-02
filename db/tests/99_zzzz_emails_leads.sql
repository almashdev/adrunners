-- 0176 Emails and leads (REQ-150): each moment once, to the right person, and not when it is switched off, answered or paid.
select test.suite('99 emails and leads');
select test.mk_staff('el_adm', 'admin'), test.mk_staff('el_sal', 'sales'), test.mk_staff('el_ops', 'ops'), test.mk_staff('el_fin', 'finance');
update app.setting set value = 'false' where key = 'terms_esign';
-- noon in Toronto, so the day rules hold at any hour the suite runs
create temp table t0 as select (app.today() + time '12:00') at time zone 'America/Toronto' as noon;
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:el_' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.run (area_id, run_date, capacity, status) select id, app.today() + g, 60, 'planned' from app.area, unnest(array[2, 47, 54]) g where slug = 'oakville' on conflict do nothing;
update app.run set status = 'planned', capacity = 60 where run_date in (app.today() + 2, app.today() + 47, app.today() + 54) and area_id = (select id from app.area where slug = 'oakville');
create function pg_temp.run(p int) returns uuid language sql as $$ select id from app.run where run_date = app.today() + p and area_id = (select id from app.area where slug = 'oakville') order by created_at limit 1 $$;
create function pg_temp.mk(p_name text, p_status text default 'requested', p_run int default 47) returns uuid language plpgsql as $$
declare v_ad uuid;
begin
  insert into app.advertiser (email, contact_name) values (p_name || '@leads.example.test', 'Lee Leads') returning id into v_ad;
  insert into app.slot_booking (id, advertiser_id, area_id, run_id, slot_type_id, status, quantity) select test.id('el:' || p_name), v_ad, r.area_id, r.id, 'door_hanger', p_status, 2500 from app.run r where r.id = pg_temp.run(p_run);
  return test.id('el:' || p_name);
end $$;
create function pg_temp.n(p_name text, p_code text) returns bigint language sql as $$ select count(*) from app.notice where booking_id = test.id('el:' || p_name) and code = p_code $$;
create function pg_temp.tok(p_name text) returns text language sql as $$ select public_token from app.slot_booking where id = test.id('el:' || p_name) $$;
create function pg_temp.quote(p_name text, p_ago interval) returns void language plpgsql as $$ begin
  perform pg_temp.d('sal', 'staff_do', 'booking_quote', jsonb_build_object('id', test.id('el:' || p_name), 'amount', '400'));
  update app.slot_booking set quote_sent_at = (select noon from t0) - p_ago where id = test.id('el:' || p_name); end $$;

-- ------------------------------------------------------------------ a quote not paid
select pg_temp.mk(x) from unnest(array['cold', 'begun', 'fresh', 'old', 'asked', 'paid', 'pend', 'auth', 'money', 'fail']) x;
select pg_temp.quote('cold', '25 hours'), pg_temp.quote('begun', '3 hours'), pg_temp.quote('fresh', '3 hours'), pg_temp.quote('old', '6 days'), pg_temp.quote('asked', '25 hours'), pg_temp.quote('paid', '25 hours');
select pg_temp.quote(x, '25 hours') from unnest(array['pend', 'auth', 'money', 'fail']) x;
insert into app.payment (reference, party_id, kind, status, amount_cents, captured_cents, refunded_cents) select b.number, b.advertiser_id, v.kind, v.status, 45200, v.got, 0
  from (values ('pend', 'charge', 'pending', 0), ('auth', 'hold', 'authorized', 0), ('money', 'charge', 'succeeded', 45200), ('fail', 'charge', 'canceled', 0)) v(who, kind, status, got) join app.slot_booking b on b.id = test.id('el:' || v.who);
insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, created_at, expires_at) select repeat('e', 64), number, advertiser_id, 'charge', 45200, (select noon from t0) - interval '2 hours', now() + interval '7 days' from app.slot_booking where id = test.id('el:begun');
update app.slot_booking set paid_at = now() where id = test.id('el:paid');
select pg_temp.d('sal', 'staff_do', 'booking_info_ask', jsonb_build_object('id', test.id('el:asked'), 'note', 'North or south side?'));
select test.eq('not at night', app.job_unfinished_quotes((select noon + interval '12 hours' from t0)), 0);
select app.job_unfinished_quotes((select noon from t0)) >= 2; select app.job_unfinished_quotes((select noon + interval '1 hour' from t0)) is not null;
select test.eq('a day after the quote, and an hour after they began to pay: one link, once', concat_ws(' ', pg_temp.n('cold', 'advertiser_quote_unfinished'), pg_temp.n('begun', 'advertiser_quote_unfinished')), '1 1');
select test.eq('none while money is on its way, held on the card or in and looked at; a try they gave up is no money', concat_ws(' ', pg_temp.n('pend', 'advertiser_quote_unfinished'), pg_temp.n('auth', 'advertiser_quote_unfinished'), pg_temp.n('money', 'advertiser_quote_unfinished'), pg_temp.n('fail', 'advertiser_quote_unfinished')), '0 0 0 1');
select test.eq('it says where they stopped', (select vars ->> 'begun' from app.notice where booking_id = test.id('el:begun') and code = 'advertiser_quote_unfinished'), 'true');
select test.eq('none for a fresh quote, one of long ago, one with a question open, or a paid one', (select sum(pg_temp.n(x, 'advertiser_quote_unfinished')) from unnest(array['fresh', 'old', 'asked', 'paid']) x), 0::numeric);
update app.setting set value = '0' where key = 'quote_unfinished_hours';
select test.eq('0 hours switches it off', app.job_unfinished_quotes((select noon + interval '30 hours' from t0)), 0);
update app.setting set value = '24' where key = 'quote_unfinished_hours';
select test.ok('only a person writes to them: this one is on that list', app.mail_unasked('advertiser_quote_unfinished'));

-- ------------------------------------------------------------------ a question, a no, a quote taken back
select test.eq('what needs an answer is not muted with a topic', app.notify_class('advertiser_change_proposed')::text || app.notify_class('advertiser_request_needs_info')::text || app.notify_class('advertiser_run_soon')::text, '(advertiser,booking,t)(advertiser,booking,t)(advertiser,runs,f)');
select test.eq('one question, one email', pg_temp.n('asked', 'advertiser_request_needs_info'), 1::bigint);
select pg_temp.d('sal', 'staff_do', 'booking_info_ask', jsonb_build_object('id', test.id('el:asked'), 'note', 'North or south side?'));
select test.eq('pressed twice: still one', pg_temp.n('asked', 'advertiser_request_needs_info'), 1::bigint);
select test.throws('Finance reads only', format('select pg_temp.d(''fin'', ''staff_do'', ''booking_info_ask'', %L)', jsonb_build_object('id', test.id('el:asked'), 'note', 'Why?')));
select test.eq('their page shows the question', app.my_request(pg_temp.tok('asked')) ->> 'info_ask', 'North or south side?');
select app.booking_info_answer(pg_temp.tok('asked'), '{"answer": "North, please"}') is not null;
select test.eq('the answer is a To do and an alert for the team', (select count(*) from app.todo where subject_id = test.id('el:asked') and kind = 'slot_request_reply' and done_at is null)
  || ' ' || (select (count(*) > 0)::text from app.alert where code = 'advertiser_answered' and url = '/staff/bookings/' || test.id('el:asked')), '1 true');
select test.throws('one answer a question', format('select app.booking_info_answer(%L, ''{"answer": "South"}'')', pg_temp.tok('asked')), 'already');
select test.throws('a link that is not theirs answers nothing', format('select app.booking_info_answer(%L, ''{"answer": "South"}'')', repeat('f', 64)));
select pg_temp.mk('no'), pg_temp.mk('held');
select test.throws('a no needs its reason', format('select pg_temp.d(''sal'', ''staff_do'', ''booking_decline'', %L)', jsonb_build_object('id', test.id('el:no'))), 'reason');
select pg_temp.d('sal', 'staff_do', 'booking_decline', jsonb_build_object('id', test.id('el:no'), 'reason', 'We do not go there yet.'));
select pg_temp.d('sal', 'staff_do', 'booking_decline', jsonb_build_object('id', test.id('el:cold'), 'reason', 'The run is full in your industry.'));
select test.eq('a request is declined and a quote is withdrawn, each in its own words', (select string_agg(code || ': ' || (vars ->> 'reason'), ' ' order by code) from app.notice where booking_id in (test.id('el:no'), test.id('el:cold')) and code ~ 'declined|withdrawn|cancelled'),
  'advertiser_quote_withdrawn: The run is full in your industry. advertiser_request_declined: We do not go there yet.');
select pg_temp.d('sal', 'staff_do', 'booking_move', jsonb_build_object('id', test.id('el:held'), 'to', 'cancelled'));
select test.eq('a plain cancel keeps its own email', pg_temp.n('held', 'advertiser_booking_cancelled_by_us'), 1::bigint);
select test.throws('a booked slot is not declined', format('select pg_temp.d(''sal'', ''staff_do'', ''booking_decline'', %L)', jsonb_build_object('id', pg_temp.mk('bk', 'booked'), 'reason', 'No room')), 'Only a request');

-- a question and a no are an answer: Unanswered and the agents leave the lead
select pg_temp.mk('lq'), pg_temp.mk('ln');
-- by phone only: the agents leave a test address alone
insert into app.lead (id, name, phone, source, kind, created_at) select test.id('el:lead' || x), 'Lena ' || x, '+14165550177', 'website', 'slot_request', now() - interval '2 hours' from unnest(array['lq', 'ln']) x;
update app.lead set no_call = true where id in (test.id('el:leadlq'), test.id('el:leadln')); -- so the question may go without a call first (0199)
update app.slot_booking b set lead_id = test.id('el:lead' || x) from unnest(array['lq', 'ln']) x where b.id = test.id('el:' || x);
create function pg_temp.waits() returns text language sql as $$ select (select count(*) from jsonb_array_elements(app.unanswered_list() -> 'rows') r where r ->> 'id' in (test.id('el:leadlq')::text, test.id('el:leadln')::text)) || ' ' || (select count(*) from app._agent_inbox() i where i::text ~ (test.id('el:leadlq') || '|' || test.id('el:leadln') || '|' || test.id('el:lq') || '|' || test.id('el:ln'))) $$;
select test.eq('both wait', pg_temp.waits(), '2 2');
select pg_temp.d('sal', 'staff_do', 'booking_info_ask', jsonb_build_object('id', test.id('el:lq'), 'note', 'Which month?')), pg_temp.d('sal', 'staff_do', 'booking_decline', jsonb_build_object('id', test.id('el:ln'), 'reason', 'We do not go there yet.'));
select test.eq('answered: neither does', pg_temp.waits() || ' ' || (select string_agg(distinct status || ' ' || (owner_id = test.id('staff:el_sal')) || ' ' || (last_contact_at is not null), ',') from app.lead where id in (test.id('el:leadlq'), test.id('el:leadln'))), '0 0 contacted true true');

-- ------------------------------------------------------------------ the days before the run
select pg_temp.mk('near', 'booked', 2), pg_temp.mk('nearreq', 'requested', 2);
select app.job_run_soon() >= 1, app.job_run_soon() = 0;
select test.eq('booked slots of a near run hear it once, a request and a later run do not', concat_ws(' ', pg_temp.n('near', 'advertiser_run_soon'), pg_temp.n('nearreq', 'advertiser_run_soon'), pg_temp.n('bk', 'advertiser_run_soon')), '1 0 0');

-- ------------------------------------------------------------------ a new run date we propose
select pg_temp.mk('o1', 'booked'), pg_temp.mk('o2', 'booked'), pg_temp.mk('o3', 'booked');
select pg_temp.d('sal', 'staff_do', 'change_offer', jsonb_build_object('id', test.id('el:' || x), 'run_id', pg_temp.run(54), 'note', 'The printer needs a week.')) is not null from unnest(array['o1', 'o2', 'o3']) x;
-- the reminder for the artwork names no date while the run may still change (0225)
begin;
update app.notice set state = 'done' where state = 'queued';
select app.notify('advertiser_artwork_reminder', test.id('el:o1'), '{}'::jsonb, true, 'advertiser', 'artrem:t1');
create function pg_temp.dates() returns text language sql as $$ select coalesce(x #>> '{vars,run_date}', '-') || ' ' || coalesce(x #>> '{vars,artwork_due}', '-') from jsonb_array_elements(app.notices_due(200)) x where x ->> 'code' = 'advertiser_artwork_reminder' and (x #>> '{vars,booking_id}')::uuid = test.id('el:o1') $$;
select pg_temp.dates() as art_wait \gset
select pg_temp.d('sal', 'staff_do', 'change_offer_withdraw', jsonb_build_object('id', test.id('el:o1')));
select pg_temp.dates() as art_sure \gset
-- and the text that goes with it is stored whole, or not at all
update app.advertiser set phone = '+15550100188' where id = (select advertiser_id from app.slot_booking where id = test.id('el:o1'));
update app.setting set value = '"+1 555 0100"' where key = 'phone';
select app.notices_sent(jsonb_build_array(jsonb_build_object('id', (select id from app.notice where booking_id = test.id('el:o1') and code = 'advertiser_artwork_reminder'), 'text', 'Hi Lee, your slot needs its artwork. ' || repeat('We like to help with words and pictures. ', 9) || 'Upload it here: https://example.test/a')));
select body as art_text from app.text_outbox where to_phone = '+15550100188' \gset
rollback;
select test.eq('the reminder for the artwork names no date while a new run date waits for an answer', :'art_wait', '- -');
select test.eq('and names both once it is settled', :'art_sure', (app.today() + 47) || ' ' || (app.today() + 47 - app.setting_int('artwork_deadline_days', 10)));
select test.ok('a long text keeps whole sentences and its link, in 300 letters', length(:'art_text') <= 300 and :'art_text' like 'Hi Lee, your slot needs its artwork. %' and :'art_text' like '%. Upload it here: https://example.test/a');
select test.throws('one offer at a time', format('select pg_temp.d(''sal'', ''staff_do'', ''change_offer'', %L)', jsonb_build_object('id', test.id('el:o1'), 'run_id', pg_temp.run(54))), 'already');
select test.eq('nothing moves before they say yes', (select run_id from app.slot_booking where id = test.id('el:o1')), pg_temp.run(47));
select app.change_offer_answer(pg_temp.tok('o1'), '{"accept": true}'), app.change_offer_answer(pg_temp.tok('o2'), '{"accept": false}');
select test.ok('yes moves the slot, no keeps it', (select run_id from app.slot_booking where id = test.id('el:o1')) = pg_temp.run(54) and (select run_id from app.slot_booking where id = test.id('el:o2')) = pg_temp.run(47));
select test.throws('an answered offer is closed', format('select app.change_offer_answer(%L, ''{"accept": true}'')', pg_temp.tok('o2')), 'no longer open');
select app.job_change_offers((select noon + interval '3 days' from t0)), app.job_change_offers((select noon + interval '3 days 1 hour' from t0));
select test.eq('one reminder', pg_temp.n('o3', 'advertiser_change_proposed'), 2::bigint);
select app.job_change_offers((select noon + interval '6 days' from t0)), app.job_change_offers((select noon + interval '7 days' from t0));
select test.eq('then it ends with one email and the slot stays', pg_temp.n('o3', 'advertiser_change_proposal_expired') || ' ' || (select status from app.change_offer where booking_id = test.id('el:o3')), '1 expired');
select test.throws('too late is too late', format('select app.change_offer_answer(%L, ''{"accept": true}'')', pg_temp.tok('o3')), 'no longer open');

-- ------------------------------------------------------------------ leads: nobody took it, back on the site
create function pg_temp.al(p_code text, p_lead uuid) returns bigint language sql as $$ select count(distinct created_at) from app.alert where code = p_code and url = '/staff/leads?lead=' || p_lead $$;
insert into app.lead (id, name, email, source, kind, created_at) values (test.id('el:wait'), 'Wanda Wait', 'wanda@leads.example.test', 'website', 'contact', (select noon from t0) - interval '2 hours'),
  (test.id('el:took'), 'Tom Took', 'tom@leads.example.test', 'website', 'contact', (select noon from t0) - interval '2 hours');
select app.alert_raise('lead_unassigned', 'Nobody took it', null, '/staff/leads?lead=' || test.id(x)) from unnest(array['el:wait', 'el:took']) x;
update app.alert set created_at = (select noon from t0) - interval '40 minutes' where code = 'lead_unassigned' and url in ('/staff/leads?lead=' || test.id('el:wait'), '/staff/leads?lead=' || test.id('el:took'));
update app.lead set owner_id = test.id('staff:el_sal') where id = test.id('el:took');
select app.lead_alerts((select noon from t0)) is not null;
select test.eq('it comes back for the lead nobody took, not for the one somebody has', pg_temp.al('lead_unassigned', test.id('el:wait')) || ' ' || pg_temp.al('lead_unassigned', test.id('el:took')), '2 1');
select test.eq('one open alert a person', (select max(c) from (select count(*) c from app.alert where code = 'lead_unassigned' and url = '/staff/leads?lead=' || test.id('el:wait') and read_at is null group by staff_id) q), 1::bigint);
update app.alert set created_at = (select noon from t0) where code = 'lead_unassigned' and url = '/staff/leads?lead=' || test.id('el:wait') and read_at is null;
select app.lead_alerts((select noon + interval '40 minutes' from t0)) is not null;
select test.eq('the second wait is twice as long', pg_temp.al('lead_unassigned', test.id('el:wait')), 2::bigint);
select test.eq('and never at night', app.lead_alerts((select noon + interval '12 hours' from t0)), '{"hot": 0, "again": 0}'::jsonb);
update app.setting set value = '0' where key = 'lead_alert_again_minutes';
select test.eq('0 switches it off', app.lead_alerts((select noon + interval '3 hours' from t0)) ->> 'again', '0');
update app.setting set value = '30' where key = 'lead_alert_again_minutes';
update app.setting set value = '20' where key = 'lead_hot_score';
update app.lead set visitor = 'el-visitor' where id = test.id('el:took');
insert into app.visitor_signal (visitor, kind, path, brand_id, at) values ('el-visitor', 'view', '/request', 'adrunners', (select noon from t0) - interval '2 minutes');
select app.lead_alerts((select noon from t0)), app.lead_alerts((select noon + interval '5 minutes' from t0));
select test.eq('a hot lead on the site alerts its owner only, once', (select string_agg(distinct (staff_id = test.id('staff:el_sal'))::text, ',') || ' ' || count(*) from app.alert where code = 'lead_hot' and url = '/staff/leads?lead=' || test.id('el:took')), 'true 1');
update app.setting set value = '50' where key = 'lead_hot_score';

-- ------------------------------------------------------------------ what a message is
-- a lost customer costs more than a pitch in the list: each of these is a buyer, or may be one
select test.eq('a real enquiry is never spam: ' || left(m, 60), app.message_junk(m), false) from unnest(array['We offer web design services and want 5,000 door hangers', 'What is your e-transfer email so my deposit can be accepted', 'How is your area ranking shown on your website',
  'sponsored post for our opening?', 'I run an SEO agency and want door hangers in Oakville', 'Do you have a website design for my landing page?', 'We offer web design services. Can your company help us reach homeowners?', 'We would like to rank first in Oakville, can you help?',
  'We offer SEO services for your business type, what is the price of a slot?', 'Has my Interac e-Transfer been accepted?', 'We can sponsor your campaign']) m;
select test.eq('unmistakable: ' || left(m, 60), app.message_junk(m), true) from unnest(array['Your verification code is 482913', 'We offer SEO services and can rank your website', 'We can provide high quality backlinks for your website', 'Your INTERAC e-Transfer to Sam Sample has been deposited.']) m;
select test.eq('no message, no spam', app.message_junk(null), false);
create function pg_temp.cap(p_who text, p_msg text, p_service text default null) returns uuid language sql as $$ select (app.capture(jsonb_strip_nulls(jsonb_build_object('kind', 'contact', 'name', p_who, 'email', p_who || '@leads.example.test', 'message', p_msg, 'service', p_service))) ->> 'lead_id')::uuid $$;
create temp table buy as select pg_temp.cap('buyer' || n, m) as id from unnest(array['I want to hand out flyers for my bakery, can you quote me', 'I would like to distribute flyers, what would you charge', 'I work at a pizza shop and need a flyer distributor', 'Are you hiring distributors in Milton?']) with ordinality x(m, n);
select test.eq('only the choice on the form makes a distributor: these wait for Sales', (select string_agg(distinct coalesce(l.wants, 'customer') || ' ' || l.status || ' ' || t.kind, ',') || ' ' || count(*) from buy join app.lead l using (id) join app.todo t on t.subject_id = l.id and t.done_at is null), 'customer new lead_reply 4');
create temp table c1 as select app.capture('{"kind": "contact", "name": "Dee Liver", "email": "dee@leads.example.test", "service": "Deliver for AdRunners", "message": "I have a car and weekends free."}') as r;
create temp table c2 as select app.capture('{"kind": "contact", "name": "Seo Seller", "email": "seller@leads.example.test", "message": "We offer SEO services for your business"}') as r;
select test.eq('to deliver: a To do for Operations, not for Sales', (select string_agg(kind || ' ' || role, ',') from app.todo where subject_id = (select (r ->> 'lead_id')::uuid from c1)), 'deliver_reply ops');
select test.eq('a pitch: spam, no To do, no alert', (select l.status || ' ' || (select count(*) from app.todo where subject_id = l.id) || ' ' || (select count(*) from app.alert where url = '/staff/leads?lead=' || l.id) from app.lead l, c2 where l.id = (r ->> 'lead_id')::uuid), 'spam 0 0');
-- staff take a real person out of spam
select test.eq('spam is in the list staff read, with the way out', (select x ->> 'status' || ' ' || (x -> 'next')::text from jsonb_array_elements(pg_temp.d('sal', 'staff_read', 'leads')) x, c2 where x ->> 'id' = r ->> 'lead_id'), 'spam ["new"]');
select pg_temp.d('sal', 'staff_do', 'lead_status', jsonb_build_object('id', r ->> 'lead_id', 'to', 'new')) is not null from c2;
select test.eq('not spam: new again, nobody owns it, a To do and an alert', (select l.status || ' ' || (l.owner_id is null) || ' ' || (select string_agg(kind, ',') from app.todo where subject_id = l.id and done_at is null) || ' ' || (select count(*) > 0 from app.alert where url = '/staff/leads?lead=' || l.id) from app.lead l, c2 where l.id = (r ->> 'lead_id')::uuid), 'new true lead_reply true');
select test.throws('only a lead under spam comes back', format('select pg_temp.d(''sal'', ''staff_do'', ''lead_status'', %L)', (select jsonb_build_object('id', r ->> 'lead_id', 'to', 'new') from c2)), 'not under Spam');
-- and a customer out of the people who want to deliver
create temp table c4 as select pg_temp.cap('mispick', 'I need 5,000 flyers out', 'Deliver for AdRunners') as id;
select pg_temp.d('ops', 'ops_do', 'lead_deliver', jsonb_build_object('id', id, 'what', 'customer')) is not null from c4;
select test.eq('back to Sales as a new customer, no email to them', (select coalesce(l.wants, 'customer') || ' ' || l.status || ' ' || (select string_agg(kind || ' ' || role, ',') from app.todo where subject_id = l.id and done_at is null) from app.lead l join c4 using (id)), 'customer new lead_reply sales');
select test.throws('Sales do not add a distributor', format('select pg_temp.d(''sal'', ''ops_do'', ''lead_deliver'', %L)', (select jsonb_build_object('id', r ->> 'lead_id', 'what', 'accept') from c1)), 'operations staff');
create temp table c3 as select pg_temp.d('ops', 'ops_do', 'lead_deliver', jsonb_build_object('id', r ->> 'lead_id', 'what', 'accept')) as r from c1;
select test.eq('accepted: a distributor with a welcome and their own page', (select concat_ws(' ', m ->> 'code', m ->> 'to', m #>> '{vars,path}' like '/my-routes/%') from c3, jsonb_array_elements(r -> 'mail') m), 'distributor_approved dee@leads.example.test t');
select test.throws('answered once', format('select pg_temp.d(''ops'', ''ops_do'', ''lead_deliver'', %L)', (select jsonb_build_object('id', r ->> 'lead_id', 'what', 'decline') from c1)), 'answered already');

-- ------------------------------------------------------------------ distributors: first route, approved, week, rate, terms
select id as dv from app.distributor where email = 'dee@leads.example.test' \gset
update app.distributor set rate_per_1000_cents = 7000 where id = :'dv';
create temp table rt as select (pg_temp.d('ops', 'ops_do', 'route_save', jsonb_build_object('run_id', pg_temp.run(47), 'name', 'First of Dee', 'hood', 'L6H', 'doors_planned', '600', 'due_from', app.today()::text, 'due_to', (app.today() + 1)::text, 'distributor_id', :'dv')) ->> 'id')::uuid as id;
create function pg_temp.news(p_hours int) returns bigint language sql as $$ select count(*) from jsonb_array_elements(app.distributor_news((select noon from t0) + make_interval(hours => p_hours)) -> 'mail') m where m ->> 'to' = 'dee@leads.example.test' and m ->> 'code' = 'distributor_first_live' $$;
select test.eq('nothing before they accept the route', pg_temp.news(0), 0::bigint);
update app.route set status = 'accepted' where id = (select id from rt);
select test.eq('the first route, by day, once', concat_ws(' ', pg_temp.news(12), pg_temp.news(0), pg_temp.news(1)), '0 1 0');
insert into app.distributor_drop (distributor_id, run_id, drop_on, doors, rate_per_1000_cents, proof, recorded_by) select :'dv', pg_temp.run(47), app.today() - 1, 500, 7000, 'Photos', test.id('staff:el_ops');
update app.route set status = 'finished', drop_id = (select id from app.distributor_drop where distributor_id = :'dv') where id = (select id from rt);
create temp table ok1 as select pg_temp.d('adm', 'ops_do', 'distributor_drop_act', jsonb_build_object('id', (select id from app.distributor_drop where distributor_id = :'dv'), 'what', 'confirm')) as r;
select test.eq('a confirmed route: the doors and the amount', (select string_agg(concat_ws(' ', m ->> 'code', m #>> '{vars,doors}', m #>> '{vars,amount_cents}'), ',') from ok1, jsonb_array_elements(r -> 'mail') m), 'distributor_route_approved 500 3500');
create function pg_temp.week(p date) returns text language sql as $$ select string_agg(concat_ws(' ', m ->> 'code', m #>> '{vars,drops}', m #>> '{vars,doors}', m #>> '{vars,amount_cents}', m ->> 'dedupe' like 'dweek:%'), ',') from jsonb_array_elements(app.job_distributor_week(p) -> 'mail') m where m ->> 'to' = 'dee@leads.example.test' $$;
select test.eq('the week of a distributor, and none when nothing happened', concat_ws('|', pg_temp.week(app.today()), coalesce(pg_temp.week(app.today() + 30), 'none')), 'distributor_week 1 500 3500 t|none');
create function pg_temp.rate(p text, p_from text default '') returns jsonb language sql as $$ select pg_temp.d('adm', 'ops_do', 'distributor_save', jsonb_build_object('id', (select id from app.distributor where email = 'dee@leads.example.test'), 'rate', p, 'rate_from', p_from)) $$;
create function pg_temp.r() returns text language sql as $$ select concat_ws(' ', rate_per_1000_cents, next_rate_cents, next_rate_on - app.today()) from app.distributor where email = 'dee@leads.example.test' $$;
select test.eq('saving the same rate tells nobody', pg_temp.rate('70') -> 'mail', '[]'::jsonb);
select test.throws('a lower rate cannot start today', format('select pg_temp.rate(''60'', %L)', app.today()::text), 'days of notice');
select test.eq('it waits for the notice and they are told', pg_temp.rate('60') #>> '{mail,0,code}', 'distributor_rate_changed');
select test.eq('planned, the rate of today stays', pg_temp.r(), '7000 6000 14');
select test.eq('each day has its own rate', (select app.distributor_rate_on(d, app.today()) || ' ' || app.distributor_rate_on(d, app.today() + 14) from app.distributor d where id = :'dv'), '7000 6000');
select test.throws('Operations do not take it back', format('select pg_temp.d(''ops'', ''admin_do'', ''distributor_rate_keep'', %L)', jsonb_build_object('id', :'dv')));
select test.eq('an Admin does, and they hear it', pg_temp.d('adm', 'admin_do', 'distributor_rate_keep', jsonb_build_object('id', :'dv')) #>> '{mail,0,vars,stays}', 'yes');
select pg_temp.rate('80') is not null;
select test.eq('a higher rate starts today, and doors of yesterday keep theirs', pg_temp.r() || ' ' || (select app.distributor_rate_on(d, app.today() - 1) from app.distributor d where id = :'dv'), '8000 7000');
select pg_temp.rate('75') is not null;
select test.eq('a rise typed wrong is put right at once', pg_temp.r(), '7500');
select pg_temp.rate('800') is not null; select pg_temp.rate('80') is not null;
select test.eq('however often: the doors of yesterday keep the rate from before the mistake', pg_temp.r() || ' ' || (select app.distributor_rate_on(d, app.today() - 1) from app.distributor d where id = :'dv'), '8000 7000');
update app.distributor set rate_per_1000_cents = 80000, rate_since = app.today() - 1 where id = :'dv';
select pg_temp.rate('75') is not null;
select test.eq('put right the day after: so are the doors of that day', (select concat_ws(' ', app.distributor_rate_on(d, app.today() - 2), app.distributor_rate_on(d, app.today() - 1), app.distributor_rate_on(d, app.today())) from app.distributor d where id = :'dv'), '7000 7500 7500');
select pg_temp.rate('65') is not null;
select app.distributor_news((select noon + interval '14 days' from t0)) is not null;
select test.eq('the planned rate is in place on its day', pg_temp.r(), '6500');
create temp table tm as select pg_temp.d('adm', 'admin_do', 'terms_publish', '{"audience": "distributor", "summary": "Photos are kept for 12 months."}') as r;
select test.eq('new terms for distributors: 14 days ahead, to distributors only', (select ((r ->> 'starts_on')::date - app.today()) || ' ' || (r -> 'emails' ? 'dee@leads.example.test')::text || ' ' || (r -> 'emails' ? 'cold@leads.example.test')::text from tm), '14 true false');

-- no email address: a person tells them
update app.distributor set email = null, payout_email = null where id = :'dv';
create function pg_temp.tell(p_kind text) returns text language sql as $$ select string_agg(role || ': ' || title, ' | ') from app.todo where kind = p_kind and subject_id = (select id from app.distributor where name = 'Dee Liver') and done_at is null $$;
select test.eq('no email leaves', pg_temp.d('adm', 'ops_do', 'distributor_save', jsonb_build_object('id', :'dv', 'rate', '50')) -> 'mail', '[]'::jsonb);
select test.eq('a lower rate: Operations tell them', pg_temp.tell('distributor_rate_tell'), 'ops: No email address: tell Dee Liver that their rate per 1,000 doors is $50.00 from ' || to_char(app.today() + 14, 'FMMonth FMDD'));
select pg_temp.d('adm', 'admin_do', 'distributor_rate_keep', jsonb_build_object('id', :'dv')) is not null;
select test.eq('taken back: the To do says so, one only', pg_temp.tell('distributor_rate_tell'), 'ops: No email address: tell Dee Liver that their rate stays $65.00 per 1,000 doors');
select pg_temp.d('adm', 'admin_do', 'terms_publish', '{"audience": "distributor", "summary": "Photos are kept for 24 months."}') is not null;
select test.ok('new terms too', pg_temp.tell('distributor_terms_tell') like 'ops: No email address: tell Dee Liver that our terms change on %');

-- ------------------------------------------------------------------ whose contact details stand in our messages
select test.ok('another phone number or address is refused', app.contact_error('Call me at 416 555 0199', 'a@leads.example.test', null) is not null and app.contact_error('Write to sam@elsewhere.example.test', 'a@leads.example.test', null) is not null);
select test.ok('their own, ours, a price and a date are fine', app.contact_error('We have 416-555-0199 and a@leads.example.test. The run is 2027-01-15, $1,234.50, AR-10001.', 'a@leads.example.test', '+14165550199') is null and app.contact_error('Write to ' || app.setting_text('support_email'), null, null) is null);
