-- 0048: reviews of delivered slots.
select test.suite('35 reviews');
insert into app.staff (id, email, name, role) values (test.id('staff:rv_adm'), 'rv-adm@example.test', 'Ada Admin', 'admin'), (test.id('staff:rv_sal'), 'rv-sal@example.test', 'Sam Sales', 'sales'), (test.id('staff:rv_fin'), 'rv-fin@example.test', 'Fay Finance', 'finance') on conflict (id) do nothing;
insert into app.advertiser (id, email, business_name, contact_name) values (test.id('adv:rv'), 'rv-adv@example.test', 'Review Plumbing', 'Pat Plumber');
insert into app.slot_booking (id, number, advertiser_id, slot_type_id, status, public_token) values (test.id('book:rv_done'), 'AR-RV001', test.id('adv:rv'), 'flyer', 'delivered', repeat('a', 64));
insert into app.slot_booking (id, number, advertiser_id, slot_type_id, status, public_token) values (test.id('book:rv_open'), 'AR-RV002', test.id('adv:rv'), 'flyer', 'booked', repeat('b', 64));
insert into app.slot_booking (id, number, advertiser_id, slot_type_id, status, public_token) values (test.id('book:rv_low'), 'AR-RV003', test.id('adv:rv'), 'flyer', 'delivered', repeat('c', 64));

select test.eq('the page reads the slot', app.review_get(repeat('a', 64)) ->> 'number', 'AR-RV001');
select test.eq('an unknown token reads nothing', app.review_get(repeat('f', 64)) is null, true);
select test.throws('a slot not yet delivered cannot be rated', format($$select app.review_submit(%L, '{"rating": "5"}')$$, repeat('b', 64)), 'once it is delivered');
select test.throws('a rating outside 1 to 5 is refused', format($$select app.review_submit(%L, '{"rating": "7"}')$$, repeat('a', 64)), 'Pick 1 to 5');
select test.eq('five stars is published', (app.review_submit(repeat('a', 64), '{"rating": "5", "body": "Great"}') ->> 'rating')::integer, 5);
select test.eq('the review is stored published', (select status from app.review where booking_id = test.id('book:rv_done')), 'published');
select test.throws('a second review is refused', format($$select app.review_submit(%L, '{"rating": "1"}')$$, repeat('a', 64)), 'already has a review');
select app.review_submit(repeat('c', 64), '{"rating": "2", "body": "Late"}');
select test.eq('two stars stays private', (select status from app.review where booking_id = test.id('book:rv_low')), 'private');
select test.eq('two stars raises an alert for Sales', (select count(*) > 0 from app.alert where title like '2 star review on AR-RV003%'), true);

create temp table rv as select app.door(test.id('staff:rv_sal'), 'aal2', 'staff_read', 'reviews', '{}') r;
select test.eq('Sales reads both reviews', (select jsonb_array_length(r -> 'rows') >= 2 from rv), true);
select test.throws('Finance cannot read reviews', format($$select app.door(%L, 'aal2', 'staff_read', 'reviews', '{}')$$, test.id('staff:rv_fin')), 'Sales, Operations and administrators');
select test.throws('Sales cannot hide a review', format($$select app.door(%L, 'aal2', 'admin_do', 'review_set', jsonb_build_object('id', (select id from app.review where booking_id = test.id('book:rv_done')), 'status', 'hidden'))$$, test.id('staff:rv_sal')), 'administrators');
select app.door(test.id('staff:rv_adm'), 'aal2', 'admin_do', 'review_set', jsonb_build_object('id', (select id from app.review where booking_id = test.id('book:rv_done')), 'status', 'hidden'));
select test.eq('Admin hid it', (select status from app.review where booking_id = test.id('book:rv_done')), 'hidden');
select test.eq('a browser role cannot run the staff reads', has_function_privilege('anon', 'app.staff_reviews()', 'execute') or has_function_privilege('authenticated', 'app.review_set(jsonb)', 'execute'), false);
