-- 0178 One inbox (REQ-150): one conversation a person over chat, email, texts and forms; a typed address opens nobody's account; each role
-- sees and answers what it may; the answer comes back to the same conversation.
select test.suite('99 inbox');
select test.mk_staff('ib_adm', 'admin'), test.mk_staff('ib_sal', 'sales'), test.mk_staff('ib_sal2', 'sales'), test.mk_staff('ib_ops', 'ops'), test.mk_staff('ib_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:ib_' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$ begin return pg_temp.d(p_who, p_call, p_name, p)::text; exception when others then return sqlerrm; end $$;
-- the names this person finds with these words, with what they say: waits, May be ...
create function pg_temp.find(p_who text, p_q text) returns text language sql as $$
  select coalesce(string_agg(concat_ws('|', r ->> 'name', case when (r ->> 'waits')::boolean then 'waits' end, r ->> 'guess'), ', ' order by o), '') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'inbox', jsonb_build_object('tab', 'all', 'q', p_q)) -> 'rows') with ordinality x(r, o) $$;
create function pg_temp.th(p_who text, p_c text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', p_c)) $$;
create function pg_temp.lines(p_who text, p_c text) returns text language sql as $$ select string_agg(l ->> 'body', ' / ' order by o) from jsonb_array_elements(pg_temp.th(p_who, p_c) -> 'lines') with ordinality x(l, o) $$;
create function pg_temp.mail(p_id text, p_from text, p_words text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbox_mail_in(jsonb_build_object('message_id', p_id, 'from', p_from, 'to', 'hello@example.test', 'subject', 'Question', 'body', p_words || ' (old words)', 'words', p_words, 'received_at', now()) || p_more) $$;
create function pg_temp.send(p_who text, p_id text, p_body text) returns text language sql as $$
  select pg_temp.say(p_who, 'staff_do', 'lead_email', jsonb_build_object('id', p_id, 'subject', 'Re: Question', 'body', p_body, 'html', '<p>x</p>', 'text', p_body)) $$;
create function pg_temp.a(p text) returns text language sql as $$ select 'customer:' || test.id('ib:' || p) $$;
insert into app.advertiser (id, email, contact_name, business_name, phone, auth_user_id) values (test.id('ib:acct'), 'owner.ib@example.test', 'Olive Owner', 'Ibis Roofing', '+14165550141', null), (test.id('ib:plain'), 'plain.ib@example.test', 'Pat Plain', 'Plain Ibis', null, null);
set session_replication_role = replica;
update app.advertiser set auth_user_id = gen_random_uuid() where id = test.id('ib:acct');
set session_replication_role = default;

-- ---- forms: an account is never opened by a typed address; a record that is only a form is its own
insert into app.lead (id, name, email, message, source, advertiser_id, owner_id, created_at) values
  (test.id('ib:l1'), 'Somebody', 'owner.ib@example.test', 'Ibis form one', 'website', test.id('ib:acct'), null, now() - interval '3 hours'), (test.id('ib:l2'), 'Pat Plain', 'plain.ib@example.test', 'Ibis form two', 'website', test.id('ib:plain'), test.id('staff:ib_sal'), now() - interval '2 hours');
select test.eq('typed the address of an account: suggested', pg_temp.find('adm', 'ibis form one'), 'Somebody|waits|Ibis Roofing');
select test.eq('a contact without an account is the form', pg_temp.find('adm', 'ibis form two'), 'Plain Ibis|waits');
select test.eq('the lead of a colleague stays with the colleague', pg_temp.find('sal2', 'ibis form two') || '/' || pg_temp.find('sal', 'ibis form two'), '/Plain Ibis|waits');
select test.eq('Finance sees no lead', pg_temp.find('fin', 'ibis form'), '');
select test.eq('Operations writes to customers, leads stay with Sales', (select string_agg(w ->> 'channel' || ':' || (w ->> 'id'), ' ') from jsonb_array_elements(pg_temp.th('ops', pg_temp.a('plain')) -> 'ways') w), 'email:inbox:' || pg_temp.a('plain'));
select pg_temp.send('sal', test.id('ib:l2')::text, 'Ibis answer by email.');
select test.eq('an email to a lead from Leads is in the conversation once, and nobody waits', pg_temp.lines('sal', 'lead:' || test.id('ib:l2')) || '|' || (pg_temp.th('sal', 'lead:' || test.id('ib:l2')) ->> 'waits'), 'Ibis form two / Ibis answer by email.|false');

-- ---- an email to the desk, unproven
select test.eq('kept', pg_temp.mail('<ib-1@x>', 'owner.ib@example.test', 'Ibis mail one'), 'filed');
select test.eq('a suggestion for everybody who may see it, not the account', pg_temp.find('ops', 'ibis mail one') || '/' || pg_temp.find('fin', 'ibis mail one'), 'owner.ib@example.test|waits|Ibis Roofing/');
select test.ok('the menu counts who waits', (pg_temp.d('adm', 'staff_read', 'nav_counts') ->> '/staff/inbox')::int >= 2);
update app.reply_event set received_at = now() - interval '2 hours' where channel = 'email';
select app.reply_watch();
select test.eq('the To do of Sales opens the conversation', (select role || ' ' || detail || ' ' || url from app.todo where source = 'reply_unanswered:email:mailx:' || md5('owner.ib@example.test') and done_at is null), 'sales They wrote: Ibis mail one /staff/inbox?c=mailx:' || md5('owner.ib@example.test'));
create temp table c as select 'mailx:' || md5('owner.ib@example.test') as m;
select test.eq('Finance writes nothing here', pg_temp.say('fin', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', (select m from c), 'to', pg_temp.a('acct'))), 'Finance staff can read here. Ask Sales or Operations to make this change.');
select pg_temp.d('ops', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', (select m from c), 'to', pg_temp.a('acct')));
select test.eq('linked by a person, with the trail', pg_temp.find('adm', 'ibis mail one') || (select count(*) from app.audit_log where action = 'inbox.link' and subject = (select m from c) and actor = test.id('staff:ib_ops')::text), 'Ibis Roofing|waits1');
select test.eq('Finance sees them only with a price on a request', pg_temp.find('fin', 'ibis mail one'), '');
insert into app.slot_booking (id, number, advertiser_id, area_id, slot_type_id, status, quote_cents, tax_cents) values (test.id('ib:b'), 'AR-90178', test.id('ib:acct'), (select id from app.area where slug = 'oakville'), 'door_hanger', 'quoted', 40000, 5200);
select test.eq('now Finance reads it, and only reads', pg_temp.find('fin', 'ibis mail one') || (pg_temp.th('fin', pg_temp.a('acct')) ->> 'ways'), 'Ibis Roofing|waits[]');
select test.eq('with the request beside it', pg_temp.th('adm', pg_temp.a('acct')) #>> '{card,records,0,label}', 'AR-90178');

-- ---- answered, and the answer to it
select test.eq('their own number may stand in it, another one not', pg_temp.send('ops', 'inbox:' || (select m from c), 'Shall we call 416-555-0199?') || pg_temp.send('ops', 'inbox:' || (select m from c), 'Shall we call you at 416-555-0141?'), 'Write with our own phone number. Take the other number out of the message.{"ok": true, "first": true}');
select test.eq('the To do is done', (select count(*) from app.todo where source = 'reply_unanswered:email:' || (select m from c) and done_at is null), 0::bigint);
select test.eq('from the page of the advertiser', pg_temp.send('ops', 'inbox:' || pg_temp.a('acct'), 'Ibis from the page.'), '{"ok": true, "first": true}');
update app.notification_outbox set message_id = '0100019a-ibis-000000' where id = (select outbox_id from app.lead_email_sent where lead_id = 'inbox:' || pg_temp.a('acct'));
select pg_temp.mail('<ib-2@x>', 'owner.ib@example.test', 'Ibis answers the page', '{"in_reply_to": "<0100019a-ibis-000000@us-east-2.amazonses.com>"}');
select test.ok('comes back to the same conversation, in order', pg_temp.lines('adm', pg_temp.a('acct')) like '%Ibis mail one%Ibis from the page.%Ibis answers the page');
select test.eq('in the history, newest first, with the work on the request', (select string_agg(distinct r ->> 'kind', ' ' order by r ->> 'kind') from jsonb_array_elements(pg_temp.d('fin', 'staff_read', 'inbox', jsonb_build_object('what', 'history', 'person', pg_temp.a('acct'))) -> 'rows') r), 'message work');
select test.eq('only the messages', pg_temp.d('adm', 'staff_read', 'inbox', jsonb_build_object('what', 'history', 'person', pg_temp.a('acct'), 'only', 'message')) #>> '{rows,0,detail}', 'Ibis answers the page');
select pg_temp.mail('<ib-3@x>', 'pitch.ib@example.test', 'We sell ibis links', '{"why": "pitch"}');
select test.eq('a pitch of a stranger waits for nobody', pg_temp.find('adm', 'ibis links'), 'pitch.ib@example.test');

-- ---- a chat and the lead made in it, a text, a missed call
insert into app.chat_conversation (id, name, email, status, created_at, last_message_at) values (test.id('ib:chat'), 'Cher Chat', 'chat.ib@example.test', 'waiting', now() - interval '20 minutes', now() - interval '5 minutes');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('ib:chat'), 'visitor', 'Ibis in the chat?', now() - interval '6 minutes');
insert into app.lead (id, name, email, message, source, created_at) values (test.id('ib:l3'), 'Cher Chat', 'chat.ib@example.test', 'Chat lead of ibis', 'chat', now() - interval '4 minutes');
select test.eq('one conversation', pg_temp.find('sal', 'ibis in the') || '/' || pg_temp.lines('sal', 'chat:' || test.id('ib:chat')), '/Ibis in the chat? / Chat lead of ibis');
select pg_temp.d('sal', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ib:chat'), 'channel', 'chat', 'id', test.id('ib:chat'), 'body', 'Yes, ibis.'));
select test.eq('answered in the chat: the lead was reached', (select status || (owner_id = test.id('staff:ib_sal')) from app.lead where id = test.id('ib:l3')) || (pg_temp.th('sal', 'chat:' || test.id('ib:chat')) ->> 'waits'), 'contactedtruefalse');
select app.phone_event(jsonb_build_object('type', 'message', 'id', 'ib-t1', 'phone', '+14165550141', 'direction', 'in', 'at', now(), 'body', 'Ibis by text'));
select test.eq('the number of one advertiser is theirs', pg_temp.find('ops', 'ibis by text'), 'Ibis Roofing|waits');
update app.setting set value = '""' where key = 'phone';
select test.eq('a text goes by the text path, which says what it needs', pg_temp.say('ops', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', pg_temp.a('acct'), 'channel', 'text', 'id', (select 'text:' || id from app.phone_thread where phone = '+14165550141'), 'body', 'Hello')), 'The shared phone line is not set up yet, so texts cannot be sent.');

-- ---- agents keep to their tools; a merge takes everything along; a closed account leaves no email
select test.throws('an agent does not read it', format($$select app.inbox_read(%L, '{}')$$, (select s.id from app.staff s join app.agent_role r on r.staff_id = s.id limit 1)), 'The inbox is for people.') where exists (select 1 from app.agent_role where staff_id is not null);
select pg_temp.d('adm', 'admin_do', 'advertiser_merge', jsonb_build_object('from', test.id('ib:acct'), 'into', test.id('ib:plain')));
select test.ok('merged: one conversation', pg_temp.lines('adm', pg_temp.a('plain')) like '%Ibis mail one%' and pg_temp.lines('adm', pg_temp.a('plain')) like '%Ibis form two%');
select app.inbox_forget('owner.ib@example.test', pg_temp.a('plain'));
select test.eq('forgotten', (select count(*) from app.inbound_mail where from_address = 'owner.ib@example.test') + (select count(*) from app.lead_email_sent where lead_id like 'inbox:%' and body like '%bis%'), 0::bigint);
select test.ok('a deleted account does the same', (select prosrc like '%app.inbox_forget(ad.email%' from pg_proc where oid = 'app.account_delete(uuid, jsonb)'::regprocedure));
