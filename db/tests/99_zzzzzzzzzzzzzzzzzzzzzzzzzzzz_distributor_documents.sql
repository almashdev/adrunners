-- 0192: a distributor sends a document, staff approve it or send it back, and its end date is watched (almash REQ-150).
select test.suite('distributor documents');
insert into app.staff (id, email, name, role, active) values (test.id('dd:ops'), 'dd-ops@example.test', 'Oda Ops', 'ops', true), (test.id('dd:fin'), 'dd-fin@example.test', 'Fay Finance', 'finance', true),
  (test.id('dd:sal'), 'dd-sal@example.test', 'Sol Sales', 'sales', true), (test.id('dd:adm'), 'dd-adm@example.test', 'Ade Admin', 'admin', true);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('dd:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.hash(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
insert into app.distributor (id, name, email, status, rate_per_1000_cents, link_hash) values (test.id('dd:one'), 'Dee One', 'dd-one@example.test', 'active', 7500, pg_temp.hash(repeat('1a', 32))), (test.id('dd:two'), 'Dan Two', 'dd-two@example.test', 'active', 7500, pg_temp.hash(repeat('1b', 32))),
  (test.id('dd:end'), 'Eve End', 'dd-end@example.test', 'ended', 7500, pg_temp.hash(repeat('1c', 32)));
select id as ins from app.distributor_doc_kind where name = 'Insurance' \gset
select id as form from app.distributor_doc_kind where name = 'Signed form' \gset
create function pg_temp.send(p_link text, p_kind text, p_file text, p_end date default null) returns jsonb language sql as $$
  select app.distributor_doc_add(repeat('1' || p_link, 32), jsonb_build_object('kind', p_kind, 'ends_on', p_end, 'storage_key', 'distributor-documents/' || p_file, 'content_type', 'application/pdf', 'bytes', 1000, 'sha256', pg_temp.hash(p_file))) $$;

-- what is asked before a byte is read
select test.eq('a link that is not good, one that ended, a kind we do not know, no end date, an end date that is past, and a good one', concat_ws(' ', app.distributor_doc_ask(repeat('1f', 32), jsonb_build_object('kind', :'ins')), app.distributor_doc_ask(repeat('1c', 32), jsonb_build_object('kind', :'ins')),
  app.distributor_doc_ask(repeat('1a', 32), '{"kind": "x"}'), app.distributor_doc_ask(repeat('1a', 32), jsonb_build_object('kind', :'ins')), app.distributor_doc_ask(repeat('1a', 32), jsonb_build_object('kind', :'ins', 'ends_on', app.today() - 1)),
  app.distributor_doc_ask(repeat('1a', 32), jsonb_build_object('kind', :'form'))), 'gone gone kind end ended ok');

-- sent: it waits, Operations hear it, and the To do opens the row
select pg_temp.send('a', :'ins', 'one', app.today() + 90) ->> 'id' as one \gset
select test.eq('one waits, with one To do for Operations that opens it', (select status from app.distributor_doc where id = :'one') || ' ' || (select role || ' ' || url from app.todo where kind = 'distributor_document' and subject_id = :'one' and done_at is null), 'waiting ops /staff/distributors/' || test.id('dd:one') || '?doc=' || :'one' || '#doc-' || :'one');
select test.eq('the alert reaches Operations and Admin, not Sales or Finance', (select string_agg(distinct s.role, ' ' order by s.role) from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'distributor_document' and a.staff_id in (test.id('dd:ops'), test.id('dd:fin'), test.id('dd:sal'), test.id('dd:adm'))), 'admin ops');
select test.eq('the same file again is the same document', pg_temp.send('a', :'ins', 'one', app.today() + 90) ->> 'state', 'same');
select test.eq('their page shows it, without who looks at it', (select (x -> 'docs' -> 0 ->> 'status') || ' ' || (x -> 'docs' -> 0 ? 'opened') from (select app.distributor_portal(repeat('1a', 32)) -> 'documents' as x) q), 'waiting false');
select test.eq('another distributor sees none of it', jsonb_array_length(app.distributor_portal(repeat('1b', 32)) -> 'documents' -> 'docs'), 0);

-- the file: who may open it, and the log
select test.ok('they open their own, Operations open it, nobody else', app.distributor_doc_file(:'one', repeat('1a', 32)) is not null and app.distributor_doc_file(:'one', null, test.id('dd:ops')) is not null
  and app.distributor_doc_file(:'one', repeat('1b', 32)) is null and app.distributor_doc_file(:'one', repeat('1f', 32)) is null and app.distributor_doc_file(:'one') is null and app.distributor_doc_file(:'one', null, test.id('dd:fin')) is null and app.distributor_doc_file(:'one', null, test.id('dd:sal')) is null);
select test.eq('each opening is one line: theirs and ours', (select count(*) || ' ' || count(staff_id) from app.distributor_doc_open where doc_id = :'one'), '2 1');
select test.eq('Operations read the documents on the page of the distributor, Finance do not', (pg_temp.d('ops', 'staff_read', 'distributor', jsonb_build_object('id', test.id('dd:one'))) ? 'documents') || ' ' || (pg_temp.d('fin', 'staff_read', 'distributor', jsonb_build_object('id', test.id('dd:one'))) ? 'documents'), 'true false');

-- sent back with the reason
select test.throws('Finance do not answer it', format('select pg_temp.d(''fin'', ''ops_do'', ''distributor_doc_act'', %L)', jsonb_build_object('id', :'one', 'what', 'approve')), 'operations staff');
select test.throws('Sales neither', format('select pg_temp.d(''sal'', ''ops_do'', ''distributor_doc_act'', %L)', jsonb_build_object('id', :'one', 'what', 'approve')), 'operations staff');
select test.throws('a no needs its reason', format('select pg_temp.d(''ops'', ''ops_do'', ''distributor_doc_act'', %L)', jsonb_build_object('id', :'one', 'what', 'return')), 'Say what is missing');
select pg_temp.d('ops', 'ops_do', 'distributor_doc_act', jsonb_build_object('id', :'one', 'what', 'return', 'reason', 'The end date is cut off.')) as back \gset
select test.eq('one email with the reason and their own link', (:'back'::jsonb #>> '{mail,0,code}') || ' ' || (:'back'::jsonb #>> '{mail,0,to}') || ' ' || (:'back'::jsonb #>> '{mail,0,vars,reason}') || ' ' || ((app.distributor_by_token(:'back'::jsonb #>> '{mail,0,vars,token}')).id = test.id('dd:one')), 'distributor_document_returned dd-one@example.test The end date is cut off. true');
select test.eq('the To do is done', (select count(*) from app.todo where subject_id = :'one' and done_at is null), 0::bigint);
select test.throws('answered once', format('select pg_temp.d(''adm'', ''ops_do'', ''distributor_doc_act'', %L)', jsonb_build_object('id', :'one', 'what', 'approve')), 'answered already');

-- the new one takes its place and is approved
select pg_temp.send('a', :'ins', 'two', app.today() + 20) ->> 'id' as two \gset
select test.eq('what came back is replaced', (select status from app.distributor_doc where id = :'one'), 'replaced');
select test.throws('the day it ends is not in the past', format('select pg_temp.d(''ops'', ''ops_do'', ''distributor_doc_act'', %L)', jsonb_build_object('id', :'two', 'what', 'approve', 'ends_on', app.today() - 1)), 'has ended');
select pg_temp.d('ops', 'ops_do', 'distributor_doc_act', jsonb_build_object('id', :'two', 'what', 'approve', 'ends_on', app.today() + 25)) #>> '{mail,0,code}' as said \gset
select test.eq('approved, with the day as staff read it', :'said' || ' ' || (select ends_on - app.today() from app.distributor_doc where id = :'two'), 'distributor_document_approved 25');

-- the end is near: the distributor first, then Operations, each once
select test.eq('the distributor is reminded', (select string_agg(m ->> 'code', ' ') from jsonb_array_elements(app.job_distributor_docs() -> 'mail') m where m ->> 'to' = 'dd-one@example.test'), 'distributor_document_ending');
select test.eq('once, and Operations not yet', (select count(*) from jsonb_array_elements(app.job_distributor_docs() -> 'mail') m where m ->> 'to' = 'dd-one@example.test') || ' ' || (select count(*) from app.todo where kind = 'distributor_document_ending' and subject_id = :'two'), '0 0');
select app.job_distributor_docs(app.today() + 19), app.job_distributor_docs(app.today() + 19);
select test.eq('a week before the end: one To do for Operations', (select count(*) || ' ' || min(role) from app.todo where kind = 'distributor_document_ending' and subject_id = :'two' and done_at is null), '1 ops');
select pg_temp.send('a', :'ins', 'three', app.today() + 400) ->> 'id' as three \gset
select test.eq('the old one counts until the new one is approved', (select status from app.distributor_doc where id = :'two'), 'approved');
select pg_temp.d('ops', 'ops_do', 'distributor_doc_act', jsonb_build_object('id', :'three', 'what', 'approve'));
select test.eq('then it is replaced and the To do is done', (select status from app.distributor_doc where id = :'two') || ' ' || (select count(*) from app.todo where kind = 'distributor_document_ending' and done_at is null and subject_id = :'two'), 'replaced 0');
select pg_temp.send('b', :'form', 'four');
select test.ok('a form that does not end keeps no end date', (select ends_on is null from app.distributor_doc where sha256 = pg_temp.hash('four')));

-- the kinds
select test.throws('Sales do not change the list', $$select pg_temp.d('sal', 'ops_do', 'distributor_doc_kind_save', '{"name": "Training form"}')$$, 'operations staff');
select pg_temp.d('ops', 'ops_do', 'distributor_doc_kind_save', '{"name": "Training form", "needs_end": "true"}');
select test.throws('one name once', $$select pg_temp.d('ops', 'ops_do', 'distributor_doc_kind_save', '{"name": " training  FORM"}')$$, 'on the list already');
select pg_temp.d('ops', 'ops_do', 'distributor_doc_kind_save', jsonb_build_object('id', :'form', 'name', 'Signed form', 'active', 'false'));
select test.eq('switched off: no longer asked for', app.distributor_doc_ask(repeat('1b', 32), jsonb_build_object('kind', :'form')), 'kind');
select test.eq('twenty in a day is the most', (select count(*) from generate_series(1, 25) g where pg_temp.send('b', (select id::text from app.distributor_doc_kind where name = 'Insurance'), 'many' || g, app.today() + 50) ->> 'state' = 'ok'), 19::bigint);
