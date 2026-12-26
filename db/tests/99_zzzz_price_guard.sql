-- 0152 A typed slot price is checked: more than 30 percent below the estimate or the price needs an Admin (REQ-112).
select test.suite('99 price guard');
update app.manual_payment_limit set max_cents = 2000000 where role in ('finance', 'admin');
select test.mk_staff('pg_adm', 'admin'), test.mk_staff('pg_sal', 'sales');
update app.setting set value = 'false' where key = 'terms_esign';
insert into app.run (area_id, run_date, capacity, status) select id, current_date + g, 60, 'planned' from app.area, unnest(array[86, 93]) g where slug = 'oakville' on conflict do nothing;
update app.run set status = 'planned', capacity = 60 where run_date in (current_date + 86, current_date + 93) and area_id = (select id from app.area where slug = 'oakville');
create function pg_temp.d(p_who text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_do', p_name, p) $$;
create function pg_temp.mk(p_name text, p_config jsonb) returns uuid language plpgsql as $$
declare v_ad uuid; v uuid;
begin
  insert into app.advertiser (email, contact_name, auth_user_id) values (p_name || '@guard.example.test', 'Gwen Guard', gen_random_uuid()) returning id into v_ad;
  insert into app.slot_booking (id, advertiser_id, area_id, run_id, slot_type_id, status, config, estimate_cents) select test.id('guard:' || p_name), v_ad, r.area_id, r.id, 'door_hanger', 'requested', p_config, ((p_config ->> 'total')::numeric * 100)::integer
    from app.run r where r.run_date = current_date + 86 and r.area_id = (select id from app.area where slug = 'oakville') returning id into v;
  return v;
end $$;
create function pg_temp.quote(p_name text, p_amount text, p_who text default 'pg_sal') returns jsonb language sql as $$ select pg_temp.d(p_who, 'booking_quote', jsonb_build_object('id', test.id('guard:' || p_name), 'amount', p_amount)) $$;
create function pg_temp.price(p_name text, p_amount text, p_who text default 'pg_sal') returns jsonb language sql as $$ select pg_temp.d(p_who, 'booking_price', jsonb_build_object('id', test.id('guard:' || p_name), 'amount', p_amount, 'reason', 'Fewer doors')) $$;
create function pg_temp.base(p_name text) returns integer language sql as $$ select base_cents from app.slot_booking where id = test.id('guard:' || p_name) $$;

select pg_temp.mk('a', '{"total": 500}'), pg_temp.mk('free', '{}');
select test.throws('50 typed for 500: Sales cannot send it', $$select pg_temp.quote('a', '50')$$, 'needs an Admin');
select test.ok('and nothing was sent', not exists (select 1 from app.notice where booking_id = test.id('guard:a') and code = 'advertiser_quote_ready') and pg_temp.base('a') is null);
select pg_temp.quote('a', '350');
select test.eq('30 percent off is still theirs', pg_temp.base('a'), 35000);
select test.throws('a second cut is counted from the estimate', $$select pg_temp.quote('a', '300')$$, 'needs an Admin');
select pg_temp.quote('a', '300', 'pg_adm');
select test.eq('an Admin may', pg_temp.base('a'), 30000);
select pg_temp.quote('a', '300');
select pg_temp.quote('a', '320');
select test.eq('Sales send the same or a higher price', pg_temp.base('a'), 32000);
select pg_temp.quote('free', '5');
select test.eq('without an estimate there is nothing to compare', pg_temp.base('free'), 500);
select pg_temp.quote('free', '500');
select test.throws('the price sent before counts', $$select pg_temp.quote('free', '50')$$, 'needs an Admin');

-- a booked and paid slot
select pg_temp.quote('a', '500');
select app.pay_begin(jsonb_build_object('token', (select public_token from app.slot_booking where id = test.id('guard:a')), 'terms', true, 'token_sha256', encode(sha256('pg-a'), 'hex'))) as req \gset
select app.payreq_attach((:'req'::jsonb ->> 'payreq_id')::uuid, 'pi_guard_a');
select app.payreq_settle((:'req'::jsonb ->> 'payreq_id')::uuid, jsonb_build_object('id', 'pi_guard_a', 'status', 'succeeded', 'amount', (:'req'::jsonb ->> 'amount_cents')::bigint, 'amount_received', (:'req'::jsonb ->> 'amount_cents')::bigint, 'currency', 'cad'));
select test.eq('the slot is booked', (select status from app.slot_booking where id = test.id('guard:a')), 'booked');
select test.throws('the same rule after booking', $$select pg_temp.price('a', '50')$$, 'needs an Admin');
select pg_temp.price('a', '360');
select test.throws('two cuts count as one', $$select pg_temp.price('a', '340')$$, 'needs an Admin');
select pg_temp.price('a', '200', 'pg_adm');
select test.eq('an Admin gives more', pg_temp.base('a'), 20000);

-- an extra run
insert into app.change_ask (booking_id, kind, run_id) select test.id('guard:a'), 'extra_run', id from app.run where run_date = current_date + 93 and area_id = (select id from app.area where slug = 'oakville');
select id as ask from app.change_ask where booking_id = test.id('guard:a') and kind = 'extra_run' \gset
select test.throws('the price of an extra run is checked too', format($$select pg_temp.d('pg_sal', 'change_decide', '{"id": "%s", "approve": true, "amount": "20"}')$$, :'ask'), 'needs an Admin');
select test.ok('an empty price keeps the price of the first run', pg_temp.d('pg_sal', 'change_decide', jsonb_build_object('id', :'ask', 'approve', true)) ? 'number');
select test.ok('the check is not open to a browser', not has_function_privilege('anon', 'app.price_drop_check(bigint, bigint)', 'execute') and not has_function_privilege('authenticated', 'app.slot_price_from(app.slot_booking)', 'execute'));
