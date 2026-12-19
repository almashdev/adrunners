-- Staff tools and email routing by category (kit 0.1.2).
select test.suite('17_tools_email');
select app.bug_report_create('00000000-0000-0000-0000-0000000000a2', '{"page_path":"/staff/runs?x=1","happened":"The run list is empty after I pick a week","severity":"annoying"}');
select test.eq('any role reports a bug, Finance too', (select count(*) from app.bug_report where status = 'new'), 1::bigint);
select test.eq('the page is kept without its query string', (select page_path from app.bug_report), '/staff/runs');
select test.throws('a report needs 30 characters', $$select app.bug_report_create('00000000-0000-0000-0000-0000000000b2', '{"happened":"Broken","severity":"annoying"}')$$, '30 characters');
select test.throws('only an Admin triages a report', format($$select app.bug_report_update('00000000-0000-0000-0000-0000000000b2', '{"id":"%s","status":"fixed"}')$$, (select id from app.bug_report)), 'Admin');
select app.bug_report_update('00000000-0000-0000-0000-0000000000b1', jsonb_build_object('id', (select id from app.bug_report), 'status', 'fixed'));
select test.eq('an Admin marks it fixed', (select status from app.bug_report), 'fixed');
select test.ok('a report raises the Admin alert', exists (select 1 from app.alert where code = 'bug_report' and url like '/staff/bug-reports?id=%'));
-- rollback safety: the old door cases still work, on the kit table
select app.door('00000000-0000-0000-0000-0000000000a2', 'aal2', 'staff_do', 'bug_report', '{"body":"Old app: the button does nothing","page":"/staff/runs"}');
select test.eq('the old door case creates a report on the kit table', (select count(*) from app.bug_report where happened like 'Old app:%' and status = 'new'), 1::bigint);
select app.door('00000000-0000-0000-0000-0000000000b1', 'aal2', 'admin_do', 'bug_close', format('{"id":"%s","to":"fixed"}', (select id from app.bug_report where happened like 'Old app:%'))::jsonb);
select test.eq('the old close case sets fixed', (select status from app.bug_report where happened like 'Old app:%'), 'fixed');
select app.client_error_add('{"message":"x is not a function","path":"/pricing"}');
select app.client_error_add('{"message":"x is not a function","path":"/pricing"}');
select test.eq('the same browser error counts up instead of filling the table', (select count(*) || '/' || max(count) from app.client_error), '1/2');
select app.client_error_add('{"message":"boom","path":"/pricing?email=a@example.test"}');
select test.ok('a path with a query string is not kept', (select path is null from app.client_error where message = 'boom'));
select test.ok('the logs read has activity, reports, errors and the outbox', (select d ? 'activity' and d ? 'bugs' and d ? 'errors' and d ? 'emails' from (select app.door('00000000-0000-0000-0000-0000000000a2', 'aal2', 'staff_read', 'logs') d) q));
select test.ok('the outbox list shows no address', (select d -> 'emails' -> 0 ? 'code' and not d -> 'emails' -> 0 ? 'to' from (select app.door('00000000-0000-0000-0000-0000000000a2', 'aal2', 'staff_read', 'logs') d) q)
  or (select count(*) from app.notification_outbox) = 0);
-- email routing
select app.email_queue('routed@example.test', 't', 'S', '<p>x</p>', 'x', 'transactional', null, 'route:1');
select test.throws('marketing mail needs an unsubscribe link', $$select app.email_queue('routed@example.test', 'm', 'S', '<p>x</p>', 'x', 'marketing', null, 'route:2')$$, null);
select test.throws('an unknown category is refused', $$select app.email_queue('routed@example.test', 'm', 'S', '<p>x</p>', 'x', 'newsletter', null, 'route:3')$$, null);
select app.email_queue('routed@example.test', 'm', 'S', '<p>x</p>', 'x', 'marketing', 'https://adrunners.ca/unsubscribe?e=x', 'route:4');
select app.unsubscribe('routed@example.test');
select app.email_queue('routed@example.test', 'm', 'S', '<p>x</p>', 'x', 'marketing', 'https://adrunners.ca/unsubscribe?e=x', 'route:5');
select test.eq('after unsubscribing, new marketing mail is suppressed as it is queued', (select status from app.notification_outbox where dedupe_key = 'route:5'), 'suppressed');
select test.eq('a receipt still goes to an unsubscribed address', (select status from app.notification_outbox where dedupe_key = 'route:1'), 'queued');
select test.ok('the sender gets the unsubscribed list apart from bounces', (select d -> 'unsubscribed' ? 'routed@example.test' and not d -> 'suppressed' ? 'routed@example.test' from (select app.outbox_due(50) d) q));
select app.email_suppress('routed@example.test', 'bounce');
select test.eq('after a bounce nothing is sent to the address', (select status from app.notification_outbox where dedupe_key = 'route:1'), 'suppressed');
-- kit 0.3.0 (0051): every email goes through SES, so a marketing row may be recorded as sent by SES
update app.notification_outbox set provider = 'ses' where dedupe_key = 'route:4';
select test.eq('a marketing row can be marked as sent by SES', (select provider from app.notification_outbox where dedupe_key = 'route:4'), 'ses');
