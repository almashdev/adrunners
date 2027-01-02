-- 0208: what one of the team asks an agent to send goes out, and no agent writes first in the evening or at night (platform REQ-150).
select test.suite('agents asked and evening');
insert into app.staff (id, email, name, role, active) values (gen_random_uuid(), 'sol.seller@example.test', 'Sol Seller', 'sales', true) returning id as sol \gset
insert into app.staff (id, email, name, role, active) values (gen_random_uuid(), 'sid.seller@example.test', 'Sid Seller', 'sales', true) returning id as sid \gset
insert into app.staff (id, email, name, role, active) values (gen_random_uuid(), 'amy.admin@example.test', 'Amy Admin', 'admin', true) returning id as amy \gset
update app.agent_role set enabled = true where role in ('sales', 'ops');
insert into app.lead (name, email, message, kind, owner_id) values ('Olga Owned', 'olga@example.test', 'Hello', 'contact', :'sol') returning id as lead \gset
insert into app.agent_item (role, source, source_ref, title, status, asked_by) values ('sales', 'staff', 'ask:olga', 'Write to Olga ' || :'lead', 'running', :'sol') returning id as item \gset
-- what the agent is told about a message, without "Preview it first"
create function pg_temp.asks(p_item uuid, p_tool text, p_args jsonb) returns text language sql as $$
  select coalesce(v ->> 'message', 'sent') from (select app._agent_call(r, e, p_tool, p_args, false) as v from app.agent_item e join app.agent_role r on r.role = e.role where e.id = p_item) q $$;
create function pg_temp.mail(p_item uuid, p_lead text) returns text language sql as $$
  select case when x like 'Nothing changed yet%' then 'goes' else x end from pg_temp.asks(p_item, 'lead_email', jsonb_build_object('id', p_lead, 'body', 'Hello, thank you for your message to us.')) x $$;
select pg_temp.asks(:'item', 'lead', jsonb_build_object('id', :'lead')), pg_temp.asks(:'item', 'facts', '{}');
select test.eq('a seller asks about a lead of their own', pg_temp.mail(:'item', :'lead'), 'goes');
-- the agent wrote four times and a colleague wrote an hour ago: what a person asks still goes
insert into app.note (subject_kind, subject_id, author, body, at) values ('lead', :'lead', :'sol', 'Emailed: Hello Olga', now() - interval '1 hour');
insert into app.agent_item (role, source, source_ref, title, status) values ('sales', 'routine', 'lead:' || :'lead' || '@follow-1-1', 'x', 'done') returning id as old \gset
insert into app.agent_call (item_id, tool, hash, target, state, at) select :'old', 'lead_email', md5('olga' || n), :'lead', 'done', now() + n * interval '1 second' from generate_series(1, 4) n;
select test.eq('also when we wrote often', pg_temp.mail(:'item', :'lead'), 'goes');
update app.agent_item set asked_by = :'sid' where id = :'item';
select test.ok('a colleague''s lead stays theirs', pg_temp.mail(:'item', :'lead') like 'That lead was not found%');
update app.agent_item set asked_by = :'amy' where id = :'item';
select test.eq('an Admin may ask about every lead', pg_temp.mail(:'item', :'lead'), 'goes');
insert into app.email_suppression (address, reason) values ('olga@example.test', 'complaint');
select test.ok('who wants no email of ours gets none, whoever asks', pg_temp.mail(:'item', :'lead') <> 'goes');
delete from app.email_suppression where address = 'olga@example.test';
-- by itself the agent keeps both rules
update app.agent_item set source = 'todo', asked_by = null where id = :'item';
update app.lead set owner_id = null where id = :'lead';
select test.ok('by itself it stops after four', pg_temp.mail(:'item', :'lead') <> 'goes');

-- the evening
create function pg_temp.toronto(p text) returns timestamptz language sql as $$ select ('2027-01-05 ' || p)::timestamp at time zone 'America/Toronto' $$;
select test.eq('nine to eight in Toronto is the day', concat_ws(' ', app._agent_day(pg_temp.toronto('08:59')), app._agent_day(pg_temp.toronto('09:00')), app._agent_day(pg_temp.toronto('19:59')), app._agent_day(pg_temp.toronto('20:00')), app._agent_day(pg_temp.toronto('03:00'))), 'f t t f f');
insert into app.advertiser (id, email, contact_name) values (test.id('ev:adv'), 'eve@sampleevening.example', 'Eve Evening');
insert into app.slot_booking (id, number, public_token, advertiser_id, slot_type_id, status, quantity, created_at) values (test.id('ev:book'), 'AR-77013', md5('ev') || md5('book'), test.id('ev:adv'), 'door_hanger', 'requested', 2500, now() - interval '3 days');
insert into app.agent_item (role, source, source_ref, title, status) values ('sales', 'routine', 'booking:' || test.id('ev:book') || '@2027-01-05', 'Remind AR-77013', 'running') returning id as ev \gset
create function pg_temp.remind(p_item uuid) returns text language sql as $$ select case when x like 'Nothing changed yet%' then 'goes' else left(x, 14) end from (select pg_temp.asks(p_item, 'booking_email', jsonb_build_object('id', test.id('ev:book'), 'body', 'Hello Eve, we work on your request.')) as x) q $$;
-- the hour of this run is set for the test, and given back at its end
select pg_get_functiondef('app._agent_day(timestamptz)'::regprocedure) as day_fn \gset
create or replace function app._agent_day(p_now timestamptz default now()) returns boolean language sql stable set search_path = pg_catalog, pg_temp as 'select true';
select pg_temp.asks(:'ev', 'booking', jsonb_build_object('id', test.id('ev:book')));
select test.eq('by day a reminder goes', pg_temp.remind(:'ev'), 'goes');
select test.ok('and is on the list', (now() at time zone 'America/Toronto')::time < time '08:00' or exists (select 1 from app._agent_work('sales') where ref like 'booking:' || test.id('ev:book') || '@%'));
create or replace function app._agent_day(p_now timestamptz default now()) returns boolean language sql stable set search_path = pg_catalog, pg_temp as 'select false';
select test.eq('in the evening it does not', pg_temp.remind(:'ev'), 'It is evening.');
select test.ok('nor is it on the list', not exists (select 1 from app._agent_work('sales') where ref like 'booking:' || test.id('ev:book') || '@%'));
update app.agent_item set source = 'staff', source_ref = 'ask:eve', asked_by = :'sol', title = 'Write about ' || test.id('ev:book') where id = :'ev';
select test.eq('what one of the team asks goes at any hour', pg_temp.remind(:'ev'), 'goes');
update app.agent_item set source = 'inbox', source_ref = 'booking:' || test.id('ev:book') || '@1', asked_by = null where id = :'ev';
select test.eq('and so does an answer to who wrote', pg_temp.remind(:'ev'), 'goes');
:day_fn;
-- what was stopped or waits in the evening is made again in the morning
update app.agent_item set source = 'routine', source_ref = 'booking:ev@2027-01-05', status = 'done', finished_at = pg_temp.toronto('20:05') where id = :'ev';
insert into app.agent_item (role, source, source_ref, kind, title, status) values ('sales', 'todo', 'ev-todo', 'artwork_missing', 'x', 'queued'), ('ops', 'routine', 'run:ev@2027-01-05', 'daily', 'x', 'queued');
select app._agent_follow_watch(pg_temp.toronto('20:10'));
select test.eq('the stopped one has another name, the waiting one is gone, a check of our own stays',
  (select string_agg(regexp_replace(source_ref, '(@evening)-\d+', '\1'), ' ' order by source_ref) from app.agent_item where source_ref like 'booking:ev@%' or source_ref in ('ev-todo', 'run:ev@2027-01-05')), 'booking:ev@2027-01-05@evening run:ev@2027-01-05');
select test.ok('the helpers are not for the browser or the server', not has_function_privilege('service_role', 'app._agent_day(timestamptz)', 'execute') and not has_function_privilege('anon', 'app._agent_asked_for(uuid)', 'execute'));
