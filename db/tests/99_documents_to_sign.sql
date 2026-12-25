-- Documents to sign (0111, REQ-008): who may see and send what, the private link, once-a-day reminders, withdrawal, expiry,
-- the signature with its answers, the To do, and signed records that nobody can change or delete.
select test.suite('documents to sign');
select test.mk_staff('sd_adm', 'admin'), test.mk_staff('sd_sal', 'sales'), test.mk_staff('sd_ops', 'ops'), test.mk_staff('sd_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.up(p_who text, p jsonb default '{}') returns text language sql as $$ select pg_temp.d(p_who, 'staff_do', 'sign_doc_new', jsonb_build_object('title', 'Route agreement', 'party_kind', 'other', 'signer_name', 'Sam O''Sample',
  'signer_email', 'Sam-SD@example.test', 'file_key', 'sign/2027/01/' || gen_random_uuid() || '.pdf', 'file_sha256', repeat('a', 64), 'bytes', 1000, 'pages', 2) || p) ->> 'id' $$;
create function pg_temp.f(p_id text, p_kind text, p_more jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('id', p_id, 'kind', p_kind, 'who', 'signer', 'page', 1, 'x', 0.1, 'y', 0.5, 'w', 0.3, 'h', 0.05) || p_more $$;
create function pg_temp.act(p_who text, p_id text, p_what text, p_note text default null) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'sign_doc_act', jsonb_build_object('id', p_id, 'what', p_what, 'note', p_note)) $$;
create function pg_temp.send(p_who text, p_id text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'sign_doc_send', jsonb_build_object('id', p_id, 'updated_at', (select updated_at from app.sign_doc where id = p_id::uuid),
  'sent_key', 'sign/2027/01/' || gen_random_uuid() || '.pdf', 'sent_sha256', repeat('b', 64), 'content_sha256', repeat('c', 64))) $$;
create function pg_temp.save(p_who text, p_id text, p_fields jsonb) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_do', 'sign_doc_save', jsonb_build_object('id', p_id, 'fields', p_fields)) $$;
create function pg_temp.sign(p_token text, p jsonb default '{}') returns jsonb language sql as $$ select app.sign_doc_sign(p_token, jsonb_build_object('method', 'typed', 'signed_name', 'sam o sample', 'consent', true, 'consent_text', 'I agree.', 'content_sha256', repeat('c', 64),
  'values', '{"a1":"12 King St"}'::jsonb, 'ip', '203.0.113.9', 'user_agent', 'Test phone') || p) $$;
insert into app.advertiser (id, business_name, contact_name, email, phone) values (test.id('sd:adv'), 'Sample Plumbing', 'Ada Adder', 'sd-ada@example.test', '+15550100');
insert into app.distributor (id, name, email, status, rate_per_1000_cents) values (test.id('sd:dis'), 'Dee Dropper', 'sd-dee@example.test', 'active', 7000);
create temp table sd (k text primary key, v text);

-- roles
select test.throws('Finance cannot open the list', $$select pg_temp.d('sd_fin', 'staff_read', 'sign_docs')$$, 'This is for');
select test.throws('Finance cannot upload', $$select pg_temp.up('sd_fin')$$, 'Finance staff can read here');
insert into sd values ('sales', pg_temp.up('sd_sal')), ('ops', pg_temp.up('sd_ops', jsonb_build_object('party_kind', 'distributor', 'party_id', test.id('sd:dis')))), ('adm', pg_temp.up('sd_adm')),
  ('adv', pg_temp.up('sd_adm', jsonb_build_object('party_kind', 'advertiser', 'party_id', test.id('sd:adv'))));
select test.throws('Sales cannot send to a distributor', $$select pg_temp.up('sd_sal', jsonb_build_object('party_kind', 'distributor', 'party_id', test.id('sd:dis')))$$, 'You can send documents to advertisers');
select test.throws('Operations cannot send to an advertiser', $$select pg_temp.up('sd_ops', jsonb_build_object('party_kind', 'advertiser', 'party_id', test.id('sd:adv')))$$, 'You can send documents to distributors');
create function pg_temp.sees(p_who text) returns text language sql as $$ select coalesce(string_agg(sd.k, ',' order by sd.k), '') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'sign_docs')) x join sd on sd.v = x ->> 'id' $$;
select test.eq('Sales see their desk', pg_temp.sees('sd_sal'), 'adv,sales');
select test.eq('Operations see theirs', pg_temp.sees('sd_ops'), 'ops');
select test.eq('an Admin sees all', pg_temp.sees('sd_adm'), 'adm,adv,ops,sales');
select test.throws('a document of another desk does not open', $$select pg_temp.d('sd_sal', 'staff_read', 'sign_doc', jsonb_build_object('id', (select v from sd where k = 'ops')))$$, 'not found');
select test.throws('its file neither', $$select pg_temp.d('sd_sal', 'staff_read', 'sign_doc_files', jsonb_build_object('id', (select v from sd where k = 'ops')))$$, 'not found');
select test.eq('Sales find advertisers only', (select count(*) filter (where x ->> 'kind' <> 'advertiser') from jsonb_array_elements(pg_temp.d('sd_sal', 'staff_read', 'sign_people', '{"q":"sd-"}')) x), 0::bigint);
select test.ok('the search finds a document for its desk only', (select count(*) from jsonb_array_elements(pg_temp.d('sd_ops', 'staff_read', 'jump', '{"q":"Route agreement"}')) x where x ->> 'kind' = 'document') = 1);
select test.eq('what we know of the signer is offered', pg_temp.d('sd_sal', 'staff_read', 'sign_doc', jsonb_build_object('id', (select v from sd where k = 'adv'))) #>> '{known,business}', 'Sample Plumbing');

-- places
select test.throws('no place for a signature, no sending', $$select pg_temp.send('sd_sal', (select v from sd where k = 'sales'))$$, 'place for the signature');
select test.throws('a place outside its page is refused', $$select pg_temp.save('sd_sal', (select v from sd where k = 'sales'), jsonb_build_array(pg_temp.f('s1', 'signature', '{"x":0.9}')))$$, 'outside its page');
select test.throws('a page that is not there is refused', $$select pg_temp.save('sd_sal', (select v from sd where k = 'sales'), jsonb_build_array(pg_temp.f('s1', 'signature', '{"page":3}')))$$, 'outside its page');
select test.throws('we cannot sign in the signer''s name', $$select pg_temp.save('sd_sal', (select v from sd where k = 'sales'), jsonb_build_array(pg_temp.f('s1', 'signature', '{"who":"us"}')))$$, 'not complete');
select pg_temp.save('sd_sal', (select v from sd where k = 'sales'), jsonb_build_array(pg_temp.f('s1', 'signature'), pg_temp.f('u1', 'text', '{"who":"us"}'), pg_temp.f('a1', 'text', '{"required":true,"label":"Address"}')));
select test.throws('an empty place of ours stops the sending', $$select pg_temp.send('sd_sal', (select v from sd where k = 'sales'))$$, 'places that are ours');
select pg_temp.d('sd_sal', 'staff_do', 'sign_doc_save', jsonb_build_object('id', (select v from sd where k = 'sales'), 'title', 'Route agreement', 'signer_name', 'Sam O''Sample', 'signer_email', 'sam-sd@example.test', 'party_kind', 'other', 'after_note', 'Set up the account',
  'fields', jsonb_build_array(pg_temp.f('s1', 'signature'), pg_temp.f('u1', 'text', '{"who":"us","value":"AdRunners"}'), pg_temp.f('a1', 'text', '{"required":true,"label":"Address"}'))));
select test.throws('a draft that changed since it was read is not sent', $$select pg_temp.d('sd_sal', 'staff_do', 'sign_doc_send', jsonb_build_object('id', (select v from sd where k = 'sales'), 'updated_at', now() - interval '1 day'))$$, 'Someone changed this document');

-- sent, the link, the reminder
create temp table sent as select pg_temp.send('sd_sal', (select v from sd where k = 'sales')) r;
insert into sd select 'token', r #>> '{mail,0,vars,token}' from sent;
select test.ok('the email goes to the signer with the link and the last day', (select r #>> '{mail,0,code}' = 'document_to_sign' and r #>> '{mail,0,to}' = 'sam-sd@example.test' and length(r #>> '{mail,0,vars,token}') = 64 and r #>> '{mail,0,vars,due_on}' is not null from sent));
select test.eq('the link itself is stored nowhere', (select count(*) from app.sign_doc d, sd where sd.k = 'token' and (to_jsonb(d)::text like '%' || sd.v || '%')), 0::bigint);
select test.throws('a sent document does not change', $$select pg_temp.save('sd_sal', (select v from sd where k = 'sales'), '[]')$$, 'Withdraw it');
select test.throws('no reminder on the day it was sent', $$select pg_temp.act('sd_sal', (select v from sd where k = 'sales'), 'remind')$$, 'today');
update app.sign_doc set told_on = told_on - 1 where id = (select v::uuid from sd where k = 'sales');
select test.eq('a reminder the next day', pg_temp.act('sd_sal', (select v from sd where k = 'sales'), 'remind') #>> '{mail,0,code}', 'document_reminder');
select test.throws('one a day', $$select pg_temp.act('sd_sal', (select v from sd where k = 'sales'), 'remind')$$, 'today');
insert into sd select 'link', pg_temp.act('sd_sal', (select v from sd where k = 'sales'), 'link') ->> 'token';
select test.ok('a copied link opens the same page, and so does the first', app.sign_doc_page((select v from sd where k = 'link')) ->> 'number' = app.sign_doc_page((select v from sd where k = 'token')) ->> 'number');
select test.eq('staff see that it was opened', pg_temp.d('sd_sal', 'staff_read', 'sign_doc', jsonb_build_object('id', (select v from sd where k = 'sales'))) ->> 'state', 'opened');
select test.eq('the signer sees their own places only', (select string_agg(x ->> 'id', ',') from jsonb_array_elements(app.sign_doc_page((select v from sd where k = 'token')) -> 'fields') x), 's1,a1');
select test.ok('a made-up link shows nothing', app.sign_doc_page(repeat('0', 64)) is null and app.sign_doc_page('x') is null and app.sign_doc_file(repeat('0', 64)) is null);

-- signing
select test.throws('no signature without consent', $$select pg_temp.sign((select v from sd where k = 'token'), '{"consent":false}')$$, 'Tick the box');
select test.throws('not in another name', $$select pg_temp.sign((select v from sd where k = 'token'), '{"signed_name":"Someone Else"}')$$, 'full name');
select test.throws('not another text', $$select pg_temp.sign((select v from sd where k = 'token'), jsonb_build_object('content_sha256', repeat('d', 64)))$$, 'has changed');
select test.throws('a needed place must be filled in', $$select pg_temp.sign((select v from sd where k = 'token'), '{"values":{}}')$$, 'Fill in Address');
select test.eq('signed', pg_temp.sign((select v from sd where k = 'token'), '{"values":{"a1":"12 King St","u1":"not theirs"}}') ->> 'ok', 'true');
select test.eq('only their own places are kept', (select answers::text from app.sign_doc where id = (select v::uuid from sd where k = 'sales')), '{"a1": "12 King St"}');
select test.eq('signing twice changes nothing', pg_temp.sign((select v from sd where k = 'token'), '{"values":{"a1":"Other"}}') ->> 'repeat', 'true');
select test.ok('the consent words carry the hash of the answers', (select g.consent_text like '%' || app.sha256_hex('{"a1": "12 King St"}') || '.' from app.signature g join app.sign_doc d on d.sign_request_id = g.sign_request_id where d.id = (select v::uuid from sd where k = 'sales')));
select test.eq('the evidence chain holds', (select count(*) from app.pdf_job j join app.sign_doc d on d.sign_request_id::text = j.ref::text where d.id = (select v::uuid from sd where k = 'sales') and j.kind = 'signed_copy'), 1::bigint);
select test.eq('someone must act: a To do for Sales', (select role from app.todo where kind = 'sign_doc' and title like '%Set up the account'), 'sales');
select test.throws('a signed document cannot be withdrawn', $$select pg_temp.act('sd_sal', (select v from sd where k = 'sales'), 'withdraw')$$, 'signed');
select test.throws('nor changed', $$update app.sign_doc set answers = '{}' where status = 'signed'$$, 'cannot be changed');
select test.throws('nor deleted', $$delete from app.sign_doc where status = 'signed'$$, 'cannot be changed');

-- the signed file
insert into sd select 'file', app.document_add(jsonb_build_object('kind', 'signed_document_to_sign', 'subject', 'Route agreement', 'storage_key', 'documents/signed/x/abc.pdf', 'sha256', repeat('e', 64), 'bytes', 10, 'content_type', 'application/pdf', 'filename', 'x.pdf',
  'sign_request_id', (select sign_request_id from app.sign_doc where id = (select v::uuid from sd where k = 'sales'))))::text;
create temp table filed as select app.sign_doc_filed((select sign_request_id from app.sign_doc where id = (select v::uuid from sd where k = 'sales'))) r;
select test.eq('both sides hear of the signed copy', (select (r #>> '{mail,0,code}') || ',' || (r #>> '{mail,1,code}') from filed), 'document_signed,staff_document_signed');
select test.eq('once', jsonb_array_length(app.sign_doc_filed((select sign_request_id from app.sign_doc where id = (select v::uuid from sd where k = 'sales'))) -> 'mail'), 0);
select test.eq('the signer''s link now gives the signed copy', app.sign_doc_file((select v from sd where k = 'token')) ->> 'storage_key', 'documents/signed/x/abc.pdf');
select test.ok('Sales open the signed file, Operations do not', app.document_for((select v::uuid from sd where k = 'file'), null, test.id('staff:sd_sal')) is not null and app.document_for((select v::uuid from sd where k = 'file'), null, test.id('staff:sd_ops')) is null);
select test.throws('a signed file cannot be changed', $$update app.document set storage_key = 'documents/other.pdf' where id = (select v::uuid from sd where k = 'file')$$, 'cannot be changed');
select test.throws('nor deleted', $$delete from app.document where id = (select v::uuid from sd where k = 'file')$$, 'cannot be changed');

-- withdrawal and expiry
select pg_temp.save('sd_ops', (select v from sd where k = 'ops'), jsonb_build_array(pg_temp.f('s1', 'signature')));
insert into sd select 'optoken', pg_temp.send('sd_ops', (select v from sd where k = 'ops')) #>> '{mail,0,vars,token}';
select test.eq('Operations send to a distributor', app.sign_doc_page((select v from sd where k = 'optoken')) ->> 'status', 'sent');
select pg_temp.act('sd_ops', (select v from sd where k = 'ops'), 'withdraw', 'Wrong rate');
select test.ok('after a withdrawal the link shows nothing', app.sign_doc_page((select v from sd where k = 'optoken')) is null and app.sign_doc_file((select v from sd where k = 'optoken')) is null);
select test.throws('and signs nothing', $$select pg_temp.sign((select v from sd where k = 'optoken'))$$, 'does not work any more');
select pg_temp.act('sd_ops', (select v from sd where k = 'ops'), 'reopen');
insert into sd select 'again', pg_temp.send('sd_ops', (select v from sd where k = 'ops')) #>> '{mail,0,vars,token}';
select test.ok('sent again with a new link; the old one stays dead', app.sign_doc_page((select v from sd where k = 'again')) ->> 'status' = 'sent' and app.sign_doc_page((select v from sd where k = 'optoken')) is null);
update app.sign_request set expires_at = now() - interval '1 minute' where id = (select sign_request_id from app.sign_doc where id = (select v::uuid from sd where k = 'ops'));
select test.eq('an ended link says so and nothing else', app.sign_doc_page((select v from sd where k = 'again')), '{"status":"expired"}'::jsonb);
select test.throws('and signs nothing either', $$select pg_temp.sign((select v from sd where k = 'again'), '{"signed_name":"Dee Dropper"}')$$, 'does not work any more');
select test.eq('staff see it as ended', pg_temp.d('sd_ops', 'staff_read', 'sign_doc', jsonb_build_object('id', (select v from sd where k = 'ops'))) ->> 'state', 'expired');
select pg_temp.act('sd_ops', (select v from sd where k = 'ops'), 'reopen');
select test.eq('and can change it and send it again', pg_temp.d('sd_ops', 'staff_read', 'sign_doc', jsonb_build_object('id', (select v from sd where k = 'ops'))) ->> 'state', 'draft');
select test.ok('each step is in the activity log', (select count(*) from app.activity where kind = 'document' and url = '/staff/documents/' || (select v from sd where k = 'ops')) >= 5);
