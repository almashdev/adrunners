-- An open card link never stays payable at an old amount.
select test.suite('51_stale_pay_links');
update app.setting set value = 'false' where key = 'terms_esign';
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-0000000051a1', 'sales51@example.test', 'Sol Sales', 'sales', false), ('00000000-0000-0000-0000-0000000051b1', 'admin51@example.test', 'Abe Admin', 'admin', false);
insert into app.run (area_id, run_date, capacity) select id, current_date + 96, 10 from app.area where slug = 'oakville' on conflict do nothing;
update app.run set status = 'planned', capacity = 10 where run_date = current_date + 96 and area_id = (select id from app.area where slug = 'oakville');
create temp table q as with a as (insert into app.advertiser (email, contact_name) values ('link51@example.test', 'Lee Link') returning id),
  b as (insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status) select a.id, r.area_id, r.id, (select id from app.slot_type order by id limit 1), 'requested'
    from a, app.run r where r.run_date = current_date + 96 and r.area_id = (select id from app.area where slug = 'oakville') returning id, number, public_token) select * from b;
select app.door('00000000-0000-0000-0000-0000000051a1', 'aal2', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from q), 'amount', '400'));
create function pg_temp.pay(p_hash text) returns void language sql as $$
  select app.pay_begin(jsonb_build_object('token', (select public_token from q), 'terms', true, 'token_sha256', repeat(p_hash, 64))) $$;
create function pg_temp.link(p_hash text) returns text language sql as $$ select status || ' ' || amount_cents from app.payment_request where token_sha256 = repeat(p_hash, 64) $$;
select pg_temp.pay('1');
select app.quote_reprice((select id from q));
select test.eq('a price that did not move leaves the link open', pg_temp.link('1'), 'open 45200');
insert into app.promo_code (code, label, percent_bp, starts_at) values ('LINK51', '10 percent', 1000, now() - interval '1 day');
select app.promo_apply((select public_token from q), '{"code":"LINK51"}');
select test.eq('a code closes the link at the old amount', pg_temp.link('1'), 'canceled 45200');
select pg_temp.pay('2');
select app.door('00000000-0000-0000-0000-0000000051b1', 'aal2', 'staff_do', 'payment_manual', jsonb_build_object('id', (select id from q), 'amount', '100', 'method', 'etransfer'));
select test.eq('a part payment by hand closes the link at the old amount', pg_temp.link('2'), 'canceled 40680');
select pg_temp.pay('3');
select test.eq('the next link asks for what is left', pg_temp.link('3'), 'open 30680');
-- the card form was open when the link closed
select test.eq('the webhook sees the link is closed', app.payreq_status((select id from app.payment_request where token_sha256 = repeat('2', 64))), 'canceled');
create temp table old as select id from app.payment_request where token_sha256 = repeat('2', 64);
select test.eq('a card only authorized on a closed link is not booked', app.payreq_settle((select id from old), '{"id":"int_51","status":"requires_capture","amount":40680}') ->> 'ok', 'false');
select test.eq('a wrong amount is still refused', app.payreq_settle((select id from old), '{"id":"int_51","status":"succeeded","amount":100}') ->> 'reason', 'amount');
select test.eq('money taken on a closed link is recorded', app.payreq_settle((select id from old), '{"id":"int_51","status":"succeeded","amount":40680,"amount_received":40680,"currency":"cad"}') ->> 'ok', 'true');
select test.ok('and books the slot, so it cannot be paid twice', (select paid_at is not null and status = 'booked' from app.slot_booking where id = (select id from q)));
select test.throws('paying again is refused', $$select pg_temp.pay('4')$$, 'already paid');
update app.setting set value = 'true' where key = 'terms_esign';
