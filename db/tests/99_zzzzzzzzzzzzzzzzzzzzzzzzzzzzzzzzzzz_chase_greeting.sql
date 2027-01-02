-- 0227: documents to sign are chased (never the program terms, which have their own reminders), distributors get the holiday
-- greeting with the words only, and the chat says "available". The kit tests its own parts.
select test.suite('99_chase_greeting');
delete from app.notification_outbox;
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-000000009271', 'chase-ops@example.test', 'Ola Ops', 'ops', false);
create function pg_temp.doc(p_name text) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into app.sign_doc (created_by, title, status, desk, file_key, file_sha256, bytes, pages, sent_key, sent_sha256, sent_at)
  values ('00000000-0000-0000-0000-000000009271', 'Agreement for ' || p_name, 'sent', 'ops', 'sign/2027/01/' || gen_random_uuid() || '.pdf', repeat('a', 64), 100, 1,
    'sign/2027/01/' || gen_random_uuid() || '.pdf', repeat('a', 64), '2027-03-01 15:00+00') returning id into v;
  insert into app.sign_doc_signer (doc_id, place, name, email, told_at, told_count, link_until) values (v, 0, p_name, lower(split_part(p_name, ' ', 1)) || '@sign.example.ca', '2027-03-01 15:00+00', 1, '2027-03-15 15:00+00');
  return v;
end $$;
create temp table d (key text primary key, id uuid);
insert into d values ('plain', pg_temp.doc('Pat Plain')), ('terms', pg_temp.doc('Tess Terms'));
insert into app.distributor (id, name, email, status, rate_per_1000_cents) values ('00000000-0000-0000-0000-000000009272', 'Tess Terms', 'tess@sign.example.ca', 'ended', 1000);
insert into app.program_terms_doc (distributor_id, version, doc_id) values ('00000000-0000-0000-0000-000000009272', 1, (select id from d where key = 'terms'));

create temp table one as select app.sign_docs_chase('2027-03-02 15:00+00') as v;
select test.eq('nothing the day after', (select jsonb_array_length(v) from one), 0);
create temp table two as select app.sign_docs_chase('2027-03-03 15:00+00') as v;
select test.eq('two days after: one reminder, and none for the program terms', (select string_agg((m ->> 'code') || ' ' || (m ->> 'to'), ', ') from two, jsonb_array_elements(v) m), 'document_reminder pat@sign.example.ca');
-- the reminder is stamped with the real clock; put it on the day of the run
update app.sign_doc_signer set told_at = '2027-03-03 15:00+00' where doc_id = (select id from d where key = 'plain');
select test.eq('a second run that day sends nothing', jsonb_array_length(app.sign_docs_chase('2027-03-03 16:00+00')), 0);
update app.sign_doc_signer set told_count = 4, told_at = '2027-03-11 15:00+00' where doc_id = (select id from d where key = 'plain');
select app.sign_docs_chase('2027-03-15 15:00+00');
select test.eq('after the last reminder: one To do for the desk', (select count(*)::integer from app.todo where kind = 'sign_doc' and done_at is null and title like 'Call Pat Plain:%'), 1);
update app.sign_doc set status = 'withdrawn', withdrawn_at = now() where id = (select id from d where key = 'plain');
select test.eq('withdrawn: the To do closes', (select count(*)::integer from app.todo where kind = 'sign_doc' and done_at is null and title like 'Call Pat Plain:%'), 0);

-- ---- the holiday greeting to distributors
update app.greeting_settings set enabled = true where id;
select app.text_stops_set('[]');
insert into app.distributor (name, email, status, rate_per_1000_cents) values ('Dee Deliver', 'dee@greet27.example.ca', 'active', 1000), ('Pia Paused', 'pia@greet27.example.ca', 'paused', 1000),
  ('Gus Gone', 'gus@greet27.example.ca', 'ended', 1000), ('Una Unsub', 'una@greet27.example.ca', 'active', 1000), ('Tam Team', 'chase-ops@example.test', 'active', 1000);
insert into app.email_suppression (address, reason) values ('una@greet27.example.ca', 'unsubscribe');
select test.eq('those we work with now, without the team or a test address', (select string_agg(split_part(name, ' ', 1), ' ' order by name) from app.greeting_partners() where email like '%greet27%' or email = 'chase-ops@example.test'), 'Dee Pia Una');
select app.greeting_open('2029-10-08 15:00+00');
select test.eq('one who unsubscribed is not greeted', (select string_agg(email, ' ' order by email) from app.greeting_send where email like '%greet27%'), 'dee@greet27.example.ca pia@greet27.example.ca');
create temp table nxt as select x from jsonb_array_elements(app.greeting_next(200, '2029-10-08 15:00+00')) x where x ->> 'email' like '%greet27%';
select test.eq('the words only: a partner, no code, no points', (select string_agg((x ->> 'partner') || ' ' || (x -> 'offer')::text || ' ' || (x ->> 'points'), ', ') from nxt), 'true {} 0, true {} 0');
select test.ok('it goes to the outbox as marketing, once', (select bool_and(app.greeting_queue((x ->> 'run_id')::uuid, x ->> 'email', 'Happy Thanksgiving', 'h', 't', 'https://ads.example.test/u', '2029-10-08 15:00+00')) from nxt));
select test.eq('and waits there to be sent', (select count(*)::integer from app.notification_outbox where to_address like '%greet27%' and category = 'marketing' and status = 'queued'), 2);
select test.ok('two days between offers has one answer under both names', not app.marketing_rested('dee@greet27.example.ca', '2029-10-09 15:00+00') and app.marketing_rested('dee@greet27.example.ca', '2029-10-12 15:00+00'));

-- ---- the chat
select test.ok('a person is available, never free', pg_get_functiondef('app.chat_waits(timestamptz)'::regprocedure) like '%Nobody on the team is available right this minute%');
