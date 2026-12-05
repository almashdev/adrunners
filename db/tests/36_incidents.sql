-- 0049: the incident log.
select test.suite('36 incidents');
insert into app.staff (id, email, name, role) values (test.id('staff:in_sal'), 'in-sal@example.test', 'Sam Sales', 'sales'), (test.id('staff:in_ops'), 'in-ops@example.test', 'Olu Ops', 'ops'), (test.id('staff:in_fin'), 'in-fin@example.test', 'Fay Finance', 'finance') on conflict (id) do nothing;
insert into app.advertiser (id, email, business_name, contact_name) values (test.id('adv:in'), 'in-adv@example.test', 'Incident Plumbing', 'Pat Plumber');
insert into app.slot_booking (id, number, advertiser_id, slot_type_id, status, public_token) values (test.id('book:in'), 'AR-IN001', test.id('adv:in'), 'flyer', 'booked', repeat('d', 64));

select test.eq('Sales records an incident on a request', (app.door(test.id('staff:in_sal'), 'aal2', 'staff_do', 'incident_add', '{"kind": "missed_doors", "body": "Two streets skipped", "number": "ar-in001"}') ->> 'ok')::boolean, true);
select test.eq('it is linked to the request', (select booking_id from app.incident where body = 'Two streets skipped'), test.id('book:in'));
select test.eq('it raises an alert', (select count(*) > 0 from app.alert where title like 'New incident: missed doors%'), true);
select test.throws('an unknown request number is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'incident_add', '{"kind": "other", "body": "Something", "number": "AR-NOPE"}')$$, test.id('staff:in_sal')), 'No request has that number');
select test.throws('a missing description is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'incident_add', '{"kind": "other", "body": " "}')$$, test.id('staff:in_sal')), 'Say what happened');
select test.throws('Finance cannot record one', format($$select app.door(%L, 'aal2', 'staff_do', 'incident_add', '{"kind": "other", "body": "Something"}')$$, test.id('staff:in_fin')), 'Finance staff can read');
select test.eq('Finance can read the list', jsonb_array_length(app.door(test.id('staff:in_fin'), 'aal2', 'staff_read', 'incidents', '{}') -> 'rows') >= 1, true);
select test.throws('Sales cannot resolve', format($$select app.door(%L, 'aal2', 'staff_do', 'incident_resolve', jsonb_build_object('id', (select id from app.incident where body = 'Two streets skipped'), 'resolution', 'Sent a crew back'))$$, test.id('staff:in_sal')), 'Operations and administrators');
select app.door(test.id('staff:in_ops'), 'aal2', 'staff_do', 'incident_resolve', jsonb_build_object('id', (select id from app.incident where body = 'Two streets skipped'), 'resolution', 'Sent a crew back'));
select test.eq('Operations resolved it', (select status from app.incident where body = 'Two streets skipped'), 'resolved');
select test.throws('a resolved incident cannot be resolved again', format($$select app.door(%L, 'aal2', 'staff_do', 'incident_resolve', jsonb_build_object('id', (select id from app.incident where body = 'Two streets skipped'), 'resolution', 'Again'))$$, test.id('staff:in_ops')), 'not open');
select test.eq('a browser role cannot run the functions', has_function_privilege('anon', 'app.incident_add(jsonb, uuid)', 'execute') or has_function_privilege('authenticated', 'app.incidents_list()', 'execute'), false);
