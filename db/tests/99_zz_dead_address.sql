-- 0159: an email that cannot arrive is a To do for a person, once, and Details to fix lists it.
select test.suite('99_zz_dead_address');
delete from app.notification_outbox;
insert into app.staff (id, email, name, role, owner, active) values ('00000000-0000-4000-8000-00000000159a', 'dead.sam@example.test', 'Sam Dead', 'sales', false, true);
insert into app.advertiser (id, email, contact_name, business_name, phone) values ('00000000-0000-4000-8000-00000000159b', 'gone@example.test', 'Gia Gone', 'Gone Bakery', '416-555-0159'), ('00000000-0000-4000-8000-00000000159c', 'fine@example.test', 'Fay Fine', 'Fine Bakery', '416-555-0160');
insert into app.distributor (id, name, email, phone, rate_per_1000_cents) values ('00000000-0000-4000-8000-00000000159d', 'Dov Door', 'dov.gone@example.test', '416-555-0161', 3000);
select app.email_suppress('Gone@example.test', 'bounce'), app.email_suppress('dov.gone@example.test', 'complaint'), app.email_suppress('fine@example.test', 'unsubscribe');
select test.eq('a bounce is a To do for the right team, an unsubscribe is not', (select string_agg(role || ': ' || title, '; ' order by role) from app.todo where kind = 'email_dead' and done_at is null and subject_id::text like '00000000-0000-4000-8000-00000000159%'),
  'operations: Call or text Dov Door: email to them does not arrive; sales: Call or text Gone Bakery: email to them does not arrive');
select app.email_queue('gone@example.test', 'advertiser_quote_ready', 'Your quote is ready', '<p>x</p>', 'x', 'transactional');
select test.eq('one To do while it is open', (select count(*)::integer from app.todo where kind = 'email_dead' and subject_id = '00000000-0000-4000-8000-00000000159b'), 1);
update app.todo set done_at = now() where kind = 'email_dead' and subject_id = '00000000-0000-4000-8000-00000000159b';
select app.email_queue('gone@example.test', 'advertiser_proof_ready', 'Your proof is ready', '<p>x</p>', 'x', 'transactional');
select app.email_queue('gone@example.test', 'advertiser_holiday_greeting', 'Hello', '<p>x</p>', 'x', 'marketing', 'https://u.example.test');
select test.eq('the next email that cannot go names itself', (select string_agg(title, '; ') from app.todo where kind = 'email_dead' and done_at is null and subject_id = '00000000-0000-4000-8000-00000000159b'), 'Call or text Gone Bakery: they did not get the email "Your proof is ready"');
select test.ok('their page lists it', (app.door('00000000-0000-4000-8000-00000000159a', 'aal2', 'staff_read', 'advertiser', '{"id": "00000000-0000-4000-8000-00000000159b"}') -> 'data_checks') @> '[{"key": "advertiser_email"}]');
select test.ok('an address that only unsubscribed is fine', not app.data_issues_of('advertiser', '00000000-0000-4000-8000-00000000159c') @> '[{"key": "advertiser_email"}]');
select test.throws('no reminder by email to them', $$select app.door('00000000-0000-4000-8000-00000000159a', 'aal2', 'staff_do', 'data_check_remind', '{"id": "00000000-0000-4000-8000-00000000159b"}')$$, 'does not arrive');
update app.advertiser set email = 'new.gone@example.test' where id = '00000000-0000-4000-8000-00000000159b';
select test.eq('a new address closes it', (select count(*)::integer from app.todo where kind = 'email_dead' and done_at is null and subject_id = '00000000-0000-4000-8000-00000000159b'), 0);
delete from app.notification_outbox;
