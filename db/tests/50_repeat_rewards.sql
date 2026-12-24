-- Repeat advertiser saving (REQ-056): steps by paid slots in 12 months, the larger of the saving and a code, the cap,
-- the off switch, a wrong step in the settings, and no change once money is in.
select test.suite('50_repeat_rewards');
update app.setting set value = 'true' where key = 'reward_on';
update app.setting set value = '[[3, 500], [6, 800]]' where key = 'reward_tiers';
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-0000000050a1', 'sales50@example.test', 'Sol Sales', 'sales', false), ('00000000-0000-0000-0000-0000000050f1', 'fin50@example.test', 'Fern Finance', 'finance', false);
insert into app.run (area_id, run_date, capacity) select id, current_date + 75, 10 from app.area where slug = 'oakville' on conflict do nothing;
update app.run set status = 'planned', capacity = 10 where run_date = current_date + 75 and area_id = (select id from app.area where slug = 'oakville');
create temp table adv as with i as (insert into app.advertiser (email, contact_name, business_name) values ('repeat50@example.test', 'Rae Repeat', 'Repeat Roofing') returning id) select id from i;
create function pg_temp.slot(p_paid timestamptz, p_status text) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status) select (select id from adv), a.id, r.id, (select id from app.slot_type order by id limit 1), 'requested'
    from app.area a join app.run r on r.area_id = a.id and r.run_date = current_date + 75 where a.slug = 'oakville' returning id into v;
  if p_paid is not null then
    alter table app.slot_booking disable trigger user;
    update app.slot_booking set paid_at = p_paid, status = p_status, run_id = null where id = v;
    alter table app.slot_booking enable trigger user;
  end if;
  return v;
end $$;
create temp table q as select pg_temp.slot(null, null) as id;
create function pg_temp.quote(p text) returns app.slot_booking language plpgsql as $$
declare b app.slot_booking;
begin
  perform app.door('00000000-0000-0000-0000-0000000050a1', 'aal2', 'staff_do', 'booking_quote', jsonb_build_object('id', (select id from q), 'amount', p));
  select * into b from app.slot_booking where id = (select id from q);
  return b;
end $$;
select pg_temp.slot(now() - interval '1 month', 'delivered'), pg_temp.slot(now() - interval '2 months', 'booked');
select pg_temp.slot(now() - interval '13 months', 'delivered'), pg_temp.slot(now() - interval '1 month', 'cancelled');
select test.eq('two paid slots, an old one and a cancelled one give no saving', (select reward_cents from pg_temp.quote('400')), 0);
select test.eq('the account shows the next step', app.reward_status((select id from adv)), '{"bp": 0, "runs": 2, "next_bp": 500, "next_runs": 3}'::jsonb);
select pg_temp.slot(now() - interval '3 months', 'delivered');
select test.eq('three paid slots take 5 percent off a new quote', (select reward_cents from pg_temp.quote('400')), 2000);
select test.eq('the price and the HST follow', (select quote_cents || ' ' || tax_cents from app.slot_booking where id = (select id from q)), '38000 4940');
select test.eq('the advertiser sees the line on their request', app.booking_money_public((select id from q)) ->> 'reward_cents', '2000');
select test.eq('staff see it with where the advertiser stands', app.booking_money_staff((select id from q)) -> 'rewards' ->> 'bp', '500');
-- a code: the larger one counts, never both
insert into app.promo_code (code, label, percent_bp, starts_at) values ('SMALL50', '3 percent', 300, now() - interval '1 day'), ('LARGE50', '10 percent', 1000, now() - interval '1 day');
create temp table tok as select public_token as t from app.slot_booking where id = (select id from q);
select test.throws('a smaller code is kept for another slot', format($$select app.promo_apply('%s', '{"code":"SMALL50"}')$$, (select t from tok)), 'as much or more');
select test.ok('the smaller code is not on the booking', (select promo_id is null and reward_cents = 2000 from app.slot_booking where id = (select id from q)));
select app.promo_apply((select t from tok), '{"code":"LARGE50"}');
select test.eq('a larger code takes the place of the saving', (select promo_cents || ' ' || reward_cents from app.slot_booking where id = (select id from q)), '4000 0');
select app.promo_apply((select t from tok), '{"remove":true}');
select test.eq('taking the code off brings the saving back', (select promo_cents || ' ' || reward_cents from app.slot_booking where id = (select id from q)), '0 2000');
-- a smaller code that came with the request form: beaten, never shown as a problem, never counted as used
update app.slot_booking set promo_id = (select id from app.promo_code where code = 'SMALL50') where id = (select id from q);
select app.quote_reprice((select id from q));
update app.promo_code set ends_at = now() - interval '1 hour' where code = 'SMALL50';
select test.ok('an ended code the saving beat does not stop paying', app.booking_money_public((select id from q)) ->> 'promo_problem' is null);
-- a quote already sent keeps its price when another slot is paid or the setting changes
select app.quote_reprice((select id from q));
select pg_temp.slot(now() - interval '4 months', 'delivered'), pg_temp.slot(now() - interval '4 months', 'delivered'), pg_temp.slot(now() - interval '4 months', 'delivered');
select app.quote_reprice((select id from q));
select test.eq('a quote already sent keeps its saving when more slots are paid', (select reward_cents from app.slot_booking where id = (select id from q)), 2000);
-- six slots, the cap, the switch, a wrong step
select test.eq('six paid slots take 8 percent off', (select reward_cents from pg_temp.quote('400')), 3200);
select test.ok('no step is left after the last one', app.reward_status((select id from adv)) ->> 'next_runs' is null);
update app.setting set value = '500' where key = 'discount_cap_bp';
select test.eq('the cap holds', (select reward_cents from pg_temp.quote('400')), 2000);
update app.setting set value = '3000' where key = 'discount_cap_bp';
update app.setting set value = '[["x", 500], [3], [3, 500], 7]' where key = 'reward_tiers';
select test.eq('a step typed wrong is left out and the quote still goes', (select reward_cents from pg_temp.quote('400')), 2000);
update app.setting set value = '[[3, 500], [6, 800]]' where key = 'reward_tiers';
update app.setting set value = 'false' where key = 'reward_on';
select test.eq('switched off, a new quote has no saving', (select reward_cents from pg_temp.quote('400')), 0);
select test.ok('and nothing is shown', app.reward_status((select id from adv)) is null);
update app.setting set value = 'true' where key = 'reward_on';
-- money in: the price quoted stays; paid: a beaten code is not used up
select pg_temp.quote('400');
select app.door('00000000-0000-0000-0000-0000000050f1', 'aal2', 'staff_do', 'payment_manual', jsonb_build_object('id', (select id from q), 'amount', '40', 'method', 'etransfer'));
update app.setting set value = '[[3, 2000]]' where key = 'reward_tiers';
select app.quote_reprice((select id from q));
select test.eq('after a part payment the saving stays as quoted', (select reward_cents from app.slot_booking where id = (select id from q)), 3200);
update app.setting set value = '[[3, 500], [6, 800]]' where key = 'reward_tiers';
update app.slot_booking set paid_at = now() where id = (select id from q);
select test.eq('a code the saving beat is not counted as used', (select count(*) from app.promo_redemption where booking_id = (select id from q)), 0::bigint);
-- an extra run is a new quote: it gets the saving of today
update app.slot_booking set status = 'booked' where id = (select id from q);
insert into app.run (area_id, run_date, capacity) select id, current_date + 82, 10 from app.area where slug = 'oakville' on conflict do nothing;
update app.run set status = 'planned', capacity = 10 where run_date = current_date + 82 and area_id = (select id from app.area where slug = 'oakville');
select app.change_ask_create((select t from tok), jsonb_build_object('kind', 'extra_run', 'run_id', (select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.run_date = current_date + 82)));
select app.door('00000000-0000-0000-0000-0000000050a1', 'aal2', 'staff_do', 'change_decide', jsonb_build_object('id', (select id from app.change_ask where booking_id = (select id from q)), 'approve', true));
select test.eq('an extra run gets the saving too', (select n.reward_bp from app.change_ask c join app.slot_booking n on n.id = c.new_booking_id where c.booking_id = (select id from q)), 800);
select test.ok('a browser role cannot read the saving', not has_function_privilege('anon', 'app.reward_status(uuid)', 'execute') and not has_function_privilege('authenticated', 'app.reward_status(uuid)', 'execute'));
