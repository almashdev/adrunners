-- The leads dashboard (REQ-112): every lead, request and win of the range counted once, with its money; Sales see their own leads and the
-- open pool, as in the leads list; a role that does not work leads or money is refused.
select test.suite('lead dashboard');
select test.mk_staff('ld_a', 'sales');
select test.mk_staff('ld_b', 'sales');
select test.mk_staff('ld_adm', 'admin');
select test.mk_staff('ld_ops', 'ops');
create temp table ld_before as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
insert into app.lead (id, kind, name, email, owner_id) values (test.id('ld:l1'), 'contact', 'Dana Dash', 'ld-dana@example.test', test.id('staff:ld_a')), (test.id('ld:l2'), 'contact', 'Hal Held', 'ld-hal@example.test', test.id('staff:ld_b'));
insert into app.advertiser (id, business_name, contact_name, email) values (test.id('ld:adv'), 'Dash Plumbing', 'Dana Dash', 'ld-dana@example.test');
insert into app.slot_booking (number, advertiser_id, lead_id, area_id, slot_type_id, status, quote_cents, tax_cents, paid_at)
  select 'AR-LD001', test.id('ld:adv'), test.id('ld:l1'), (select id from app.area where slug = 'oakville'), 'door_hanger', 'booked', 40000, 5200, now();
create temp table ld_after as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
create function pg_temp.up(p_who text, p_key text) returns bigint language sql as $$
  select case p_who when 'sales' then (a.sales #>> array['totals', p_key])::bigint - (b.sales #>> array['totals', p_key])::bigint else (a.adm #>> array['totals', p_key])::bigint - (b.adm #>> array['totals', p_key])::bigint end from ld_after a, ld_before b $$;
select test.eq('Sales count their own lead, not the one a colleague holds', pg_temp.up('sales', 'captured'), 1::bigint);
select test.eq('an Admin counts both leads', pg_temp.up('adm', 'captured'), 2::bigint);
select test.eq('the slot counts as one request', pg_temp.up('adm', 'requested'), 1::bigint);
select test.eq('and as one paid run', pg_temp.up('adm', 'booked'), 1::bigint);
select test.eq('with its money', pg_temp.up('adm', 'revenue_cents'), 40000::bigint);
select test.ok('the source is named in words', exists (select 1 from ld_after, jsonb_array_elements(adm -> 'sources') x where x ->> 'label' = 'Contact form'));
select test.eq('30 days has a bar a day', jsonb_array_length(app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"30"}') -> 'series'), 30);
select test.ok('all time adds up to at least today', (app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"all"}') #>> '{totals,captured}')::bigint >= (select (adm #>> '{totals,captured}')::bigint from ld_after));
select test.throws('Operations cannot open it', $$select app.door(test.id('staff:ld_ops'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}')$$, 'This is for');
select test.eq('the server role cannot read it around the door', has_function_privilege('service_role', 'app.lead_dashboard(jsonb)', 'execute'), false);
