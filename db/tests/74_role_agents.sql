-- REQ-050: one agent for every staff role. The kit's own check first (every role has an agent, every tool works in its role, no tool
-- moves money), then AdRunners: who waits is listed for one role and leaves the list when answered, each role finishes one piece of
-- work through app.agent_op, and an agent's account is never treated as a person.
select test.suite('74_role_agents');
select test.mk_staff('ag_adm', 'admin'), test.mk_staff('ag_sal', 'sales'), test.mk_staff('ag_fin', 'finance');
create function pg_temp.i(p text) returns uuid language sql immutable as $$ select ('00000000-0000-4000-8000-00000000' || p)::uuid $$;

-- the records the samples in docs/agents/agents.json name, each one waiting for an answer or a check
insert into app.run (id, area_id, run_date, capacity) select pg_temp.i('a005'), a.id, (select min(d)::date from generate_series(current_date + 75, current_date + 400, '1 day') d where not exists (select 1 from app.run r where r.area_id = a.id and r.run_date = d::date)), 12
  from app.area a where a.slug = 'oakville';
insert into app.advertiser (id, email, phone, business_name, contact_name) values
  (pg_temp.i('a008'), 'jo@sampleplumbing.example', '+14165550181', 'Sample Plumbing', 'Jo Sample'),
  (pg_temp.i('b008'), 'kim@samplebakery.example', '+14165550182', 'Sample Bakery', 'Kim Baker');
insert into app.lead (id, name, email, kind, source, message, advertiser_id, status, created_at) values
  (pg_temp.i('b002'), 'Jo Sample', 'jo@sampleplumbing.example', 'slot', 'request_form', 'Door hangers in Oakville please', pg_temp.i('a008'), 'new', now() - interval '30 minutes'),
  (pg_temp.i('a002'), 'Lee Query', 'lee@samplegym.example', 'contact', 'contact_form', 'Do you deliver in Burlington?', null, 'new', now() - interval '40 minutes');
insert into app.slot_booking (id, number, public_token, advertiser_id, lead_id, area_id, run_id, slot_type_id, industry_id, status, quantity, config, estimate_cents)
  select pg_temp.i('a001'), 'AR-AG001', repeat('7', 64), pg_temp.i('a008'), pg_temp.i('b002'), r.area_id, r.id, 'door_hanger', (select id from app.industry where active and id <> 'other' order by id limit 1), 'requested', 2500, '{"service": "shared"}', 40000
  from app.run r where r.id = pg_temp.i('a005');
insert into app.slot_booking (id, number, public_token, advertiser_id, area_id, run_id, slot_type_id, status, quantity, quote_cents, tax_cents, paid_at, terms_accepted_at)
  select pg_temp.i('b001'), 'AR-AG002', repeat('8', 64), pg_temp.i('b008'), r.area_id, r.id, 'flyer', 'booked', 2500, 30000, 3900, now(), now() from app.run r where r.id = pg_temp.i('a005');
insert into app.chat_conversation (id, name, email, status, human_requested_at, visitor_seen_at) values
  (pg_temp.i('a003'), 'Vic Visitor', 'vic@samplespa.example', 'waiting', now() - interval '20 minutes', now()),
  (pg_temp.i('b003'), 'Kim Baker', 'kim@samplebakery.example', 'waiting', now() - interval '25 minutes', now());
insert into app.chat_message (conversation_id, sender, body, at) values (pg_temp.i('a003'), 'visitor', 'Which areas do you cover?', now() - interval '20 minutes'),
  (pg_temp.i('b003'), 'visitor', 'When do I get my proof?', now() - interval '25 minutes');
insert into app.phone_thread (id, phone, unread) values (pg_temp.i('a004'), '+14165550183', 1), (pg_temp.i('b004'), '+14165550182', 0);
insert into app.phone_message (id, thread_id, direction, at, body) values ('ag-m1', pg_temp.i('a004'), 'in', now() - interval '18 minutes', 'Hi, how much for flyers?');
insert into app.phone_call (id, thread_id, direction, started_at, missed) values ('ag-c1', pg_temp.i('b004'), 'in', now() - interval '16 minutes', true);
insert into app.distributor (id, name, rate_per_1000_cents) values (pg_temp.i('a006'), 'Sample Distributor', 6000);
insert into app.distributor_drop (distributor_id, run_id, drop_on, doors, rate_per_1000_cents, proof, status, recorded_by, confirmed_by, confirmed_at)
  values (pg_temp.i('a006'), pg_temp.i('a005'), current_date - 9, 1000, 6000, 'Photos on file', 'confirmed', test.id('staff:ag_sal'), test.id('staff:ag_adm'), now() - interval '8 days');
insert into app.referral_partner (id, kind, business_name, code, status) values (pg_temp.i('a007'), 'print_shop', 'Sample Print Shop', 'AGSAMPLE', 'active');
insert into app.slot_booking (id, number, public_token, advertiser_id, slot_type_id, status, quantity, quote_cents, tax_cents, paid_at, referral_partner_id) values (pg_temp.i('b011'), 'AR-AG003', repeat('6', 64), pg_temp.i('b008'), 'flyer', 'delivered', 2500, 10000, 1300, now(), pg_temp.i('a007'));
insert into app.payment (reference, kind, status, amount_cents, captured_cents, method, recorded_by) values ('AR-AG003', 'manual', 'succeeded', 11300, 11300, 'etransfer', test.id('staff:ag_fin'));
update app.referral_earning set status = 'approved', approved_at = now() - interval '8 days' where booking_id = pg_temp.i('b011');
insert into app.incident (id, kind, body, created_at) values (pg_temp.i('a009'), 'missed_doors', 'One street was missed.', now() - interval '2 days');
insert into app.todo (id, title, kind, source, created_at) values (pg_temp.i('a00a'), 'Call the printer', 'manual', 'staff', now() - interval '3 days');
insert into app.payment (id, reference, kind, status, amount_cents, captured_cents, method, recorded_by) values (test.id('pay:ag'), 'AR-AG002', 'manual', 'succeeded', 33900, 33900, 'etransfer', test.id('staff:ag_fin'));
insert into app.bank_line (id, line_on, amount_cents, description, fingerprint, added_by) values (pg_temp.i('a00b'), (now() at time zone 'America/Toronto')::date, 33900, 'E-TRF', 'ag-line-1', test.id('staff:ag_fin'));
insert into app.booking_fee (id, booking_id, kind, amount_cents, created_at) values (pg_temp.i('a00c'), pg_temp.i('b001'), 'cancellation', 5000, now() - interval '1 hour');
select app.fee_evidence_refresh(pg_temp.i('a00c'));
update app.todo set created_at = now() - interval '30 minutes' where kind = 'fee_evidence' and subject_id = pg_temp.i('a00c');
insert into app.review (id, booking_id, advertiser_id, rating, body, status) values (pg_temp.i('a00d'), pg_temp.i('b001'), pg_temp.i('b008'), 5, 'Quick and clear.', 'private');
insert into app.payment_dispute (dispute_id, payment_id, status, amount_cents, evidence_due_at) values ('dp_sample', test.id('pay:ag'), 'needs_response', 33900, now() + interval '5 days');
create temp table ag_was as select key, value from app.setting where key = 'phone';
update app.setting set value = '"+14165550100"' where key = 'phone';

select set_config('agents.roles', 'admin,finance,ops,sales', false);
\ir ../../node_modules/@almash/kit/src/sql/checks/role-agents.sql

-- ---------------------------------------------------------------- what waits, for one role each
create function pg_temp.waits(p_ref text) returns text language sql as $$
  select string_agg(r.role, ',' order by r.role) from app.agent_role r, lateral (select 1 from app._agent_work(r.role) w where w.ref like p_ref || '%') x $$;
select test.eq('a new visitor in the live chat waits for Sales', pg_temp.waits('chat:' || pg_temp.i('a003')), 'sales');
select test.eq('an advertiser with a paid slot waits for Operations', pg_temp.waits('chat:' || pg_temp.i('b003')), 'ops');
select test.eq('a text from a new number waits for Sales', pg_temp.waits('thread:' || pg_temp.i('a004')), 'sales');
select test.eq('a missed call from an advertiser with a paid slot waits for Operations', pg_temp.waits('thread:' || pg_temp.i('b004')), 'ops');
select test.eq('a slot request waits for Sales', pg_temp.waits('booking:' || pg_temp.i('a001')), 'sales');
select test.eq('and not a second time as a lead', pg_temp.waits('lead:' || pg_temp.i('b002')), null);
select test.eq('an enquiry waits for Sales', pg_temp.waits('lead:' || pg_temp.i('a002')), 'sales');
select test.eq('a fee without proof waits for Finance', (select string_agg(r.role, ',') from app.agent_role r, lateral app._agent_work(r.role) w where w.source = 'todo' and w.kind = 'fee_evidence' and w.detail like '%' || pg_temp.i('a00c') || '%'), 'finance');
select test.eq('a To do with no role stays with people', (select count(*) from app.agent_role r, lateral app._agent_work(r.role) w where w.ref = pg_temp.i('a00a')::text), 0::bigint);
select test.ok('the detail names the record and the tool', (select bool_and(w.detail like '%id ' || split_part(split_part(w.ref, '@', 1), ':', 2) || '%') from app.agent_role r, lateral app._agent_work(r.role) w where w.source = 'inbox'));
select test.ok('the daily check of Finance names the bank line, the dispute, the distributor and the partner',
  (select d.detail like '%' || pg_temp.i('a00b') || '%' and d.detail like '%dp_sample%' and d.detail like '%' || pg_temp.i('a006') || '%' and d.detail like '%' || pg_temp.i('a007') || '%' from app._agent_daily('finance') d));
select test.ok('the daily check of Operations names the open incident', (select d.detail like '%' || pg_temp.i('a009') || '%' from app._agent_daily('ops') d));
select test.ok('the daily check of the Admin counts the private review', (select d.title like '%reviews%' from app._agent_daily('admin') d));
update app.lead set email = 'lee@example.com' where id = pg_temp.i('a002');
select test.eq('a test contact never reaches an agent', pg_temp.waits('lead:' || pg_temp.i('a002')), null);
update app.lead set email = 'lee@samplegym.example', created_at = now() - interval '5 minutes' where id = pg_temp.i('a002');
select test.eq('a wait of 5 minutes is left to people', pg_temp.waits('lead:' || pg_temp.i('a002')), null);
update app.lead set created_at = now() - interval '15 days' where id = pg_temp.i('a002');
select test.eq('a wait of 15 days is too old', pg_temp.waits('lead:' || pg_temp.i('a002')), null);
update app.lead set created_at = now() - interval '40 minutes' where id = pg_temp.i('a002');

-- ---------------------------------------------------------------- one piece of work a role, as the runner does it
create function pg_temp.op(p_role text, p_op text, p jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(md5(p_role) || md5(p_role), p_op, p) $$;
create function pg_temp.call(p_role text, p_id text, p_tool text, p jsonb, p_confirm boolean default false) returns jsonb language sql as $$
  select pg_temp.op(p_role, 'call', jsonb_build_object('id', p_id, 'tool', p_tool, 'args', p, 'confirm', p_confirm)) $$;
select test.eq('an agent that is off gets no work', pg_temp.op('sales', 'next') ->> 'error', 'This agent is switched off.');
insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed)
  select distinct r.staff_id, ps.section_id, 1, 1, 10000, true from app.agent_role r join app.academy_path p on r.role = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code;
update app.agent_role set enabled = true;
update app.agent_setting set swept_at = null;
select test.ok('the sweep queues what waits', (pg_temp.op('sales', 'sweep') ->> 'queued')::integer >= 7);
select test.eq('one wait is queued once', (select count(*) from app.agent_item where source_ref like 'chat:' || pg_temp.i('a003') || '@%'), 1::bigint);

-- Sales: the slot request gets its quote. The other items of this role step aside, so the item under test comes first
update app.agent_item set priority = 5 where role = 'sales';
update app.agent_item set priority = 1 where source_ref like 'booking:' || pg_temp.i('a001') || '@%';
create temp table s_item as select pg_temp.op('sales', 'next') r;
select test.ok('Sales gets the slot request with its brief and the rules', (select r -> 'item' ->> 'title' like '%AR-AG001' and length(r ->> 'brief') > 1500 and length(r ->> 'rules') > 1500 from s_item));
create temp table s_id as select r -> 'item' ->> 'id' id from s_item;
select test.ok('no quote before the booking is read', (select pg_temp.call('sales', id, 'quote_send', jsonb_build_object('id', pg_temp.i('a001'), 'note', 'For Oakville.')) ->> 'message' like 'Check our records first%' from s_id));
select test.eq('Sales reads the request', (select pg_temp.call('sales', id, 'booking', jsonb_build_object('id', pg_temp.i('a001'))) -> 'result' ->> 'number' from s_id), 'AR-AG001');
select test.eq('the preview shows the price of the site', (select pg_temp.call('sales', id, 'quote_send', jsonb_build_object('id', pg_temp.i('a001'), 'note', 'Door hangers for the Oakville run you asked for.')) -> 'would_answer' ->> 'quote_cents_before_hst' from s_id), '40000');
select test.eq('and changes nothing', (select status from app.slot_booking where id = pg_temp.i('a001')), 'requested');
select test.eq('the same call confirmed sends it', (select pg_temp.call('sales', id, 'quote_send', jsonb_build_object('id', pg_temp.i('a001'), 'note', 'Door hangers for the Oakville run you asked for.'), true) -> 'result' ->> 'ok' from s_id), 'true');
select test.eq('the request is quoted', (select status || ':' || quote_cents from app.slot_booking where id = pg_temp.i('a001')), 'quoted:40000');
select test.eq('the lead is contacted', (select status from app.lead where id = pg_temp.i('b002')), 'contacted');
select test.eq('the request waits no more', pg_temp.waits('booking:' || pg_temp.i('a001')), null);
select test.eq('one message a person an item', (select pg_temp.call('sales', id, 'booking_email', jsonb_build_object('id', pg_temp.i('a001'), 'body', 'Your quote is in your email now.')) ->> 'refused' from s_id), 'true');
select test.eq('Sales has no refund tool', (select pg_temp.call('sales', id, 'refund_ask', '{}') ->> 'message' from s_id), 'That tool is not one of yours. Hand back if a person must do it.');
select test.eq('Sales finishes', (select pg_temp.op('sales', 'finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'Quoted AR-AG001.')) ->> 'status' from s_id), 'done');

-- Sales: the enquiry, by email: the site gets the mail to queue, a note keeps the words, and a second one the same day is refused
create temp table l_id as select app._agent_enqueue('sales', 'staff', null, 'ask', 'Answer the enquiry', null, 1)::text id;
update app.agent_item set status = 'running', claimed_at = now() where id::text = (select id from l_id);
select pg_temp.call('sales', id, 'lead', jsonb_build_object('id', pg_temp.i('a002'))), pg_temp.call('sales', id, 'facts', '{}') from l_id;
select test.ok('an email address never goes out in a message', (select pg_temp.call('sales', id, 'lead_email', jsonb_build_object('id', pg_temp.i('a002'), 'body', 'Write to us at hello@adrunners.example any time.')) ->> 'message' like 'A message never carries%' from l_id));
select test.ok('a promise the business never makes is refused', (select pg_temp.call('sales', id, 'lead_email', jsonb_build_object('id', pg_temp.i('a002'), 'body', 'We guarantee new customers from this run.')) ->> 'message' like 'This business never says that%' from l_id));
create temp table l_out as select pg_temp.call('sales', id, 'lead_email', jsonb_build_object('id', pg_temp.i('a002'), 'body', 'Yes, we deliver in Burlington. Send a slot request to see the open runs.')) p,
  pg_temp.call('sales', id, 'lead_email', jsonb_build_object('id', pg_temp.i('a002'), 'body', 'Yes, we deliver in Burlington. Send a slot request to see the open runs.'), true) d from l_id;
select test.eq('the site is told which email to queue', (select d -> 'result' -> 'mail' -> 0 ->> 'code' || ' ' || (d -> 'result' -> 'mail' -> 0 ->> 'to') from l_out), 'advertiser_answer lee@samplegym.example');
select test.ok('a note keeps the words', exists (select 1 from app.note where subject_kind = 'lead' and subject_id = pg_temp.i('a002') and body like 'Emailed: Yes, we deliver%'));
select test.eq('the enquiry waits no more', pg_temp.waits('lead:' || pg_temp.i('a002')), null);
select test.throws('one email a day to a person', format($$select app._agent_own((select staff_id from app.agent_role where role = 'sales'), 'lead_email', '{"id": "%s", "body": "Here is one more message for you today."}')$$, pg_temp.i('a002')), 'already emailed');
select pg_temp.op('sales', 'finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'Answered.')) from l_id;

-- A message goes only to somebody this item is about, and a read that found nothing is no record
create temp table x_id as select app._agent_enqueue('sales', 'staff', null, 'ask', 'Look at the open leads', null, 1)::text id;
update app.agent_item set status = 'running', claimed_at = now() where id::text = (select id from x_id);
select pg_temp.call('sales', id, 'lead', jsonb_build_object('id', pg_temp.i('a002'))), pg_temp.call('sales', id, 'facts', '{}') from x_id;
select test.ok('no email to a person nobody read', (select pg_temp.call('sales', id, 'lead_email', jsonb_build_object('id', pg_temp.i('b002'), 'body', 'Send a slot request to see the open runs.')) ->> 'message' like 'You have not read%' from x_id));
select pg_temp.call('sales', id, 'lead', jsonb_build_object('id', pg_temp.i('b002'))) from x_id;
select test.eq('after reading that lead it can be written to', (select pg_temp.call('sales', id, 'lead_email', jsonb_build_object('id', pg_temp.i('b002'), 'body', 'Send a slot request to see the open runs.')) ->> 'preview' from x_id), 'true');
select pg_temp.op('sales', 'finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'Looked.')) from x_id;

-- Operations: the chat of an advertiser with a paid slot, then a person takes the chat over
update app.agent_item set priority = 5 where role = 'ops';
update app.agent_item set priority = 1 where source_ref like 'chat:' || pg_temp.i('b003') || '@%';
create temp table o_id as select pg_temp.op('ops', 'next') -> 'item' ->> 'id' id;
select test.ok('Operations reads the chat with the bookings of its person', (select (pg_temp.call('ops', id, 'chat', jsonb_build_object('id', pg_temp.i('b003'))) -> 'result' -> 'our_records')::text like '%AR-AG002%' from o_id));
select test.ok('a date needs the booking read first', (select pg_temp.call('ops', id, 'chat_reply', jsonb_build_object('id', pg_temp.i('b003'), 'body', 'Your run goes out on Friday.')) ->> 'message' like 'Check our records first: read booking%' from o_id));
select test.eq('the answer is previewed', (select pg_temp.call('ops', id, 'chat_reply', jsonb_build_object('id', pg_temp.i('b003'), 'body', 'We send the proof after your artwork is in. Please upload it on your request page.')) ->> 'preview' from o_id), 'true');
select test.eq('and sent', (select pg_temp.call('ops', id, 'chat_reply', jsonb_build_object('id', pg_temp.i('b003'), 'body', 'We send the proof after your artwork is in. Please upload it on your request page.'), true) -> 'result' ->> 'sent_by' from o_id), 'chat');
select test.eq('the advertiser reads it from the team', (select x ->> 'staff' from jsonb_array_elements(app.chat_messages_json(pg_temp.i('b003'), 0, false)) x where x ->> 'body' like 'We send the proof%'), 'The team');
select test.eq('the chat waits no more', pg_temp.waits('chat:' || pg_temp.i('b003')), null);
select test.eq('Operations hands back what a person decides', (select pg_temp.op('ops', 'finish', jsonb_build_object('id', id, 'result', 'hand_back', 'summary', 'Answered. The proof of AR-AG002 must be made.')) ->> 'status' from o_id), 'handed_back');
select test.eq('the To do says what the agent found and opens the chat', (select role || ' ' || kind || ' ' || url || ' ' || detail from app.todo where source = 'agent_handback:ops:chat:' || pg_temp.i('b003')), 'ops agent_handback /staff/chat Answered. The proof of AR-AG002 must be made.');
select test.eq('no agent takes that To do', (select count(*) from app.agent_role r, lateral app._agent_work(r.role) w where w.kind = 'agent_handback'), 0::bigint);
select app.chat_staff_do(test.id('staff:ag_sal'), 'reply', jsonb_build_object('id', pg_temp.i('b003'), 'body', 'Sam here, I make it now.'));
select test.eq('a person can take over a chat an agent answered', (select sender || ':' || staff_id from app.chat_message where conversation_id = pg_temp.i('b003') order by id desc limit 1), 'staff:' || test.id('staff:ag_sal'));

-- Finance: the fee gets its proof
update app.agent_item set priority = 5 where role = 'finance';
update app.agent_item set priority = 1 where role = 'finance' and kind = 'fee_evidence' and detail like '%' || pg_temp.i('a00c') || '%';
create temp table f_id as select pg_temp.op('finance', 'next') -> 'item' ->> 'id' id;
select pg_temp.call('finance', id, 'evidence', jsonb_build_object('id', pg_temp.i('a00c'))), pg_temp.call('finance', id, 'booking', jsonb_build_object('id', pg_temp.i('b001'))) from f_id;
select pg_temp.call('finance', id, 'evidence_note', jsonb_build_object('id', pg_temp.i('a00c'), 'note', 'The advertiser asked to cancel on the request page and the terms were accepted.')), pg_temp.call('finance', id, 'evidence_note', jsonb_build_object('id', pg_temp.i('a00c'), 'note', 'The advertiser asked to cancel on the request page and the terms were accepted.'), true) from f_id;
select test.eq('Finance gives the fee its proof', (select evidence_state from app.booking_fee where id = pg_temp.i('a00c')), 'ok');
select test.ok('its To do is closed', not exists (select 1 from app.todo where kind = 'fee_evidence' and subject_id = pg_temp.i('a00c') and done_at is null));
select pg_temp.call('finance', id, 'reconciliation', '{}'), pg_temp.call('finance', id, 'line_match', jsonb_build_object('id', pg_temp.i('a00b'))), pg_temp.call('finance', id, 'line_match', jsonb_build_object('id', pg_temp.i('a00b')), true) from f_id;
select test.eq('Finance matches the one clear bank line', (select status || ':' || match_id from app.bank_line where id = pg_temp.i('a00b')), 'matched:' || test.id('pay:ag'));
select test.eq('Finance writes to nobody', (select count(*) from app.agent_tool where role = 'finance' and body_key is not null), 0::bigint);
select test.throws('and cannot by its own tools either', $$select app._agent_own((select staff_id from app.agent_role where role = 'finance'), 'booking_email', '{}')$$, 'not available');
select test.eq('Finance finishes', (select pg_temp.op('finance', 'finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'Proof noted.')) ->> 'status' from f_id), 'done');

-- Admin: prepares and never does
create temp table a_id as select app._agent_enqueue('admin', 'routine', 'daily@test', 'daily', d.title, d.detail, 1)::text id from app._agent_daily('admin') d;
select test.eq('the Admin agent gets the daily check', (select pg_temp.op('admin', 'next') -> 'item' ->> 'id'), (select id from a_id));
select pg_temp.call('admin', id, 'reviews', '{}') from a_id;
select test.eq('it previews showing a review', (select pg_temp.call('admin', id, 'review_show', jsonb_build_object('id', pg_temp.i('a00d'), 'status', 'published')) ->> 'preview' from a_id), 'true');
select test.eq('it can never do it', (select pg_temp.call('admin', id, 'review_show', jsonb_build_object('id', pg_temp.i('a00d'), 'status', 'published'), true) ->> 'message' from a_id), 'This agent can only preview. Hand back with the preview, so a person does it.');
select test.eq('the review stays private', (select status from app.review where id = pg_temp.i('a00d')), 'private');
-- money To dos: the engine refuses those named after a payout, refund or deposit (by kind or source), our own guard the rest; between them, all
create temp table money_todo as select k.*, gen_random_uuid() as id from (values ('distributor_payout', 'auto', 'engine'), ('referral_payout', 'auto', 'engine'), ('payout_bank', 'auto', 'engine'), ('cancel_refund', 'auto', 'engine'),
  ('manual', 'payout_wallet', 'engine'), ('dispute', 'auto', 'own'), ('balance_overdue', 'auto', 'own'), ('paid_not_booked', 'auto', 'own')) k (kind, source, guard);
insert into app.todo (id, title, kind, role, source) select id, 'Money: ' || kind, kind, 'admin', source from money_todo;
select test.eq('a To do about ' || m.kind || ' (' || m.source || ') is closed by a person', case when x.msg like 'This To do is about money%' then 'engine' when x.msg like 'A person closes this%' then 'own' else x.msg end, m.guard)
  from money_todo m, a_id, lateral (select pg_temp.call('admin', a_id.id, 'todo_close', jsonb_build_object('id', m.id)) ->> 'message' as msg) x;
select test.eq('and stays open', (select count(*)::int from app.todo t join money_todo m on m.id = t.id where t.done_at is null), 8);
delete from app.todo where id in (select id from money_todo);
insert into app.todo (id, title, kind, role, source) values (pg_temp.i('a00f'), 'Call the printer', 'manual', null, 'staff');
select test.eq('another To do passes both guards', (select pg_temp.call('admin', id, 'todo_close', jsonb_build_object('id', pg_temp.i('a00f'))) ->> 'preview' from a_id), 'true');
delete from app.todo where id = pg_temp.i('a00f');
select pg_temp.op('admin', 'finish', jsonb_build_object('id', id, 'result', 'hand_back', 'summary', 'One review can be shown.')) from a_id;
select test.ok('an Admin gets the To do', exists (select 1 from app.todo where source = 'agent_handback:admin:daily' and role = 'admin' and url = '/staff/agents' and done_at is null));

-- ---------------------------------------------------------------- the Agents page
select test.eq('an Admin sees every agent', (select jsonb_array_length(app.agent_overview(test.id('staff:ag_adm')) -> 'roles')), 4);
select test.eq('Sales asks its own agent', app.agent_desk_do(test.id('staff:ag_sal'), 'ask', '{"role": "sales", "title": "Check AR-AG001"}') ->> 'ok', 'true');
select test.throws('and no other', $$select app.agent_desk_do(test.id('staff:ag_sal'), 'ask', '{"role": "finance", "title": "Check AR-AG001"}')$$, 'your own role');
select test.throws('only an Admin switches an agent', $$select app.agent_desk_do(test.id('staff:ag_sal'), 'switch', '{"role": "sales", "on": false}')$$, 'administrators');

-- ---------------------------------------------------------------- an agent is not a person
select test.ok('no digest for an agent', app.digest_due('morning')::text not like '%agents.invalid%' and app.digest_due('eod')::text not like '%agents.invalid%');
select test.ok('no staff email for an agent', app.staff_emails('admin', 'sales', 'ops', 'finance')::text not like '%agents.invalid%');
select test.ok('no agent in the staff list, the academy report and the hub', app.admin_settings()::text not like '%agents.invalid%' and app.learn_admin(test.id('staff:ag_adm'))::text not like '%Agent: %'
  and not exists (select 1 from internal_api.staff s join app.agent_role r on r.staff_id::text = s.staff_id));
select app.alert_raise('site_health', 'Agent test', 'A person must see this.', '/staff');
select test.ok('no alert waits for an agent', exists (select 1 from app.alert where title = 'Agent test') and not exists (select 1 from app.alert a join app.agent_role r on r.staff_id = a.staff_id));
create temp table ag_card as select app.card_payment_refused('{"key": "ag-card", "reference": "AR-AG001", "what": "a slot", "reason": "declined", "url": "/staff"}') r;
select test.ok('a refused card is told to people only', (select (r ->> 'alerted')::boolean and jsonb_array_length(r -> 'to') > 0 and r::text not like '%agents.invalid%' from ag_card)
  and not exists (select 1 from app.alert a join app.agent_role r on r.staff_id = a.staff_id));
select test.eq('no lead belongs to an agent', (select count(*) from app.lead l join app.agent_role r on r.staff_id = l.owner_id), 0::bigint);
select test.eq('no email waits for an agent', (select count(*) from app.notification_outbox o where to_jsonb(o)::text like '%agents.invalid%'), 0::bigint);

-- the later files start from a site with no waiting work of this one
update app.agent_role set enabled = false;
delete from app.agent_item;
delete from app.payment_dispute where dispute_id = 'dp_sample';
delete from app.bank_line where id = pg_temp.i('a00b');
update app.chat_conversation set status = 'closed', closed_at = now() where id in (pg_temp.i('a003'), pg_temp.i('b003'));
update app.phone_thread set unread = 0 where id in (pg_temp.i('a004'), pg_temp.i('b004'));
update app.setting s set value = w.value from ag_was w where s.key = w.key;
