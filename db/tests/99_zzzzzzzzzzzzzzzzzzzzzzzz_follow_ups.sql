-- 0182: every lead is followed up, up to four messages in all (platform REQ-145).
select test.suite('follow ups');
update app.lead set status = 'lost' where status in ('new', 'contacted', 'qualified', 'quoted');   -- the leads of the files before this one
select ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto' as noon \gset
create function pg_temp.lead(p text, p_ago interval, p_status text default 'contacted') returns uuid language plpgsql as $$
declare v uuid; n timestamptz := ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto'; begin
  insert into app.lead (name, email, message, kind) values ('Fay Follow', p || '@follow-up-check.example', 'Can you help me?', 'contact') returning id into v;
  update app.lead set status = p_status, owner_id = null, created_at = n - interval '20 days', last_contact_at = n - p_ago where id = v;
  update app.lead set last_contact_at = n - p_ago where id = v;   -- a status that changes sets it to now
  return v; end $$;
create function pg_temp.chat(p text, p_at timestamptz) returns void language sql as $$ with c as (insert into app.chat_conversation (status, email) values ('closed', p) returning id) insert into app.chat_message (conversation_id, sender, body, at) select id, 'visitor', 'One more question.', p_at from c $$;
-- a message that the agent sent
create function pg_temp.sent(p_lead uuid, p_ago interval, p_state text default 'done') returns void language plpgsql as $$
declare v uuid; n timestamptz := ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto'; begin
  insert into app.agent_item (role, source, source_ref, title, status, finished_at) values ('sales', 'staff', 'test:' || gen_random_uuid(), 'x', 'done', now()) returning id into v;
  insert into app.agent_call (item_id, tool, hash, target, state, at) values (v, 'lead_email', md5(random()::text), p_lead::text, p_state, n - p_ago); end $$;
create function pg_temp.says(p_lead uuid) returns text language sql as $$
  select coalesce((select sent || ' ' || case when due_at <= n then 'due' else 'later' end from app._agent_follow_ups(n) where lead_id = p_lead), 'none') from (select ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto' as n) x $$;

select pg_temp.lead('one', '21 hours') as one, pg_temp.lead('early', '10 hours') as early, pg_temp.lead('two', '45 hours') as two, pg_temp.lead('three', '93 hours') as three, pg_temp.lead('four', '9 days') as four, pg_temp.lead('back', '2 days') as back,
  pg_temp.lead('said', '3 days') as said, pg_temp.lead('over', '3 days', 'lost') as over, pg_temp.lead('person', '30 hours') as person, pg_temp.lead('stuck', '3 days') as stuck \gset
select pg_temp.sent(:'two', '4 days'), pg_temp.sent(:'two', '45 hours'), pg_temp.sent(:'three', '9 days'), pg_temp.sent(:'three', '7 days'), pg_temp.sent(:'four', '15 days'), pg_temp.sent(:'four', '14 days'), pg_temp.sent(:'four', '12 days'),
  pg_temp.sent(:'back', '15 days'), pg_temp.sent(:'back', '14 days'), pg_temp.sent(:'back', '12 days'), pg_temp.sent(:'one', '3 days', 'preview');
insert into app.inbound_mail (message_id, from_address, to_address, received_at, status, lead_id, created_at) values
  ('<fu1@x.example>', 'back@follow-up-check.example', 'info@x.example', now(), 'filed', :'back', :'noon'::timestamptz - interval '3 days'), ('<fu2@x.example>', 'said@follow-up-check.example', 'info@x.example', now(), 'filed', :'said', :'noon'::timestamptz - interval '1 day');
insert into app.lead_email_sent (lead_id, subject, body_hash, sent_at) values (:'person', 'x', md5('fu'), :'noon'::timestamptz - interval '30 hours');

select test.eq('a day after our first answer the second message is due', pg_temp.says(:'one'), '1 due');
select test.eq('not before', pg_temp.says(:'early'), '1 later');
select test.eq('then after about two days', pg_temp.says(:'two'), '2 due');
select test.eq('then after about four', pg_temp.says(:'three'), '3 due');
select test.eq('four messages are the end', pg_temp.says(:'four'), 'none');
select test.eq('somebody who wrote since starts again', pg_temp.says(:'back'), '1 due');
select test.eq('somebody who waits for our answer is no follow-up', pg_temp.says(:'said'), 'none');
select test.eq('nor is a closed lead', pg_temp.says(:'over'), 'none');
select test.eq('after an email of a person of ours the agent waits two days', pg_temp.says(:'person'), '1 later');
select pg_temp.lead('two', '45 hours') as again \gset
update app.lead set created_at = created_at + interval '1 day' where id = :'again';
select test.eq('two leads of one person are followed up once, with what both got', pg_temp.says(:'two') || ' ' || pg_temp.says(:'again'), 'none 2 due');
-- another lead of the same person waits for a person of ours: this one waits too
insert into app.todo (title, kind, role, source) values ('x', 'agent_handback', 'sales', 'agent_handback:sales:lead:' || :'two');
select test.eq('nobody is followed up while a person has another lead of theirs', (select count(*) from app._agent_follow_due(:'noon') where lead_id = :'again'), 0::bigint);
update app.todo set done_at = now() where source = 'agent_handback:sales:lead:' || :'two';
select test.eq('and then again', (select count(*) from app._agent_follow_due(:'noon') where lead_id = :'again'), 1::bigint);
-- a game or a form that was never sent does not hide the real question
select pg_temp.lead('stuck', '1 day') as unsent \gset
update app.lead set source = 'unfinished_form', created_at = created_at + interval '2 days' where id = :'unsent';
select test.eq('a form that was never sent hides nothing', pg_temp.says(:'stuck'), '1 due');
select pg_temp.chat('stuck@follow-up-check.example', :'noon'::timestamptz - interval '1 hour');
select test.eq('somebody who wrote in the chat since is no follow-up', pg_temp.says(:'stuck'), 'none');
select test.ok('an agent that tries a fifth time is refused', exists (select 1 from pg_proc where proname in ('_agent_own', '_agent_own_run', '_agent_rule') and prosrc like '%app.\_agent\_follow\_sent(%) >= 4 then%'));
select test.eq('what the agents sent since their last word is counted', app._agent_follow_sent(:'four'), 3);
insert into app.staff (id, email, name, role, active) values (gen_random_uuid(), 'fu.person@example.test', 'Fu Person', 'sales', true) returning id as fu \gset
update app.lead set owner_id = (select staff_id from app.agent_role where role = 'sales') where id = :'one';
select test.eq('a lead that the agent holds is followed up', pg_temp.says(:'one'), '1 due');
update app.lead set owner_id = :'fu' where id = :'one';
select test.eq('a lead that a person took is theirs', pg_temp.says(:'one'), 'none');
update app.lead set owner_id = null where id = :'one';

select test.eq('the work list names the message and the lead', (select w.title || ' ' || (w.detail like '%' || :'one' || '%') from app._agent_follow_work('sales', :'noon') w where w.ref like 'lead:' || :'one' || '@%'), 'Follow-up: message 2 of 4 to a lead that did not answer true');
select test.eq('only for the role that writes to leads, and by day', (select count(*) from app._agent_follow_work('finance', :'noon')) + (select count(*) from app._agent_follow_work('sales', :'noon'::timestamptz + interval '9 hours')), 0::bigint);
select test.ok('the agents'' own list has the same work', pg_get_functiondef('app._agent_work(text)'::regprocedure) like '%app.\_agent\_follow\_work(p\_role)%');
-- a run that sent nothing ends the round
insert into app.agent_item (role, source, source_ref, title, status, finished_at) select 'sales', 'routine', ref, 'x', 'done', now() from app._agent_follow_due(:'noon') where lead_id = :'one';
select test.eq('a lead that was looked at is not listed again', (select count(*) from app._agent_follow_due(:'noon') where lead_id = :'one'), 0::bigint);
insert into app.todo (title, kind, role, source) values ('x', 'agent_handback', 'sales', 'agent_handback:sales:lead:' || :'three');
select test.eq('nor one that waits for a person', (select count(*) from app._agent_follow_due(:'noon') where lead_id = :'three'), 0::bigint);
-- late ones are told, once, and the To do closes
select app._agent_follow_watch(:'noon'::timestamptz + interval '4 days'); select app._agent_follow_watch(:'noon'::timestamptz + interval '4 days');
select test.eq('late follow-ups make one To do', (select count(*) from app.todo where source = 'agent_handback:sales:follow_ups_late' and done_at is null), 1::bigint);
-- the round of the agents is silent: the site's own minute tick tells it (0225)
begin;
update app.todo set done_at = now() where source = 'agent_handback:sales:follow_ups_late' and done_at is null;
update app.agent_setting set swept_at = :'noon'::timestamptz + interval '4 days' - interval '5 minutes';
select app.reply_watch(:'noon'::timestamptz + interval '4 days');
select count(*) as tick_early from app.todo where source = 'agent_handback:sales:follow_ups_late' and done_at is null \gset
update app.agent_setting set swept_at = :'noon'::timestamptz + interval '4 days' - interval '1 hour';
select app.reply_watch(:'noon'::timestamptz + interval '4 days'); select app.reply_watch(:'noon'::timestamptz + interval '4 days');
select count(*) as tick_late from app.todo where source = 'agent_handback:sales:follow_ups_late' and done_at is null \gset
rollback;
select test.eq('the minute tick leaves it to the agents while they run, and makes one To do when they are silent', :'tick_early' || ' ' || :'tick_late', '0 1');
update app.lead set status = 'lost' where email like '%@follow-up-check.example';
select app._agent_follow_watch(:'noon'::timestamptz + interval '4 days');
select test.eq('which closes when none is late', (select count(*) from app.todo where source = 'agent_handback:sales:follow_ups_late' and done_at is null and not exists (select 1 from app._agent_follow_due(:'noon'::timestamptz + interval '4 days'))), 0::bigint);
-- this business's own part
select pg_temp.lead('req', '3 days') as req \gset
insert into app.advertiser (id, email, contact_name) values (test.id('fu:adv'), 'req@follow-up-check.example', 'Fay Follow');
insert into app.slot_booking (id, number, public_token, advertiser_id, lead_id, slot_type_id, status, quantity, quote_cents, quote_sent_at, quote_expires_at) values (test.id('fu:book'), 'AR-77002', md5('fu') || md5('book'), test.id('fu:adv'), :'req', 'door_hanger', 'quoted', 2500, 40000, :'noon'::timestamptz - interval '3 days', '2099-03-04 12:00-05');
select test.eq('the item names their request and its quote', app._agent_follow_about(:'req'), 'Their request is AR-77002 (booking id ' || test.id('fu:book') || '), its quote is open until March 4.');
select test.eq('a quote without an answer is followed up', pg_temp.says(:'req'), '1 due');
insert into app.notification_outbox (code, to_address, subject, body_text, html, category, status, sent_at, dedupe_key) values ('advertiser_quote_reminder', 'req@follow-up-check.example', 'x', 'x', 'x', 'transactional', 'sent', :'noon'::timestamptz - interval '5 hours', 'fu:1');
select test.eq('the reminder of the site counts as a message of that day', pg_temp.says(:'req'), '2 later');
update app.slot_booking set assignee_staff_id = :'fu' where id = test.id('fu:book');
select test.eq('a request that a colleague has is theirs', pg_temp.says(:'req'), 'none');
update app.slot_booking set assignee_staff_id = null where id = test.id('fu:book');
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('req@follow-up-check.example', 'adrunners', 'email', 'withdrawn', 'express');
select test.eq('somebody who wants no email of ours gets none', pg_temp.says(:'req'), 'none');
select test.ok('the old daily check of a quiet person is gone', pg_get_functiondef('app._agent_daily(text)'::regprocedure) not like '%went quiet%');
select test.suite('mail holder');
insert into app.staff (id, email, name, role, active) values (gen_random_uuid(), 'holder.person@example.test', 'Hol Person', 'sales', true) returning id as mh \gset
create function pg_temp.hlead(p text, p_owner uuid, p_ago interval) returns uuid language plpgsql as $$ declare v uuid; begin
  insert into app.lead (name, email, message, kind) values ('Hal Held', p || '@holder.example', 'Can you help me?', 'contact') returning id into v;
  update app.lead set status = 'contacted', owner_id = p_owner, created_at = now() - p_ago, last_contact_at = now() - p_ago + interval '1 hour' where id = v;
  update app.lead set last_contact_at = now() - p_ago + interval '1 hour' where id = v; return v; end $$;
create function pg_temp.hmail(p_id text, p text, p_to text) returns uuid language plpgsql as $$ declare v uuid; begin
  perform app.inbound_mail_take(jsonb_build_object('message_id', p_id, 'from', p || '@holder.example', 'name', 'Hal Held', 'to', p_to, 'subject', 'A question', 'body', 'Thank you, can we start a week later?', 'words', 'Thank you, can we start a week later?', 'received_at', now()));
  select lead_id into v from app.inbound_mail where message_id = p_id; return v; end $$;
create function pg_temp.owner(p uuid) returns uuid language sql as $$ select owner_id from app.lead where id = p $$;
select pg_temp.hlead('mh.a', :'mh', '9 days') as held \gset
select pg_temp.hmail('<mh1>', 'mh.a', 'hello@desk.example.test') as ma \gset
select pg_temp.hmail('<mh2>', 'mh.b', 'hello@desk.example.test') as mb \gset
select test.eq('an answer to a colleague is theirs', pg_temp.owner(:'ma'), :'mh'::uuid);
select test.ok('a stranger is nobody''s: an agent answers', pg_temp.owner(:'mb') is null);
select test.eq('with a To do', (select count(*) from app.todo where done_at is null and assignee_staff_id = :'mh' and source like 'agent\_handback:%:lead:' || :'ma'), 1::bigint);
select test.eq('within the hour it stays theirs', app._mail_release(now() + interval '50 minutes'), 0);
select test.eq('after an hour without an answer it is free', app._mail_release(now() + interval '61 minutes'), 1);
select test.ok('and an agent can answer it', pg_temp.owner(:'ma') is null);
select test.eq('and the To do is done', (select count(*) from app.todo where done_at is null and source like 'agent\_handback:%:lead:' || :'ma'), 0::bigint);
select pg_temp.hmail('<mh3>', 'mh.a', 'hello@desk.example.test') as mc \gset
update app.lead set last_contact_at = now() where id = :'mc';
select test.eq('one the colleague answered stays theirs', app._mail_release(now() + interval '61 minutes')::text || ' ' || (pg_temp.owner(:'mc') = :'mh'), '0 true');
select pg_temp.hlead('mh.e', :'mh', '9 days') as olde \gset
select pg_temp.hmail('<mh5>', 'mh.e', 'hello@desk.example.test') as me \gset
update app.lead set last_contact_at = now() + interval '1 minute' where id = :'olde';
select test.eq('nor one of a person they answered on an older lead', app._mail_release(now() + interval '61 minutes')::text || ' ' || (pg_temp.owner(:'me') = :'mh'), '0 true');
-- follow-ups
select pg_temp.hmail('<mh4>', 'mh.c', 'privacy@desk.example.test') as md \gset
select test.eq('a question to the privacy desk gets no follow-up, another email does', (select app._agent_follow_ok(l) from app.lead l where id = :'md')::text || ' ' || (select app._agent_follow_ok(l) from app.lead l where id = :'mb'), 'false true');
select pg_temp.hlead('mh.d', :'mh', '12 days') as older, pg_temp.hlead('mh.d', null, '5 days') as newer \gset
select test.eq('while a colleague holds an older lead of theirs, nobody else writes', (select count(*) from app._agent_follow_ups() where lead_id = :'newer'), 0::bigint);
update app.lead set status = 'lost' where id = :'older';
select test.eq('when that one is closed, the newer one is followed up', (select count(*) from app._agent_follow_ups() where lead_id = :'newer'), 1::bigint);
