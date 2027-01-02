-- Five agents (platform REQ-162): every wait has exactly one holder before and after the new agents are on, every task of the agents before has
-- one, and what this business wrote itself: who wants to work with us, whose number calls, our figures, and the work of Growth and the Admin desk.
select test.suite('five agents');
set app.agent_waits_now = 'on';
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role));
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed, answers)
  select distinct r.staff_id, ps.section_id, 1, 1, 10000, true, '[]'::jsonb from app.agent_role r join app.academy_path p on app._agent_staff_role(r.role) = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
update app.agent_role set enabled = false, max_per_day = 500, max_per_hour = 120 where true;
update app.agent_item set status = 'cancelled' where status in ('queued', 'running');
update app.todo set done_at = now() where done_at is null;
update app.lead set status = 'lost' where status in ('new', 'contacted');
update app.chat_conversation set status = 'closed', closed_at = now() where status in ('waiting', 'human', 'ai');
update app.phone_thread set unread = 0 where unread > 0;
delete from app.phone_call where missed and started_at > now() - interval '3 days';
select app._agent_switch(r, true) from unnest(array['sales', 'ops', 'finance']) r;
create function pg_temp.op(p_role text, p_op text, p jsonb default '{}') returns jsonb language sql as $$ select app.agent_op((select md5(g.k) || md5(g.k) from (select coalesce(gone_to, role) as k from app.agent_role where role = p_role) g), p_op, p) $$;
create function pg_temp.use(p_role text, p_item text, p_tool text, p_args jsonb, p_yes boolean default false) returns jsonb language sql as $$ select pg_temp.op(p_role, 'call', jsonb_build_object('id', p_item, 'tool', p_tool, 'args', p_args, 'confirm', p_yes)) $$;
create function pg_temp.msg(p_role text, p_item text, p_tool text, p_args jsonb, p_yes boolean default false) returns text language sql as $$ select coalesce(r ->> 'message', case when r ? 'result' then 'done' else r::text end) from (select pg_temp.use(p_role, p_item, p_tool, p_args, p_yes) as r) x $$;
create function pg_temp.item(p_role text, p_source text, p_ref text default null, p_detail text default 'x') returns text language plpgsql as $$
declare v uuid; begin
  update app.agent_item set status = 'cancelled' where status in ('queued', 'running');
  insert into app.agent_item (role, source, source_ref, title, detail, status, claimed_at) values (p_role, p_source, p_ref, 'Five check', p_detail, 'running', now()) returning id into v; return v::text; end $$;

-- ---------------------------------------------------------------- one waiting thing of every kind
select test.mk_staff('f5-adm', 'admin') as adm \gset
select test.mk_staff('f5-sal', 'sales') as sal \gset
insert into app.run (id, area_id, run_date, capacity, status) select test.id('f5-run'), a.id, (now() at time zone 'America/Toronto')::date - 20, 12, 'done' from app.area a where a.slug = 'oakville' on conflict do nothing;
insert into app.run (id, area_id, run_date, capacity) select test.id('f5-next'), a.id, (select min(d)::date from generate_series((now() at time zone 'America/Toronto')::date + 3, (now() at time zone 'America/Toronto')::date + 9, '1 day') d where not exists (select 1 from app.run r where r.area_id = a.id and r.run_date = d::date)), 12 from app.area a where a.slug = 'oakville';
insert into app.advertiser (id, email, phone, business_name, contact_name) values (test.id('f5-new'), 'ned@five-new.example', '+16475550151', 'New Five', 'Ned New'), (test.id('f5-on'), 'olga@five-on.example', '+16475550152', 'On Five', 'Olga On'), (test.id('f5-past'), 'pete@five-past.example', '+16475550153', 'Past Five', 'Pete Past');
insert into app.lead (id, name, email, phone, kind, source, message, wants, status, created_at) values
  (test.id('f5-l-new'), 'Ned New', 'ned@five-new.example', null, 'slot', 'request_form', 'Door hangers please', null, 'new', now() - interval '1 hour'),
  (test.id('f5-l-ask'), 'Ava Asks', 'ava@five-asks.example', '+16475550154', 'contact', 'contact_form', 'Do you deliver in Milton?', null, 'new', now() - interval '1 hour'),
  (test.id('f5-l-game'), 'Gus Game', 'gus@five-game.example', null, 'game', 'discount_game', null, null, 'new', now() - interval '1 hour'),
  (test.id('f5-l-door'), 'Dan Doors', 'dan@five-doors.example', '+16475550155', 'contact', 'contact_form', 'I want to deliver flyers', 'deliver', 'new', now() - interval '1 hour');
insert into app.slot_booking (id, number, public_token, advertiser_id, lead_id, area_id, run_id, slot_type_id, status, quantity, quote_cents, tax_cents, paid_at, artwork_status, proof_status, proof_sent_at, created_at)
  select test.id('f5-b' || n), 'AR-F5' || n, md5('f5' || n) || md5('f5b' || n), test.id(a), case when n = 1 then test.id('f5-l-new') end, r.area_id, r.id, 'flyer', s, 2500, 30000, 3900, case when n > 1 then now() - interval '30 days' end, art, proof, case when proof = 'sent' then now() - interval '4 days' end, now() - interval '30 days' * sign(n - 1) - interval '1 hour'
    from (values (1, 'f5-new', 'requested', 'f5-next', 'missing', 'none'), (2, 'f5-on', 'booked', 'f5-next', 'approved', 'sent'), (3, 'f5-past', 'delivered', 'f5-run', 'approved', 'approved')) v(n, a, s, run, art, proof) join app.run r on r.id = test.id(v.run);
insert into app.chat_conversation (id, token, status, name, email, human_requested_at, visitor_seen_at) select test.id('f5-' || k), md5('f5' || k) || md5('f5c' || k), 'waiting', k, e, now() - interval '25 minutes', now() from (values ('visit', 'vi@five-visit.example'), ('nomail', null), ('asks', 'ned@five-new.example'), ('client', 'Olga@five-on.example')) v(k, e);
insert into app.chat_message (conversation_id, sender, body, at) select id, 'visitor', 'When does my flyer go out?', now() - interval '25 minutes' from app.chat_conversation where id in (select test.id('f5-' || k) from unnest(array['visit', 'nomail', 'asks', 'client']) k);
insert into app.phone_thread (id, phone, unread) values (test.id('f5-t-new'), '+16475550156', 1), (test.id('f5-t-on'), '+16475550152', 1), (test.id('f5-t-past'), '+16475550153', 0), (test.id('f5-t-call'), '+16475550157', 0);
insert into app.phone_message (id, thread_id, direction, at, body) values ('f5-m1', test.id('f5-t-new'), 'in', now() - interval '18 minutes', 'Do you do flyers?'), ('f5-m2', test.id('f5-t-on'), 'in', now() - interval '18 minutes', 'Is my proof ready?');
insert into app.phone_call (id, thread_id, direction, started_at, missed) values ('f5-c1', test.id('f5-t-past'), 'in', now() - interval '16 minutes', true), ('f5-c2', test.id('f5-t-call'), 'in', now() - interval '16 minutes', true);
insert into app.incident (id, kind, body, created_at) values (test.id('f5-inc'), 'missed_doors', 'One street was missed.', now() - interval '2 days');
insert into app.review (id, booking_id, advertiser_id, rating, body, status) values (test.id('f5-rev'), test.id('f5-b3'), test.id('f5-past'), 5, 'Quick and clear.', 'private');
insert into app.referral_partner (id, kind, business_name, code, status) values (test.id('f5-par'), 'print_shop', 'Five Print Shop', 'FIVEPRINT', 'pending');
insert into app.bug_report (id, reporter_id, happened, severity, page_path) values (test.id('f5-bug'), :'sal', 'The five page stays empty after I press the button', 'annoying', '/staff');
insert into app.todo (id, title, kind, role, source, subject_id, created_at) values (test.id('f5-art'), 'Five artwork', 'artwork_missing', 'sales', 'auto', test.id('f5-b2'), now() - interval '3 days'), (test.id('f5-fee'), 'Five fee', 'fee_evidence', 'finance', 'auto', test.id('f5-b2'), now() - interval '1 hour');
update app.slot_booking set artwork_status = 'missing' where id = test.id('f5-b2');

-- every kind of work there was before this release, who had it, and who has it now: before support is on, and after
create temp view f5_work as select r.role, coalesce(r.gone_to, r.role) as agent, w.* from app.agent_role r cross join lateral app._agent_work_for(r.role) w where r.split_from is null or r.enabled;
create function pg_temp.who(p_like text) returns text language sql as $$ select coalesce(string_agg(agent || case when agent <> role then ' (' || role || ')' else '' end, ', ' order by role), 'nobody') from f5_work where ref like p_like $$;
create temp table f5_tasks (n integer, what text, needle text, before text, after text);
insert into f5_tasks values
  (1, 'a visitor in the chat', 'chat:' || test.id('f5-visit') || '%', 'sales', 'sales'), (2, 'a chat with no email', 'chat:' || test.id('f5-nomail') || '%', 'sales', 'sales'), (3, 'somebody with an open request, in the chat', 'chat:' || test.id('f5-asks') || '%', 'sales', 'sales'),
  (4, 'an advertiser with a paid slot, in the chat', 'chat:' || test.id('f5-client') || '%', 'sales', 'support'), (5, 'a text from a new number', 'thread:' || test.id('f5-t-new') || '%', 'sales', 'sales'), (6, 'a missed call from a new number', 'thread:' || test.id('f5-t-call') || '%', 'sales', 'sales'),
  (7, 'a text of an advertiser whose slot is in progress', 'thread:' || test.id('f5-t-on') || '%', 'ops', 'ops'), (8, 'a missed call of an advertiser whose slot was delivered', 'thread:' || test.id('f5-t-past') || '%', 'sales', 'support'),
  (9, 'a slot request', 'booking:' || test.id('f5-b1') || '@%', 'sales', 'sales'), (10, 'an enquiry', 'lead:' || test.id('f5-l-ask') || '%', 'sales', 'sales'), (11, 'a player of the discount game', 'lead:' || test.id('f5-l-game') || '%', 'sales', 'sales'),
  (12, 'somebody who wants to deliver', 'lead:' || test.id('f5-l-door') || '%', 'ops', 'ops'), (13, 'artwork that is missing', test.id('f5-art')::text, 'sales', 'sales'), (14, 'a fee with no proof', test.id('f5-fee')::text, 'finance', 'finance'),
  (15, 'a proof nobody answered', 'booking:' || test.id('f5-b2') || '@%', 'ops', 'ops'), (16, 'an open problem', 'incident:' || test.id('f5-inc') || '@%', 'ops', 'ops'), (17, 'a delivered slot that is not paid in full', 'booking:' || test.id('f5-b3') || '@%', 'finance', 'finance'),
  (18, 'a private review', 'review:' || test.id('f5-rev') || '@%', 'ops (admin)', 'ops (admin)'), (19, 'a partner who waits for approval', 'partner:' || test.id('f5-par') || '@%', 'ops (admin)', 'ops (admin)'), (20, 'the daily check with the new bug reports', 'daily@%', 'ops (admin)', 'ops (admin)');
select test.eq('before support is on: ' || what, pg_temp.who(needle), case when (now() at time zone 'America/Toronto')::time >= time '08:00' or n not in (15, 16, 17, 18, 19, 20) then before else 'nobody' end) from f5_tasks order by n;
select test.eq('no wait has two holders', (select count(*) from (select 1 from f5_work group by source, ref having count(*) > 1) x), 0::bigint);
select app._agent_switch(r, true) from unnest(array['support', 'growth']) r;
select test.eq('with support on: ' || what, pg_temp.who(needle), case when (now() at time zone 'America/Toronto')::time >= time '08:00' or n not in (15, 16, 17, 18, 19, 20) then after else 'nobody' end) from f5_tasks order by n;
select test.eq('and still no wait has two holders', (select count(*) from (select 1 from f5_work group by source, ref having count(*) > 1) x), 0::bigint);
select test.eq('every kind of answer and To do was on that list', (select string_agg(distinct w.kind, ', ') from f5_work w where w.source <> 'routine' and not exists (select 1 from f5_tasks t where w.ref like t.needle)), null);
select test.eq('a kind of work that is new here is a visible decision', (select string_agg(distinct x[1], ',' order by x[1]) from regexp_matches(pg_get_functiondef('app._agent_inbox()'::regprocedure) || pg_get_functiondef('app._agent_work(text)'::regprocedure), '''(chat|text|missed_call|slot_request|game_lead|lead|artwork_missing|fee_evidence|daily|leads|social|page_words|review_asks)''', 'g') x),
  'artwork_missing,chat,daily,fee_evidence,game_lead,lead,leads,missed_call,page_words,review_asks,slot_request,social,text');
select test.ok('the daily checks of Sales, Operations, Finance and the Admin desk stay with them', (select count(distinct x[1]) = 4 and count(*) = 14 from regexp_matches(pg_get_functiondef('app._agent_daily(text)'::regprocedure), 'select ''(sales|ops|finance|admin)'', ''', 'g') x));
select test.eq('a follow-up is for Sales, and one for somebody who wants to deliver for Operations', (select string_agg(distinct r.role, ',') from app.agent_role r cross join lateral app._agent_follow_work(r.role) w where r.role <> 'sales'), null);

-- ---------------------------------------------------------------- the sweep gives an advertiser to support, and a typed email opens no slot
update app.agent_setting set swept_at = null;
select pg_temp.op('sales', 'sweep');
select test.eq('the chat of an advertiser is queued for support alone', (select string_agg(role, ',') from app.agent_item where source_ref like 'chat:' || test.id('f5-client') || '%' and status = 'queued'), 'support');
update app.agent_item set status = 'cancelled' where status = 'queued' and source_ref not like 'chat:' || test.id('f5-client') || '%';
select pg_temp.op('support', 'next') -> 'item' ->> 'id' as it \gset
select test.ok('an email somebody typed opens no slot', pg_temp.msg('support', :'it', 'booking', jsonb_build_object('id', test.id('f5-b2'))) ~ 'another contact');
select pg_temp.use('support', :'it', 'chat', jsonb_build_object('id', test.id('f5-client'))), pg_temp.use('support', :'it', 'facts', '{}');
select test.ok('refused: ' || b, pg_temp.use('support', :'it', 'chat_reply', jsonb_build_object('id', test.id('f5-client'), 'body', b)) ->> 'refused' = 'true') from unnest(array['Please do not pay yet, we look at it first.', 'The second run is free for you.', 'Your slot is booked.', 'We guarantee new customers from this run.']) b;
select test.ok('the plain answer passes', pg_temp.msg('support', :'it', 'chat_reply', jsonb_build_object('id', test.id('f5-client'), 'body', 'Your request page shows the day of your run and your proof. Open it from the link in our emails.')) ~ 'Nothing changed yet');
select test.ok('somebody who wants one more slot goes to Sales', pg_temp.use('support', :'it', 'pass_to', '{"to":"sales","why":"They want a second slot"}')::text ~ 'They have it now');
select test.eq('with the same chat', (select string_agg(role || ' ' || passes, ',') from app.agent_item where source_ref like 'chat:' || test.id('f5-client') || '%' and status = 'queued'), 'sales 1');

-- ---------------------------------------------------------------- who wants to work with us
select test.eq('somebody who wants to deliver, and a customer', (select string_agg(coalesce(app._agent_supply(l), 'customer'), ', ' order by l.name) from app.lead l where l.id in (test.id('f5-l-ask'), test.id('f5-l-door'))), 'customer, somebody who wants to deliver flyers and door hangers for us');
select test.ok('and the item says it', (select detail like 'They want to work with us: somebody who wants to deliver%' from app._agent_work_of('ops') where ref like 'lead:' || test.id('f5-l-door') || '%'));
select pg_temp.item('ops', 'inbox', 'lead:' || test.id('f5-l-door') || '@1') as it \gset
select pg_temp.use('ops', :'it', 'lead', jsonb_build_object('id', test.id('f5-l-door'))), pg_temp.use('ops', :'it', 'facts', '{}');
select pg_temp.use('ops', :'it', 'lead_email', jsonb_build_object('id', test.id('f5-l-door'), 'body', 'Thanks for asking about delivery work. Which days of the week suit you?'), false);
select pg_temp.use('ops', :'it', 'lead_email', jsonb_build_object('id', test.id('f5-l-door'), 'body', 'Thanks for asking about delivery work. Which days of the week suit you?'), true) as mail \gset
select test.eq('Operations answers them, and the button opens the page for people who deliver', (:'mail'::jsonb #>> '{result,mail,0,vars,path}'), '/deliver');
select pg_temp.item('ops', 'inbox', 'lead:' || test.id('f5-l-ask') || '@1') as it \gset
select test.ok('Operations does not answer somebody who wants to advertise', pg_temp.msg('ops', :'it', 'lead', jsonb_build_object('id', test.id('f5-l-ask'))) ~ 'Sales answers them');

-- ---------------------------------------------------------------- whose number is this, after a call
select test.eq('a call from ' || what, (select c.role || ' ' || c.conv || ' ' || coalesce(substring(c.words from 'id ([0-9a-f-]{36})'), '') from app._agent_call_who(phone) c), want) from (values
  ('somebody with a slot in progress', '+16475550152', 'ops thread:' || test.id('f5-t-on') || ' ' || test.id('f5-b2')), ('somebody with a request', '+16475550151', 'sales advertiser:' || test.id('f5-new') || ' ' || test.id('f5-b1')),
  ('somebody whose slot was delivered', '+16475550153', 'support thread:' || test.id('f5-t-past') || ' ' || test.id('f5-b3')), ('somebody who asked us something', '+16475550154', 'sales lead:' || test.id('f5-l-ask') || ' ' || test.id('f5-l-ask')),
  ('somebody who wants to deliver', '+16475550155', 'ops lead:' || test.id('f5-l-door') || ' ' || test.id('f5-l-door')), ('a number we do not know', '+16475550159', null)) v(what, phone, want);
select test.ok('the words name the texts too', (select words ~ ('text_thread, id ' || test.id('f5-t-on')) from app._agent_call_who('+16475550152')));
select pg_temp.item('sales', 'staff') as it \gset
select app._agent_call_steps(jsonb_build_object('event_id', test.id('f5-ev'), 'phone', '+16475550151', 'ended_at', now() - interval '5 minutes', 'summary', 'They asked for the price of flyers.', 'steps', jsonb_build_array('Send the quote'))) ->> 'taken' as taken \gset
select test.eq('the steps of a call become one item of that agent', :'taken' || (select string_agg(' ' || role || ' ' || about_ref, ',') from app.agent_item where source_ref = 'call:' || test.id('f5-ev')), 'true sales advertiser:' || test.id('f5-new'));
select test.eq('a number we do not know stays with people', app._agent_call_steps(jsonb_build_object('event_id', test.id('f5-ev2'), 'phone', '+16475550159', 'ended_at', now(), 'summary', 'They asked about flyers.')) ->> 'why', 'unknown');

-- ---------------------------------------------------------------- the Admin desk
select test.eq('the tools of the Admin desk that do and the ones that only prepare', (select string_agg(tool, ',' order by tool) filter (where not coalesce(preview, true)) || ' | ' || string_agg(tool, ',' order by tool) filter (where coalesce(preview, true)) from app.agent_tool where role = 'admin' and call like '%\_do'),
  'booking_note,bug_note,incident_resolve,lead_status,todo_add,todo_close | review_show');
select test.throws('no seed can free a decision', $$update app.agent_tool set preview = false where role = 'admin' and tool = 'review_show'$$, 'agent_tool_preview');
select pg_temp.item('admin', 'routine', 'daily@f5') as it \gset
select pg_temp.use('admin', :'it', 'bug_report', jsonb_build_object('id', test.id('f5-bug')));
select pg_temp.use('admin', :'it', 'bug_note', jsonb_build_object('id', test.id('f5-bug'), 'note', 'Seen on a narrow screen as well.'), y) from unnest(array[false, true]) y;
select test.eq('a bug report is read, noted and triaged by the desk', (select status || ': ' || admin_notes from app.bug_report where id = test.id('f5-bug')), 'triaged: Seen on a narrow screen as well.');

-- ---------------------------------------------------------------- Growth: at most one new item of each kind a week, drafts and To dos only
delete from app.review where id = test.id('f5-rev');
insert into app.social_plan_post (id, month, channel, day, pillar, format, caption, status) select test.id('f5-s' || n), date_trunc('month', d)::date, 'fivech' || chr(96 + n), d, 'Door hangers', 'photo', 'The first words of this post are weak.', case n when 1 then 'draft' else 'approved' end from (select (now() at time zone 'America/Toronto')::date as d) x, generate_series(1, 2) n;
insert into app.gsc_rewrite_queue (ref, path, reason, impressions, queued_day) values ('/areas/f5', '/areas/f5', 'low_ctr', 900000, current_date);
create temp table f5_growth as select * from app._agent_work('growth');
select test.ok('each item comes once a week', not exists (select 1 from f5_growth where ref <> kind || ':' || to_char((now() at time zone 'America/Toronto')::date, 'IYYY-IW')) and (select count(*) = count(distinct ref) from f5_growth));
select test.eq('on its day, from eight', (select count(*) from f5_growth), (select case when extract(hour from d) < 8 then 0 else least(extract(isodow from d), 4) end from (select now() at time zone 'America/Toronto' as d) x)::bigint);
select test.ok('the page item names the page', (select detail ~ '/areas/f5' from f5_growth where kind = 'page_words')) where exists (select 1 from f5_growth where kind = 'page_words');
select test.ok('the review item names the slot nobody asked about', (select detail ~ 'AR-F53' from f5_growth where kind = 'review_asks')) where exists (select 1 from f5_growth where kind = 'review_asks');
select pg_temp.item('growth', 'routine', 'social:x') as it \gset
select pg_temp.use('growth', :'it', 'social_post', jsonb_build_object('id', test.id('f5-s' || n))) from generate_series(1, 2) n;
create function pg_temp.words(p_item text, p_n integer, p_text text, p_yes boolean default false) returns text language sql as $$ select pg_temp.msg('growth', p_item, 'social_draft', jsonb_build_object('id', test.id('f5-s' || p_n), 'words', p_text), p_yes) $$;
select test.ok('a post a person approved is not rewritten', pg_temp.words(:'it', 2, 'A door hanger stays on the door until somebody reads it.') ~ 'Only a draft');
select test.ok('a post does not say: ' || b, pg_temp.words(:'it', 1, b) !~ 'Nothing changed yet') from unnest(array['Door hangers in Oakville from $149 for every business in town.', 'Save 20% when your business joins the next run in Oakville.', 'The first run is free for every business in Oakville this month.', 'We guarantee new customers from every run we deliver for you.', 'Call us at 416 555 0158 to join the next run in your area.']) b;
select test.ok('a post about the work passes', pg_temp.words(:'it', 1, 'A door hanger stays on the door until somebody reads it. What should yours say first?') ~ 'Nothing changed yet');
select pg_temp.words(:'it', 1, 'A door hanger stays on the door until somebody reads it. What should yours say first?', true);
select test.eq('and still waits for a person', (select status || ' ' || left(caption, 26) from app.social_plan_post where id = test.id('f5-s1')), 'draft A door hanger stays on the');
select test.ok('Growth has no tool that writes to a customer, decides or posts', not exists (select 1 from app.agent_tool where role = 'growth' and (target_key is not null or call like '%\_do' and tool not in ('social_draft', 'todo_add'))));
delete from app.social_plan_post where id in (test.id('f5-s1'), test.id('f5-s2')); delete from app.gsc_rewrite_queue where ref = '/areas/f5';

-- ---------------------------------------------------------------- what we tell advertisers
select test.eq('each figure has a value', (select string_agg(token || ' ' || coalesce(value, 'none'), ', ' order by token) from app._agent_tokens()), 'artwork_due 10 days, artwork_size 25 MB, fewest_doors 500 doors, most_doors 25,000 doors, quote_open 14 days, reply_time within 1 business day, results_first 7 days, run_slots 10 slots, tax 13%');
select set_config('f5.adm', :'adm', false);
create function pg_temp.add(p_ask text, p_answer text) returns text language plpgsql as $$ begin
  return app.agent_desk_do(current_setting('f5.adm')::uuid, 'know_add', jsonb_build_object('topic', 'Five', 'ask', p_ask, 'answer', p_answer)) ->> 'ok'; exception when others then return sqlerrm; end $$;
select test.eq('a plain answer with our own figure goes on', pg_temp.add('How many doors can I order at least?', 'The smallest order is {fewest_doors}. Most businesses start with one area.'), 'true');
select test.ok('the website reads it with today''s figure', app.site_knowledge()::text ~ 'smallest order is [0-9,]+ doors');
select test.ok('an answer with a price stays out', pg_temp.add('What does a flyer slot cost?', 'A flyer slot costs $149 in every area.') <> 'true');
select test.ok('what the website''s own assistant wrote is known as ours', (select count(*) from app._agent_site_said(now() - interval '400 days')) = (select count(*) from app.chat_message where sender not in ('visitor', 'staff') and at > now() - interval '400 days'));
select test.eq('the server calls two of the new functions and no other helper', (select string_agg(p.proname, ',' order by p.proname) from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_agent\_%' or p.proname = 'site_knowledge') and has_function_privilege('service_role', p.oid, 'execute')), '_agent_call_steps,site_knowledge');
update app.agent_role set enabled = false where true; update app.agent_item set status = 'cancelled' where status in ('queued', 'running');
