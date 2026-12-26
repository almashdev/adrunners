-- Documents to sign (0147, REQ-112; first 0111, REQ-008). The rules and the evidence are the kit's own test; here is what AdRunners
-- adds: who sees what, whom each role may pick, the limits of Settings, the emails, an advertiser's papers, the page that checks a
-- signed PDF, and what happens when an account is deleted or merged.
select test.suite('documents to sign');
select test.mk_staff('sd_adm', 'admin'), test.mk_staff('sd_sal', 'sales'), test.mk_staff('sd_ops', 'ops'), test.mk_staff('sd_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.new(p_who text, p_kind text, p_party text, p_email text, p_after text default null) returns text language plpgsql as $$
declare d text := pg_temp.d(p_who, 'staff_do', 'sign_doc_new', jsonb_build_object('title', 'Route agreement', 'file_key', 'sign/2027/01/' || gen_random_uuid() || '.pdf', 'file_sha256', repeat('a', 64), 'bytes', 1000, 'pages', 2,
    'signers', jsonb_build_array(jsonb_build_object('name', 'Sam Sample', 'email', p_email, 'party_kind', p_kind, 'party_id', p_party)))) ->> 'id';
begin
  perform pg_temp.d(p_who, 'staff_do', 'sign_doc_save', jsonb_build_object('id', d, 'after_note', p_after, 'fields', jsonb_build_array(jsonb_build_object('id', 'a', 'kind', 'signature', 'who', 'signer', 'n', 0, 'page', 1, 'x', 0.1, 'y', 0.1, 'w', 0.3, 'h', 0.05))));
  return d;
end $$;
create function pg_temp.send(p_who text, p_doc text) returns jsonb language sql as $$
  select pg_temp.d(p_who, 'staff_do', 'sign_doc_send', jsonb_build_object('id', p_doc, 'updated_at', pg_temp.d(p_who, 'staff_read', 'sign_doc', jsonb_build_object('id', p_doc)) ->> 'updated_at', 'sent_key', 'sign/2027/01/' || gen_random_uuid() || '.pdf', 'sent_sha256', repeat('b', 64))) $$;
create function pg_temp.token(p_who text, p_doc text) returns text language sql as $$ select substr(pg_temp.send(p_who, p_doc) -> 'mail' -> 0 -> 'vars' ->> 'path', 7) $$;
create function pg_temp.sign(p_token text) returns jsonb language sql as $$ select app.sign_sign(p_token, jsonb_build_object('method', 'typed', 'signed_name', 'Sam Sample', 'consent', true, 'consent_text', 'I agree to sign electronically.', 'file_sha256', repeat('b', 64), 'values', '{}'::jsonb)) $$;
insert into app.advertiser (id, auth_user_id, business_name, contact_name, email, phone) values (test.id('sd:adv'), test.id('sd:user'), 'Sample Plumbing', 'Ada Adder', 'sd-ada@example.test', '+15550100'), (test.id('sd:adv2'), null, 'Sample Plumbing Two', 'Ada Adder', 'sd-ada2@example.test', null);
insert into app.distributor (id, name, email, status, rate_per_1000_cents) values (test.id('sd:dis'), 'Dee Dropper', 'sd-dee@example.test', 'active', 7000);
create temp table sd (k text primary key, v text);
create function pg_temp.v(p_k text) returns text language sql as $$ select v from sd where k = p_k $$;

-- roles
select test.throws('Finance cannot open the list', $$select pg_temp.d('sd_fin', 'staff_read', 'sign_docs')$$, 'This is for');
select test.throws('Finance cannot upload', $$select pg_temp.new('sd_fin', 'other', '', 'x-sd@example.test')$$, 'Finance staff can read here');
insert into sd values ('sales', pg_temp.new('sd_sal', 'other', '', 'sam-sd@example.test', 'Set up the account')), ('ops', pg_temp.new('sd_ops', 'distributor', test.id('sd:dis')::text, 'sd-dee@example.test')),
  ('adm', pg_temp.new('sd_adm', 'other', '', 'adm-sd@example.test')), ('adv', pg_temp.new('sd_sal', 'advertiser', test.id('sd:adv')::text, 'sd-ada@example.test')), ('adv2', pg_temp.new('sd_sal', 'advertiser', test.id('sd:adv2')::text, 'sd-ada2@example.test'));
select test.throws('Sales cannot send to a distributor by its id', $$select pg_temp.new('sd_sal', 'distributor', test.id('sd:dis')::text, 'sd-dee@example.test')$$, 'Type their name');
select test.throws('nor Operations to an advertiser', $$select pg_temp.new('sd_ops', 'advertiser', test.id('sd:adv')::text, 'sd-ada@example.test')$$, 'Type their name');
create function pg_temp.sees(p_who text) returns text language sql as $$ select coalesce(string_agg(sd.k, ',' order by sd.k), '') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'sign_docs')) x join sd on sd.v = x ->> 'id' $$;
select test.eq('each desk sees its own and an Admin sees all', concat_ws('|', pg_temp.sees('sd_sal'), pg_temp.sees('sd_ops'), pg_temp.sees('sd_adm')), 'adv,adv2,sales|ops|adm,adv,adv2,ops,sales');
select test.throws('a document of another desk does not open', $$select pg_temp.d('sd_sal', 'staff_read', 'sign_doc', jsonb_build_object('id', pg_temp.v('ops')))$$, 'not found');
select test.throws('its file neither', $$select pg_temp.d('sd_sal', 'staff_read', 'sign_doc_file', jsonb_build_object('id', pg_temp.v('ops')))$$, 'not found');
create function pg_temp.finds(p_who text) returns text language sql as $$ select string_agg(distinct x ->> 'kind', ',' order by x ->> 'kind') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'sign_people', '{"q": "sd-"}')) x $$;
select test.eq('Sales find advertisers, Operations distributors, an Admin both', concat_ws('|', pg_temp.finds('sd_sal'), pg_temp.finds('sd_ops'), pg_temp.finds('sd_adm')), 'advertiser|distributor|advertiser,distributor');
create function pg_temp.jumps(p_who text) returns bigint language sql as $$ select count(*) from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'jump', '{"q": "Route agreement"}')) x where x ->> 'kind' = 'document' $$;
select test.eq('the search finds a document for its desk only', concat_ws(',', pg_temp.jumps('sd_ops'), pg_temp.jumps('sd_sal'), pg_temp.jumps('sd_fin')), '1,3,0');
select test.eq('what we know of the signer is offered', pg_temp.d('sd_sal', 'staff_read', 'sign_doc', jsonb_build_object('id', pg_temp.v('adv'))) #>> '{signers,0,known,business}', 'Sample Plumbing');

-- sent, and closed to everybody else
insert into sd values ('t_sales', pg_temp.token('sd_sal', pg_temp.v('sales'))), ('t_adv', pg_temp.token('sd_sal', pg_temp.v('adv'))), ('t_adv2', pg_temp.token('sd_sal', pg_temp.v('adv2')));
select test.eq('the link opens the page', app.sign_page(pg_temp.v('t_sales'), false) ->> 'status', 'open');
select test.ok('a made-up link shows nothing', app.sign_page(repeat('0', 64), false) is null and app.sign_page_file(repeat('0', 64)) is null);
select test.ok('each step is in the activity log', (select count(*) from app.activity where kind = 'document' and url = '/staff/documents/' || pg_temp.v('sales')) >= 1);
grant select on sd to service_role, anon;
set role anon;
select test.throws('a browser reads no table of it', 'select 1 from app.sign_doc_signer', 'permission denied');
select test.throws('and calls no function of it', 'select app.sign_page(repeat(''0'', 64), false)', 'permission denied');
reset role;
set role service_role;
select test.eq('the site opens the page with its own role', app.sign_page((select v from sd where k = 't_sales'), false) ->> 'status', 'open');
select test.throws('and reads no table of it', 'select 1 from app.sign_doc_signature', 'permission denied');
select test.throws('nor calls the door part past the door', 'select app.sign_docs_door(''sign_docs'', ''{}'', null, ''admin'')', 'permission denied');
reset role;

-- signed: the To do, and the papers of the advertiser
select pg_temp.sign(pg_temp.v('t_sales')), pg_temp.sign(pg_temp.v('t_adv'));
select test.ok('signed at the time of the database', (select bool_and(status = 'signed' and signed_at > now() - interval '1 minute') from app.sign_doc where id::text in (pg_temp.v('sales'), pg_temp.v('adv'))));
select test.eq('someone must act: a To do for Sales', (select role || '|' || url from app.todo where kind = 'sign_doc' and title like '%Set up the account'), 'sales|/staff/documents/' || pg_temp.v('sales'));
select app.sign_doc_todo(pg_temp.v('adm')::uuid, 'Look at this', 'admin'), app.sign_doc_todo(pg_temp.v('adm')::uuid, 'Look at this', 'admin'), app.sign_doc_todo(pg_temp.v('adm')::uuid, 'And at that', 'admin');
select test.eq('the same To do is not made twice, a second reason is kept', (select count(*) from app.todo where kind = 'sign_doc' and url = '/staff/documents/' || pg_temp.v('adm')), 2::bigint);
select test.throws('a signed document cannot be withdrawn', $$select pg_temp.d('sd_adm', 'staff_do', 'sign_doc_act', jsonb_build_object('id', pg_temp.v('sales'), 'what', 'withdraw', 'note', 'Wrong'))$$, 'signed');
create function pg_temp.papers() returns bigint language sql as $$ select count(*) from jsonb_array_elements(pg_temp.d('sd_sal', 'staff_read', 'advertiser', jsonb_build_object('id', test.id('sd:adv'))) -> 'documents') x where x ->> 'id' = pg_temp.v('adv') $$;
select test.eq('before the copy is made it is in nobody''s papers', pg_temp.papers(), 0::bigint);
select count(*) from app.sign_copies_take(20);
select app.sign_copy_filed(pg_temp.v('adv')::uuid, 'documents/signed/2027/01/abc.pdf', repeat('e', 64));
select test.eq('the signed copy is on the advertiser''s staff page', pg_temp.papers(), 1::bigint);
select test.eq('and in what the advertiser downloads of their account', (select count(*) from jsonb_array_elements(app.advertiser_export(test.id('sd:user')) -> 'documents') x where x ->> 'kind' = 'signed_document_to_sign'), 1::bigint);
create function pg_temp.opens(p_auth uuid, p_who text) returns boolean language sql as $$ select app.document_for(pg_temp.v('adv')::uuid, p_auth, test.id('staff:' || p_who)) is not null $$;
select test.eq('the advertiser, Sales and an Admin open the file; Operations, Finance and a stranger do not', concat_ws(',', pg_temp.opens(test.id('sd:user'), 'none'), pg_temp.opens(null, 'sd_sal'), pg_temp.opens(null, 'sd_adm'), pg_temp.opens(null, 'sd_ops'), pg_temp.opens(null, 'sd_fin'), pg_temp.opens(gen_random_uuid(), 'none')), 't,t,t,f,f,f');
select test.eq('the page that checks a signed PDF knows it', app.document_verify(repeat('E', 64)) - 'filed_at', '{"known": true, "kind": "signed_document_to_sign", "signed": true}'::jsonb);

-- the emails: a bounced address is told to staff, and the outbox forgets the link once the email is sent
select test.eq('an email to sign is queued', app.sign_tell('document_to_sign', 'sam-sd@example.test', 'Please sign', 'https://x.example.test/sign/secret', 'https://x.example.test/sign/secret', 'sd-1'), true);
insert into sd select 'mail', id::text from app.notification_outbox where dedupe_key = 'sd-1';
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', pg_temp.v('mail'), 'status', 'retry', 'error', 'busy', 'retry_at', 1000 * extract(epoch from now() + interval '5 minutes'))));
select test.eq('a try that failed keeps the link', (select html like '%secret' from app.notification_outbox where id::text = pg_temp.v('mail')), true);
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', pg_temp.v('mail'), 'status', 'sent')));
select test.eq('a sent one keeps no link', (select status || (concat(html, body_text) like '%secret%') from app.notification_outbox where id::text = pg_temp.v('mail')), 'sentfalse');
insert into app.email_suppression (address, reason) values ('bounce-sd@example.test', 'bounce');
select test.eq('an address that bounced gets nothing, and the answer says so', app.sign_tell('document_to_sign', 'bounce-sd@example.test', 'Please sign', 'x', 'x', 'sd-2'), false);
select test.throws('the entry sends these five emails only', $$select app.sign_tell('booking_paid', 'sam-sd@example.test', 'x', 'x', 'x', 'sd-3')$$, 'Unknown email');

-- the daily limit, and accounts that are merged or deleted
update app.setting set value = '1' where key = 'sign_doc_daily_emails';
insert into sd values ('t_ops', pg_temp.token('sd_ops', pg_temp.v('ops')));
select test.throws('the daily limit of Settings holds', $$select pg_temp.send('sd_ops', pg_temp.new('sd_ops', 'other', '', 'more-sd@example.test'))$$, 'limit');
select test.ok('an Admin has none', pg_temp.send('sd_adm', pg_temp.v('adm')) is not null and pg_temp.send('sd_adm', pg_temp.new('sd_adm', 'other', '', 'more-sd@example.test')) is not null);
select pg_temp.d('sd_adm', 'admin_do', 'advertiser_merge', jsonb_build_object('from', test.id('sd:adv2'), 'into', test.id('sd:adv'), 'reason', 'The same business'));
select test.eq('two accounts of one business: the document follows', (select party_id from app.sign_doc_signer where doc_id::text = pg_temp.v('adv2')), test.id('sd:adv'));
select app.account_delete(test.id('sd:user'), '{"confirm": "DELETE"}');
select test.eq('a deleted account: the unsigned one is withdrawn, the signed one stays', (select string_agg(status, ',' order by status) from app.sign_doc where id::text in (pg_temp.v('adv'), pg_temp.v('adv2'))), 'signed,withdrawn');
select test.ok('and its link opens nothing', app.sign_page(pg_temp.v('t_adv2'), false) is null);
select test.eq('the chain of signatures is whole', app.sign_docs_chain_check(), null::bigint);
select test.eq('the activity list of every desk does not say who signed', (select count(*) filter (where summary ~ '^DOC-[0-9]+: signed$') > 0 and count(*) filter (where summary ~ 'DOC-[0-9]+: (signed|opened) by') = 0 from app.activity), true);

-- gaps closed: an email that was stopped, or failed a day ago, keeps no link either; one that just failed can still be sent again
insert into app.notification_outbox (to_address, subject, html, body_text, category, code) values ('stop-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign'), ('fail-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign'), ('old-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign');
update app.notification_outbox set status = 'suppressed' where to_address = 'stop-gap@example.test';
update app.notification_outbox set status = 'failed', last_error = 'timeout' where to_address in ('fail-gap@example.test', 'old-gap@example.test');
update app.notification_outbox set created_at = now() - interval '25 hours' where to_address = 'old-gap@example.test';
select app.sign_notices_take(1) is not null;
create function pg_temp.links() returns text language sql as $$ select string_agg(split_part(to_address, '@', 1) || ' ' || (to_jsonb(o)::text like '%secret%'), ', ' order by to_address) from app.notification_outbox o where to_address like '%-gap@example.test' $$;
select test.eq('only the email that may go out again keeps its link', pg_temp.links(), 'fail-gap true, old-gap false, stop-gap false');
update app.notification_outbox set status = 'queued' where to_address = 'fail-gap@example.test'; update app.notification_outbox set status = 'sent' where to_address = 'fail-gap@example.test';
select test.eq('and loses it when it is sent', pg_temp.links(), 'fail-gap false, old-gap false, stop-gap false');

-- a deleted account: what waited for the same address under a typed name goes too, but only when the address is proved
insert into app.advertiser (auth_user_id, contact_name, email) values (gen_random_uuid(), 'Gia Gone', 'gone1@example.test') returning id as g_1 \gset
select pg_temp.new('sd_sal', 'other', '', 'gone1@example.test')::uuid as w1, pg_temp.new('sd_sal', 'other', '', 'gone2@example.test')::uuid as w2 \gset
select app.account_delete(auth_user_id, '{"confirm": "DELETE"}') from app.advertiser where id = :'g_1';
select test.eq('their own address: withdrawn and cleared; another address: untouched', (select string_agg(d.status || ' ' || s.email, ', ' order by d.id = :'w2') from app.sign_doc d join app.sign_doc_signer s on s.doc_id = d.id where d.id in (:'w1', :'w2')), 'withdrawn deleted@example.test, draft gone2@example.test');

-- the activity list: a link for the desk of the document, an Admin and an owner; only the words for the others
create function pg_temp.act(p_staff uuid, p_doc uuid) returns text language sql as $$ select string_agg(distinct coalesce(x ->> 'url', 'no link'), ',') from jsonb_array_elements(app.door(p_staff, 'aal2', 'staff_read', 'logs', '{}') -> 'activity') x where x ->> 'summary' like (select number from app.sign_doc where id = p_doc) || ':%' $$;
select test.eq('the desk and an Admin have the link, another desk does not', concat_ws('|', pg_temp.act(test.id('staff:sd_sal'), :'w2') = '/staff/documents/' || :'w2', pg_temp.act(test.id('staff:sd_adm'), :'w2') = '/staff/documents/' || :'w2', pg_temp.act(test.id('staff:sd_ops'), :'w2')), 't|t|no link');
update app.staff set owner = true where id = test.id('staff:sd_ops');
select test.eq('an owner has it, whatever their role', pg_temp.act(test.id('staff:sd_ops'), :'w2'), '/staff/documents/' || :'w2');
