-- 0163: an agent always answers and never promises money (REQ-050). The kit's own test covers the rules; here: the fixed text really
-- goes out through this site's own tools, for each kind of wait and with nothing opened, and a person's answer closes the To do.
select test.suite('agents always answer');
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role));
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select distinct r.staff_id, ps.section_id, 1, 1, 10000, true, '[]'::jsonb from app.agent_role r join app.academy_path p on r.role = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
select app._agent_switch(role, true) from app.agent_role;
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
