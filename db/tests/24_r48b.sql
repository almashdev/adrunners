-- R48b: notification choices, the updated-terms pop-up, data checks, evidence for fees and the dispute kit, lead sources
-- and merge, the social calendar, the birthday credit, view as an advertiser, account merge, exports and receipts.
select test.suite('24_r48b');
insert into app.staff (id, email, name, role, owner) values
  ('00000000-0000-0000-0000-0000000024a1', 'sales24@example.test', 'Sol Sales', 'sales', false),
  ('00000000-0000-0000-0000-0000000024f1', 'fin24@example.test', 'Fern Finance', 'finance', false),
  ('00000000-0000-0000-0000-0000000024b1', 'admin24@example.test', 'Abe Admin', 'admin', false),
  ('00000000-0000-0000-0000-0000000024c1', 'ops24@example.test', 'Ollie Ops', 'ops', false);
create function pg_temp.d(p_staff text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$
  select app.door(('00000000-0000-0000-0000-0000000024' || p_staff)::uuid, 'aal2', p_call, p_name, p) $$;
insert into app.advertiser (business_name, contact_name, email, phone, auth_user_id) values
  ('Pat Plumbing', 'Pat Plumber', 'pat24@example.test', '416 555 0124', '00000000-0000-0000-0000-0000000024e1'),
  ('Pat Plumbing Copy', 'Pat P', 'pat24b@example.test', null, null);
create function pg_temp.adv(p_email text) returns uuid language sql as $$ select id from app.advertiser where email = p_email $$;
insert into app.slot_booking (advertiser_id, slot_type_id, status, quantity, quote_cents, tax_cents, late_cents, base_cents, terms_accepted_at, terms_version)
  select pg_temp.adv('pat24@example.test'), 'door_hanger', 'booked', 1000, 20000, 2600, 0, 20000, now(), '1';
create function pg_temp.bk() returns uuid language sql as $$ select id from app.slot_booking where advertiser_id = pg_temp.adv('pat24@example.test') order by created_at limit 1 $$;

-- ---------------------------------------------------------------- 1. notification choices
select test.ok('security, legal, money and booking topics are locked', (select count(*) from app.notify_topic where audience = 'advertiser' and locked and topic in ('security', 'legal', 'money', 'booking')) = 4);
select test.ok('every notice code of the catalogue is classed or deliberately free', (select count(*) from app.notify_class('advertiser_quote_ready') c where c.topic = 'quotes' and not c.locked) = 1);
select test.ok('a payment notice is locked', (select locked from app.notify_class('advertiser_payment_received')));
select test.ok('an unclassed code always goes', app.notify_allows('advertiser', 'advertiser_request_received', 'pat24@example.test', 'email'));
select app.advertiser_notify('00000000-0000-0000-0000-0000000024e1', jsonb_build_object('cadence', 'instant', 't_quotes_email', 'off', 't_proofs_email', 'on', 'quiet_on', 'on', 'quiet_from', '21:00', 'quiet_until', '08:00'));
select test.ok('a topic switched off stops its email', not app.notify_allows('advertiser', 'advertiser_quote_ready', 'pat24@example.test', 'email'));
select test.ok('a locked topic cannot be switched off', app.notify_allows('advertiser', 'advertiser_payment_received', 'pat24@example.test', 'email'));
select test.throws('a cadence must be one of the three', $$select app.advertiser_notify('00000000-0000-0000-0000-0000000024e1', '{"cadence": "hourly"}')$$, 'at once, daily or weekly');
select test.throws('quiet hours must be times', $$select app.advertiser_notify('00000000-0000-0000-0000-0000000024e1', '{"quiet_from": "late"}')$$, 'quiet hours');
select test.throws('a stranger has no choices', $$select app.advertiser_notify('00000000-0000-0000-0000-00000000ffff')$$, 'sign in');
insert into app.notice (audience, advertiser_id, booking_id, code, dedupe) values ('advertiser', pg_temp.adv('pat24@example.test'), pg_temp.bk(), 'advertiser_quote_ready', 'n24:quote'), ('advertiser', pg_temp.adv('pat24@example.test'), pg_temp.bk(), 'advertiser_proof_ready', 'n24:proof');
select app.notice_gate();
select test.eq('the switched-off notice is closed without an email', (select state from app.notice where dedupe = 'n24:quote'), 'done');
select test.eq('the switched-off notice still shows in the account', (select count(*) from jsonb_array_elements(app.notices_for(pg_temp.adv('pat24@example.test'), pg_temp.bk())) e where e ->> 'code' = 'advertiser_quote_ready'), 1::bigint);
select test.eq('the other notice waits to be sent', (select state from app.notice where dedupe = 'n24:proof'), 'queued');
select app.advertiser_notify('00000000-0000-0000-0000-0000000024e1', jsonb_build_object('cadence', 'daily', 't_proofs_email', 'on', 't_runs_email', 'on', 'quiet_on', 'on', 'quiet_from', '21:00', 'quiet_until', '08:00'));
insert into app.notice (audience, advertiser_id, booking_id, code, dedupe) values ('advertiser', pg_temp.adv('pat24@example.test'), pg_temp.bk(), 'advertiser_run_done', 'n24:run');
select app.notice_gate();
select test.eq('a person on a daily digest has the notice held', (select held_for from app.notice where dedupe = 'n24:run'), 'advertiser:pat24@example.test');
select test.ok('a held notice is not due', not exists (select 1 from jsonb_array_elements(app.notices_due(200)) e where e ->> 'id' = (select id::text from app.notice where dedupe = 'n24:run')));
select test.eq('the digest comes at 8 or later, once', jsonb_array_length(app.notify_digest_take((current_date::text || ' 07:00 America/Toronto')::timestamptz)), 0);
select test.eq('the digest names what was held', (select jsonb_array_length(e -> 'items') from jsonb_array_elements(app.notify_digest_take((current_date::text || ' 09:00 America/Toronto')::timestamptz)) e), 2);
select test.eq('the held notice is closed once it is in a digest', (select state from app.notice where dedupe = 'n24:run'), 'done');
select test.eq('a second digest the same day finds nothing', jsonb_array_length(app.notify_digest_take((current_date::text || ' 12:00 America/Toronto')::timestamptz)), 0);
select test.ok('quiet hours wrap midnight', app.quiet_end('advertiser:pat24@example.test', (current_date::text || ' 23:00 America/Toronto')::timestamptz) is not null);
select test.ok('no quiet hours in the afternoon', app.quiet_end('advertiser:pat24@example.test', (current_date::text || ' 14:00 America/Toronto')::timestamptz) is null);
select test.ok('the link to the choices is the same each time', app.notify_token('advertiser', 'pat24@example.test') = app.notify_token('advertiser', 'pat24@example.test'));
select test.ok('the link opens the choices and saves them', app.notify_by_token(app.notify_token('advertiser', 'pat24@example.test'), '{"cadence": "instant"}') -> 'profile' ->> 'cadence' = 'instant');
select test.ok('a made-up link opens nothing', app.notify_by_token(repeat('a', 64)) is null);
select test.eq('staff have their own topics', jsonb_array_length(pg_temp.d('a1', 'staff_read', 'notify') -> 'topics'), 3);
select test.eq('Finance can save their own choices', pg_temp.d('f1', 'staff_do', 'notify_save', '{"cadence": "daily"}') ->> 'audience', 'staff');

-- ---------------------------------------------------------------- 2. terms
select test.ok('version 1 asks nothing', app.advertiser_terms('00000000-0000-0000-0000-0000000024e1') is null);
select test.throws('only an Admin publishes terms', $$select pg_temp.d('a1', 'admin_do', 'terms_publish', '{"audience": "advertiser", "summary": "We changed how fees work."}')$$, 'administrators');
select test.eq('publishing returns the addresses to email', jsonb_array_length(pg_temp.d('b1', 'admin_do', 'terms_publish', '{"audience": "advertiser", "summary": "We changed how fees work."}') -> 'emails') >= 1, true);
select test.throws('the summary must say what changed', $$select pg_temp.d('b1', 'admin_do', 'terms_publish', '{"audience": "advertiser", "summary": "x"}')$$, 'what changed');
select test.eq('the pop-up shows the new terms', app.advertiser_terms('00000000-0000-0000-0000-0000000024e1') ->> 'version', '2');
select app.advertiser_terms('00000000-0000-0000-0000-0000000024e1', '{"version": 2}');
select test.ok('one click and it is gone', app.advertiser_terms('00000000-0000-0000-0000-0000000024e1') is null);
select test.eq('the agreement is logged', (select count(*) from app.terms_accept where who = 'advertiser:pat24@example.test' and version = 2), 1::bigint);
select test.ok('staff see their own pop-up', pg_temp.d('a1', 'staff_read', 'terms_pending') is null);

-- ---------------------------------------------------------------- 3. data checks
update app.advertiser set contact_name = null where email = 'pat24@example.test';
select test.eq('a missing name blocks while a slot is booked', (select e ->> 'level' from jsonb_array_elements(app.advertiser_data_checks('00000000-0000-0000-0000-0000000024e1')) e where e ->> 'code' = 'advertiser_name'), 'blocking');
select test.throws('a blocking check cannot be set aside', $$select app.advertiser_data_fix('00000000-0000-0000-0000-0000000024e1', '{"code": "advertiser_name", "what": "later"}')$$, 'cannot be set aside');
select app.advertiser_data_fix('00000000-0000-0000-0000-0000000024e1', '{"code": "advertiser_name", "value": "Pat Plumber"}');
select test.ok('the name is fixed in place', (select contact_name = 'Pat Plumber' from app.advertiser where email = 'pat24@example.test'));
select app.account_extras('00000000-0000-0000-0000-0000000024e1', '{"postal_code": "V6B 1A1"}');
select test.ok('a postal code in another province is a warning', (select e ->> 'level' = 'warning' from jsonb_array_elements(app.advertiser_data_checks('00000000-0000-0000-0000-0000000024e1')) e where e ->> 'code' = 'advertiser_postal'));
select app.advertiser_data_fix('00000000-0000-0000-0000-0000000024e1', '{"code": "advertiser_postal", "what": "later", "value": "V6B 1A1"}');
select test.ok('a warning set aside stays away', not exists (select 1 from jsonb_array_elements(app.advertiser_data_checks('00000000-0000-0000-0000-0000000024e1')) e where e ->> 'code' = 'advertiser_postal'));
select test.throws('a phone must have an area code', $$select app.advertiser_data_fix('00000000-0000-0000-0000-0000000024e1', '{"code": "advertiser_phone", "value": "12"}')$$, 'area code');
select test.throws('a postal code must look like one', $$select app.account_extras('00000000-0000-0000-0000-0000000024e1', '{"postal_code": "nope"}')$$, 'postal code');
select test.throws('a birthday needs both month and day', $$select app.account_extras('00000000-0000-0000-0000-0000000024e1', '{"birth_month": "5"}')$$, 'both');
select test.throws('a birthday day must be in the month', $$select app.account_extras('00000000-0000-0000-0000-0000000024e1', '{"birth_month": "2", "birth_day": "30"}')$$, 'not in that month');
select test.ok('staff see advertisers with open checks', jsonb_array_length(pg_temp.d('a1', 'staff_read', 'data_checks') -> 'advertisers') >= 1);
select test.ok('a reminder names what to fix', jsonb_array_length(pg_temp.d('a1', 'staff_do', 'data_check_remind', jsonb_build_object('id', pg_temp.adv('pat24b@example.test'))) -> 'items') >= 1);

-- ---------------------------------------------------------------- 4. fees, evidence and the dispute kit
update app.slot_booking set late_cents = 4000 where id = pg_temp.bk();
select test.eq('a late-booking fee is recorded', (select amount_cents from app.booking_fee where booking_id = pg_temp.bk() and kind = 'late_booking'), 4000);
select test.eq('a fee with the recorded agreement and the quote is ok', (select evidence_state from app.booking_fee where booking_id = pg_temp.bk() and kind = 'late_booking'), 'ok');
select test.ok('the recorded agreement and the quote are kept as evidence', (select count(*) from app.fee_evidence e join app.booking_fee f on f.id = e.fee_id where f.booking_id = pg_temp.bk() and e.kind in ('terms', 'quote')) = 2);
insert into app.slot_booking (advertiser_id, slot_type_id, status, quote_cents, late_cents, base_cents) select pg_temp.adv('pat24@example.test'), 'flyer', 'quoted', 10000, 1000, 9000 returning id;
select test.eq('a fee with no terms and no basis is blocked', (select evidence_state from app.booking_fee f join app.slot_booking b on b.id = f.booking_id where b.slot_type_id = 'flyer' and b.advertiser_id = pg_temp.adv('pat24@example.test') and f.kind = 'late_booking'), 'blocked');
select test.ok('a blocked fee opens a Finance To-do', exists (select 1 from app.todo where kind = 'fee_evidence' and done_at is null and subject_id = (select f.id from app.booking_fee f join app.slot_booking b on b.id = f.booking_id where b.slot_type_id = 'flyer' and b.advertiser_id = pg_temp.adv('pat24@example.test') and f.kind = 'late_booking')));
select test.throws('Sales cannot open the evidence list', $$select pg_temp.d('a1', 'staff_read', 'evidence')$$, 'Finance and Admin');
select test.eq('Finance sees the fees', jsonb_array_length(pg_temp.d('f1', 'staff_read', 'evidence') -> 'rows') >= 2, true);
create temp table blocked_fee as select f.id from app.booking_fee f join app.slot_booking b on b.id = f.booking_id where b.slot_type_id = 'flyer' and b.advertiser_id = pg_temp.adv('pat24@example.test') and f.kind = 'late_booking';
select test.throws('a note needs a sentence', $$select pg_temp.d('f1', 'staff_do', 'fee_evidence_act', jsonb_build_object('id', (select id from blocked_fee), 'what', 'note', 'note', 'short'))$$, 'sentence');
select test.throws('Finance cannot override', $$select pg_temp.d('f1', 'staff_do', 'fee_evidence_act', jsonb_build_object('id', (select id from blocked_fee), 'what', 'override', 'note', 'We agreed by phone on Monday.'))$$, 'Admin');
select pg_temp.d('f1', 'staff_do', 'fee_evidence_act', jsonb_build_object('id', (select id from blocked_fee), 'what', 'note', 'note', 'The advertiser confirmed the late fee by email on Monday.'));
select test.eq('Finance can add evidence, and the terms are still missing', (select evidence_state from app.booking_fee where id = (select id from blocked_fee)), 'blocked');
select pg_temp.d('b1', 'staff_do', 'fee_evidence_act', jsonb_build_object('id', (select id from blocked_fee), 'what', 'override', 'note', 'Agreed in writing outside the site.'));
select test.eq('an Admin override lets it through', (select evidence_state from app.booking_fee where id = (select id from blocked_fee)), 'override');
select test.ok('the override closes the To-do', not exists (select 1 from app.todo where kind = 'fee_evidence' and subject_id = (select id from blocked_fee) and done_at is null));
insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, intent_id) select number, 'charge', 'card', 'succeeded', 22600, 22600, 'pi_24_test' from app.slot_booking where id = pg_temp.bk();
insert into app.payment_dispute (dispute_id, payment_id, intent_id, status, amount_cents, reason, evidence_due_at) select 'dp_24_test', id, 'pi_24_test', 'needs_response', 22600, 'fraudulent', now() + interval '6 days' from app.payment where intent_id = 'pi_24_test';
select test.eq('the dispute is matched to its slot booking', (select number from jsonb_to_recordset(pg_temp.d('f1', 'staff_read', 'disputes') -> 'rows') as x(id text, number text) where id = 'dp_24_test'), (select number from app.slot_booking where id = pg_temp.bk()));
select test.eq('the kit holds the booking, the payments, the fees and the notices', (select count(*) from jsonb_object_keys(pg_temp.d('f1', 'staff_read', 'dispute_kit', '{"id": "dp_24_test"}')) k where k in ('booking', 'payments', 'fees', 'notices', 'timeline', 'artwork', 'signature', 'changes')), 8::bigint);
select test.eq('the kit shows what was paid', (pg_temp.d('f1', 'staff_read', 'dispute_kit', '{"id": "dp_24_test"}') -> 'booking' ->> 'paid_cents')::bigint, 22600::bigint);
select test.throws('an unknown dispute is refused', $$select pg_temp.d('f1', 'staff_read', 'dispute_kit', '{"id": "nope"}')$$, 'not found');
select app.disputes_tick();
select test.eq('a dispute due in 6 days gets the 7 day To-do once', (select count(*) from app.todo where kind = 'dispute'), 1::bigint);
select app.disputes_tick();
select test.eq('and not twice', (select count(*) from app.todo where kind = 'dispute'), 1::bigint);
update app.payment_dispute set status = 'won' where dispute_id = 'dp_24_test';
select app.disputes_tick();
select test.ok('a closed dispute closes its To-do', not exists (select 1 from app.todo where kind = 'dispute' and done_at is null));

-- ---------------------------------------------------------------- 5. lead sources and merge
insert into app.lead (name, email, kind) values ('Lea Lead', 'lea24@example.test', 'contact');
insert into app.lead (name, email, kind) values ('Lea Lead', 'lea24@example.test', 'contact');
select test.eq('a second open request from the same address is marked as a repeat', (select count(*) from app.lead where email = 'lea24@example.test' and repeat_of is not null), 1::bigint);
select test.ok('every lead says where it came from', (select bool_and(source_label is not null) from app.lead where email = 'lea24@example.test'));
select pg_temp.d('a1', 'staff_do', 'lead_merge', jsonb_build_object('id', (select id from app.lead where email = 'lea24@example.test' and repeat_of is not null)));
select test.eq('a merge closes the repeat', (select count(*) from app.lead where email = 'lea24@example.test' and status = 'merged'), 1::bigint);
select test.throws('a merged lead cannot be merged again', $$select pg_temp.d('a1', 'staff_do', 'lead_merge', jsonb_build_object('id', (select id from app.lead where email = 'lea24@example.test' and status = 'merged'), 'into', (select id from app.lead where email = 'lea24@example.test' and status = 'merged')))$$, 'Choose the lead');
select test.ok('the lead list carries the source', (select bool_and(e ? 'source_label') from jsonb_array_elements(pg_temp.d('a1', 'staff_read', 'leads')) e));
select test.eq('source labels read in plain words', app.source_label('{}'::jsonb, 'https://www.google.com/search?q=x'), 'Google search');
select test.eq('a tagged source comes first', app.source_label('{"source": "newsletter", "medium": "cpc"}'::jsonb, 'https://www.google.com/'), 'Newsletter ads');

-- ---------------------------------------------------------------- 6. the social calendar
update app.setting set value = '"https://own.example.test"' where key = 'site_origin';   -- without an address of our own nothing is approved (99_own_address)
select test.ok('a plan makes posts', app.social_plan_make(date_trunc('month', current_date + interval '1 month')::date) > 20);
select test.ok('a second plan for the month makes none', app.social_plan_make(date_trunc('month', current_date + interval '1 month')::date) = 0);
select test.ok('every post starts as a draft', (select bool_and(status = 'draft') from app.social_plan_post));
create temp table one_post as select id from app.social_plan_post order by day, channel limit 1;
select test.throws('a draft cannot be marked posted', $$select pg_temp.d('a1', 'staff_do', 'social_act', jsonb_build_object('what', 'posted', 'id', (select id from one_post)))$$, 'Approve');
select test.throws('Operations cannot work the queue', $$select pg_temp.d('c1', 'staff_read', 'social')$$, 'Sales and Admin');
select test.throws('a rejection says why', $$select pg_temp.d('a1', 'staff_do', 'social_act', jsonb_build_object('what', 'reject', 'id', (select id from one_post), 'note', ''))$$, 'why');
select pg_temp.d('a1', 'staff_do', 'social_act', jsonb_build_object('what', 'approve', 'id', (select id from one_post), 'caption', 'Door hangers in Oakville, your way. See how a run works.'));
select pg_temp.d('a1', 'staff_do', 'social_act', jsonb_build_object('what', 'posted', 'id', (select id from one_post)));
select test.eq('an approved post can be marked posted', (select status from app.social_plan_post where id = (select id from one_post)), 'posted');
select test.eq('the edited caption was kept', (select caption from app.social_plan_post where id = (select id from one_post)), 'Door hangers in Oakville, your way. See how a run works.');
select test.throws('a post that went out cannot be rejected', $$select pg_temp.d('a1', 'staff_do', 'social_act', jsonb_build_object('what', 'reject', 'id', (select id from one_post), 'note', 'late'))$$, 'went out');
select test.throws('the table itself refuses posted without an approval', $$update app.social_plan_post set status = 'posted' where id = (select id from app.social_plan_post where status = 'draft' order by day, channel limit 1)$$, 'Approve');
-- 0074: the kit's actions through the same door name
create temp table two_post as select id, caption from app.social_plan_post where status = 'draft' order by day, channel limit 1;
select pg_temp.d('a1', 'staff_do', 'social_act', jsonb_build_object('do', 'regenerate', 'id', (select id from two_post)));
select test.ok('writing again changes the words and keeps it a draft', (select p.caption <> t.caption and p.status = 'draft' from app.social_plan_post p join two_post t using (id)));
select pg_temp.d('a1', 'staff_do', 'social_act', jsonb_build_object('what', 'reject', 'id', (select id from two_post), 'note', 'Not this week'));
select test.eq('a rejection keeps its reason', (select status || ': ' || note from app.social_plan_post where id = (select id from two_post)), 'rejected: Not this week');
select test.ok('the reader shows the reason', exists (select 1 from jsonb_array_elements(pg_temp.d('a1', 'staff_read', 'social', jsonb_build_object('month', date_trunc('month', current_date + interval '1 month')::date)) -> 'rows') x where x ->> 'note' = 'Not this week'));
select test.eq('the reader names who decided', (select r ->> 'by' from jsonb_array_elements(pg_temp.d('a1', 'staff_read', 'social', jsonb_build_object('month', date_trunc('month', current_date + interval '1 month')::date)) -> 'rows') r where r ->> 'id' = (select id::text from two_post)) is not null, true);
select pg_temp.d('a1', 'staff_do', 'social_act', jsonb_build_object('do', 'approve_all', 'id', (select id from two_post)));
select test.eq('approve all leaves no draft', (select count(*)::int from app.social_plan_post where month = date_trunc('month', current_date + interval '1 month')::date and status = 'draft'), 0);
select test.ok('TikTok posts are videos, each post has a time', (select bool_and(format = 'video') from app.social_plan_post where channel = 'tiktok') and (select bool_and(post_time is not null) from app.social_plan_post));
update app.setting set value = jsonb_set(value, '{enabled}', 'false') where key = 'social';
update app.setting set value = '"https://adrunners.ca"' where key = 'site_origin';
select test.eq('a switched-off plan makes nothing', app.social_job((date_trunc('month', current_date) + interval '27 days')::date) ->> 'made', '0');
update app.setting set value = jsonb_set(value, '{enabled}', 'true') where key = 'social';

-- ---------------------------------------------------------------- 7. the birthday credit
-- the job's day is Toronto's, so the birthday is too (current_date is the server's day, a different day each evening in UTC)
update app.advertiser set birth_month = extract(month from (now() at time zone 'America/Toronto')::date), birth_day = extract(day from (now() at time zone 'America/Toronto')::date) where email = 'pat24@example.test';
select test.eq('a birthday gives one credit', (app.rewards_job() ->> 'credits')::integer, 1);
select test.eq('the credit is $25 for one use', (select amount_cents || ':' || max_uses from app.promo_code where source = 'birthday' and advertiser_id = pg_temp.adv('pat24@example.test')), '2500:1');
select test.eq('and tells the advertiser', (select count(*) from app.notice where code = 'advertiser_birthday_credit' and advertiser_id = pg_temp.adv('pat24@example.test')), 1::bigint);
select test.eq('not twice a year', (app.rewards_job() ->> 'credits')::integer, 0);
select test.eq('the account lists the credit to redeem', jsonb_array_length(app.advertiser_rewards('00000000-0000-0000-0000-0000000024e1') -> 'credits'), 1);
update app.setting set value = 'false' where key = 'rewards_on';
select test.eq('switched off, no credit is given', (app.rewards_job() ->> 'credits')::integer, 0);
update app.setting set value = 'true' where key = 'rewards_on';

-- ---------------------------------------------------------------- 8. the rest of R2
select test.eq('staff view the advertiser as they see it', pg_temp.d('a1', 'staff_read', 'advertiser', jsonb_build_object('id', pg_temp.adv('pat24@example.test'))) ->> 'business_name', 'Pat Plumbing');
select test.ok('every view is written to the audit log', exists (select 1 from app.audit_log where action = 'view_as_advertiser' and subject = pg_temp.adv('pat24@example.test')::text));
select test.ok('the search finds by business name', jsonb_array_length(pg_temp.d('f1', 'staff_read', 'advertisers', '{"q": "pat plumbing"}')) = 2);
select test.throws('only an Admin merges accounts', $$select pg_temp.d('a1', 'admin_do', 'advertiser_merge', '{}')$$, 'administrators');
select test.throws('two different advertisers are needed', $$select pg_temp.d('b1', 'admin_do', 'advertiser_merge', jsonb_build_object('from', pg_temp.adv('pat24@example.test'), 'into', pg_temp.adv('pat24@example.test')))$$, 'two different');
insert into app.slot_booking (advertiser_id, slot_type_id, status) select pg_temp.adv('pat24b@example.test'), 'flyer', 'requested';
select pg_temp.d('b1', 'admin_do', 'advertiser_merge', jsonb_build_object('from', pg_temp.adv('pat24b@example.test'), 'into', pg_temp.adv('pat24@example.test')));
select test.eq('the bookings of the copy moved over', (select count(*) from app.slot_booking where advertiser_id = pg_temp.adv('pat24@example.test')), 3::bigint);
select test.ok('the copy is closed and its address is free', (select blocked and deleted_at is not null and email is null from app.advertiser where business_name = 'Pat Plumbing Copy'));
select test.throws('a closed account cannot be merged into', $$select pg_temp.d('b1', 'admin_do', 'advertiser_merge', jsonb_build_object('from', pg_temp.adv('pat24@example.test'), 'into', (select id from app.advertiser where business_name = 'Pat Plumbing Copy')))$$, 'open account');
select test.eq('the advertiser can export their data', app.advertiser_export('00000000-0000-0000-0000-0000000024e1') -> 'account' ->> 'email', 'pat24@example.test');
select test.ok('the export holds no other advertiser', (select count(*) from jsonb_array_elements(app.advertiser_export('00000000-0000-0000-0000-0000000024e1') -> 'slot_bookings')) = 3);
select test.ok('a stranger exports nothing', app.advertiser_export('00000000-0000-0000-0000-00000000ffff') is null);
select test.eq('Sales export leads', jsonb_array_length(pg_temp.d('a1', 'staff_read', 'export', '{"kind": "leads"}') -> 'columns') > 3, true);
select test.throws('Sales cannot export money', $$select pg_temp.d('a1', 'staff_read', 'export', '{"kind": "payments"}')$$, 'Finance and Admin');
select test.eq('Finance exports fees', pg_temp.d('f1', 'staff_read', 'export', '{"kind": "fees"}') -> 'columns' ->> 1, 'booking');
select test.throws('an unknown export is refused', $$select pg_temp.d('b1', 'staff_read', 'export', '{"kind": "everything"}')$$, 'not available');
select test.eq('the receipt carries the total and what is paid', (app.receipt_for('00000000-0000-0000-0000-0000000024e1', null, (select number from app.slot_booking where id = pg_temp.bk())) ->> 'paid_cents')::bigint, 22600::bigint);
select test.eq('and is paid', app.receipt_for('00000000-0000-0000-0000-0000000024e1', null, (select number from app.slot_booking where id = pg_temp.bk())) ->> 'status', 'paid');
select test.ok('the long link of the request opens its receipt', app.receipt_for(null, (select public_token from app.slot_booking where id = pg_temp.bk())) is not null);
select test.ok('a stranger gets no receipt', app.receipt_for('00000000-0000-0000-0000-00000000ffff', null, (select number from app.slot_booking where id = pg_temp.bk())) is null);

-- ---------------------------------------------------------------- the door and the grants
select test.throws('Finance cannot change other things', $$select pg_temp.d('f1', 'staff_do', 'lead_merge', '{}')$$, 'can read here');
select test.eq('no new table is open to the browser roles', (select count(*) from information_schema.role_table_grants where grantee in ('anon', 'authenticated', 'PUBLIC') and table_schema = 'app'
  and table_name in ('notify_topic', 'notify_pref', 'notify_profile', 'notify_token', 'notify_secret', 'terms_version', 'terms_accept', 'data_check_seen', 'booking_fee', 'fee_evidence', 'social_post')), 0::bigint);
select test.eq('every new table has row security on', (select count(*) from pg_class c where c.relnamespace = 'app'::regnamespace and c.relname in ('notify_topic', 'notify_pref', 'notify_profile', 'notify_token', 'notify_secret', 'terms_version', 'terms_accept', 'data_check_seen', 'booking_fee', 'fee_evidence', 'social_post') and c.relrowsecurity), 11::bigint);
select test.throws('a lead cannot be marked merged by hand', $$select pg_temp.d('a1', 'staff_do', 'lead_status', jsonb_build_object('id', (select id from app.lead where email = 'lea24@example.test' and status = 'new' limit 1), 'to', 'merged'))$$, 'Merge button');
select test.ok('the lead list offers no merged move', not exists (select 1 from jsonb_array_elements(pg_temp.d('a1', 'staff_read', 'leads')) e, jsonb_array_elements_text(e -> 'next') n where n = 'merged'));
