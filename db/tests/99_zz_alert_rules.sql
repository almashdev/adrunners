-- 0115: an alert is raised only under a name that has a rule (without one it reaches nobody), and a lead nobody took alerts once.
select test.suite('99 alert rules');
select test.eq('every alert the database raises has a rule', (select coalesce(string_agg(distinct p.proname || ': ' || m[1], ', '), '') from pg_proc p, regexp_matches(p.prosrc, 'alert_raise\(''([a-z_]+)''', 'g') m
  where p.pronamespace = 'app'::regnamespace and not exists (select 1 from app.alert_rule r where r.rule = m[1])), '');
insert into app.staff (id, email, name, role) values ('00000000-0000-0000-0000-0000000115a1', 'ar-sales@example.test', 'Sam Rules', 'sales'), ('00000000-0000-0000-0000-0000000115a2', 'ar-fin@example.test', 'Fay Rules', 'finance');
create function pg_temp.got(p_staff text, p_code text) returns bigint language sql as $$ select count(*) from app.alert where staff_id = ('00000000-0000-0000-0000-0000000115' || p_staff)::uuid and code = p_code $$;

insert into app.advertiser (business_name, contact_name, email, phone) values ('Rules Bakery', 'Rae Rules', 'ar-adv@example.test', '+1 555 010 0915');
select app.phone_event('{"type":"message","id":"ar-m1","phone":"+15550100915","direction":"in","body":"Hello"}');
select app.phone_event('{"type":"call","id":"ar-c1","phone":"+15550100915","direction":"in","missed":true}');
select test.eq('a text from an advertiser reaches Sales', pg_temp.got('a1', 'text_in'), 1::bigint);
select test.eq('so does a missed call', pg_temp.got('a1', 'missed_call'), 1::bigint);
select test.eq('Finance gets neither', pg_temp.got('a2', 'text_in') + pg_temp.got('a2', 'missed_call'), 0::bigint);

update app.lead set last_contact_at = now() where status = 'new' and last_contact_at is null;
insert into app.lead (id, name, email, created_at) values (test.id('lead:ar1'), 'Lee Waits', 'ar1@example.test', now() - interval '1 hour'), (test.id('lead:ar2'), 'New Now', 'ar2@example.test', now()), (test.id('lead:ar3'), 'Old Lead', 'ar3@example.test', now() - interval '5 days');
insert into app.lead (id, name, email, created_at, owner_id) values (test.id('lead:ar4'), 'Taken', 'ar4@example.test', now() - interval '1 hour', '00000000-0000-0000-0000-0000000115a1');
select test.eq('a lead nobody took alerts after the set minutes; a new, an old and a taken one do not', app.leads_waiting(), 1);
select test.eq('Sales gets that one', pg_temp.got('a1', 'lead_unassigned'), 1::bigint);
select test.eq('Finance does not', pg_temp.got('a2', 'lead_unassigned'), 0::bigint);
select test.eq('once only', app.leads_waiting(), 0);
select test.ok('the site''s job may run it, a visitor may not', has_function_privilege('service_role', 'app.leads_waiting()', 'execute') and not has_function_privilege('anon', 'app.leads_waiting()', 'execute'));
