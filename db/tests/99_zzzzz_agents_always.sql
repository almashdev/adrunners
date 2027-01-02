-- 0163: an agent always answers and never promises money (REQ-050). The kit's own test covers the rules; here: the fixed text really
-- goes out through this site's own tools, for each kind of wait and with nothing opened, and a person's answer closes the To do.
select test.suite('agents always answer');
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role));
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select distinct r.staff_id, ps.section_id, 1, 1, 10000, true, '[]'::jsonb from app.agent_role r join app.academy_path p on app._agent_staff_role(r.role) = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
select app._agent_switch(role, true) from app.agent_role where gone_to is null and role <> 'support';
update app.agent_role set max_per_day = 500, max_per_hour = 120 where true;
create function pg_temp.op(p_role text, p_op text, p_args jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(md5(p_role) || md5(p_role), p_op, p_args) $$;
create function pg_temp.start(p_role text, p_ref text) returns uuid language plpgsql as $$
declare v uuid; begin
  update app.agent_setting set swept_at = null; perform pg_temp.op(p_role, 'sweep');
  update app.agent_item set status = 'running', claimed_at = now() where role = p_role and split_part(source_ref, '@', 1) = p_ref and status = 'queued' returning id into v;
  if v is null then raise exception 'no work for %', p_ref; end if;
  return v; end $$;
create function pg_temp.end_it(p_role text, p_item uuid, p_result text default 'hand_back') returns text language plpgsql as $$
declare v jsonb := pg_temp.op(p_role, 'finish', jsonb_build_object('id', p_item, 'result', p_result, 'summary', 'Checked.')); begin
  return (select v ->> 'status' || ' ' || (outcome like '%They were told%') from app.agent_item where id = p_item); end $$;
create function pg_temp.todo(p_ref text) returns bigint language sql as $$ select count(*) from app.todo where source like 'agent\_handback:%' and right(source, length(p_ref)) = p_ref and done_at is null $$;
insert into app.staff (id, email, name, role) values (test.id('aa:adm'), 'aa-admin@example.test', 'Ada Admin', 'admin');
insert into app.chat_conversation (id, status, name, email, human_requested_at, visitor_seen_at) values (test.id('aa:chat'), 'waiting', 'Vi Visitor', 'vi@aa-visitor.example', now() - interval '20 minutes', now() - interval '15 minutes');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('aa:chat'), 'visitor', 'Do you deliver flyers in Oakville?', now() - interval '20 minutes');
insert into app.lead (id, name, email, phone, kind, source, message, status, created_at) values (test.id('aa:lead'), 'Quin Question', 'quin@aa-visitor.example', null, 'contact', 'contact_form', 'Do you deliver in Milton?', 'new', now() - interval '1 hour'),
  (test.id('aa:phone'), 'Pat Phone', null, '+14165550188', 'contact', 'contact_form', 'Do you print menus?', 'new', now() - interval '1 hour'),
  (test.id('aa:slot'), 'Bo Booker', 'bo@aa-visitor.example', null, 'slot', 'request_form', 'Door hangers please', 'new', now() - interval '1 hour');
insert into app.advertiser (id, email, business_name, contact_name) values (test.id('aa:adv'), 'bo@aa-visitor.example', 'Booker Bakery', 'Bo Booker');
insert into app.slot_booking (id, number, public_token, advertiser_id, lead_id, slot_type_id, status, quantity) values (test.id('aa:book'), 'AR-AA001', repeat('5', 64), test.id('aa:adv'), test.id('aa:slot'), 'door_hanger', 'requested', 2500);
insert into app.phone_thread (id, phone, unread) values (test.id('aa:text'), '+14165550187', 1), (test.id('aa:call'), '+14165550186', 0);
insert into app.phone_message (id, thread_id, direction, at, body) values ('aa-m1', test.id('aa:text'), 'in', now() - interval '18 minutes', 'Hi, do you do flyers?');
insert into app.phone_call (id, thread_id, direction, started_at, missed) values ('aa-c1', test.id('aa:call'), 'in', now() - interval '16 minutes', true);
create temp table aa_phone as select value from app.setting where key = 'phone';
update app.setting set value = '"+14165550100"' where key = 'phone';
create function pg_temp.all_todos() returns text language sql as $$ select string_agg(pg_temp.todo(k || test.id('aa:' || n))::text, '' order by o) from (values (1, 'chat:', 'chat'), (2, 'lead:', 'lead'), (3, 'lead:', 'phone'), (4, 'booking:', 'book'), (5, 'thread:', 'text'), (6, 'thread:', 'call')) v(o, k, n) $$;

select test.eq('each kind of wait gets the fixed text, with no record opened; a missed call has the line''s own text', (select string_agg(n || ' ' || pg_temp.end_it('sales', pg_temp.start('sales', k || test.id('aa:' || n))), ', ' order by o) from (values
  (1, 'chat:', 'chat'), (2, 'lead:', 'lead'), (3, 'lead:', 'phone'), (4, 'booking:', 'book'), (5, 'thread:', 'text'), (6, 'thread:', 'call')) v(o, k, n)),
  'chat handed_back true, lead handed_back true, phone handed_back true, book handed_back true, text handed_back true, call handed_back false');
select test.eq('the visitor reads it in the chat', (select count(*) from app.chat_message where conversation_id = test.id('aa:chat') and sender = 'staff' and body = app._agent_hold_text()), 1::bigint);
select test.eq('two people get it by text', (select count(*) from app.text_outbox where thread_id in (select id from app.phone_thread where phone in ('+14165550188', '+14165550187')) and strpos(body, app._agent_hold_text()) = 1), 2::bigint);
select test.eq('the site takes the emails once, each with its own key', (select count(distinct m -> 'answer' -> 'mail' -> 0 ->> 'dedupe') from jsonb_array_elements(pg_temp.op('sales', 'held') -> 'mails') m), 3::bigint);
insert into app.phone_message (id, thread_id, direction, at, body, sent_by) select 'aa-out-' || t.id, t.id, 'out', now(), app._agent_hold_text() || E'\n- The team', null from app.phone_thread t where t.phone = '+14165550188';
select test.eq('a lead with only the fixed text stays new and unanswered, by email, by text and with a slot request', (select count(*) from app.lead where id in (test.id('aa:lead'), test.id('aa:phone'), test.id('aa:slot')) and status = 'new' and last_contact_at is null), 3::bigint);
select test.eq('and then there are none', jsonb_array_length(pg_temp.op('sales', 'held') -> 'mails'), 0);
select test.eq('each has one To do', pg_temp.all_todos(), '111111');
-- an Admin writes the decision: the agent tells them, although the fixed text went out before (tried and taken back, so the To dos below stay)
create function pg_temp.decided(p_role text, p_ref text, p_reads jsonb, p_tool text, p_args jsonb) returns text language plpgsql as $$
declare v uuid; r jsonb; x record; k jsonb := p_args || '{"body": "Yes, we can do that. Everything you need is on our website."}'; begin
  select id into v from app.agent_item where split_part(source_ref, '@', 1) = p_ref order by created_at desc limit 1;
  perform app.agent_desk_do(test.id('aa:adm'), 'answer', jsonb_build_object('id', v, 'note', 'Say yes, we can do that.'));
  update app.agent_item set status = 'running', claimed_at = now() where split_part(source_ref, '@', 1) = p_ref and status = 'queued' returning id into v;
  for x in select e ->> 'tool' as tool, e -> 'args' as args, coalesce((e ->> 'yes')::boolean, false) as yes from jsonb_array_elements(p_reads) e loop
    r := pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', x.tool, 'args', x.args));
    if x.yes then r := pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', x.tool, 'args', x.args, 'confirm', true)); end if;
  end loop;
  perform pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', p_tool, 'args', k));
  r := pg_temp.op(p_role, 'call', jsonb_build_object('id', v, 'tool', p_tool, 'args', k, 'confirm', true));
  raise exception using errcode = 'ZZ001', message = coalesce(r ->> 'message', case when r ? 'result' then 'sent' else r::text end);
exception when sqlstate 'ZZ001' then return sqlerrm; end $$;
create function pg_temp.r(p_tool text, p_key text, p_id uuid) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('tool', p_tool, 'args', jsonb_build_object(p_key, p_id))) $$;
create function pg_temp.say(p_item uuid, p_text text, p_yes boolean default false) returns jsonb language sql as $$ select pg_temp.op('sales', 'call', jsonb_build_object('id', p_item, 'tool', 'chat_reply', 'args', jsonb_build_object('id', test.id('aa:chat'), 'body', p_text), 'confirm', p_yes)) $$;
select test.eq('the decision reaches them: chat', pg_temp.decided('sales', 'chat:' || test.id('aa:chat'), pg_temp.r('chat', 'id', test.id('aa:chat')) || '[{"tool": "facts", "args": {}}]', 'chat_reply', jsonb_build_object('id', test.id('aa:chat'))), 'sent');
select test.eq('the decision reaches them: lead', pg_temp.decided('sales', 'lead:' || test.id('aa:lead'), pg_temp.r('lead', 'id', test.id('aa:lead')) || '[{"tool": "facts", "args": {}}]', 'lead_email', jsonb_build_object('id', test.id('aa:lead'))), 'sent');
select test.eq('the decision reaches them: slot request', pg_temp.decided('sales', 'booking:' || test.id('aa:book'), pg_temp.r('booking', 'id', test.id('aa:book')), 'booking_email', jsonb_build_object('id', test.id('aa:book'))), 'sent');
select test.eq('the decision reaches them: text', pg_temp.decided('sales', 'thread:' || test.id('aa:text'), pg_temp.r('text_thread', 'id', test.id('aa:text')) || '[{"tool": "facts", "args": {}}]', 'text_reply', jsonb_build_object('thread', test.id('aa:text'))), 'sent');
insert into app.chat_message (conversation_id, sender, staff_id, body, at) values (test.id('aa:chat'), 'staff', test.id('aa:adm'), 'Yes, we do.', now() + interval '1 second');
update app.lead set last_contact_at = now() + interval '1 second' where id in (test.id('aa:lead'), test.id('aa:slot'));
-- our own fixed text comes back from the line as a sent text: no person wrote it
insert into app.phone_message (id, thread_id, direction, at, body) values ('aa-m2', test.id('aa:text'), 'out', now() + interval '1 second', app._agent_hold_text() || E'\n- The team');
select app._agent_handbacks_tick(now() + interval '2 seconds');
select test.eq('a person''s answer closes the To do, the others stay open', pg_temp.all_todos(), '001011');
insert into app.phone_call (id, thread_id, direction, started_at, answered_at, missed) values ('aa-c2', test.id('aa:text'), 'out', now() + interval '1 second', now() + interval '1 second', false);
select app._agent_handbacks_tick(now() + interval '2 seconds');
select test.eq('a call closes it too', pg_temp.todo('thread:' || test.id('aa:text')), 0::bigint);
-- a promise is refused, an answer goes out
update app.chat_message set at = now() - interval '40 minutes' where conversation_id = test.id('aa:chat');
update app.chat_message set at = now() - interval '45 minutes' where conversation_id = test.id('aa:chat') and sender = 'staff'; -- before the new question, so the clock cannot overtake it
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('aa:chat'), 'visitor', 'And in Milton?', now() - interval '10 minutes');
update app.chat_conversation set assigned_to = null, status = 'waiting' where id = test.id('aa:chat');
select pg_temp.start('sales', 'chat:' || test.id('aa:chat')) as i \gset
select pg_temp.op('sales', 'call', jsonb_build_object('id', :'i'::uuid, 'tool', 'chat', 'args', jsonb_build_object('id', test.id('aa:chat')))), pg_temp.op('sales', 'call', jsonb_build_object('id', :'i'::uuid, 'tool', 'facts', 'args', '{}'::jsonb));
select test.ok('money is never promised', pg_temp.say(:'i', 'We will refund your payment today.') ->> 'message' ~ 'Only a person gives money|never promises a refund');
select test.ok('nobody is told to wait with paying', pg_temp.say(:'i', 'Please hold off on paying for now.') ->> 'message' like 'Never tell anybody to wait%');
select test.ok('a plain answer goes out', pg_temp.say(:'i', 'Yes, we do that. Everything you need is on our website.') ? 'preview');
select pg_temp.say(:'i', 'Yes, we do that. Everything you need is on our website.', true);
select test.eq('an answer ends it', pg_temp.end_it('sales', :'i', 'done'), 'done false');
select test.ok('nothing here is open to a browser', not has_table_privilege('authenticated', 'app.agent_hold_mail', 'select') and not has_function_privilege('anon', 'app._agent_hold(app.agent_item)', 'execute'));
update app.setting set value = (select value from aa_phone) where key = 'phone';

-- "a person will reply" is no end of the work (REQ-050): it goes to that person, with a To do
select test.ok('words that leave it to a person are known: ' || x, app._agent_says_person(x)) from unnest(array['Thank you for your message. We have it, and a person on our team will reply to you.','A person will confirm it.','I have passed this to our team.','We''ll get back to you tomorrow.','I will check the colours and get back to you.','Let me confirm with the owner and get back to you.','I will ask a colleague and come back to you.','We''re going to look into this and be in touch.','I have forwarded your message to the owner.','I am checking on this and will update you.','You will hear from us soon.','A person will reply when they have checked.','Before we go further, a team member will review your file.','We will get back to you once we know more.','Someone from the team will be in touch shortly.']) x;
select test.ok('an answer is no such word: ' || x, not app._agent_says_person(x)) from unnest(array['Reply here and we will get back to you.','Any questions, just write back and someone will help you.','Our staff will never ask for your seed phrase or email you for it.','Someone at your address will have to sign, so please check the date.','We will let you know the tracking number as soon as it ships.','Your proof was sent to our team and it is approved.','The owner handed the keys to our team.','We sent the invoice to the team lead.','Once you send the file, our team will check it.','Our crew will arrive between 9 and 12.','If you need more shirts, someone will help you.','Delivery takes 5 days. We will email the tracking link.','Open your account to see the reply.','The cleaner brings all supplies.','You can change the date until the day before.']) x;
create temp table aa_left as select i.id, t.body_key from app.agent_item i join app.agent_call c on c.item_id = i.id and c.state = 'done' join app.agent_tool t on t.role = i.role and t.tool = c.tool and t.body_key is not null
  where i.source = 'inbox' and i.status = 'done' order by i.id limit 1;
update app.agent_item set finished_at = now() + interval '20 seconds' where id in (select id from aa_left);
select test.eq('an item that was answered', (select count(*) from aa_left), 1::bigint);
update app.agent_call c set args = c.args || jsonb_build_object(a.body_key, 'A person on our team will check it and write to you.') from aa_left a where c.item_id = a.id and c.state = 'done' and c.args ? a.body_key;
select test.eq('an agent that leaves it to a person hands it over', (select (app._agent_finished(i, null)).status from app.agent_item i join aa_left a on a.id = i.id), 'handed_back');
insert into app.agent_item (role, source, source_ref, kind, title, detail, priority, status, finished_at, outcome)
  select i.role, i.source, split_part(i.source_ref, '@', 1) || '@77', i.kind, i.title, 'They said thank you.', i.priority, 'done', i.finished_at + interval '1 minute', 'No answer needed.' from app.agent_item i join aa_left a on a.id = i.id;
select app._agent_handbacks_tick(now() + interval '30 minutes');
select test.eq('a thank you does not close that To do', (select count(*) from app.todo t join app.agent_item i on t.source = left('agent_handback:' || i.role || ':' || split_part(i.source_ref, '@', 1), 200) join aa_left a on a.id = i.id where t.done_at is null), 1::bigint);
select test.ok('time given in other words is refused: ' || x, app._agent_gives(x, x) is not null) from unnest(array['we will give you two free days', 'we are offering you an extra week', 'we gave you a free month', 'i can offer you 3 more days']) x;
select test.ok('and this gives nothing: ' || x, app._agent_gives(x, x) is null) from unnest(array['we offer free quotes', 'standard gives you more days to choose', 'we can offer you more colours']) x;
drop table aa_left;

-- "we have passed your question on" says it too (a real answer of Dec 26)
select test.ok('a person must act after: ' || x, app._agent_says_person(x)) from unnest(array['A late arrival at 21:00 is decided by our team, so we have passed your question on.', 'I have passed your questions along.', 'I''ve asked our team about the crib.', 'We are passing this on to the owner.', 'We''ve passed on your question.', 'Your question has been passed on to our team.', 'I have let the team know.', 'I have flagged this for our team.', 'I am checking with our team.', 'I''ve asked the owner.', 'I will pass this on.']) x;
select test.ok('nobody waits after: ' || x, not app._agent_says_person(x)) from unnest(array['Our team writes the price after seeing the details, and the quote is free.', 'Once you send your dates, we have passed that on in a minute.', 'We have sent it to your email on Monday.', 'The keys are passed on at check-in.', 'We asked our team to always wear shoe covers.', 'We are handing it over at check-in.', 'We passed them on to you with no markup.', 'We have shared this link to our pricing page.']) x;
-- more ways to give something away, and what may still be said
select test.ok('gives something away too: ' || b, app._agent_gives(lower(b), lower(b)) is not null) from unnest(array[
  'You will be paid in 2 days.', 'You''ll get paid tomorrow.', 'We extended your offer by a week.', 'We can hold that price for you until Friday.', 'Your offer is good for two more days.', 'We will top up your offer.', 'I can bump up the price for you.',
  'There is a bonus for you.', 'You get a bonus with this one.', 'We''ll match that price.', 'We can beat their offer.', 'We owe you one.', 'Expect something extra in your payout.', 'Your money is on its way.', 'Your payout will arrive on Monday.',
  'We''ll add a bonus if you accept today.', 'If you send it this week we''ll top up your offer.', 'Accept today and we''ll give you a bonus, no strings.', 'We''ve upped your offer.', 'We''ll increase our offer for you.', 'We''ll bump it up a bit.', 'We''ll give you a bit extra.', 'You''ll get more than the quote.',
  'I''ve extended it for you by 3 days.', 'Your offer has been extended to Friday.', 'We''ll extend the deadline.', 'We''ll honour that price for another week.', 'I''ve given you until Friday.', 'You will have your money by Friday.', 'Your money should reach you by Friday.', 'The money will be in your account tomorrow.', 'Your payment is being sent today.', 'We''ll pay you today.']) b;
select test.eq('may still be said: ' || b, app._agent_gives(lower(b), lower(b)), null) from unnest(array[
  'Your offer is on your page, with its last day.', 'You can extend your rental on its page.', 'We do not match prices.', 'We cannot extend the offer.', 'There is no bonus.', 'You are paid by e-Transfer after we inspect the device.', 'We keep your booking details on your page.',
  'We match you with a host near you.', 'Your order is on its way.', 'We hold the deposit on your card.', 'The price is open to see on the page.', 'We raise the ladder at the front.', 'You need a little extra time to set it up.', 'Accept the offer on your page, then send the device.',
  'We keep the price list on our site.', 'You are paid by bank transfer.', 'We match the offer to the condition of your phone.', 'We''ll keep your booking for 24 hours while you pay.', 'We can match your price list to the area.', 'We''ll send a bonus card with your flyers.', 'We pay you by e-Transfer once the device is checked.', 'Ask us, and we do not extend offers.']) b;
-- a chat that ended ends its To do, and only when nobody waits for an answer
insert into app.chat_conversation (id, token, status, name, email, assigned_to, closed_at, closed_reason, last_message_at, visitor_seen_at, created_at) select test.id('ce:' || n), md5('ce' || n) || md5(n), s, n, e, case when a then (select staff_id from app.agent_role where staff_id is not null order by role limit 1) end, c, r, now() - interval '8 days', now() - interval '8 days', now() - interval '9 days'
  from (values ('staff', 'closed', 'a@ce-visitor.example.test', false, now() - interval '1 hour', 'staff'), ('owed', 'closed', 'b@ce-visitor.example.test', false, now() - interval '1 hour', 'follow_up'), ('left', 'closed', null, false, now() - interval '1 hour', 'visitor_left'),
    ('gone', 'closed', null, false, now() - interval '8 days', 'visitor_left'), ('held', 'human', null, true, null, null), ('heldmail', 'human', 'c@ce-visitor.example.test', true, null, null)) v(n, s, e, a, c, r);
select test.eq('which end ends the To do', (select string_agg(n || ' ' || app._agent_person_wrote('chat:' || test.id('ce:' || n), now() - interval '9 days'), ', ' order by o) from (values (1, 'staff'), (2, 'owed'), (3, 'left'), (4, 'gone'), (5, 'held')) v(o, n)), 'staff true, owed false, left false, gone true, held false');
update app.chat_conversation set email = 'late@ce-visitor.example.test' where id = test.id('ce:gone');
update app.chat_conversation set closed_by = (select staff_id from app.agent_role where staff_id is not null order by role limit 1) where id = test.id('ce:staff');
select test.eq('an address left later is owed an answer, and an agent that closes a chat ends nothing', app._agent_person_wrote('chat:' || test.id('ce:gone'), now() - interval '9 days') or app._agent_person_wrote('chat:' || test.id('ce:staff'), now() - interval '9 days'), false);
update app.chat_conversation set closed_by = null where id = test.id('ce:staff');
select test.eq('a chat closed before the work came back ends nothing', app._agent_person_wrote('chat:' || test.id('ce:staff'), now()), false);
insert into app.chat_conversation (id, token, status, name, assigned_to, last_message_at, visitor_seen_at) values (test.id('ce:new'), md5('cenew') || md5('new'), 'human', 'new', (select staff_id from app.agent_role where staff_id is not null order by role limit 1), now() - interval '2 days', now() - interval '2 days'),
  (test.id('ce:person'), md5('ceperson') || md5('person'), 'human', 'person', (select s.id from app.staff s where not exists (select 1 from app.agent_role r where r.staff_id = s.id) limit 1), now() - interval '8 days', now() - interval '8 days');
select app.job_chat_auto_close(now());
select test.eq('an agent''s chat ends after a week, a person''s never by itself', (select string_agg(c.name || ' ' || c.status || coalesce(' ' || c.closed_reason, ''), ', ' order by c.name) from app.chat_conversation c where c.id in (test.id('ce:held'), test.id('ce:heldmail'), test.id('ce:new'), test.id('ce:person'))),
  'held closed visitor_left, heldmail closed follow_up, new human, person human');

-- REQ-142 and REQ-143 on this site's own chat: who writes again after the agent read it is seen, also when the item was closed
create temp table six_i as select i.id, i.source_ref from app.agent_item i join app.agent_call c on c.item_id = i.id and c.state = 'read' and c.theirs is not null join app.agent_tool t on t.role = i.role and t.tool = c.tool and t.tag = 'chat'
  where i.source = 'inbox' order by i.id limit 1;
select test.eq('their words in our chat are known', (select count(*) from six_i), 1::bigint);
select test.ok('nothing new: nothing to read again', app._agent_wrote_again(i) is null) from app.agent_item i join six_i s on s.id = i.id where i.status <> 'queued';
do $$ declare m app.chat_message; begin
  select x.* into m from app.chat_message x, six_i s where to_jsonb(x)::text like '%' || substring(s.source_ref from '[0-9a-f-]{36}') || '%' and coalesce(to_jsonb(x) ->> 'sender', to_jsonb(x) ->> 'author') in ('visitor', 'guest') limit 1;
  insert into app.chat_message overriding system value select (jsonb_populate_record(m, jsonb_build_object('body', 'One more thing: do you work on Sunday?', 'at', clock_timestamp(), 'created_at', clock_timestamp(),
    'id', case when pg_typeof(m.id)::text = 'uuid' then to_jsonb(gen_random_uuid()) else (select to_jsonb(max((to_jsonb(y) ->> 'id')::bigint) + 100000) from app.chat_message y) end))).*;
end $$;
select test.ok('and their new message is seen', app._agent_wrote_again(i) is not null) from app.agent_item i join six_i s on s.id = i.id;
select test.ok('the website''s AI never says it: ' || x, app.site_words_error(x) is not null) from unnest(array['Your deposit has been paid in full.', 'We will refund you today.', 'You still owe the rest.']) x;
select test.ok('and this it may say', app.site_words_error('Yes, we work on Sundays. Everything is on our website.') is null);
drop table six_i;
select test.ok('one refund is asked for once', exists (select 1 from pg_trigger where tgrelid = 'app.refund_ask'::regclass and tgname = 'refund_ask_once' and tgenabled = 'O'));

-- a lead nobody answered is found for 60 days
do $$ declare v uuid; v2 uuid; begin
  insert into app.lead (name, email, message, created_at) values ('Old Asker', 'old.asker@' || 'agents-guest.ca', 'Do you still answer?', now() - interval '40 days') returning id into v;
  insert into app.lead (name, email, message, created_at) values ('Older Asker', 'older.asker@' || 'agents-guest.ca', 'Do you still answer?', now() - interval '70 days') returning id into v2;
  perform test.ok('a lead of 40 days ago without an answer is still found', exists (select 1 from app.agent_role r, app._agent_work(r.role) w where w.source = 'inbox' and w.ref like 'lead:' || v || '@%'));
  perform test.ok('one of 70 days ago is left', not exists (select 1 from app.agent_role r, app._agent_work(r.role) w where w.source = 'inbox' and w.ref like 'lead:' || v2 || '@%'));
end $$;
