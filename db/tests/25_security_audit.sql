-- Security audit, November 2026 (docs/security/audit-2026-11.md, migration 0037).
select test.suite('25_security_audit');

-- ---------------------------------------------------------------- finding 4: pg_temp last, no temporary tables
select test.eq('every security definer function names pg_temp last on its path', (
  select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.prosecdef and n.nspname not in ('pg_catalog', 'information_schema', 'test')
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%' and c ~ 'pg_temp"?$')), 0::bigint);
select test.ok('the web role may not make temporary tables', not has_database_privilege('service_role', current_database(), 'TEMP'));
select test.ok('the browser roles may not make temporary tables', not has_database_privilege('anon', current_database(), 'TEMP') and not has_database_privilege('authenticated', current_database(), 'TEMP'));
select test.eq('no browser role and not the web role may create in any schema of ours', (
  select count(*) from pg_namespace n, unnest(array['anon', 'authenticated', 'service_role']) r
  where n.nspname in ('app', 'internal_api', 'public') and has_schema_privilege(r, n.oid, 'CREATE')), 0::bigint);

-- ---------------------------------------------------------------- finding 7: views run as the caller
select test.eq('every view is security_invoker', (
  select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'v' and n.nspname not in ('pg_catalog', 'information_schema') and not coalesce(c.reloptions::text like '%security_invoker=true%', false)), 0::bigint);
select test.eq('no view is readable by the browser roles or the web role', (
  select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace, unnest(array['anon', 'authenticated', 'service_role']) r
  where c.relkind = 'v' and n.nspname not in ('pg_catalog', 'information_schema') and has_table_privilege(r, c.oid, 'SELECT')), 0::bigint);

-- ---------------------------------------------------------------- finding 2: one email reader
select test.eq('fullwidth letters fold to plain ones', app.email_norm('  ＡＤＡ@Example.TEST '), 'ada@example.test');
select test.eq('the Kelvin sign folds to k', app.email_norm(U&'\212Aim@example.test'), 'kim@example.test');
select test.throws('a Cyrillic look-alike is refused', $$select app.email_norm('аda@example.test')$$, 'plain letters');
select test.throws('an address over 254 characters is refused', $$select app.email_norm(repeat('a', 250) || '@example.test')$$, 'too long');
select test.ok('a blank address is no address', app.email_norm('   ') is null);
select test.eq('not strict, a look-alike is only folded', app.email_norm('АDA@example.test', false), 'аda@example.test');
select test.ok('the reader is not callable by the web role', not has_function_privilege('service_role', 'app.email_norm(text, boolean)', 'execute'));

select app.capture('{"kind": "contact", "name": "Ada Audit", "email": "ＡＤＡ.audit@Example.test"}');
select test.eq('a form with a fullwidth address is kept as the plain address', (select count(*) from app.lead where email = 'ada.audit@example.test'), 1::bigint);
select test.throws('a form with a look-alike address is refused in plain words', $$select app.capture('{"kind": "contact", "name": "Ada Audit", "email": "аda.audit@example.test"}')$$, 'plain letters');
select app.capture('{"kind": "contact", "name": "Ada Audit", "email": "ada.audit@example.test"}');
select test.eq('the same address read two ways is one advertiser', (select count(*) from app.advertiser where email = 'ada.audit@example.test'), 1::bigint);

select app.advertiser_link('00000000-0000-0000-0000-0000000025a1', 'ＡＤＡ.Audit@example.test', 'Ada');
select test.eq('signing in with the fullwidth address links the same advertiser', (select auth_user_id::text from app.advertiser where email = 'ada.audit@example.test'), '00000000-0000-0000-0000-0000000025a1');
select test.throws('a look-alike cannot sign in as a second account', $$select app.advertiser_link('00000000-0000-0000-0000-0000000025a2', 'аda.audit@example.test', 'Ada')$$, 'plain letters');
select test.throws('a direct write cannot store a look-alike address', $$insert into app.advertiser (email) values ('bоb@example.test')$$, 'plain letters');
insert into app.advertiser (email) values ('ＢＯＢ.audit@example.test');
select test.ok('a direct write stores the folded address', exists (select 1 from app.advertiser where email = 'bob.audit@example.test'));

select app.email_suppress('ＢＯＵＮＣＥ@example.test', 'bounce');
select test.ok('a bounce read two ways stops mail to the plain address', not app.email_may_send('bounce@example.test', 'transactional'));

-- ---------------------------------------------------------------- finding 3: payment events claim, apply, done
select test.eq('a new event is claimed to apply', app.payment_event_claim('evt_audit_1', 'payment_intent.succeeded'), 'apply');
select test.eq('a copy while it applies is busy', app.payment_event_claim('evt_audit_1', 'payment_intent.succeeded'), 'busy');
select app.payment_event_release('evt_audit_1');
select test.eq('after a failure the retry applies it again', app.payment_event_claim('evt_audit_1', 'payment_intent.succeeded'), 'apply');
select test.eq('and counts the attempt', (select attempts from app.payment_event where id = 'evt_audit_1'), 2);
select app.payment_event_done('evt_audit_1');
select test.eq('once done, a copy is answered as done', app.payment_event_claim('evt_audit_1', 'payment_intent.succeeded'), 'done');
select app.payment_event_release('evt_audit_1');
select test.eq('a release after done changes nothing', app.payment_event_claim('evt_audit_1', 'payment_intent.succeeded'), 'done');
update app.payment_event set claimed_at = now() - interval '3 minutes' where id = 'evt_audit_1';
select test.eq('an old claim stays done', app.payment_event_claim('evt_audit_1', 'x'), 'done');
insert into app.payment_event (id, type, claimed_at) values ('evt_audit_2', 'x', now() - interval '3 minutes');
select test.eq('a claim left by a crashed delivery is taken over after two minutes', app.payment_event_claim('evt_audit_2', 'x'), 'apply');
select test.throws('an event needs an id', $$select app.payment_event_claim('', 'x')$$, 'needs an id');
select test.ok('the old one-step call still takes a new event', app.payment_event_once('evt_audit_3', 'x'));
select test.ok('and records it as done', (select done_at is not null from app.payment_event where id = 'evt_audit_3'));

-- ---------------------------------------------------------------- finding 9 and sign-out: phone sessions end
insert into app.advertiser (email, auth_user_id) values ('phone.audit@example.test', '00000000-0000-0000-0000-0000000025b1');
select app.mobile_session_create('00000000-0000-0000-0000-0000000025b1', repeat('a1', 32), 'ios', 'Phone');
select app.mobile_session_create('00000000-0000-0000-0000-0000000025b1', repeat('b2', 32), 'android', 'Phone');
select test.eq('a phone token signs in', app.mobile_session_auth(repeat('a1', 32))::text, '00000000-0000-0000-0000-0000000025b1');
select app.mobile_session_end(repeat('a1', 32));
select test.ok('sign-out revokes that token', app.mobile_session_auth(repeat('a1', 32)) is null);
select test.ok('the other phone stays signed in', app.mobile_session_auth(repeat('b2', 32)) is not null);
select test.eq('a password change ends every phone session', app.mobile_sessions_end_all('00000000-0000-0000-0000-0000000025b1'), 1);
select test.ok('and the other phone is signed out', app.mobile_session_auth(repeat('b2', 32)) is null);
