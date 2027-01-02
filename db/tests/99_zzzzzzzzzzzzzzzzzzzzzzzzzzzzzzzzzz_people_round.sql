-- 0203 to 0207: emails from a request, one answer to several people, waves of a lead, a claim that ends, missed callers, a rush, the week, and tests.
select test.suite('99 people round');
select test.mk_staff('pr_adm', 'admin'), test.mk_staff('pr_sal', 'sales'), test.mk_staff('pr_sal2', 'sales'), test.mk_staff('pr_ops', 'ops'), test.mk_staff('pr_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:pr_' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb default '{}') returns text language plpgsql as $$ begin return pg_temp.d(p_who, p_call, p_name, p)::text; exception when others then return sqlerrm; end $$;
create function pg_temp.told(p_who text, p_code text, p_url text) returns bigint language sql as $$ select count(*) from app.alert where staff_id = test.id('staff:pr_' || p_who) and code = p_code and url = p_url $$;
create function pg_temp.who(p_code text, p_url text) returns text language sql as $$ select coalesce(string_agg(w, ' ' order by o), '') from unnest(array['adm', 'sal', 'sal2', 'ops']) with ordinality x(w, o) where pg_temp.told(w, p_code, p_url) > 0 $$;
-- what earlier files left does not matter here
update app.lead set offered_to = null, claimed_at = null where true;
update app.setting set value = '0' where key = 'lead_burst_count';

-- ---- 1. an email from a slot request, and its answer
insert into app.advertiser (id, email, contact_name, business_name, phone) values (test.id('pr:adv'), 'ann.pr@example.test', 'Ann Adams', 'Adams Roofing', '+15550100401');
insert into app.slot_booking (id, advertiser_id, slot_type_id) values (test.id('pr:bk'), test.id('pr:adv'), 'door_hanger');
create function pg_temp.mail(p_who text, p_booking uuid, p_body text) returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'lead_email', jsonb_build_object('id', 'inbox:customer:' || test.id('pr:adv'), 'booking', p_booking, 'subject', 'Your slot', 'body', p_body, 'html', '<p>x</p>', 'text', p_body)) $$;
select test.ok('Operations email the advertiser of a request', pg_temp.mail('ops', test.id('pr:bk'), 'Which side of town?') like '%"ok": true%');
select test.eq('it stands in the notes of the request', (select count(*) from app.note where subject_kind = 'slot_booking' and subject_id = test.id('pr:bk') and body like 'Emailed: Your slot%Which side of town?' and author = test.id('staff:pr_ops')), 1::bigint);
select test.ok('Finance does not', pg_temp.mail('fin', test.id('pr:bk'), 'Hello from Finance.') not like '%"ok": true%');
insert into app.advertiser (id, email, contact_name) values (test.id('pr:other'), 'otto.pr@example.test', 'Otto Other');
insert into app.slot_booking (id, advertiser_id, slot_type_id) values (test.id('pr:bk2'), test.id('pr:other'), 'door_hanger');
select pg_temp.mail('ops', test.id('pr:bk2'), 'A second question for you.');
select test.eq('never in the notes of somebody else''s request', (select count(*) from app.note where subject_id = test.id('pr:bk2')), 0::bigint);
update app.notification_outbox set message_id = 'pr-sent-0000000001@example.test' where id = (select outbox_id from app.lead_email_sent where lead_id = 'inbox:customer:' || test.id('pr:adv') order by id limit 1);
create function pg_temp.answer(p_id text, p_words text) returns text language sql as $$ select app.inbox_mail_in(jsonb_build_object('message_id', p_id, 'from', 'ann.pr@example.test', 'to', 'hello@example.test', 'subject', 'Re: Your slot', 'body', p_words, 'words', p_words, 'in_reply_to', '<pr-sent-0000000001@example.test>', 'received_at', now())) $$;
select pg_temp.answer('<pr-in-1@example.test>', 'The north side, please.');
create function pg_temp.todos() returns text language sql as $$ select count(*) || ' ' || coalesce(max(t.role || ' ' || (t.assignee_staff_id = test.id('staff:pr_ops')) || ' ' || t.url), '') from app.todo t where t.done_at is null and (t.url = '/staff/inbox?c=customer:' || test.id('pr:adv') or t.source like 'reply_unanswered:email:customer:' || test.id('pr:adv') or t.kind = 'lead_reply' and t.subject_id in (select lead_id from app.inbound_mail where from_address = 'ann.pr@example.test')) $$;
select test.eq('the answer opens one To do for who wrote, on the conversation', pg_temp.todos(), '1 ops true /staff/inbox?c=customer:' || test.id('pr:adv'));
select test.eq('only they are told', (select string_agg(distinct s.email, ' ') from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'lead_new' and a.url = '/staff/leads?lead=' || (select lead_id from app.inbound_mail where message_id = '<pr-in-1@example.test>')), (select email from app.staff where id = test.id('staff:pr_ops')));
select pg_temp.answer('<pr-in-2@example.test>', 'And the east side too.');
update app.reply_event set received_at = now() - interval '3 hours' where channel = 'email' and ref = 'customer:' || test.id('pr:adv');
select app.reply_watch();
select test.eq('a second answer and the watch of the inbox add none', pg_temp.todos(), '1 ops true /staff/inbox?c=customer:' || test.id('pr:adv'));
select pg_temp.mail('ops', test.id('pr:bk'), 'Thank you, both sides then.');
select test.eq('our answer closes it', split_part(pg_temp.todos(), ' ', 1), '0');

-- ---- 2. one answer to several people: the dry run
update app.setting set value = '"+15550100400"' where key = 'phone';
insert into app.lead (id, name, email, phone, message, source, created_at, no_call) values
  (test.id('pr:w1'), 'Wendy Wait', 'wendy.pr@example.test', null, 'How much?', 'website', now() - interval '5 hours', false), (test.id('pr:w2'), 'Wendy Wait', 'wendy.pr@example.test', null, 'Hello?', 'website', now() - interval '4 hours', false),
  (test.id('pr:w3'), 'Oscar Out', 'oscar.pr@example.test', null, 'Price?', 'website', now() - interval '4 hours', false), (test.id('pr:w4'), 'Carl Call', 'carl.pr@example.test', '+15550100402', 'Price?', 'website', now() - interval '4 hours', false),
  (test.id('pr:w5'), 'Cole League', 'cole.pr@example.test', null, 'Price?', 'website', now() - interval '4 hours', false);
update app.lead set owner_id = test.id('staff:pr_sal2') where id = test.id('pr:w5');
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('oscar.pr@example.test', 'adrunners', 'email', 'withdrawn', 'express');
insert into app.phone_thread (id, phone, unread, marketing_opt_out) values (test.id('pr:t1'), '+15550100411', 1, false), (test.id('pr:t2'), '+15550100412', 1, true), (test.id('pr:t3'), '+15550100413', 1, false);
insert into app.text_stop (phone_key) values ('5550100413');
insert into app.phone_message (id, thread_id, direction, at, body) select 'pr-m' || n, test.id('pr:t' || n), 'in', now() - interval '3 hours', 'Are you open?' from generate_series(1, 3) n;
create function pg_temp.batch(p_who text, p_id text) returns text language sql as $$ select coalesce(x ->> 'channel', '') || '|' || coalesce(x ->> 'skip', 'goes') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'answer_batch')) x where split_part(x ->> 'key', ':', 2) = p_id $$;
select test.eq('a lead gets an email', pg_temp.batch('sal', test.id('pr:w1')::text), 'email|goes');
select test.eq('with their first name', (select x ->> 'first' from jsonb_array_elements(pg_temp.d('sal', 'staff_read', 'answer_batch')) x where x ->> 'key' = 'lead:' || test.id('pr:w1')), 'Wendy');
select test.eq('the same person once', pg_temp.batch('sal', test.id('pr:w2')::text), 'email|Already on this list');
select test.eq('who took their consent back is left out', pg_temp.batch('sal', test.id('pr:w3')::text), 'email|They asked for no emails');
select test.eq('who left a number gets a call first', pg_temp.batch('sal', test.id('pr:w4')::text), 'email|Call them first');
select test.eq('the lead of a colleague stays theirs', pg_temp.batch('sal', test.id('pr:w5')::text), 'email|A colleague has this lead');
select test.eq('a text goes back by text', pg_temp.batch('sal', test.id('pr:t1')::text), 'text|goes');
select test.eq('who wrote STOP is left out', pg_temp.batch('sal', test.id('pr:t2')::text) || ' ' || pg_temp.batch('sal', test.id('pr:t3')::text), 'text|They asked for no texts text|They asked for no texts');
select test.eq('Operations text, Sales answers leads', pg_temp.batch('ops', test.id('pr:t1')::text) || ' ' || pg_temp.batch('ops', test.id('pr:w1')::text), 'text|goes email|Sales answers leads');
select test.throws('Finance has no list', $$select pg_temp.d('fin', 'staff_read', 'answer_batch')$$, 'Sales, Operations');
select test.ok('Operations read the end of a number there, Sales all of it', (pg_temp.d('ops', 'staff_read', 'answer_batch'))::text !~ '5550100411' and (pg_temp.d('ops', 'staff_read', 'unanswered'))::text !~ '5550100411'
  and (pg_temp.d('ops', 'staff_read', 'answer_batch'))::text ~ 'Ends in 0411' and (pg_temp.d('sal', 'staff_read', 'unanswered'))::text ~ '5550100411');
select test.eq('the dry run sends nothing', (select count(*) from app.text_outbox where thread_id in (test.id('pr:t1'), test.id('pr:t2'))) + (select count(*) from app.notification_outbox where to_address = 'wendy.pr@example.test'), 0::bigint);

-- ---- 3. waves
create function pg_temp.ask(p_email text, p_name text) returns uuid language sql as $$ select (app.capture(jsonb_build_object('kind', 'contact', 'name', p_name, 'email', p_email, 'message', 'How much is it?')) ->> 'lead_id')::uuid $$;
create temp table w as select pg_temp.ask('nina.pr@example.test', 'Nina New') as fresh;
select test.eq('a new person: everybody in Sales at once, no Admin yet', (select pg_temp.who('lead_new', '/staff/leads?lead=' || fresh) from w), 'sal sal2');
update app.slot_booking set assignee_staff_id = test.id('staff:pr_sal2') where id = test.id('pr:bk2');
alter table w add own uuid; update w set own = pg_temp.ask('otto.pr@example.test', 'Otto Other');
select test.eq('a returning advertiser: only their own salesperson', (select pg_temp.who('lead_new', '/staff/leads?lead=' || own) from w), 'sal2');
select test.eq('and the To do is theirs', (select assignee_staff_id from app.todo, w where kind = 'lead_reply' and subject_id = own and done_at is null), test.id('staff:pr_sal2'));
select test.ok('a colleague cannot take it in that time', (select pg_temp.say('sal', 'staff_do', 'lead_take', jsonb_build_object('id', own)) like 'This lead is offered to %' from w));
select test.ok('nor by a status', (select pg_temp.say('sal', 'staff_do', 'lead_status', jsonb_build_object('id', own, 'to', 'contacted')) like 'This lead is offered to %' from w));
select test.eq('one answer to several people leaves it out', (select pg_temp.batch('sal', own::text) || ' ' || pg_temp.batch('sal2', own::text) from w), 'email|A colleague has it first email|goes');
select test.eq('the list says so', (select (x -> 'offered' ->> 'mine') from jsonb_array_elements(pg_temp.d('sal', 'staff_read', 'leads')) x, w where x ->> 'id' = own::text), 'false');
update app.lead set offered_until = now() - interval '1 minute' where id = (select own from w);
select app.lead_waves();
select test.eq('then all of Sales', (select pg_temp.who('lead_new', '/staff/leads?lead=' || own) from w), 'sal sal2');
select test.ok('with the To do for everybody', (select assignee_staff_id is null from app.todo, w where kind = 'lead_reply' and subject_id = own and done_at is null));
select app.leads_waiting();
select test.eq('not an Admin yet', (select pg_temp.told('adm', 'lead_unassigned', '/staff/leads?lead=' || own) from w), 0::bigint);
update app.lead set created_at = now() - interval '40 minutes', offered_until = now() - interval '11 minutes' where id = (select own from w);
select app.leads_waiting();
select test.eq('then the Admins', (select pg_temp.told('adm', 'lead_unassigned', '/staff/leads?lead=' || own) from w), 1::bigint);
select pg_temp.d('sal', 'staff_do', 'lead_take', jsonb_build_object('id', own)) from w;
select test.ok('one person at a time', (select pg_temp.say('sal2', 'staff_do', 'lead_take', jsonb_build_object('id', own)) like '%colleague%' from w));
select test.ok('Operations take nobody''s lead over', (select pg_temp.say('ops', 'staff_do', 'lead_take', jsonb_build_object('id', own)) like '%colleague%' from w));
-- by day: noon in Toronto of tomorrow
select ((now() at time zone 'America/Toronto')::date + 1 + time '12:00') at time zone 'America/Toronto' as noon \gset
update app.lead set claimed_at = :'noon'::timestamptz - interval '1 hour' where id = (select own from w);
select app.lead_waves(:'noon');
select test.eq('within the time it stays', (select owner_id from app.lead where id = (select own from w)), test.id('staff:pr_sal'));
update app.lead set claimed_at = :'noon'::timestamptz - interval '3 hours' where id = (select own from w);
select app.lead_waves(:'noon'::timestamptz - interval '9 hours');
select test.eq('never at night', (select owner_id from app.lead where id = (select own from w)), test.id('staff:pr_sal'));
insert into app.note (subject_kind, subject_id, body, author, at) select 'lead', own, 'Wrote down what they want.', test.id('staff:pr_sal'), :'noon'::timestamptz - interval '1 hour' from w;
select app.lead_waves(:'noon');
select test.eq('never when something was written down', (select owner_id from app.lead where id = (select own from w)), test.id('staff:pr_sal'));
delete from app.note where subject_id = (select own from w);
select app.lead_waves(:'noon');
select test.ok('a claim nobody used ends', (select owner_id is null and claimed_at is null from app.lead where id = (select own from w)));
select test.eq('and Sales hear it once more', (select pg_temp.told('sal2', 'lead_unassigned', '/staff/leads?lead=' || own) from w), 2::bigint);
update app.lead set owner_id = test.id('staff:pr_sal') where id = (select fresh from w);
update app.lead set claimed_at = null where id = (select fresh from w);
select app.lead_waves(:'noon');
select test.eq('a lead taken before this release stays', (select owner_id from app.lead where id = (select fresh from w)), test.id('staff:pr_sal'));

-- ---- 5. missed callers and a rush
create function pg_temp.missed(p_id text, p_phone text) returns void language sql as $$ select app.phone_event(jsonb_build_object('type', 'call', 'id', p_id, 'phone', p_phone, 'direction', 'in', 'missed', true, 'at', now() - interval '1 minute')) $$;
create function pg_temp.leads_of(p_phone text) returns text language sql as $$ select count(*) || ' ' || (select count(*) from app.todo t where t.done_at is null and (t.subject_id in (select id from app.lead where phone = p_phone) or t.subject_id in (select id from app.phone_thread where phone = p_phone))) from app.lead where phone = p_phone $$;
select pg_temp.missed('pr-c1', '+15550100421');
select test.eq('a number nobody knows becomes one lead with one To do', pg_temp.leads_of('+15550100421'), '1 1');
select pg_temp.missed('pr-c1', '+15550100421'), pg_temp.missed('pr-c2', '+15550100421');
select test.eq('once for a number, also when the call is sent twice', pg_temp.leads_of('+15550100421'), '1 1');
select test.eq('nobody is texted for it', (select count(*) from app.text_outbox where to_phone = '+15550100421'), 0::bigint);
select test.eq('Unanswered lists the call, not its lead too', (select string_agg(distinct x ->> 'kind', ',') from jsonb_array_elements(app.unanswered_list() -> 'rows') x where x ->> 'id' in ('pr-c1', 'pr-c2') or x ->> 'id' = (select id::text from app.lead where phone = '+15550100421')), 'missed_call');
insert into app.text_stop (phone_key) values ('5550100422');
insert into app.distributor (name, phone, rate_per_1000_cents) values ('Dee Door', '+15550100423', 9000);
select pg_temp.missed('pr-c3', '+15550100422'), pg_temp.missed('pr-c4', '+15550100423'), pg_temp.missed('pr-c5', '+15550100401');
select test.eq('never from the STOP list, a distributor or an advertiser', (select count(*) from app.lead where source = 'missed_call' and phone in ('+15550100422', '+15550100423', '+15550100401')), 0::bigint);
select app.phone_event(jsonb_build_object('type', 'call', 'id', 'pr-c6', 'phone', '+15550100421', 'direction', 'out', 'answered_at', now(), 'at', now()));
select test.eq('calling back closes the To do', split_part(pg_temp.leads_of('+15550100421'), ' ', 2), '0');
update app.setting set value = '3' where key = 'lead_burst_count';
delete from app.alert where code = 'lead_burst';
select app.lead_waves(); select app.lead_waves();
select test.eq('a rush alerts Sales and Admins once', pg_temp.told('sal', 'lead_burst', '/staff/leads') || ' ' || pg_temp.told('adm', 'lead_burst', '/staff/leads') || ' ' || pg_temp.told('ops', 'lead_burst', '/staff/leads'), '1 1 0');
update app.setting set value = '10' where key = 'lead_burst_count';

-- ---- a batch that runs while somebody else answers, or a second press, sends nothing more
insert into app.phone_thread (id, phone, unread) values (test.id('pr:t9'), '+15550100419', 1);
create function pg_temp.txt(p_who text, p_body text) returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'text_send', jsonb_build_object('thread', test.id('pr:t9'), 'body', p_body, 'since', now() - interval '1 hour')) $$;
select test.ok('the first answer goes', pg_temp.txt('sal', 'Yes, we are.') like '%"ok": true%');
select test.ok('a colleague''s second one does not', pg_temp.txt('sal2', 'Yes, come by.') like '%answered them just now%');
insert into app.lead (id, name, email, source) values (test.id('pr:w9'), 'Nina Nine', 'nina.pr@example.test', 'website');
create function pg_temp.em(p_who text, p_body text) returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'lead_email', jsonb_build_object('id', test.id('pr:w9'), 'subject', 'Hello', 'body', p_body, 'html', '<p>x</p>', 'text', p_body, 'since', now() - interval '1 hour')) $$;
select test.ok('the first email goes', pg_temp.em('sal', 'Here are the dates.') like '%"ok": true%');
select test.ok('a second person''s does not', pg_temp.em('adm', 'Here are our dates.') like '%answered them just now%');

-- ---- 4. the week
select (date_trunc('week', now() at time zone 'America/Toronto') - interval '3 days') at time zone 'America/Toronto' as lastweek \gset
create function pg_temp.week(p_role text, p_label text) returns text language sql as $$ select coalesce((select x ->> 'count' from jsonb_array_elements(app.digest_week(p_role)) x where x ->> 'label' = p_label), '-') $$;
create temp table before as select coalesce(nullif(pg_temp.week('sales', 'New leads'), '-'), '0')::int as n;
insert into app.lead (id, name, email, created_at) values (test.id('pr:week'), 'Last Week', 'week.pr@example.test', :'lastweek');
select test.eq('a lead of last week counts', pg_temp.week('sales', 'New leads')::int, (select n + 1 from before));
select test.eq('Operations and Finance read their own lines', pg_temp.week('ops', 'New leads') || pg_temp.week('finance', 'New leads') || pg_temp.week('sales', 'Money received'), '---');
select test.ok('everybody active gets one, an agent does not', (select bool_and(not app._agent_is((x ->> 'staff_id')::uuid)) and count(*) filter (where (x ->> 'staff_id')::uuid in (test.id('staff:pr_fin'), test.id('staff:pr_ops'))) = 2 from jsonb_array_elements(app.digest_due('weekly')) x));

-- ---- 6. tests
create function pg_temp.counts() returns text language sql as $$ select concat_ws(' ', o ->> 'requests_open', o ->> 'leads_new', i ->> 'leads_new', i ->> 'slot_requests_open', (select count(*) from internal_api.leads), (select count(*) from internal_api.orders), jsonb_array_length(app.unanswered_list() -> 'rows'), app.requests_waiting(0) ->> 'count',
  (select count(*) from app.dash_leads(now() - interval '90 days')), (select count(*) from app.dash_wins(now() - interval '90 days')), pg_temp.week('sales', 'New leads')) from app.staff_overview() o, app.internal_counts() i $$;
select set_config('app.staff_role', 'admin', false);
create temp table c as select pg_temp.counts() as before;
create temp table t as select (r ->> 'lead_id')::uuid as lead, (r ->> 'booking_id')::uuid as booking from (select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Tess Trial', 'email', 'tess.pr@example.test', 'area', (select slug from app.area where active order by sort limit 1))) r) x;
select test.ok('a real request counts', (select pg_temp.counts() <> before from c));
select test.ok('only an Admin marks a test', (select pg_temp.say('sal', 'admin_do', 'test_mark', jsonb_build_object('kind', 'booking', 'id', booking, 'on', true)) like '%administrators%' from t));
select pg_temp.d('adm', 'admin_do', 'test_mark', jsonb_build_object('kind', 'booking', 'id', booking, 'on', true)) from t;
select test.eq('a test leaves every count', pg_temp.counts(), (select before from c));
select test.ok('the request and its lead are both marked', (select l.is_test and b.is_test from t join app.lead l on l.id = t.lead join app.slot_booking b on b.id = t.booking));
select test.eq('its To dos and alerts are over', (select (select count(*) from app.todo where done_at is null and subject_id in (lead, booking)) + (select count(*) from app.alert where read_at is null and url = '/staff/bookings/' || booking) from t), 0::bigint);
select app.alert_raise('lead_new', 'Again', null, '/staff/bookings/' || booking), app.todo_open('slot_request_reply', booking, 'Again', 'sales', '/staff/bookings/' || booking), app.todo_open('lead_reply', lead, 'Again', 'sales', '/staff/leads?lead=' || lead) from t;
select test.eq('and no new ones come', (select (select count(*) from app.todo where done_at is null and subject_id in (lead, booking)) + (select count(*) from app.alert where title = 'Again') from t), 0::bigint);
select test.ok('it stays in the lists with its mark', (select (select bool_or((x ->> 'is_test')::boolean) from jsonb_array_elements(pg_temp.d('sal', 'staff_read', 'bookings')) x where x ->> 'id' = booking::text) and (select bool_or((x ->> 'is_test')::boolean) from jsonb_array_elements(pg_temp.d('adm', 'staff_read', 'leads')) x where x ->> 'id' = lead::text) from t));
select pg_temp.d('adm', 'admin_do', 'test_mark', jsonb_build_object('kind', 'lead', 'id', lead, 'on', false)) from t;
select test.ok('taken off, it counts again', (select pg_temp.counts() <> before from c));
select pg_temp.d('adm', 'admin_do', 'test_mark', jsonb_build_object('kind', 'lead', 'id', lead, 'on', true)) from t;
insert into app.payment (kind, method, status, reference, amount_cents, party_id) select 'charge', 'card', 'pending', b.number, 5000, b.advertiser_id from t join app.slot_booking b on b.id = t.booking;
select test.ok('money is never a test: the mark goes', (select not l.is_test and not b.is_test from t join app.lead l on l.id = t.lead join app.slot_booking b on b.id = t.booking));
select test.ok('and cannot come back', (select pg_temp.say('adm', 'admin_do', 'test_mark', jsonb_build_object('kind', 'lead', 'id', lead, 'on', true)) like '%payment or a place%' from t));
select test.eq('a browser role runs none of it', (select string_agg(p.proname, ',') from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_mail_reply_todo', 'answer_batch', 'lead_tell', 'lead_waves', 'lead_claim', 'missed_caller', 'digest_week', 'test_mark', '_is_test_url') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), null);
