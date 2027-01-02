-- 0047: the Unanswered desk read.
select test.suite('34 unanswered desk');
insert into app.staff (id, email, name, role) values (test.id('staff:un_sal'), 'un-sal@example.test', 'Sam Sales', 'sales'), (test.id('staff:un_fin'), 'un-fin@example.test', 'Fay Finance', 'finance') on conflict (id) do nothing;
insert into app.lead (id, name, email, message, status, created_at) values (test.id('lead:un_new'), 'New Visitor', 'un-new@example.test', 'Quote please', 'new', now() - interval '2 hours');
insert into app.lead (id, name, email, message, status, created_at, last_contact_at) values (test.id('lead:un_done'), 'Seen Visitor', 'un-seen@example.test', 'Hi', 'new', now() - interval '2 hours', now());
insert into app.phone_thread (id, phone, unread) values (test.id('thread:un_txt'), '+15550100311', 1), (test.id('thread:un_call'), '+15550100312', 0), (test.id('thread:un_back'), '+15550100313', 0);
insert into app.phone_message (id, thread_id, direction, at, body) values ('un-m1', test.id('thread:un_txt'), 'in', now() - interval '3 hours', 'When can you deliver?');
insert into app.phone_call (id, thread_id, direction, started_at, missed) values ('un-c1', test.id('thread:un_call'), 'in', now() - interval '1 hour', true), ('un-c2', test.id('thread:un_back'), 'in', now() - interval '2 hours', true);
insert into app.phone_call (id, thread_id, direction, started_at, missed) values ('un-c3', test.id('thread:un_back'), 'out', now() - interval '1 hour', false);

create temp table un as select app.door(test.id('staff:un_sal'), 'aal2', 'staff_read', 'unanswered', '{}') r;
select test.eq('the lead nobody has contacted is listed and late', (select (x ->> 'late')::boolean from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = test.id('lead:un_new')::text), true);
select test.eq('a lead with a contact is not listed', (select count(*) from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = test.id('lead:un_done')::text), 0::bigint);
select test.eq('the unanswered text is listed', (select x ->> 'preview' from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = test.id('thread:un_txt')::text), 'When can you deliver?');
select test.eq('the missed call is listed', (select x ->> 'kind' from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = 'un-c1'), 'missed_call');
select test.eq('a missed call that was called back is not listed', (select count(*) from un, jsonb_array_elements(r -> 'rows') x where x ->> 'id' = 'un-c2'), 0::bigint);
select test.throws('Finance cannot read it', format($$select app.door(%L, 'aal2', 'staff_read', 'unanswered', '{}')$$, test.id('staff:un_fin')), 'Sales, Operations and administrators');
select test.eq('a browser role cannot run it', has_function_privilege('anon', 'app.unanswered_list()', 'execute') or has_function_privilege('authenticated', 'app.unanswered_list()', 'execute'), false);
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000000d1", "page": "/faq"}') ->> 'token' as un_tok \gset
select app.chat_visitor_message(:'un_tok', 'Can I get a run next week?');
select app.chat_handoff(:'un_tok', 'asked for a person');
create temp table un2 as select app.door(test.id('staff:un_sal'), 'aal2', 'staff_read', 'unanswered', '{}') r;
select test.eq('a chat waiting for a person is listed with what the visitor said', (select x ->> 'preview' from un2, jsonb_array_elements(r -> 'rows') x where x ->> 'kind' = 'chat' and x ->> 'preview' = 'Can I get a run next week?'), 'Can I get a run next week?');
select app.chat_visitor_message(:'un_tok', repeat('A long question. ', 12));
select test.eq('a long message ends in three dots', (select x ->> 'preview' ~ '^A long question.{100,}[^ ][.]{3}$' and length(x ->> 'preview') <= 140 from jsonb_array_elements(app.door(test.id('staff:un_sal'), 'aal2', 'staff_read', 'unanswered', '{}') -> 'rows') x where x ->> 'kind' = 'chat' and x ->> 'preview' like 'A long%'), true);
select test.eq('and it opens that chat (0196)', (select x ->> 'url' from un2, jsonb_array_elements(r -> 'rows') x where x ->> 'kind' = 'chat' limit 1), (select '/staff/chat?c=' || (x ->> 'id') from un2, jsonb_array_elements(r -> 'rows') x where x ->> 'kind' = 'chat' limit 1));
-- leave the chat tables empty for the next file
delete from app.chat_conversation where visitor_id = '00000000-0000-4000-8000-0000000000d1';
