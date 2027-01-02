-- 0198: outreach to possible distributors and partners: a source for each, an Admin approves, a few a day, one reminder, and a stop is a stop (almash REQ-150).
select test.suite('recruit outreach');
insert into app.staff (id, email, name, role, active) values (test.id('ro:ops'), 'ro-ops@example.test', 'Oda Ops', 'ops', true), (test.id('ro:sal'), 'ro-sal@example.test', 'Sol Sales', 'sales', true), (test.id('ro:adm'), 'ro-adm@example.test', 'Ade Admin', 'admin', true);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('ro:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.add(p_list text, p_kind text default 'person', p_more jsonb default '{}') returns jsonb language sql as $$ select pg_temp.d('ops', 'ops_do', 'outreach_add', jsonb_build_object('kind', p_kind, 'source', 'Their own page, contact section', 'published', 'on', 'list', p_list) || p_more) $$;
create function pg_temp.r(p_email text) returns app.recruit_prospect language sql as $$ select * from app.recruit_prospect where email = p_email $$;
create function pg_temp.act(p_who text, p_email text, p_what text, p jsonb default '{}') returns jsonb language sql as $$ select pg_temp.d(p_who, 'ops_do', 'outreach_act', jsonb_build_object('id', (pg_temp.r(p_email)).id, 'what', p_what) || p) $$;
-- a Tuesday at 11:00 in Toronto, after today
create temp table t1 as select (date_trunc('week', app.today() + 7)::date + 1 + time '11:00') at time zone 'America/Toronto' as tue;
create function pg_temp.due(p_plus interval default '0') returns text language sql as $$ select coalesce(string_agg(x ->> 'email' || ' ' || (x ->> 'step'), ', ' order by o), '') from jsonb_array_elements(app.recruit_next((select tue from t1) + p_plus)) with ordinality q(x, o) $$;
create function pg_temp.queue(p_email text, p_step int default 1) returns boolean language sql as $$ select app.recruit_queue((pg_temp.r(p_email)).id, p_step, 'S', '<p>x</p>', 'x', 'https://example.test/api/unsubscribe?e=1&s=2') $$;

-- the list
select test.throws('no source, nobody is added', $$select pg_temp.add('Ann, ann@ro.example.test', 'person', '{"source": ""}')$$, 'where the address is published');
select test.throws('the promise is asked for', $$select pg_temp.add('Ann, ann@ro.example.test', 'person', '{"published": ""}')$$, 'published for business contact');
select test.throws('Sales keep no such list', $$select pg_temp.d('sal', 'ops_do', 'outreach_add', '{}')$$, 'operations staff');
select test.throws('nor read it', $$select pg_temp.d('sal', 'ops_read', 'outreach')$$, 'operations staff');
insert into app.distributor (name, email, status, rate_per_1000_cents) values ('Dee Here', 'here@ro.example.test', 'active', 7500);
select test.eq('a pasted list: any order, a repeat and a distributor of ours are left out, a line that does not read is named',
  pg_temp.add(E'Ann Able, ann@ro.example.test, +1 555 555 0101, Milton\n\nBEN@ro.example.test; Ben Bold\nAnn Again, ANN@ro.example.test\nDee Here, here@ro.example.test\nno address here\nCal Call\t+1 555 555 0102') ->> 'message', '3 added. 2 were on the list or work with us already. 1 lines did not read: no address here');
select test.eq('read as they are', (select concat_ws('|', name, email, phone, area, status) from pg_temp.r('ann@ro.example.test')) || ' ' || (select name from pg_temp.r('ben@ro.example.test')), 'Ann Able|ann@ro.example.test|+1 555 555 0101|Milton|to_contact Ben Bold');
select pg_temp.add('Pam Partner, pam@ro.example.test', 'partner'), pg_temp.add('Fast Feet, feet@ro.example.test', 'company'), pg_temp.add('Una, una@ro.example.test'), pg_temp.add('Sue, sue@ro.example.test, 555-555-0188');

-- the message
select test.eq('each one has words of their own to start from', (select count(distinct x -> 'message' ->> 'subject') || ' ' || bool_and(strpos(x -> 'message' ->> 'body', 'Hello ' || (x ->> 'name')) = 1) from jsonb_array_elements(pg_temp.d('ops', 'ops_read', 'outreach') -> 'rows') x), '3 true');
select test.throws('Operations do not approve', $$select pg_temp.act('ops', 'ann@ro.example.test', 'approve', '{"subject": "Hello there", "body": "A message that is long enough."}')$$, 'An Admin approves');
select pg_temp.act('adm', 'ann@ro.example.test', 'approve', '{"subject": "Hello there", "body": "A message that is long enough."}');
select test.eq('the approved words are kept', (select subject || '|' || body || '|' || (approved_by = test.id('ro:adm')) from pg_temp.r('ann@ro.example.test')), 'Hello there|A message that is long enough.|true');

-- off, then on
select test.eq('off until an Admin switches it on', (select value::text from app.setting where key = 'recruit_mail_on') || '[' || pg_temp.due() || ']', 'false[]');
select test.ok('and the outbox refuses it too', not pg_temp.queue('ann@ro.example.test'));
update app.setting set value = 'true' where key = 'recruit_mail_on';
select test.eq('on: only who was approved', pg_temp.due(), 'ann@ro.example.test 1');
select test.eq('not in the evening and not at the weekend', pg_temp.due('8 hours') || pg_temp.due('4 days'), '');
select test.eq('all of a kind at once, by an Admin', (pg_temp.d('adm', 'ops_do', 'outreach_act', '{"what": "approve_all", "kind": "person"}') ->> 'message') || ' ' || (select count(*) from app.recruit_prospect where approved_at is not null and kind <> 'person'), '3 approved. 0');
select test.ok('a name without an email is never written to', position('Cal' in app.recruit_next((select tue from t1))::text) = 0);

-- stop lists
select app.unsubscribe('una@ro.example.test');
insert into app.text_stop (phone_key) values (app.text_stop_key('555-555-0188')) on conflict do nothing;
select test.eq('an email stop and a texted stop both end it, before anything goes', pg_temp.due() || ' ' || (pg_temp.r('una@ro.example.test')).status || ' ' || (pg_temp.r('sue@ro.example.test')).status, 'ann@ro.example.test 1, ben@ro.example.test 1 do_not_contact do_not_contact');
select test.throws('and it stays', $$select pg_temp.act('ops', 'una@ro.example.test', 'contacted')$$, 'asked us not to contact');
select test.eq('pasted again: still out', pg_temp.add('Una, una@ro.example.test') ->> 'message', 'Nobody new. 1 were on the list or work with us already.');

-- once, in the normal outbox, at the cap
select test.ok('no unsubscribe link, no email', not app.recruit_queue((pg_temp.r('ann@ro.example.test')).id, 1, 'S', '<p>x</p>', 'x', null));
select test.ok('it goes to the outbox', pg_temp.queue('ann@ro.example.test'));
select test.eq('as marketing, with the link, and the row says so', (select category || ' ' || (unsubscribe_url is not null) from app.notification_outbox where to_address = 'ann@ro.example.test' and code = 'recruit_outreach') || ' ' || (pg_temp.r('ann@ro.example.test')).status, 'marketing true contacted');
select test.ok('once', not pg_temp.queue('ann@ro.example.test') and pg_temp.due() not like '%ann@%');
update app.setting set value = '1' where key = 'recruit_mail_daily';
select test.ok('the day is full', not pg_temp.queue('ben@ro.example.test'));
update app.setting set value = '10' where key = 'recruit_mail_daily';
select test.throws('a row we wrote to is not removed', $$select pg_temp.act('ops', 'ann@ro.example.test', 'remove')$$, 'the row stays');

-- one reminder, after a week, and never a third
update app.recruit_prospect set sent_at = (select tue from t1) - interval '6 days' where email = 'ann@ro.example.test';
select test.ok('not after six days', pg_temp.due() not like '%ann@%');
update app.notification_outbox set status = 'sent', sent_at = now() where dedupe_key = 'recruit:' || (pg_temp.r('ann@ro.example.test')).id || ':1';
update app.recruit_prospect set sent_at = (select tue from t1) - interval '8 days' where email = 'ann@ro.example.test';
select test.ok('after a week, before anybody new', pg_temp.due() like 'ann@ro.example.test 2%');
select test.ok('the reminder goes', pg_temp.queue('ann@ro.example.test', 2));
select test.ok('and nothing after it', pg_temp.due('60 days') not like '%ann@%' and not pg_temp.queue('ann@ro.example.test', 2));

-- an answer
select pg_temp.queue('ben@ro.example.test');
select app.inbox_mail_in(jsonb_build_object('message_id', 'ro-auto', 'from', 'ben@ro.example.test', 'to', 'hello@example.test', 'subject', 'Out of office', 'body', 'I am away.', 'received_at', now(), 'automated', true));
select test.eq('an automatic answer is no answer', (pg_temp.r('ben@ro.example.test')).status, 'contacted');
select app.inbox_mail_in(jsonb_build_object('message_id', 'ro-1', 'from', 'Ben@ro.example.test', 'name', 'Ben Bold', 'to', 'hello@example.test', 'subject', 'Re: Paid delivery routes near you', 'body', 'Yes, tell me more about the routes please.', 'received_at', now()));
select test.eq('marked replied, with one To do for Operations that opens the row', (pg_temp.r('ben@ro.example.test')).status || ' ' || (select count(*) || ' ' || min(role) || ' ' || min(url) from app.todo where kind = 'recruit_reply' and done_at is null and subject_id = (pg_temp.r('ben@ro.example.test')).id),
  'replied 1 ops /staff/outreach?id=' || (pg_temp.r('ben@ro.example.test')).id || '#p-' || (pg_temp.r('ben@ro.example.test')).id);
select test.eq('their email is for Operations, not an enquiry for Sales', (select string_agg(distinct coalesce(wants, 'none'), ' ') from app.lead where email = 'ben@ro.example.test'), 'deliver');
select test.eq('no second To do for the same email', (select count(*) from app.todo t join app.lead l on l.id = t.subject_id where l.email = 'ben@ro.example.test' and t.done_at is null), 0::bigint);
select test.ok('no reminder after an answer', pg_temp.due('60 days') not like '%ben@%');
select pg_temp.act('ops', 'ben@ro.example.test', 'joined');
select test.eq('what came of it closes the To do', (pg_temp.r('ben@ro.example.test')).status || ' ' || (select count(*) from app.todo where kind = 'recruit_reply' and done_at is null), 'joined 0');
select app.inbox_mail_in(jsonb_build_object('message_id', 'ro-2', 'from', 'ann@ro.example.test', 'to', 'hello@example.test', 'subject', 'Re: Hello', 'body', 'Please stop writing to me', 'received_at', now()));
select test.eq('a stop in an answer is a stop', (pg_temp.r('ann@ro.example.test')).status || ' ' || app.email_may_send('ann@ro.example.test', 'marketing'), 'do_not_contact false');

-- somebody who joined in the meantime
select pg_temp.d('adm', 'ops_do', 'outreach_act', '{"what": "approve_all", "kind": "company"}');
insert into app.distributor (name, email, status, rate_per_1000_cents) values ('Fast Feet', 'feet@ro.example.test', 'active', 7500);
select test.eq('a distributor of ours gets no invitation', (pg_temp.due() like '%feet@%')::text || ' ' || (pg_temp.r('feet@ro.example.test')).status, 'false joined');

-- an answer is an answer for good, a switch that is off holds what already waits, and a later email of theirs is never lost
update app.setting set value = '50' where key = 'recruit_mail_daily';
select pg_temp.add('Rex, rex@ro.example.test'), pg_temp.add('Joy, joy@ro.example.test');
select pg_temp.act('adm', 'rex@ro.example.test', 'approve', '{"subject": "Hello there", "body": "A message that is long enough."}');
select pg_temp.act('adm', 'joy@ro.example.test', 'approve', '{"subject": "Hello there", "body": "A message that is long enough."}');
select pg_temp.queue('rex@ro.example.test'), pg_temp.queue('joy@ro.example.test');
update app.recruit_prospect set sent_at = (select tue from t1) - interval '8 days' where email = 'rex@ro.example.test';
select test.ok('no reminder while the first message still waits to leave', pg_temp.due() not like '%rex@%');
update app.setting set value = 'false' where key = 'recruit_mail_on';
select test.ok('switched off: what waits in the outbox stays there', not exists (select 1 from jsonb_array_elements(app.outbox_due(200) -> 'rows') r where r ->> 'to' = 'rex@ro.example.test'));
update app.setting set value = 'true' where key = 'recruit_mail_on';
select test.ok('switched on again: it goes', exists (select 1 from jsonb_array_elements(app.outbox_due(200) -> 'rows') r where r ->> 'to' = 'rex@ro.example.test'));
update app.notification_outbox set claimed_at = null where claimed_at is not null;
update app.notification_outbox set status = 'sent', sent_at = now() where to_address in ('rex@ro.example.test', 'joy@ro.example.test');
select test.ok('the first one left: the reminder is due', pg_temp.due() like '%rex@%');
select pg_temp.act('ops', 'rex@ro.example.test', 'replied'), pg_temp.act('ops', 'rex@ro.example.test', 'contacted');
select test.ok('they answered once: no reminder, whatever the row is set to after', pg_temp.due('60 days') not like '%rex@%' and not pg_temp.queue('rex@ro.example.test', 2));
select pg_temp.act('ops', 'joy@ro.example.test', 'joined');
select app.inbox_mail_in(jsonb_build_object('message_id', 'ro-9', 'from', 'joy@ro.example.test', 'to', 'hello@example.test', 'subject', 'A question', 'body', 'Can you call me about a problem with my route?', 'received_at', now()));
select test.eq('a later email of somebody we once wrote to still gets a To do', (select count(*) from app.todo t join app.lead l on l.id = t.subject_id where l.email = 'joy@ro.example.test' and t.done_at is null), 1::bigint);
