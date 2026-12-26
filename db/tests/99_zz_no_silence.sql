-- 0156: a visitor in the chat never waits in silence, an email that is out of date is dropped, a notice text keeps the night quiet.
select test.suite('99_zz_no_silence');
delete from app.chat_conversation;
delete from app.alert where code = 'chat_waiting';
insert into app.staff (id, email, name, role, owner, active) values ('00000000-0000-4000-8000-00000000155a', 'quiet.sam@example.test', 'Sam Quiet', 'sales', false, true);
create function pg_temp.alerts() returns integer language sql as $$ select count(*)::integer from app.alert where code = 'chat_waiting' and staff_id = '00000000-0000-4000-8000-00000000155a' $$;
create function pg_temp.back(p interval) returns void language sql as $$
  update app.chat_message set at = at - p where conversation_id = (select id from app.chat_conversation order by number desc limit 1);
  update app.chat_conversation set last_visitor_at = last_visitor_at - p, last_message_at = last_message_at - p, wait_from = wait_from - p where id = (select id from app.chat_conversation order by number desc limit 1) $$;
create function pg_temp.asks() returns integer language sql as $$ select count(*)::integer from app.chat_message where meta ->> 'ask' = 'contact' and conversation_id = (select id from app.chat_conversation order by number desc limit 1) $$;

select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000155e1", "page": "/", "greeting": "Hi"}') ->> 'token' as tok \gset
select app.chat_visitor_message(:'tok', 'I would like to talk to a person');
select app.chat_handoff(:'tok', 'asked for a person');
update app.chat_conversation set visitor_seen_at = now() where token = :'tok';
select test.eq('the handover alerts once', pg_temp.alerts(), 1);
select app.chat_waits();
select test.eq('nothing is asked in the first 3 minutes', pg_temp.asks(), 0);
select pg_temp.back('4 minutes');
select app.chat_waits(); select app.chat_waits();
select test.eq('after 3 minutes the visitor is asked for a contact, once', pg_temp.asks(), 1);
select test.ok('the chat still counts as unanswered', app._agent_chat_since((select id from app.chat_conversation where token = :'tok')) is not null and (select status from app.chat_conversation where token = :'tok') = 'waiting');
select app.chat_visitor_message(:'tok', 'sure, Quinn.Visitor@example.test or 416-555-0144');
select app.chat_waits();
select test.eq('what they type is kept as their contact', (select email || ' ' || phone from app.chat_conversation where token = :'tok'), 'quinn.visitor@example.test +14165550144');
select test.eq('and they are thanked once', (select app.chat_waits() * 0 + count(*)::integer from app.chat_message where meta ->> 'ask' = 'kept'), 1);
select pg_temp.back('57 minutes');
select app.chat_waits(); select app.chat_waits();
select test.eq('an hour with no answer alerts again, once', pg_temp.alerts(), 2);
update app.chat_conversation set visitor_seen_at = now() - interval '1 hour';
select app.job_chat_auto_close();
select test.eq('the chat closed itself for a follow-up', (select status || ' ' || closed_reason from app.chat_conversation where token = :'tok'), 'closed follow_up');
select pg_temp.back('3 hours');
select app.chat_waits(); select app.chat_waits();
select test.eq('closed and still unanswered: 4 hours alerts again', pg_temp.alerts(), 3);
select test.ok('the alert says where the answer goes', exists (select 1 from app.alert where code = 'chat_waiting' and body like '%4 hours%their email%'));
select pg_temp.back('21 hours');
select app.chat_waits(); select app.chat_waits();
select test.eq('and after a day, the last time', pg_temp.alerts(), 4);
select pg_temp.back('10 hours');
select app.chat_waits();
select test.eq('no more after that', pg_temp.alerts(), 4);
insert into app.chat_message (conversation_id, sender, staff_id, body) select id, 'staff', '00000000-0000-4000-8000-00000000155a', 'Hi Quinn, Sam here.' from app.chat_conversation where token = :'tok';
select test.eq('an answered chat has nothing to do', app.chat_waits(), 0);

select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000155e2", "page": "/", "greeting": "Hi"}') ->> 'token' as tok2 \gset
select app.chat_visitor_message(:'tok2', 'thanks, bye');
select app.chat_handoff(:'tok2', 'asked for a person');
select pg_temp.back('2 hours');
select test.eq('a goodbye is not a wait', (select app.chat_waits() * 0 + pg_temp.alerts()), 5);
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000155e3", "page": "/", "greeting": "Hi"}') ->> 'token' as tok3 \gset
select app.chat_visitor_message(:'tok3', 'order 1234567 for 2500 doors');
select app.chat_handoff(:'tok3', 'asked for a person');
select app.chat_waits();
select test.ok('a number that is no phone is not kept, nor the contact of another chat', (select email is null and phone is null from app.chat_conversation where token = :'tok3'));

-- a fact given meanwhile is no answer; a press on "Talk to a person" with nothing typed after it waits too
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000155e4", "page": "/", "greeting": "Hi"}') ->> 'token' as tok4 \gset
select app.chat_visitor_message(:'tok4', 'where do you deliver?');
select app.chat_ai_reply(:'tok4', '{"body": "We deliver in Oakville."}');
select app.chat_handoff(:'tok4', 'asked for a person');
update app.chat_conversation set human_requested_at = now() - interval '5 minutes', visitor_seen_at = now() where token = :'tok4';
select app.chat_waits();
select test.eq('a press on Talk to a person is a wait', pg_temp.asks(), 1);
insert into app.chat_message (conversation_id, sender, body, meta) select id, 'ai', 'The price is on /pricing.', '{"waiting": true}' from app.chat_conversation where token = :'tok4';
select test.ok('and a fact given meanwhile does not end it', app.chat_wait_since((select id from app.chat_conversation where token = :'tok4')) is not null);
insert into app.chat_message (conversation_id, sender, staff_id, body) select id, 'staff', '00000000-0000-4000-8000-00000000155a', 'Hi, Sam here.' from app.chat_conversation where token = :'tok4';
select test.ok('a person who answers ends it', app.chat_wait_since((select id from app.chat_conversation where token = :'tok4')) is null);

-- mail that is out of date
delete from app.notification_outbox;
select app.email_queue('late@example.test', c, 'S', '<p>x</p>', 'x', 'transactional') from unnest(array['distributor_route_tomorrow', 'account_sign_in_link', 'advertiser_quote_ready', 'staff_digest_morning']) c;
select test.eq('fresh mail stays', app.outbox_expire(), 0);
select test.eq('a day later the reminder, the link and the digest are dropped', app.outbox_expire(now() + interval '17 hours'), 3);
select test.eq('a quote is never too late', (select string_agg(code, ',') from app.notification_outbox where status = 'queued'), 'advertiser_quote_ready');
select test.ok('the dropped ones say why', (select bool_and(last_error like 'Not sent: it waited too long%') from app.notification_outbox where status = 'suppressed'));
delete from app.notification_outbox;

-- the text of an urgent notice
update app.setting set value = '"+14165550100"' where key = 'phone';
insert into app.advertiser (id, email, contact_name, phone) values ('00000000-0000-4000-8000-00000000155b', 'night@example.test', 'Nia Night', '416-555-0145');
insert into app.notice (id, audience, advertiser_id, code, urgent) values ('00000000-0000-4000-8000-00000000155c', 'advertiser', '00000000-0000-4000-8000-00000000155b', 'advertiser_payment_failed', true);
select app.notices_sent('[{"id": "00000000-0000-4000-8000-00000000155c", "text": "Your payment did not go through."}]');
select test.ok('it is due in the day, never at night', (select send_after = app.text_hours(send_after) and due_at = send_after from app.text_outbox where to_phone = '+14165550145'));

-- an agent promises no money
select test.ok('no promise of money by an agent: ' || s, app._agent_figure_error(null, s) like 'An agent never promises a refund%')
  from unnest(array['We will refund you today.', 'We''ll credit your account.', 'A refund will be issued.', 'You will not be charged for this.', 'I can fully refund that.']) s;
select test.ok('and other words pass: ' || s, app._agent_figure_error(null, s) is null) from unnest(array['A person on the team looks at your refund question.', 'Your card is charged when you accept the quote.',
    'You won''t be charged until you accept the quote.', 'You will never be billed without accepting a quote.', 'We will not refund printing once it has started.']) s;
