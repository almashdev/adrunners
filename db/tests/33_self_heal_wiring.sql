-- 0045: the AdRunners wiring of site errors, self-healing and the Admin's quiet inbox. The kit's own rules are in 30 to 32.
select test.suite('self heal wiring');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000007a1', 'wire-admin@example.test', 'Wren Admin', 'admin', false, true),
  ('00000000-0000-4000-8000-0000000007a2', 'wire-sales@example.test', 'Sol Sales', 'sales', false, true);
select test.eq('the urgent AdRunners kinds go at once', (select count(*)::int from app.admin_email_rule where mode = 'now'
  and template in ('staff_payment_failed', 'staff_approval_needed', 'staff_site_alert', 'staff_digest_morning', 'staff_digest_eod_admin')), 5);
set role service_role;
select app.email_queue('wire-admin@example.test', 'staff_lead_new', 'New lead: Wire Test', 'x', 'x', 'staff') is not null as ok \gset
select app.email_queue('wire-sales@example.test', 'staff_lead_new', 'New lead: Wire Test 2', 'x', 'x', 'staff') is not null as ok2 \gset
reset role;
select test.eq('the outbox row keeps its code as the template', (select template from app.notification_outbox where subject = 'New lead: Wire Test'), 'staff_lead_new');
select test.eq('an Admin''s ordinary staff email waits for the daily email', (select status || ' ' || last_error from app.notification_outbox where subject = 'New lead: Wire Test'), 'suppressed admin digest');
select test.eq('as one line', (select count(*)::int from app.admin_digest_line where subject = 'New lead: Wire Test'), 1);
select test.eq('other staff get theirs at once', (select status from app.notification_outbox where subject = 'New lead: Wire Test 2'), 'queued');
set role service_role;
select app.email_queue('wire-admin@example.test', 'staff_digest_morning', 'Your AdRunners morning: 2 things waiting', 'x', 'x', 'staff') is not null as ok3 \gset
select app.email_queue('wire-admin@example.test', 'admin_digest', 'Your AdRunners daily summary: 1 update', 'x', 'x', 'staff') is not null as ok4 \gset
reset role;
select test.eq('the morning summary still goes at once', (select status from app.notification_outbox where subject = 'Your AdRunners morning: 2 things waiting'), 'queued');
select test.eq('the daily summary itself always goes', (select status from app.notification_outbox where template = 'admin_digest' and to_address = 'wire-admin@example.test'), 'queued');
