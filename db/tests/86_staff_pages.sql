-- Staff pages and plans (0088): who has a page, what it may show, whose lead and booking it brings, take down, Pro, and the money.
select test.suite('86_staff_pages');
insert into app.staff (id, email, name, role, owner) values
  ('00000000-0000-0000-0000-0000000086a1', 'sales86@example.test', 'Sky Sales', 'sales', false), ('00000000-0000-0000-0000-0000000086a2', 'other86@example.test', 'Oli Other', 'sales', false),
  ('00000000-0000-0000-0000-0000000086b1', 'admin86@example.test', 'Ada Admin', 'admin', false), ('00000000-0000-0000-0000-0000000086c1', 'ops86@example.test', 'Pat Ops', 'ops', false);
create function pg_temp.me(w text, p jsonb default '{}', who text default 'a1') returns jsonb language sql as $$
  select app.door(('00000000-0000-0000-0000-0000000086' || who)::uuid, 'aal2', case when w = 'my_page' then 'staff_read' else 'staff_do' end, w, p) $$;
create function pg_temp.adm(w text, p jsonb default '{}') returns jsonb language sql as $$
  select app.door('00000000-0000-0000-0000-0000000086b1', 'aal2', case when w = 'staff_pages' then 'admin_read' else 'admin_do' end, w, p) $$;
-- never on the 15th: the planner has its own run of the area on that day
insert into app.run (area_id, run_date, capacity) select id, current_date + 51 + (extract(day from current_date + 51) = 15)::integer, 2 from app.area where slug = 'oakville' on conflict do nothing;
create temp table rn as select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.run_date = current_date + 51 + (extract(day from current_date + 51) = 15)::integer;

-- who has a page
select test.throws('Operations has no page', $$select pg_temp.me('my_page', '{}', 'c1')$$, 'comes with the Sales role');
select test.throws('an Admin has no page', $$select pg_temp.me('page_save', '{"handle":"ada-admin","name":"Ada"}', 'b1')$$, 'comes with the Sales role');
select test.eq('Sales starts on the free plan with no page', (select (v #>> '{mine,page}') is null and v #>> '{plan,current}' = 'free' from pg_temp.me('my_page') v), true);
select test.throws('a reserved address is taken', $$select pg_temp.me('page_save', '{"handle":"adrunners","name":"Sky"}')$$, 'address is taken');
select test.throws('no markup', $$select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Sky","bio":"<b>hi</b>"}')$$, 'plain text');
-- what it may show
select test.throws('an area we do not cover is refused', $$select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Sky","items":["area:atlantis"]}')$$, 'your own list');
select test.throws('and so is anything else', $$select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Sky","items":["https://example.test"]}')$$, 'your own list');
select test.throws('and a run nobody made', $$select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Sky","items":["run:00000000-0000-0000-0000-000000000000"]}')$$, 'your own list');
select pg_temp.me('page_save', jsonb_build_object('handle', 'sky-sales', 'name', 'Sky Sales', 'headline', 'Door hangers in Oakville', 'kind', 'owner', 'items', jsonb_build_array('area:oakville', 'run:' || (select id from rn))));
select test.eq('an area and an open run are saved', (select cardinality(items) || ' ' || kind from app.personal_page where handle = 'sky-sales'), '2 staff');
select test.throws('another person cannot take the address', $$select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Oli"}', 'a2')$$, 'address is taken');
select test.throws('a photo in another folder is refused', $$select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Sky","photo_key":"artwork/2026/12/x.png"}')$$, 'Upload the photo again');
select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Sky Sales","items":["area:oakville"],"photo_key":"pages/00000000-0000-0000-0000-0000000086a1/one.jpg"}');
select test.eq('a new photo names the one it replaced', pg_temp.me('page_save', '{"handle":"sky-sales","name":"Sky Sales","items":["area:oakville"],"photo_key":"pages/00000000-0000-0000-0000-0000000086a1/two.jpg"}') ->> 'replaced', 'pages/00000000-0000-0000-0000-0000000086a1/one.jpg');
-- not public before it is published
select test.ok('a draft is not public', app.page_public('{"handle":"sky-sales"}') is null);
select test.ok('and not in the sitemap', not app.page_live_paths() @> '[{"handle":"sky-sales"}]');
select test.throws('and takes no message', $$select app.page_lead('{"handle":"sky-sales","name":"Ann","email":"ann86@example.test","rate_key":"k86"}')$$, 'not taking messages');
select pg_temp.me('page_publish', '{"live":true}');
select test.eq('published, with the badge of the free plan', app.page_public('{"handle":"sky-sales"}') ->> 'badge', 'true');
select test.ok('the sitemap lists it', app.page_live_paths() @> '[{"handle":"sky-sales"}]');

-- a message through the page: the lead, the To-do and the alert are that person's
create temp table ld as select (app.page_lead('{"handle":"sky-sales","name":"Ann Asker","email":"ann86@example.test","message":"Oakville in March?","rate_key":"k86"}') ->> 'lead_id')::uuid id;
select test.eq('the lead is given to them', (select owner_id::text || ' ' || source || ' ' || path from app.lead where id = (select id from ld)), '00000000-0000-0000-0000-0000000086a1 page:sky-sales /p/sky-sales');
select test.eq('and the To-do', (select assignee_staff_id from app.todo where kind = 'lead_reply' and subject_id = (select id from ld)), '00000000-0000-0000-0000-0000000086a1'::uuid);
select test.eq('the alert reaches them and the Admin, not the rest of Sales', (select string_agg(right(staff_id::text, 2), ',' order by staff_id) from app.alert where url = '/staff/leads?lead=' || (select id from ld) and staff_id::text like '%0086__'), 'a1,b1');
select test.eq('another sales person does not see it', (select count(*) from jsonb_array_elements(app.door('00000000-0000-0000-0000-0000000086a2', 'aal2', 'staff_read', 'leads', '{}')) x where x ->> 'id' = (select id::text from ld)), 0::bigint);
select app.page_lead('{"handle":"sky-sales","name":"Ann Asker","email":"ann86@example.test","message":"Oakville in March?","rate_key":"k86"}');
select test.eq('the same form twice is one lead', (select count(*) from app.lead where email = 'ann86@example.test'), 1::bigint);
select app.page_lead('{"handle":"sky-sales","name":"Ann Asker","email":"ann86@example.test","message":"And in April?","rate_key":"k86"}');
select test.eq('other words are a message of their own', (select count(*) from app.lead where email = 'ann86@example.test'), 2::bigint);
select app.page_lead(jsonb_build_object('handle', 'sky-sales', 'name', 'Bo Asker', 'phone', '905 555 010' || i, 'rate_key', 'k86')) from generate_series(1, 2) i;
select test.throws('five messages an hour from one address', $$select app.page_lead('{"handle":"sky-sales","name":"Bo","phone":"905 555 0109","rate_key":"k86"}')$$, 'a lot of messages');

-- a booking after a visit: that person is its salesperson, for every month of a campaign
create temp table bk as select (app.capture('{"kind":"slot_request","name":"Cy Client","email":"cy86@example.test","area":"oakville","months":"2","page_ref":"sky-sales"}') ->> 'booking_id')::uuid id;
select test.eq('both months are theirs, and name the page', (select count(*) from app.slot_booking where lead_id = (select lead_id from app.slot_booking where id = (select id from bk)) and assignee_staff_id = '00000000-0000-0000-0000-0000000086a1' and via_page = 'sky-sales'), 2::bigint);
select test.eq('the booking page says so', app.staff_booking(jsonb_build_object('id', (select id from bk))) ->> 'via_page', 'sky-sales');
select test.eq('a request with no visit is nobody''s', (select b.assignee_staff_id from app.slot_booking b where b.id = (app.capture('{"kind":"slot_request","name":"Di","email":"di86@example.test","area":"oakville","page_ref":"nobody-here"}') ->> 'booking_id')::uuid), null::uuid);

-- suspended: gone at once, and back with the person
update app.staff set active = false where id = '00000000-0000-0000-0000-0000000086a1';
select test.ok('suspending hides the page at once', app.page_public('{"handle":"sky-sales"}') is null and app.page_ref('sky-sales') is null);
update app.staff set active = true, role = 'ops' where id = '00000000-0000-0000-0000-0000000086a1';
select test.ok('leaving Sales hides it too', app.page_public('{"handle":"sky-sales"}') is null);
update app.staff set role = 'sales' where id = '00000000-0000-0000-0000-0000000086a1';

-- take down
select test.throws('Sales cannot take a page down', $$select app.door('00000000-0000-0000-0000-0000000086a2', 'aal2', 'admin_do', 'page_takedown', '{"id":"00000000-0000-0000-0000-0000000086a1","reason":"no"}')$$, 'administrators');
select test.throws('a reason is needed, in plain words', $$select pg_temp.adm('page_takedown', '{"id":"00000000-0000-0000-0000-0000000086a1"}')$$, 'Write the reason');
select pg_temp.adm('page_takedown', '{"id":"00000000-0000-0000-0000-0000000086a1","reason":"The headline is not true"}');
select test.ok('taken down is gone', app.page_public('{"handle":"sky-sales"}') is null);
select test.throws('and its owner cannot publish it', $$select pg_temp.me('page_publish', '{"live":true}')$$, 'taken down: The headline');
select pg_temp.adm('page_takedown', '{"id":"00000000-0000-0000-0000-0000000086a1","on":false}'), pg_temp.me('page_publish', '{"live":true}');
select test.ok('lifted, it can be published again', app.page_public('{"handle":"sky-sales"}') is not null);

-- the free limit, and Pro
create function pg_temp.set(p jsonb) returns jsonb language sql as $$ select pg_temp.adm('page_settings', '{"price":"15","items":"10","ref_days":"30","plans_on":true,"pages_on":true,"reserved":"adrunners","blocked_words":"almash"}'::jsonb || p) -> 'settings' $$;
select test.eq('Free shows ten items', pg_temp.me('my_page') #>> '{mine,item_limit}', '10');
select pg_temp.set('{"items":"1"}');
select test.throws('one more than the free limit is refused', $$select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Sky","items":["area:oakville","area:mississauga"]}')$$, 'Your plan shows 1');
select pg_temp.set('{}');
select test.throws('an own domain comes with Pro', $$select pg_temp.me('page_domain', '{"domain":"www.sky-sales.example"}')$$, 'paid plan');
select pg_temp.adm('plan_grant', '{"id":"00000000-0000-0000-0000-0000000086a1","note":"Top of the month"}');
select test.eq('an Admin includes Pro: no badge, no limit', (select (app.page_public('{"handle":"sky-sales"}') ->> 'badge') || ' ' || coalesce(v #>> '{mine,item_limit}', 'none') || ' ' || (v #>> '{plan,subscription,source}') from pg_temp.me('my_page') v), 'false none granted');
select test.throws('only for Sales', $$select pg_temp.adm('plan_grant', '{"id":"00000000-0000-0000-0000-0000000086c1"}')$$, 'Sales role');
select test.eq('the email is waiting for the site to build it', (select string_agg(x ->> 'kind', ',') from jsonb_array_elements(app.plan_mails_due()) x where x ->> 'email' = 'sales86@example.test'), 'granted');
select app.plan_mails_sent((select array_agg((x ->> 'id')::bigint) from jsonb_array_elements(app.plan_mails_due()) x));
select test.eq('once', jsonb_array_length(app.plan_mails_due()), 0);

-- the own domain: never the brand's, only when proven
select test.throws('not the main address', $$select pg_temp.me('page_domain', '{"domain":"https://AdRunners.ca/x"}')$$, 'belongs to AdRunners');
select test.throws('nor a name under it', $$select pg_temp.me('page_domain', '{"domain":"staff.adrunners.ca"}')$$, 'belongs to AdRunners');
select test.throws('nor a look-alike', $$select pg_temp.me('page_domain', '{"domain":"ad-runners-deals.example"}')$$, 'belongs to AdRunners');
select pg_temp.me('page_domain', '{"domain":"www.sky-sales.example"}');
select test.ok('an unproven domain is not served', not app.page_host_allowed('www.sky-sales.example') and app.page_route('www.sky-sales.example') ->> 'handle' is null);
select app.page_domain_result(jsonb_build_object('id', x ->> 'id', 'domain', x ->> 'domain', 'found', true)) from jsonb_array_elements(app.page_domains_due()) x where x ->> 'domain' = 'www.sky-sales.example';
select test.eq('proven, it shows the page', app.page_route('WWW.sky-sales.example') ->> 'handle', 'sky-sales');
select test.ok('still listed, with the domain the sitemap leaves out', app.page_live_paths() @> '[{"handle":"sky-sales","domain":"www.sky-sales.example"}]');
select test.eq('a visit counts only for a live page', (app.page_route(null, 'sky-sales') ->> 'via') || ' ' || coalesce(app.page_route(null, 'nobody-here') ->> 'via', 'none'), 'sky-sales none');
select pg_temp.adm('plan_grant_end', '{"id":"00000000-0000-0000-0000-0000000086a1"}');
select test.ok('without Pro the domain stops and the free address stays', not app.page_host_allowed('www.sky-sales.example') and app.page_public('{"handle":"sky-sales"}') is not null);

-- buying Pro
create function pg_temp.start(h text) returns jsonb language sql as $$ select app.plan_start(jsonb_build_object('subject', '00000000-0000-0000-0000-0000000086a1', 'plan', 'pro', 'party_id', '00000000-0000-0000-0000-0000000086a1', 'email', 'sales86@example.test', 'name', 'Sky Sales', 'token_sha256', h)) $$;
create temp table st as select pg_temp.start(repeat('a', 64)) v;
select test.eq('the pay page shows 15 dollars with the HST inside', (select (v ->> 'total_cents') || ' ' || (v ->> 'tax_cents') || ' ' || (v ->> 'title') from app.plan_pay_view(repeat('a', 64)) v), '1500 173 Pro plan, one month');
insert into app.payment (reference, kind, status, amount_cents, captured_cents) select v ->> 'reference', 'charge', 'succeeded', 1500, 1500 from st;
select test.eq('paying turns it on', app.plan_settle((select v ->> 'reference' from st)) ->> 'paid', 'true');
select test.eq('it is not an unclaimed payment', (select count(*) from jsonb_array_elements(app.recon_view() -> 'unclaimed') x where x ->> 'reference' like 'PLAN-%'), 0::bigint);
select test.eq('the books know what it is', app.ledger_parts((select v ->> 'reference' from st), 'charge')::text, '[{"a": "4020", "cents": 1327}, {"a": "2100", "cents": 173}]');
select test.eq('a slot payment is booked as before', app.ledger_parts('AR-nothing', 'charge'), null::jsonb);
insert into app.payment (reference, kind, status, amount_cents, captured_cents) select v ->> 'reference', 'charge', 'succeeded', 1500, 1500 from st;
select app.plan_sweep();
select test.eq('money taken twice is a refund To-do for Finance', (select role || ' ' || title from app.todo where kind = 'plan_refund' and done_at is null), (select 'finance Refund $15.00 for ' || (v ->> 'reference') || ' in Airwallex: this plan month needed no payment' from st));
update app.payment set refunded_cents = 1500 where id = (select subject_id from app.todo where kind = 'plan_refund');
select app.page_plans_check();
select test.eq('that closes when the money went back', (select count(*) from app.todo where kind = 'plan_refund' and done_at is null), 0::bigint);
-- nobody pays again for a page they may not have
update app.staff set active = false where id = '00000000-0000-0000-0000-0000000086a1';
select app.page_plans_check();
select test.ok('a suspended person is not charged again', (select cancel_at_period_end from app.plan_subscription where subject = '00000000-0000-0000-0000-0000000086a1' and status = 'active'));
update app.staff set active = true where id = '00000000-0000-0000-0000-0000000086a1';
select test.eq('back at work, they can keep it', (pg_temp.me('page_plan', '{"do":"resume"}') #>> '{plan,subscription,cancel_at_period_end}'), 'false');
select test.throws('a price from the form is never taken', $$select pg_temp.me('page_plan', '{"do":"choose"}')$$, 'not available');

-- taken down: not renewed, not sold, and back when it is lifted
select pg_temp.adm('page_takedown', '{"id":"00000000-0000-0000-0000-0000000086a1","reason":"Checking the photo"}');
select app.page_plans_check();
select test.ok('a page that is taken down does not renew', (select cancel_at_period_end from app.plan_subscription where subject = '00000000-0000-0000-0000-0000000086a1' and status = 'active'));
select test.throws('and Pro is not sold for it', $$select pg_temp.start(repeat('86b0', 16))$$, 'nothing to pay for');
select pg_temp.adm('page_takedown', '{"id":"00000000-0000-0000-0000-0000000086a1","on":false}'), pg_temp.me('page_publish', '{"live":true}'), pg_temp.me('page_plan', '{"do":"resume"}');
-- a payment nobody could confirm: one To-do for that charge, closed when it is answered
insert into app.plan_charge (subscription_id, period_no, amount_cents, doubt_since) select id, 2, 1500, now() - interval '2 days' from app.plan_subscription where subject = '00000000-0000-0000-0000-0000000086a1' and status = 'active';
select app.plan_sweep();
select test.eq('a To-do to look it up', (select count(*) from app.todo where kind = 'plan_doubt' and done_at is null), 1::bigint);
update app.plan_charge set doubt_since = null where period_no = 2 and status = 'open';
select app.page_plans_check();
select test.eq('it closes when the charge is no longer in doubt', (select count(*) from app.todo where kind = 'plan_doubt' and done_at is null), 0::bigint);
delete from app.plan_charge where period_no = 2 and status = 'open';
-- an address stays with its person
select pg_temp.me('page_publish', '{"live":false}'), pg_temp.me('page_save', '{"handle":"sky-north","name":"Sky Sales"}');
select test.throws('nobody else gets an address a page once had', $$select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Oli Other"}', 'a2')$$, 'address is taken');
select pg_temp.me('page_save', '{"handle":"sky-sales","name":"Sky Sales"}'), pg_temp.me('page_publish', '{"live":true}');

-- the settings
select test.throws('a price is dollars', $$select pg_temp.set('{"price":"0"}')$$, 'in dollars');
select test.eq('Admin sets the price, the free limit and the days', (select (v #>> '{plans,1,price_cents}') || ' ' || (v #>> '{plans,0,limits,items}') || ' ' || (v #>> '{page,ref_days}') from pg_temp.set('{"price":"19.50","items":"6","ref_days":"45"}') v), '1950 6 45');
select test.eq('the running plan keeps the price it was bought at', (select price_cents from app.plan_subscription where subject = '00000000-0000-0000-0000-0000000086a1' and status = 'active'), 1500::bigint);
select pg_temp.set('{"pages_on":false}');
select test.ok('pages off: every page is hidden', app.page_public('{"handle":"sky-sales"}') is null);
select pg_temp.set('{}');
select test.eq('the feature this site does not have is not on sale', (select count(*) from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'features' ? 'own_email_logo'), 0::bigint);

-- a month given back in full ends the plan; a plan that ran out long ago ends and is not charged; a suspended person's pay link closes
update app.payment set refunded_cents = captured_cents where id = (select c.payment_id from app.plan_charge c join app.plan_subscription u on u.id = c.subscription_id where u.subject = '00000000-0000-0000-0000-0000000086a1' and u.status = 'active');
select app.page_plans_check();
select test.eq('refunded in full: Pro ends', (select status || ' ' || end_reason from app.plan_subscription where subject = '00000000-0000-0000-0000-0000000086a1' order by created_at desc limit 1), 'ended closed');
create temp table st2 as select pg_temp.start(repeat('86c0', 16)) v;
update app.staff set active = false where id = '00000000-0000-0000-0000-0000000086a1';
select app.page_plans_check();
select test.eq('suspended: the open pay link closes', (app.plan_pay_view(repeat('86c0', 16)) ->> 'held') || ' ' || (select status from app.payment_request where reference = (select v ->> 'reference' from st2)), 'true canceled');
insert into app.payment (reference, kind, status, amount_cents, captured_cents) select v ->> 'reference', 'charge', 'succeeded', 1950, 1950 from st2;
select test.eq('money that comes in after that goes back', app.plan_settle((select v ->> 'reference' from st2)) ->> 'refund', 'true');
update app.staff set active = true where id = '00000000-0000-0000-0000-0000000086a1';
create temp table st3 as select pg_temp.start(repeat('86d0', 16)) v;
insert into app.payment (reference, kind, status, amount_cents, captured_cents) select v ->> 'reference', 'charge', 'succeeded', (v ->> 'amount_cents')::bigint, (v ->> 'amount_cents')::bigint from st3;
select app.plan_settle((select v ->> 'reference' from st3));
update app.plan_subscription set anchor = now() - interval '4 months', period_end = now() - interval '3 months' where subject = '00000000-0000-0000-0000-0000000086a1' and status = 'active';
select app.page_plans_check();
select test.eq('out for months: it ends, and nothing is charged', (select status || ' ' || end_reason from app.plan_subscription where subject = '00000000-0000-0000-0000-0000000086a1' order by created_at desc limit 1) || ' ' || jsonb_array_length(app.plan_renew_claim()), 'ended unpaid 0');

-- the hub's word on a person
select app.staff_sync('{"staff_id":"00000000-0000-0000-0000-0000000086a1","status":"ended","role":"sales"}');
select test.ok('ended in the hub: the page is gone and the session is over', app.page_public('{"handle":"sky-sales"}') is null and app.session_revoked('s86', '00000000-0000-0000-0000-0000000086a1'));
select app.staff_sync('{"staff_id":"00000000-0000-0000-0000-0000000086a1","status":"active","role":"sales"}');
select test.ok('back in the hub: back here', app.page_public('{"handle":"sky-sales"}') is not null);
update app.staff set active = false where id = '00000000-0000-0000-0000-0000000086a2';
select app.staff_sync('{"staff_id":"00000000-0000-0000-0000-0000000086a2","status":"active","role":"sales"}');
select test.ok('who an Admin suspended here stays suspended', not (select active from app.staff where id = '00000000-0000-0000-0000-0000000086a2'));
select app.staff_sync('{"staff_id":"00000000-0000-0000-0000-0000000086a1","status":"active","role":"cook"}');
select test.ok('a role we do not have opens nothing', not (select active from app.staff where id = '00000000-0000-0000-0000-0000000086a1'));
select app.staff_upsert('00000000-0000-0000-0000-0000000086a1', 'sales86@example.test', 'Sky Sales', 'sales', false);
select app.staff_revoke('00000000-0000-0000-0000-0000000086a1');
select test.eq('every session ends when the hub says so, a new one counts', app.session_revoked('s86', '00000000-0000-0000-0000-0000000086a1', extract(epoch from now())::bigint - 60) || ' ' || app.session_revoked('s86', '00000000-0000-0000-0000-0000000086a1', extract(epoch from now())::bigint + 1), 'true false');
