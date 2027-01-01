-- Every email a customer sends is answered like a form, and new leads are taken in a minute (platform REQ-142). The kit's own test covers the rules;
-- here: this business's own tables.
select test.suite('emails answered');
insert into app.advertiser (id, email, contact_name, business_name) values (test.id('em:adv'), 'gail@em-guest.example', 'Gail Guest', 'Guest Bakery');
insert into app.slot_booking (id, number, public_token, advertiser_id, slot_type_id, status, quantity) values (test.id('em:book'), 'AR-77001', md5('em') || md5('book'), test.id('em:adv'), 'door_hanger', 'requested', 2500);
create function pg_temp.mail(p_id text, p_from text, p_subject text, p_words text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbox_mail_in(jsonb_build_object('message_id', p_id, 'from', p_from, 'name', 'Mia Mail', 'to', 'hello@desk.example.test', 'subject', p_subject, 'body', p_words, 'words', p_words, 'received_at', now()) || p_more) $$;
create function pg_temp.lead(p_id text) returns uuid language sql as $$ select lead_id from app.inbound_mail where message_id = p_id $$;
create function pg_temp.note(p_id text) returns text language sql as $$ select string_agg(n.body, ' ') from app.note n where n.subject_kind = 'lead' and n.subject_id = pg_temp.lead(p_id) $$;
-- the work of the agent of this kind, for one lead. A lead is taken after one minute
create function pg_temp.taken(p_id text) returns boolean language sql as $$ select exists (select 1 from app._agent_work('sales') w where w.source = 'inbox' and split_part(w.ref, '@', 1) = 'lead:' || pg_temp.lead(p_id)) $$;

select test.eq('a stranger''s email is a new lead', pg_temp.mail('<em1>', 'new@em-mail.example', 'A question', 'Do you work on Sundays?'), 'filed');
select test.eq('with their name, address and words', (select concat_ws('|', name, email, message, status, source) from app.lead where id = pg_temp.lead('<em1>')), 'Mia Mail|new@em-mail.example|A question' || E'\n\n' || 'Do you work on Sundays?|new|email');
select test.ok('not taken in the first minute', not pg_temp.taken('<em1>'));
update app.lead set created_at = now() - interval '61 seconds' where id = pg_temp.lead('<em1>');
select test.ok('taken after it', pg_temp.taken('<em1>'));
select test.eq('the same email again changes nothing', pg_temp.mail('<em1>', 'new@em-mail.example', 'A question', 'Do you work on Sundays?'), 'repeat');
update app.lead set status = 'contacted', last_contact_at = now() where id = pg_temp.lead('<em1>');
select pg_temp.mail('<em2>', 'new@em-mail.example', 'Re: A question', 'And on Mondays?');
update app.lead set created_at = now() - interval '2 minutes' where id = pg_temp.lead('<em2>');
select test.ok('they write again after our answer: it is taken too', pg_temp.lead('<em2>') <> pg_temp.lead('<em1>') and pg_temp.taken('<em2>'));
select test.eq('a pitch gets no answer', pg_temp.mail('<em3>', 'sam@em-pitch.example', 'SEO', 'First page of Google', '{"why": "pitch"}') || coalesce(pg_temp.lead('<em3>')::text, ''), 'set aside');
select test.eq('an email gives no consent to marketing', (select count(*) from app.contact_consent where email = 'new@em-mail.example')::int, 0);
select pg_temp.mail('<em4>', 'gail@em-guest.example', 'Re: AR-77001', 'Can I change the time?');
select test.ok('somebody who names their own request: the desk opens it', pg_temp.note('<em4>') like '%They name AR-77001. Open it first.');
select pg_temp.mail('<em5>', 'new@em-mail.example', 'AR-77001', 'What was agreed?');
select test.ok('somebody else who names it is told nothing', pg_temp.note('<em5>') like '%tell them nothing about it%' and pg_temp.note('<em5>') not like '%Open it%');
select pg_temp.mail('<em6>', 'gail@em-guest.example', 'Hello', 'It is me');
select test.ok('without a number the desk sees which are theirs', pg_temp.note('<em6>') like '%Theirs: %AR-77001%');
select test.eq('Sales has one To do for the two emails of one person', (select count(*) from app.todo where kind = 'lead_reply' and role = 'sales' and (subject_id in (pg_temp.lead('<em4>'), pg_temp.lead('<em6>'))) and done_at is null), 1::bigint);
-- the inbox counts it as an email only, and it waits from the moment the email came
select pg_temp.mail('<inbox-since>', 'since@mail-answer.example', 'Question', 'How many doors does one run reach?', '{"received_at":"2027-01-01T10:00:00Z"}');
select test.eq('an email is no form in the inbox, and it waits from its own time', (select string_agg(o.channel, ',') || ' ' || bool_and(o.in_at = '2027-01-01T10:00:00Z') from app._inbox_own(array['lead:' || pg_temp.lead('<inbox-since>')]) o), 'email true');
