-- 0199: Sales calls a lead before the first email or quote. Answering is free, an Admin and the agents go on without it (almash REQ-150).
select test.suite('call first');
insert into app.staff (id, email, name, role, active) values (test.id('cf:sal'), 'cf-sal@example.test', 'Sol Sales', 'sales', true), (test.id('cf:two'), 'cf-two@example.test', 'Tam Sales', 'sales', true),
  (test.id('cf:ops'), 'cf-ops@example.test', 'Oda Ops', 'ops', true), (test.id('cf:adm'), 'cf-adm@example.test', 'Ade Admin', 'admin', true);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('cf:' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.area (id, slug, name, headline, intro, meta_title, meta_description) values (test.id('cf:area'), 'cf-area', 'Callsville', 'h', 'i', 't', 'd');
insert into app.run (id, area_id, run_date, capacity) values (test.id('cf:run'), test.id('cf:area'), app.today() + 40, 50);
-- one lead with its request: a phone number of its own each time
create function pg_temp.mk(p_key text, p_n int, p_source text default 'website') returns void language plpgsql as $$ begin
  insert into app.advertiser (id, email, contact_name) values (test.id('cf:a' || p_key), 'cf-' || p_key || '@people.example.test', 'Cleo ' || p_key);
  insert into app.lead (id, name, email, phone, source, kind, advertiser_id) values (test.id('cf:l' || p_key), 'Cleo ' || p_key, 'cf-' || p_key || '@people.example.test', '+1416555' || lpad((100 + p_n)::text, 4, '0'), p_source, 'slot_request', test.id('cf:a' || p_key));
  insert into app.slot_booking (id, advertiser_id, lead_id, slot_type_id, status, quantity, run_id, industry_id) select test.id('cf:b' || p_key), test.id('cf:a' || p_key), test.id('cf:l' || p_key), 'door_hanger', 'requested', 2500, test.id('cf:run'), 'other'; end $$;
create function pg_temp.need(p_key text, p_who text default 'sal') returns text language sql as $$ select app.lead_call_first(test.id('cf:l' || p_key), test.id('cf:' || p_who)) ->> 'need' $$;
create function pg_temp.mail(p_who text, p_id text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'lead_email', jsonb_build_object('id', p_id, 'subject', 'Your door hangers', 'body', 'Hello, here is what we can do.', 'html', '<p>x</p>', 'text', 'x')) $$;
create function pg_temp.quote(p_who text, p_key text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'booking_quote', jsonb_build_object('id', test.id('cf:b' || p_key), 'amount', '400')) $$;
select pg_temp.mk(k, n::int) from unnest(array['one', 'two', 'quote', 'adm', 'mail', 'chat', 'text', 'src', 'no', 'cust', 'out', 'auto', 'ask']) with ordinality x(k, n) where k <> 'src';
select pg_temp.mk('src', 30, 'email');

-- the first email and the first quote wait for the call
select test.eq('a lead with a number is called first', pg_temp.need('one'), 'call');
select test.throws('no email before the call', format('select pg_temp.mail(''sal'', %L)', test.id('cf:lone')), 'Call this person before the first email or quote');
select test.throws('nor through the inbox', format('select pg_temp.mail(''sal'', %L)', 'inbox:lead:' || test.id('cf:lone')), 'Call this person before');
select test.throws('nor through the page of the advertiser', format('select pg_temp.mail(''sal'', %L)', 'inbox:customer:' || test.id('cf:aone')), 'Call this person before');
select test.throws('no quote before the call', 'select pg_temp.quote(''sal'', ''quote'')', 'Call this person before');
select test.throws('no question by email before the call', format('select pg_temp.d(''sal'', ''staff_do'', ''booking_info_ask'', %L)', jsonb_build_object('id', test.id('cf:bask'), 'note', 'Which month?')), 'Call this person before');
select test.throws('Operations waits for Sales', 'select pg_temp.quote(''ops'', ''quote'')', 'Sales calls this person');
select test.ok('looking at the quote email is free', pg_temp.d('sal', 'staff_read', 'quote_preview', jsonb_build_object('id', test.id('cf:bquote'), 'amount', '400')) is not null);
update app.lead set email = null where id = test.id('cf:ltwo');
select test.ok('an address may be added before the call', pg_temp.d('sal', 'staff_do', 'lead_email_add', jsonb_build_object('id', test.id('cf:ltwo'), 'email', 'cf-two@people.example.test')) is not null);
select test.eq('the list and the request say what is missing', (select x -> 'call_first' ->> 'need' from jsonb_array_elements(pg_temp.d('sal', 'staff_read', 'leads')) x where x ->> 'id' = test.id('cf:lone')::text)
  || ' ' || (pg_temp.d('sal', 'staff_read', 'booking', jsonb_build_object('id', test.id('cf:bquote'))) -> 'call_first' ->> 'need'), 'call call');

-- the call, answered or not, takes the lead and opens both
select pg_temp.d('sal', 'staff_do', 'lead_outcome', jsonb_build_object('id', test.id('cf:lone'), 'result', 'no_answer', 'again', '1440')), pg_temp.d('sal', 'staff_do', 'lead_outcome', jsonb_build_object('id', test.id('cf:lquote'), 'result', 'reached'));
select test.eq('no answer counts too, and the lead is theirs', coalesce(pg_temp.need('one'), 'free') || ' ' || (select owner_id = test.id('cf:sal') from app.lead where id = test.id('cf:lone')), 'free true');
select test.eq('the email goes', pg_temp.mail('sal', test.id('cf:lone')::text) ->> 'ok', 'true');
select test.eq('the quote goes', pg_temp.quote('sal', 'quote') ->> 'ok', 'true');
select test.eq('and then Operations may send a new one', pg_temp.quote('ops', 'quote') ->> 'ok', 'true');

-- a call on the shared line counts; the lead still has to be taken
insert into app.phone_thread (id, phone) values (test.id('cf:tout'), (select app.phone_e164(phone) from app.lead where id = test.id('cf:lout'))) on conflict do nothing;
insert into app.phone_call (id, thread_id, direction, started_at) select 'cf-call', id, 'out', now() from app.phone_thread where phone = (select app.phone_e164(phone) from app.lead where id = test.id('cf:lout'));
select test.eq('called on the line, not taken yet', pg_temp.need('out'), 'take');
select pg_temp.d('sal', 'staff_do', 'lead_take', jsonb_build_object('id', test.id('cf:lout')));
select test.ok('taken: free', pg_temp.need('out') is null);
update app.lead set owner_id = test.id('cf:two') where id = test.id('cf:lask');
select test.ok('a colleague''s lead names the colleague', app.lead_call_first(test.id('cf:lask'), test.id('cf:sal')) ->> 'words' like 'This lead is with Tam Sales%');

-- an Admin and the agents
select test.eq('an Admin goes on without', pg_temp.quote('adm', 'adm') ->> 'ok', 'true');
select test.ok('no agent is ever held back', not exists (select 1 from app.agent_role r where app.lead_call_first(test.id('cf:lmail'), r.staff_id) is not null) and exists (select 1 from app.agent_role));

-- a person who wrote is answered at once
insert into app.inbound_mail (message_id, from_address, to_address, received_at, status) values ('cf-auto', 'cf-auto@people.example.test', 'hello@example.test', now(), 'system');
update app.inbound_mail set automated = true where message_id = 'cf-auto';
insert into app.inbound_mail (message_id, from_address, to_address, received_at, status) values ('cf-mail', 'cf-mail@people.example.test', 'hello@example.test', now(), 'waiting');
insert into app.chat_conversation (email, last_visitor_at) values ('cf-chat@people.example.test', now());
insert into app.phone_thread (phone) select app.phone_e164(phone) from app.lead where id = test.id('cf:ltext') on conflict do nothing;
insert into app.phone_message (id, thread_id, direction, at, body) select 'cf-text', id, 'in', now(), 'How much for 5,000?' from app.phone_thread where phone = (select app.phone_e164(phone) from app.lead where id = test.id('cf:ltext'));
select test.eq('an email, a chat, a text and an email that made the lead: all free. A machine''s answer is no message', (select string_agg(coalesce(pg_temp.need(k), 'free'), ' ' order by n) from unnest(array['mail', 'chat', 'text', 'src', 'auto']) with ordinality x(k, n)), 'free free free free call');
select test.eq('and it goes', pg_temp.mail('sal', test.id('cf:lmail')::text) ->> 'ok', 'true');

-- no number, a customer, somebody who wants to deliver
update app.lead set phone = null where id = test.id('cf:ltwo');
select test.ok('no number: free', pg_temp.need('two') is null);
insert into app.slot_booking (advertiser_id, slot_type_id, status, quantity) values (test.id('cf:acust'), 'door_hanger', 'delivered', 2500);
select test.ok('a customer already: free', pg_temp.need('cust') is null);

-- they asked us not to call
select test.throws('Operations does not set it', format('select pg_temp.d(''ops'', ''staff_do'', ''lead_no_call'', %L)', jsonb_build_object('id', test.id('cf:lno'))), 'Sales does this');
select pg_temp.d('sal', 'staff_do', 'lead_no_call', jsonb_build_object('id', test.id('cf:lno')));
select test.eq('kept on the lead, written in its notes, and the lead is theirs', (select no_call || ' ' || (owner_id = test.id('cf:sal')) || ' ' || (select count(*) from app.note n where n.subject_id = l.id and n.body like 'They asked us not to call%') from app.lead l where id = test.id('cf:lno')), 'true true 1');
select test.ok('the email and the quote are free', pg_temp.need('no') is null);
select test.throws('and nobody calls them', format('select pg_temp.d(''sal'', ''staff_read'', ''call_target'', %L)', jsonb_build_object('kind', 'lead', 'id', test.id('cf:lno'))), 'asked us not to call');
select test.throws('from the request neither', format('select pg_temp.d(''adm'', ''staff_read'', ''call_target'', %L)', jsonb_build_object('kind', 'booking', 'id', test.id('cf:bno'))), 'asked us not to call');
select pg_temp.d('sal', 'staff_do', 'lead_no_call', jsonb_build_object('id', test.id('cf:lno'), 'on', false));
select test.eq('taken back: the call is first again', pg_temp.need('no'), 'call');
