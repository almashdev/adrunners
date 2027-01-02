-- 0179 One inbox (REQ-150): one conversation a person over chat, email, texts and forms; a typed address opens nobody's account; each role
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
insert into app.advertiser (id, email, contact_name, business_name, phone, auth_user_id) values (test.id('ib:acct'), 'owner.ib@example.test', 'Olive Owner', 'Ibis Roofing', '+14165550140', null), (test.id('ib:plain'), 'plain.ib@example.test', 'Pat Plain', 'Plain Ibis', null, null);
set session_replication_role = replica;
update app.advertiser set auth_user_id = gen_random_uuid() where id = test.id('ib:acct');
set session_replication_role = default;
select app.account_update((select auth_user_id from app.advertiser where id = test.id('ib:acct')), '{"name": "Olive Owner", "business_name": "Ibis Roofing", "phone": "+14165550141"}');

-- ---- forms: an account is never opened by a typed address; a record that is only a form is its own
insert into app.lead (id, name, email, message, source, advertiser_id, owner_id, created_at) values
  (test.id('ib:l1'), 'Somebody', 'owner.ib@example.test', 'Ibis form one', 'website', test.id('ib:acct'), null, now() - interval '3 hours'), (test.id('ib:l2'), 'Pat Plain', 'plain.ib@example.test', 'Ibis form two', 'website', test.id('ib:plain'), test.id('staff:ib_sal'), now() - interval '2 hours');
update app.advertiser a set created_at = l.created_at from app.lead l where l.id = test.id('ib:l2') and a.id = l.advertiser_id;   -- this form made the advertiser
select test.eq('typed the address of an account: suggested', pg_temp.find('adm', 'ibis form one'), 'Somebody|waits|Ibis Roofing');
select test.eq('a contact without an account is the form', pg_temp.find('adm', 'ibis form two'), 'Plain Ibis|waits');
select test.eq('the lead of a colleague stays with the colleague', pg_temp.find('sal2', 'ibis form two') || '/' || pg_temp.find('sal', 'ibis form two'), '/Plain Ibis|waits');
select test.eq('Finance sees no lead', pg_temp.find('fin', 'ibis form'), '');
select test.eq('Operations writes to customers, leads stay with Sales', (select string_agg(w ->> 'channel' || ':' || (w ->> 'id'), ' ') from jsonb_array_elements(pg_temp.th('ops', pg_temp.a('plain')) -> 'ways') w), 'email:inbox:' || pg_temp.a('plain'));
select pg_temp.send('sal', test.id('ib:l2')::text, 'Ibis answer by email.');
select test.eq('an email to a lead from Leads is in the conversation once, and nobody waits', pg_temp.lines('sal', 'lead:' || test.id('ib:l2')) || '|' || (pg_temp.th('sal', 'lead:' || test.id('ib:l2')) ->> 'waits'), 'Ibis form two / Ibis answer by email.|false');

-- ---- an email to the desk, unproven
select test.eq('kept', pg_temp.mail('<ib-1@x>', 'owner.ib@example.test', 'Ibis mail one'), 'filed');
select test.eq('a suggestion for everybody who may see it, not the account', pg_temp.find('ops', 'ibis mail one') || '/' || pg_temp.find('fin', 'ibis mail one'), 'owner.ib|waits|Ibis Roofing/');
select app.inbox_wait_fill();
select test.ok('the menu counts who waits', (pg_temp.d('adm', 'staff_read', 'nav_counts') ->> '/staff/inbox')::int >= 2);
select test.eq('the To do is that of a new lead of Sales', (select role || ' ' || kind from app.todo where kind = 'lead_reply' and done_at is null and subject_id = (select lead_id from app.inbound_mail where message_id = '<ib-1@x>')), 'sales lead_reply');
create temp table c as select 'lead:' || lead_id as m from app.inbound_mail where message_id = '<ib-1@x>';
select test.eq('Finance writes nothing here', pg_temp.say('fin', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', (select m from c), 'to', pg_temp.a('acct'))), 'Finance staff can read here. Ask Sales or Operations to make this change.');
select pg_temp.d('ops', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', (select m from c), 'to', pg_temp.a('acct')));
select test.eq('linked by a person, with the trail', pg_temp.find('adm', 'ibis mail one') || (select count(*) from app.audit_log where action = 'inbox.link' and actor = test.id('staff:ib_ops')::text), 'Ibis Roofing|waits1');
select test.eq('Finance sees them only with a price on a request', pg_temp.find('fin', 'ibis mail one'), '');
insert into app.slot_booking (id, number, advertiser_id, area_id, slot_type_id, status, quote_cents, tax_cents) values (test.id('ib:b'), 'AR-90178', test.id('ib:acct'), (select id from app.area where slug = 'oakville'), 'door_hanger', 'quoted', 40000, 5200);
select test.eq('now Finance reads it, and only reads', pg_temp.find('fin', 'ibis mail one') || (pg_temp.th('fin', pg_temp.a('acct')) ->> 'ways'), 'Ibis Roofing|waits[]');
select test.eq('with the request beside it', pg_temp.th('adm', pg_temp.a('acct')) #>> '{card,records,0,label}', 'AR-90178');

-- ---- answered, and the answer to it
select test.eq('their own number may stand in it, another one not', pg_temp.send('ops', 'inbox:' || pg_temp.a('acct'), 'Shall we call 416-555-0199?') || pg_temp.send('ops', 'inbox:' || pg_temp.a('acct'), 'Shall we call you at 416-555-0141?'), 'Write with our own phone number. Take the other number out of the message.{"ok": true, "first": true}');
select test.eq('the To do is done', (select count(*) from app.todo where kind = 'lead_reply' and done_at is null and subject_id = (select lead_id from app.inbound_mail where message_id = '<ib-1@x>')), 0::bigint);
select test.eq('from the page of the advertiser', pg_temp.send('ops', 'inbox:' || pg_temp.a('acct'), 'Ibis from the page.'), '{"ok": true, "first": false}');
update app.notification_outbox set message_id = '0100019a-ibis-000000' where id = (select outbox_id from app.lead_email_sent where lead_id = 'inbox:' || pg_temp.a('acct') and body = 'Ibis from the page.');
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

-- ---- what a visitor types opens nobody's account and changes no number of one; who was answered does not wait
create function pg_temp.text(p_id text, p_phone text, p_body text, p_dir text default 'in') returns jsonb language sql as $$ select app.phone_event(jsonb_build_object('type', 'message', 'id', p_id, 'phone', p_phone, 'direction', p_dir, 'at', clock_timestamp(), 'body', p_body)) $$;
insert into app.advertiser (id, email, contact_name, business_name, phone) values (test.id('ib:sly'), 'sly.ib@example.test', 'Ira Sly', 'Sly Ibis', null);
set session_replication_role = replica;
update app.advertiser set auth_user_id = gen_random_uuid(), created_at = now() - interval '9 days' where id = test.id('ib:sly');
set session_replication_role = default;
create temp table cap as select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Sly Visitor', 'email', 'sly.ib@example.test', 'phone', '+14165550142', 'area', 'oakville', 'message', 'Ibis slot by a stranger')) as r;
select test.eq('a slot request with a typed address is suggested too', pg_temp.find('adm', 'ibis slot by a stranger'), 'Sly Visitor|waits|Sly Ibis');
select test.eq('and leaves the number the customer set', (select phone from app.advertiser where id = test.id('ib:acct')), '+14165550141');
update app.slot_booking set quote_sent_at = now() where id = (select (r ->> 'booking_id')::uuid from cap);
select test.eq('a quote is an answer', pg_temp.find('adm', 'ibis slot by a stranger'), 'Sly Visitor|Sly Ibis');
select app.capture('{"kind": "contact", "name": "Tess Typed", "email": "typed.ib@example.test", "phone": "+14165550143", "message": "Ibis typed"}'), pg_temp.text('ib-t2', '+14165550143', 'Ibis from a typed number');
select test.eq('a typed number only suggests', pg_temp.find('adm', 'ibis from a typed number'), '+14165550143|waits|Tess Typed');
insert into app.text_outbox (thread_id, to_phone, body, sent_by) select id, phone, 'Ibis reply', test.id('staff:ib_ops') from app.phone_thread where phone = '+14165550143';
select test.eq('answered from the moment the text is queued', pg_temp.find('adm', 'ibis from a typed number'), '+14165550143|Tess Typed');
select pg_temp.text('ib-t3', '+14165550144', 'Ibis and the phone app'), pg_temp.text('ib-t4', '+14165550144', 'Ibis from our phone app', 'out');
select test.eq('and by somebody who typed in the phone app', pg_temp.find('adm', 'ibis from our phone app'), '+14165550144');
select pg_temp.text('ib-t5', '+14165550184', 'STOP');
select test.eq('STOP waits for nobody', pg_temp.find('adm', '4165550184'), '+14165550184');
select pg_temp.text('ib-t6', '+14165550146', 'Ibis waits'), pg_temp.text('ib-t7', '+14165550146', 'Ibis, a text by itself', 'out');
insert into app.text_outbox (thread_id, to_phone, body, status, provider_id) select id, phone, 'Ibis, a text by itself', 'sent', 'ib-t7' from app.phone_thread where phone = '+14165550146';
select test.eq('a text the site sent by itself is no answer', pg_temp.find('adm', 'ibis, a text by itself'), '+14165550146|waits');

-- ---- the number in the menu is that of the list for every role, and only the menu asks for it
select app.inbox_wait_fill();
select test.eq('the same number as the list', (select string_agg(coalesce(pg_temp.d(w, 'staff_read', 'nav_counts') ->> '/staff/inbox', '0'), ' ' order by w) from unnest(array['adm', 'sal', 'sal2', 'ops', 'fin']) w), (select string_agg(pg_temp.d(w, 'staff_read', 'inbox') #>> '{counts,waiting}', ' ' order by w) from unnest(array['adm', 'sal', 'sal2', 'ops', 'fin']) w));
select test.ok('the glance does not work it out', (select prosrc not like '%inbox%' from pg_proc where oid = 'app.staff_nav_counts(uuid, text)'::regprocedure));

-- one thread is read without the others, and is the same as in the whole inbox
select test.eq('one thread reads as in the whole', (select count(*) from (select distinct conv, key from app._inbox_all()) c where (select array_agg(t order by t.conv, t.last_at, t.words) from app._inbox_thread(c.conv) t) is distinct from (select array_agg(a order by a.conv, a.last_at, a.words) from app._inbox_all() a where a.key = c.key)), 0::bigint);
-- the number a form put there is not sure because the customer saved their name
insert into app.advertiser (id, email, contact_name, phone) values (test.id('ib:pre'), 'pre.ib@example.test', 'Pia Prefilled', '+14165550147');
set session_replication_role = replica;
update app.advertiser set auth_user_id = test.id('ib:pre') where id = test.id('ib:pre');
set session_replication_role = default;
create function pg_temp.sure(p_phone text) returns boolean language sql as $$ select app.account_update(test.id('ib:pre'), jsonb_build_object('name', 'Pia P', 'phone', p_phone)); select phone_sure from app.advertiser where id = test.id('ib:pre') $$;
select test.eq('only a number they changed is sure, and it stays sure', concat_ws(' ', pg_temp.sure('+14165550147'), pg_temp.sure('+14165550148'), pg_temp.sure('+14165550148'), pg_temp.sure('')), 'f t t f');
select test.eq('Finance and a customer that is none', app._inbox_sees(test.id('staff:ib_fin'), 'customer:none', null) or app._inbox_sees(test.id('staff:ib_fin'), 'p1', null), false);
-- a new email from the address of a colleague's lead
insert into app.lead (id, name, email, message, source, owner_id) values (test.id('ib:l5'), 'Lou Lead', 'lou.ib@example.test', 'Ibis five', 'website', test.id('staff:ib_sal'));
select pg_temp.mail('<ib-5@x>', 'lou.ib@example.test', 'Ibis new email of Lou');
select test.eq('is not for the other sellers', pg_temp.find('sal', 'ibis new email of lou') || '/' || pg_temp.find('sal2', 'ibis new email of lou'), 'lou.ib|waits/');

-- ---- the first day, and a lead whose words are not for everybody
insert into app.lead (id, name, email, message, source, owner_id, created_at) values (test.id('ib:old'), 'Old Ibis', 'old.ib@example.test', 'Ibis long ago', 'website', test.id('staff:ib_sal'), now() - interval '30 days');
select app.inbox_start();
select test.eq('what is older than a week does not wait on the first day', pg_temp.find('adm', 'ibis long ago'), 'Old Ibis');
select pg_temp.send('sal', test.id('ib:old')::text, 'Ibis, still looking?');
update app.notification_outbox set message_id = '0100019a-ibis-000001' where id = (select outbox_id from app.lead_email_sent where lead_id = test.id('ib:old')::text);
select pg_temp.mail('<ib-4@x>', 'old.ib@example.test', 'Ibis secret of this lead', '{"in_reply_to": "<0100019a-ibis-000001@us-east-2.amazonses.com>"}');
update app.reply_event set received_at = now() - interval '2 hours' where channel = 'email' and replied_at is null;
select app.reply_watch();
select test.eq('the answer of a lead is with the lead, and a colleague does not find it', pg_temp.find('sal', 'ibis secret') || '/' || pg_temp.find('sal2', 'ibis secret'), 'old.ib|waits/');

-- ---- 0194: an answer stays in the conversation we wrote in, however often they write back, and with the seller of it
create function pg_temp.wrote(p_who text, p_lead uuid, p_body text, p_mid text) returns text language plpgsql as $$ declare v text; begin
  v := pg_temp.send(p_who, p_lead::text, p_body);
  update app.notification_outbox set message_id = p_mid where id = (select outbox_id from app.lead_email_sent where lead_id = p_lead::text order by id desc limit 1);
  return v::jsonb ->> 'ok'; exception when others then return v; end $$;
create function pg_temp.back(p_id text, p_from text, p_words text, p_mid text) returns uuid language plpgsql as $$ begin
  perform pg_temp.mail(p_id, p_from, p_words, jsonb_build_object('in_reply_to', '<' || p_mid || '@us-east-2.amazonses.com>')); return (select lead_id from app.inbound_mail where message_id = p_id); end $$;
create function pg_temp.key(p_lead uuid) returns text language sql as $$ select min(key) from app._inbox_all() where conv = 'lead:' || p_lead $$;
insert into app.lead (id, name, email, message, source, owner_id, created_at) values (test.id('ib:r1'), 'Rae Reply', 'rae.ib@example.test', 'Ibis form of Rae', 'website', test.id('staff:ib_sal'), now() - interval '2 hours');
create temp table r as select null::uuid as a, null::uuid as b, null::uuid as c;
select test.eq('we write to the lead of a seller', pg_temp.wrote('sal', test.id('ib:r1'), 'Ibis first', '0100019a-ibis-000011'), 'true');
update r set a = pg_temp.back('<ib-r1@x>', 'rae.ib@example.test', 'Ibis rae one', '0100019a-ibis-000011');
select test.eq('we answer the lead the email became', (select pg_temp.wrote('adm', a, 'Ibis second', '0100019a-ibis-000012') from r), 'true');
update r set b = pg_temp.back('<ib-r2@x>', 'rae.ib@example.test', 'Ibis rae two', '0100019a-ibis-000012');
select test.eq('and the next', (select pg_temp.wrote('adm', b, 'Ibis third', '0100019a-ibis-000013') from r), 'true');
update r set c = pg_temp.back('<ib-r3@x>', 'rae.ib@example.test', 'Ibis rae three', '0100019a-ibis-000013');
select test.eq('all of it is one conversation', (select count(distinct k) || ' ' || min(k) from r, unnest(array[pg_temp.key(a), pg_temp.key(b), pg_temp.key(c)]) k), '1 lead:' || test.id('ib:r1'));
select test.ok('the lead of the seller reads to the end', pg_temp.lines('sal', 'lead:' || test.id('ib:r1')) like '%Ibis rae one%Ibis rae two%Ibis rae three');
select test.eq('no other seller finds it', pg_temp.find('sal2', 'ibis rae'), '');
select test.eq('an answer from another address stays apart', (select pg_temp.key(x) = 'lead:' || x from pg_temp.back('<ib-r4@x>', 'box2.ib@example.test', 'Ibis from a second box', '0100019a-ibis-000011') x), true);
set session_replication_role = replica;
update app.lead set status = 'new', owner_id = test.id('staff:ib_sal2') where id = (select a from r);
set session_replication_role = default;
select pg_temp.wrote('sal', test.id('ib:r1'), 'Ibis for all', '0100019a-ibis-000014');
select test.eq('the seller answers for every lead in it, also one a colleague was given', (select string_agg(distinct l.status, ' ') from app.lead l, r where l.id in (a, b, c)), 'contacted');
select test.eq('one thread still reads as in the whole', (select count(*) from (select distinct conv, key from app._inbox_all()) c where (select array_agg(t order by t.conv, t.last_at, t.words) from app._inbox_thread(c.conv) t) is distinct from (select array_agg(a order by a.conv, a.last_at, a.words) from app._inbox_all() a where a.key = c.key)), 0::bigint);
-- a typed number joins nobody: Ann left her number, a stranger types it with another address
insert into app.lead (id, name, email, phone, message, source, owner_id, created_at) values (test.id('ib:ann'), 'Ann Ibis', 'ann.ib@example.test', '+14165550151', 'Ibis of Ann', 'website', test.id('staff:ib_sal'), now() - interval '1 hour');
insert into app.lead (id, name, email, phone, message, source, owner_id) values (test.id('ib:str'), 'Stran Ger', 'stranger.ib@example.test', '+14165550151', 'Ibis of a stranger', 'website', test.id('staff:ib_sal'));
select test.eq('Leads asks if it is a repeat', (select repeat_of from app.lead where id = test.id('ib:str')), test.id('ib:ann'));
select test.eq('two conversations, and the answer to Ann goes to Ann', pg_temp.lines('sal', 'lead:' || test.id('ib:ann')) || '|' || (pg_temp.th('sal', 'lead:' || test.id('ib:ann')) #>> '{ways,0,to}') || '|' || pg_temp.lines('sal', 'lead:' || test.id('ib:str')), 'Ibis of Ann|ann.ib@example.test|Ibis of a stranger');
select pg_temp.d('sal', 'staff_do', 'lead_merge', jsonb_build_object('id', test.id('ib:str')));
select test.ok('merged by a person, they are one', pg_temp.lines('sal', 'lead:' || test.id('ib:str')) like 'Ibis of Ann%Ibis of a stranger%' and pg_temp.th('sal', 'lead:' || test.id('ib:str')) ->> 'c' = 'lead:' || test.id('ib:ann'));
-- letting go of a conversation lets go of its chat; taking one somebody answers moves it
create function pg_temp.chat() returns text language sql as $$ select c.status || ' ' || coalesce((select split_part(s.email, '@', 1) from app.staff s where s.id = c.assigned_to), 'nobody') from app.chat_conversation c where c.id = test.id('ib:chat') $$;
create temp table chats as select 1 as n, pg_temp.chat() as was;
select pg_temp.d('adm', 'staff_do', 'inbox', jsonb_build_object('do', 'take', 'c', 'chat:' || test.id('ib:chat')));
select test.eq('a chat of a colleague moves to who takes it', (select assigned_to from app.chat_conversation where id = test.id('ib:chat')), test.id('staff:ib_adm'));
select pg_temp.d('adm', 'staff_do', 'inbox', jsonb_build_object('do', 'release', 'c', 'chat:' || test.id('ib:chat')));
select test.eq('and is nobody''s when they let go', (select assigned_to is null from app.chat_conversation where id = test.id('ib:chat')), true);
-- mail we set aside can hold a sign-in code
select pg_temp.mail('<ib-aside@x>', 'code.ib@example.test', 'Ibis code 4411', '{"why": "code"}');
select test.eq('an email with a code is read by Admins only', (select string_agg(case when pg_temp.find(w, 'ibis code 4411') = '' then '-' else w end, ' ' order by o) from unnest(array['adm', 'ops', 'sal', 'fin']) with ordinality x(w, o)), 'adm - - -');
select pg_temp.mail('<ib-bank@x>', 'bank.ib@example.test', 'Ibis transfer received', '{"why": "bank"}');
select test.eq('mail of a bank too', (select string_agg(case when pg_temp.find(w, 'ibis transfer received') = '' then '-' else w end, ' ' order by o) from unnest(array['adm', 'ops', 'sal', 'fin']) with ordinality x(w, o)), 'adm - - -');
select test.eq('nor opened by its address', pg_temp.say('sal', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', (select conv from app.inbound_mail where message_id = '<ib-aside@x>'))), 'That conversation was not found.');

-- ---- an account that is deleted takes along what was linked from another address and the emails to its leads
insert into app.advertiser (id, email, contact_name) values (test.id('ib:gone'), 'gone.ib@example.test', 'Gus Gone');
set session_replication_role = replica;
update app.advertiser set auth_user_id = test.id('ib:gone') where id = test.id('ib:gone');
set session_replication_role = default;
insert into app.lead (id, name, email, message, source, advertiser_id) values (test.id('ib:l9'), 'Gus Gone', 'gone.ib@example.test', 'Ibis nine', 'website', test.id('ib:gone'));
select pg_temp.send('adm', test.id('ib:l9')::text, 'Ibis mail to nine.'), pg_temp.mail('<ib-9@x>', 'gone2.ib@example.test', 'Ibis from my other address');
select pg_temp.d('adm', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', (select 'lead:' || lead_id from app.inbound_mail where message_id = '<ib-9@x>'), 'to', pg_temp.a('gone')));
select app.account_delete(test.id('ib:gone'), '{"confirm": "DELETE"}');
select test.eq('no words are left', (select count(*) from app.lead where message like 'Ibis from my other%' or email like 'gone%.ib@example.test') + (select count(*) from app.inbound_mail where from_address like 'gone%.ib@example.test') + (select count(*) from app.lead_email_sent where lead_id = test.id('ib:l9')::text) + (select count(*) from app.note where subject_id = test.id('ib:l9') and body like 'Emailed: %'), 0::bigint);
select test.eq('and its leads wait for nobody', (select count(*) from app._inbox_all() where conv = 'lead:' || test.id('ib:l9')), 0::bigint);

-- ---- agents keep to their tools; a merge takes everything along; a closed account leaves no email
select test.throws('an agent does not read it', format($$select app.inbox_read(%L, '{}')$$, (select s.id from app.staff s join app.agent_role r on r.staff_id = s.id limit 1)), 'The inbox is for people.') where exists (select 1 from app.agent_role where staff_id is not null);
select pg_temp.d('adm', 'admin_do', 'advertiser_merge', jsonb_build_object('from', test.id('ib:acct'), 'into', test.id('ib:plain')));
select test.ok('merged: one conversation', pg_temp.lines('adm', pg_temp.a('plain')) like '%Ibis mail one%' and pg_temp.lines('adm', pg_temp.a('plain')) like '%Ibis form two%');
select app.inbox_forget('owner.ib@example.test', pg_temp.a('plain'));
select test.eq('forgotten', (select count(*) from app.inbound_mail where from_address = 'owner.ib@example.test') + (select count(*) from app.lead_email_sent where lead_id like 'inbox:%' and body like '%bis%'), 0::bigint);
select test.ok('a deleted account does the same', (select prosrc like '%app.inbox_forget(ad.email%' from pg_proc where oid = 'app.account_delete(uuid, jsonb)'::regprocedure));

-- ---- take, give back and No answer needed do on the lead what Leads does; in a chat and a phone thread nothing waits
insert into app.lead (id, name, email, message, source, created_at) values (test.id('ib:d1'), 'Dora Done', 'dora.ib@people.example', 'Ibis done form', 'website', now() - interval '3 hours');
select app.todo_open('lead_reply', test.id('ib:d1'), 'Reply to a new enquiry', 'sales', '/staff/leads?lead=' || test.id('ib:d1'), null, 1);
create function pg_temp.act(p_who text, p_do text, p_c text, p_more jsonb default '{}') returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'inbox', jsonb_build_object('do', p_do, 'c', p_c) || p_more) $$;
create function pg_temp.desk(p_id text) returns text language sql as $$ select case when app.unanswered_list()::text like '%' || p_id || '%' then 'unanswered' end $$;
create function pg_temp.dora() returns text language sql as $$ select concat_ws(' ', l.status, case when l.owner_id is not null then 'owned' end, pg_temp.desk(l.id::text), case when exists (select 1 from app.todo t where t.kind = 'lead_reply' and t.subject_id = l.id and t.done_at is null) then 'to do' end,
  case when exists (select 1 from app._agent_inbox() i where i.ref like '%' || l.id || '%') then 'agent' end, case when l.last_contact_at is not null then 'reached' end, case when (pg_temp.th('adm', 'lead:' || l.id) ->> 'waits')::boolean then 'waits' end) from app.lead l where l.id = test.id('ib:d1') $$;
select test.eq('a new lead waits everywhere', pg_temp.dora(), 'new unanswered to do agent waits');
select pg_temp.act('sal', 'take', 'lead:' || test.id('ib:d1'));
select test.eq('Take it gives the lead an owner', pg_temp.dora(), 'new owned unanswered to do waits');
select test.eq('a colleague does not get it', pg_temp.act('sal2', 'take', 'lead:' || test.id('ib:d1')), 'That conversation was not found.');
select pg_temp.act('sal', 'done', 'lead:' || test.id('ib:d1'));
select test.eq('No answer needed: no Unanswered, no To do, no agent, and no contact is counted', pg_temp.dora(), 'contacted owned');
select test.ok('Leads shows no way back to new', not exists (select 1 from jsonb_array_elements(pg_temp.d('adm', 'staff_read', 'leads') -> 'leads') l where l ->> 'id' = test.id('ib:d1')::text and l -> 'next' ? 'new'));
select pg_temp.act('sal', 'undone', 'lead:' || test.id('ib:d1'));
select test.eq('and back, with its To do', pg_temp.dora(), 'new owned unanswered to do waits');
select pg_temp.act('sal', 'done', 'lead:' || test.id('ib:d1'), jsonb_build_object('at', now() - interval '4 hours'));
select test.eq('not when it came after what they read', pg_temp.dora(), 'new owned unanswered to do waits');
select pg_temp.act('sal', 'release', 'lead:' || test.id('ib:d1'));
select test.eq('Give back puts it in the pool', pg_temp.dora(), 'new unanswered to do agent waits');
select test.eq('Operations and Finance cannot take or end it', (select string_agg(pg_temp.act(w, x, 'lead:' || test.id('ib:d1')), ' ' order by w, x) from unnest(array['ops', 'fin']) w, unnest(array['take', 'done']) x) ~* 'ok": true', false);
select test.eq('and it is as before', pg_temp.dora(), 'new unanswered to do agent waits');
select test.eq('the screen knows who may', (select string_agg((pg_temp.th(w, 'lead:' || test.id('ib:d1')) ->> 'can_take') || ' ' || (pg_temp.th(w, 'lead:' || test.id('ib:d1')) ->> 'can_done'), ', ') from unnest(array['sal', 'ops']) w), 'true true, false false');
insert into app.chat_conversation (id, name, token, status, human_requested_at, last_visitor_at, last_message_at) values (test.id('ib:cd'), 'Cedar Chat', repeat('c', 64), 'waiting', now() - interval '1 hour', now() - interval '1 hour', now() - interval '1 hour');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('ib:cd'), 'visitor', 'Ibis cedar?', now() - interval '1 hour');
create function pg_temp.cedar() returns text language sql as $$ select concat_ws(' ', c.status, pg_temp.desk(c.id::text), case when (pg_temp.th('adm', 'chat:' || c.id) ->> 'waits')::boolean then 'waits' end) from app.chat_conversation c where c.id = test.id('ib:cd') $$;
select test.eq('a chat that waits', pg_temp.cedar(), 'waiting unanswered waits');
select pg_temp.act('sal', 'done', 'chat:' || test.id('ib:cd'));
select test.eq('needs no answer: it waits nowhere', pg_temp.cedar(), 'closed');
select pg_sleep(0.01), app.chat_visitor_message(repeat('c', 64), 'And what about Sunday?');
select test.eq('a later question waits again', pg_temp.cedar(), 'waiting unanswered waits');
select pg_temp.text('ib-t-done', '+14165550147', 'Ibis text that needs nothing');
create function pg_temp.line() returns text language sql as $$ select 'text:' || id from app.phone_thread where phone = '+14165550147' $$;
select test.eq('a text waits on Unanswered', pg_temp.desk(substr(pg_temp.line(), 6)), 'unanswered');
select pg_temp.act('sal', 'done', pg_temp.line());
select test.ok('and leaves it when it needs no answer', pg_temp.desk(substr(pg_temp.line(), 6)) is null);

-- ---- a large inbox is kept in app.inbox_row: for everybody and every tab it says the same as one built from everything. All of it is rolled back
select coalesce(max(id), 0) as mark from test.results \gset
begin;
create function pg_temp.large_list(p_who text, p jsonb) returns jsonb language plpgsql as $$ begin return pg_temp.d(p_who, 'staff_read', 'inbox', p); exception when insufficient_privilege or raise_exception then return to_jsonb(sqlerrm); end $$;
create function pg_temp.large_same() returns text language plpgsql as $$
declare r record; a jsonb; b jsonb; n int := 0; v_was timestamptz := (select ticked_at from app.inbox_sync);
begin
  if not app._inbox_ready() then return 'not the large way'; end if;
  for r in select w, jsonb_build_object('what', 'list', 'tab', t, 'from', f, 'q', q) as p from unnest(array['adm', 'sal', 'sal2', 'ops', 'fin']) w, unnest(array['waiting', 'mine', 'link', 'all', 'aside']) t, unnest(array[0, 50]) f, unnest(array[null, 'large', 'e']) q where q is null or t = 'all' loop
    delete from app.inbox_links where true;
    a := pg_temp.large_list(r.w, r.p);
    update app.inbox_sync set ticked_at = null where one; b := pg_temp.large_list(r.w, r.p); update app.inbox_sync set ticked_at = v_was where one;
    -- a lead that came by email has the time of that email, so either of the two may give the words
    if jsonb_typeof(a) = 'object' then
      select jsonb_set(a, '{rows}', coalesce(jsonb_agg(x - 'words' order by o), '[]')) into a from jsonb_array_elements(a -> 'rows') with ordinality i(x, o);
      select jsonb_set(b, '{rows}', coalesce(jsonb_agg(x - 'words' order by o), '[]')) into b from jsonb_array_elements(b -> 'rows') with ordinality i(x, o);
    end if;
    if a is distinct from b then return r.w || ' ' || r.p || ' ' || coalesce((select x::text || ' / ' || y::text from jsonb_array_elements(a -> 'rows') with ordinality i(x, o) full join jsonb_array_elements(b -> 'rows') with ordinality j(y, o) using (o) where x is distinct from y order by o limit 1), (a - 'rows')::text || ' / ' || (b - 'rows')::text); end if;
    if jsonb_typeof(a) = 'object' and jsonb_array_length(a -> 'rows') > 0 then n := n + 1; end if;
  end loop;
  return case when n > 5 then 'same' else 'only ' || n || ' looks with rows' end;
end $$;
create function pg_temp.large_mail(n int, p_from int, p_at interval) returns void language sql as $$
  select app.inbox_mail_in(jsonb_build_object('message_id', '<large-' || n || '>', 'from', 'large' || p_from || '@people.example', 'to', 'hello@example.test', 'subject', 'Large', 'body', 'Large words ' || n, 'words', 'Large words ' || n, 'received_at', now() - p_at, 'why', case when n % 7 = 0 then 'pitch' end)) $$;
-- no two at the same moment: then the newest one is not open to choice
create function pg_temp.large_spread() returns void language sql as $$
  update app.lead l set created_at = now() - x.o * interval '3 seconds' from (select i.id, row_number() over (order by i.id) as o from app.lead i where i.created_at = now()) x where x.id = l.id;
  update app.inbound_mail m set received_at = now() - x.o * interval '3 seconds' - interval '1 second' from (select i.id, row_number() over (order by i.id) as o from app.inbound_mail i where i.created_at = now()) x where x.id = m.id $$;
create function pg_temp.large_do(p_do text, p_c text) returns void language plpgsql as $$ begin perform pg_temp.d('adm', 'staff_do', 'inbox', jsonb_build_object('do', p_do, 'c', p_c)); exception when raise_exception then null; end $$;
create function pg_temp.large_top(p_tab text, n int) returns text language sql as $$ select pg_temp.large_list('adm', jsonb_build_object('what', 'list', 'tab', p_tab)) -> 'rows' -> n ->> 'c' $$;
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 0 $$;
update app.lead l set created_at = l.created_at - x.o * interval '1 millisecond' from (select i.id, row_number() over (order by i.id) as o from app.lead i) x where x.id = l.id;
select pg_temp.large_mail(n, n % 23, n * interval '40 minutes') from generate_series(1, 90) n;
select pg_temp.large_spread();
select app.inbox_minute();
select test.eq('a large inbox: as it is', pg_temp.large_same(), 'same');
select pg_temp.large_mail(91, 3, interval '1 second'), pg_temp.large_mail(92, 99, interval '2 seconds'), pg_temp.large_mail(98, 98, interval '3 seconds');
select pg_temp.large_spread();
select test.eq('what came in since the last minute is there at once', pg_temp.large_same(), 'same');
select pg_temp.large_do('done', pg_temp.large_top('waiting', 0)), pg_temp.large_do('take', pg_temp.large_top('waiting', 2)), pg_temp.large_do('take', pg_temp.large_top('all', 9));
select pg_temp.large_do('release', pg_temp.large_top('mine', 0));
select test.eq('what staff do too', pg_temp.large_same(), 'same');
update app.lead set status = 'merged', repeat_of = (select id from app.lead where email = 'large3@people.example' order by created_at desc, id limit 1) where id = (select id from app.lead where email = 'large2@people.example' order by created_at desc, id limit 1);
update app.lead set name = 'Large renamed' where email = 'large5@people.example';
select app.inbox_minute();
select test.eq('and what changes on another page, within a minute', pg_temp.large_same(), 'same');
select test.eq('row by row', (select count(*) from ((select to_jsonb(r) - 'guess' from app.inbox_row r except all select to_jsonb(a) from app._inbox_all() a) union all (select to_jsonb(a) from app._inbox_all() a except all select to_jsonb(r) - 'guess' from app.inbox_row r)) q)::int, 0);
select app.inbox_forget('large4@people.example', null);
select test.eq('nothing is kept of somebody who is forgotten', (select count(*) from app.inbox_row where email = 'large4@people.example')::int, 0);
update app.inbox_sync set ticked_at = now() - interval '6 minutes' where one;
select pg_temp.large_mail(93, 97, interval '0');
select test.ok('the list does not stand still when the minute job does', not app._inbox_ready() and pg_temp.large_list('adm', '{"what": "list", "tab": "all", "q": "large97@people.example"}')::text like '%Large words 93%');
select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]') as large from test.results r where r.id > :mark \gset
rollback;
select test.ok(r ->> 'name', (r ->> 'passed')::boolean, r ->> 'detail') from jsonb_array_elements(:'large'::jsonb) r;
select test.ok('the public reads none of what is kept', not (has_table_privilege('anon', 'app.inbox_row', 'select') or has_table_privilege('authenticated', 'app.inbox_row', 'select') or has_table_privilege('authenticated', 'app.inbox_links', 'select')));
