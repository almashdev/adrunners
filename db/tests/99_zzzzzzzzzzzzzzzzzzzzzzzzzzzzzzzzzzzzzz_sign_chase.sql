-- 0227: a document to sign is chased until it is signed (REQ-112). The kit tests the days; here is what AdRunners adds.
select test.suite('sign chase');
select test.mk_staff('sc_ops', 'ops');
create function pg_temp.make(p_name text, p_email text, p_days integer) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into app.sign_doc (title, status, desk, file_key, file_sha256, bytes, pages, sent_key, sent_sha256, sent_at, created_by)
    values ('Route agreement', 'sent', 'ops', 'sign/2027/01/' || gen_random_uuid() || '.pdf', repeat('a', 64), 9, 1, 'sign/2027/01/' || gen_random_uuid() || '.pdf', repeat('b', 64), now() - make_interval(days => p_days), test.id('staff:sc_ops')) returning id into v;
  insert into app.sign_doc_signer (doc_id, place, name, email, told_at, told_count, link_until) values (v, 0, p_name, p_email, now() - make_interval(days => p_days), 1, now() + interval '14 days');
  return v;
end $$;
insert into app.advertiser (business_name, contact_name, email, person_only) values ('Sample Quiet', 'Quin Quiet', 'sc-quiet@example.test', true);
create temp table sc (k text primary key, id uuid);
insert into sc values ('wes', pg_temp.make('Wes Waits', 'sc-wes@example.test', 2)), ('quiet', pg_temp.make('Quin Quiet', 'sc-quiet@example.test', 2)), ('terms', pg_temp.make('Tom Terms', 'sc-tom@example.test', 2));
with d as (insert into app.distributor (name, email, status, rate_per_1000_cents) values ('Tom Terms', 'sc-tom@example.test', 'active', 7000) returning id) insert into app.program_terms_doc (distributor_id, version, doc_id) select d.id, 1, sc.id from d, sc where sc.k = 'terms';
create function pg_temp.run() returns text language sql as $$ select coalesce(string_agg((m ->> 'code') || ' ' || (m ->> 'to'), ', ' order by m ->> 'to'), '') from jsonb_array_elements(app.sign_docs_chase()) m where m ->> 'to' like 'sc-%' $$;
create function pg_temp.todo(p_k text) returns text language sql as $$ select string_agg(t.role || ' ' || (t.done_at is null), ',') from app.todo t join sc on sc.k = p_k and t.url = '/staff/documents/' || sc.id where t.title like 'Call %is not signed yet' $$;
select test.eq('after two days a reminder; program terms have their own', pg_temp.run(), 'document_reminder sc-wes@example.test');
select test.eq('no automatic email to somebody only a person writes to: a call for Operations', pg_temp.todo('quiet'), 'ops true');
select test.eq('once a day', pg_temp.run(), '');
update app.sign_doc_signer set told_count = 4, told_at = now() - interval '4 days' where doc_id = (select id from sc where k = 'wes');
select test.eq('after the last reminder no more emails', pg_temp.run(), '');
select test.eq('and one To do to call', pg_temp.todo('wes'), 'ops true');
update app.sign_doc_signer set signed_at = now() where doc_id = (select id from sc where k = 'wes');
select test.eq('signed: it closes by itself', pg_temp.todo('wes'), 'ops false');
