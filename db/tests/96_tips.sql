-- 0098: tips after a delivered run. The split, the rounding, refunds, payouts, the statement and the books, to the cent.
select test.suite('96_tips');
update app.manual_payment_limit set max_cents = case role when 'finance' then 500000 else 2000000 end where role in ('finance', 'admin'); -- an earlier file lowers it
select test.mk_staff('tp_adm', 'admin'), test.mk_staff('tp_fin', 'finance'), test.mk_staff('tp_sal', 'sales'), test.mk_staff('tp_ops', 'ops'), test.mk_staff('tp_ops2', 'ops');
update app.setting set value = 'true' where key = 'ledger_on';
select app.api_ledger_sweep('{}');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create temp table base as select account_code as code, sum(credit_cents - debit_cents) as b from app.journal_line group by 1;
create function pg_temp.cr(p_code text, p_party uuid default null) returns bigint language sql as $$
  select coalesce(sum(credit_cents - debit_cents), 0)::bigint - case when p_party is null then coalesce((select b from base where code = p_code), 0)::bigint else 0 end from app.journal_line where account_code = p_code and (p_party is null or party_id = p_party) $$;
insert into app.run (id, area_id, run_date, capacity, status) select test.id('run:tip'), id, current_date - 2, 10, 'done' from app.area where slug = 'oakville';
insert into app.advertiser (id, email, contact_name) values (test.id('adv:tip'), 'tip96@example.test', 'Tess O''Tip');
insert into app.slot_booking (id, number, advertiser_id, area_id, run_id, slot_type_id, status, quote_cents, tax_cents, assignee_staff_id) values
  (test.id('book:tip'), 'AR-TP001', test.id('adv:tip'), (select id from app.area where slug = 'oakville'), test.id('run:tip'), 'door_hanger', 'printed', 33335, 4334, test.id('staff:tp_sal'));
create function pg_temp.tok() returns text language sql as $$ select public_token from app.slot_booking where id = test.id('book:tip') $$;
create function pg_temp.begin_tip(p_cents text, p_hash text, p_bp text default null) returns jsonb language sql as $$ select app.tip_begin(jsonb_build_object('token', pg_temp.tok(), 'amount_cents', p_cents, 'percent_bp', p_bp, 'token_sha256', rpad('96' || p_hash, 64, '0'))) $$;
create function pg_temp.taken(p_req jsonb, p_id text) returns jsonb language sql as $$
  update app.payment_request set intent_id = p_id where id = (p_req ->> 'payreq_id')::uuid;
  select app.payreq_settle((p_req ->> 'payreq_id')::uuid, jsonb_build_object('id', p_id, 'status', 'succeeded', 'amount', (p_req ->> 'amount_cents')::bigint, 'amount_received', (p_req ->> 'amount_cents')::bigint, 'currency', 'cad')) $$;

-- when it can be left
select test.eq('not before the run is delivered', app.my_tip(pg_temp.tok()), null::jsonb);
update app.slot_booking set paid_at = now(), status = 'delivered' where id = test.id('book:tip');
select test.eq('10, 15 and 20 percent of $333.35, each to the nearest cent', (select string_agg(x ->> 'cents', ',') from jsonb_array_elements(app.my_tip(pg_temp.tok()) -> 'options') x), '3334,5000,6667');
select test.eq('a wrong link shows nothing', app.my_tip(repeat('0', 64)), null::jsonb);
update app.setting set value = 'false' where key = 'tips_on';
select test.eq('nothing is offered while tips are off', app.my_tip(pg_temp.tok()), null::jsonb);
select test.throws('and none is taken', $$select pg_temp.begin_tip('1000', 'd')$$, 'once your run is delivered');
update app.setting set value = 'true' where key = 'tips_on';
select test.ok('the delivered email says so', (select (n -> 'vars' ->> 'can_tip')::boolean from jsonb_array_elements(app.notices_due(200)) n where n ->> 'code' = 'advertiser_run_done' and n #>> '{vars,number}' = 'AR-TP001'));
select test.throws('a tip has a floor', $$select pg_temp.begin_tip('199', 'd')$$, 'smallest tip is $2.00');
select test.throws('and a ceiling', $$select pg_temp.begin_tip('999999999', 'd')$$, 'largest tip is $1,000.00');
select test.throws('a negative amount is refused', $$select pg_temp.begin_tip('-500', 'd')$$, 'in dollars');
select test.throws('and words', $$select pg_temp.begin_tip('ten', 'd')$$, 'in dollars');

-- paid by card: the money, not the slot
create temp table t1 as select pg_temp.begin_tip('5000', 'd', '1500') r;
create temp table t2 as select pg_temp.begin_tip('3335', 'e') r;
select test.eq('starting again keeps one tip and closes the first link', (select string_agg(status || ' ' || amount_cents, ', ' order by status) from app.payment_request where reference = 'AR-TP001-TIP1'), 'canceled 5000, open 3335');
select test.eq('the pay page knows it is a tip', app.pay_view(rpad('96e', 64, '0')) ->> 'tip', 'true');
select test.ok('paid', (pg_temp.taken((select r from t2), 'int_96a') ->> 'ok')::boolean);
select test.ok('reported again it is a repeat', (pg_temp.taken((select r from t2), 'int_96a') ->> 'repeat')::boolean);
select test.eq('the tip is what was paid', (select status || ' ' || amount_cents from app.tip where reference = 'AR-TP001-TIP1'), 'paid 3335');
select test.eq('the balance of the slot is as it was', app.booking_paid_cents('AR-TP001'), 0::bigint);
select test.eq('the salesperson''s half, with the odd cent (33.35: 16.68 and 16.67)', (select sum(amount_cents) from app.tip_share where staff_id = test.id('staff:tp_sal')), 1668::numeric);
select test.eq('the distributors'' half waits for who delivered', (select count(*) from app.tip_share where distributor_id is not null), 0::bigint);
select test.eq('and Operations is asked', (select count(*) from app.todo where kind = 'tip_waits' and role = 'ops' and done_at is null), 1::bigint);
select test.eq('the advertiser is thanked once', (select count(*) from app.notice where code = 'advertiser_tip_received'), 1::bigint);

-- two distributors, 1,000 and 2,000 doors: 1667 is 555.67 and 1111.33
insert into app.distributor (id, name, email, rate_per_1000_cents, link_hash) values (test.id('dist:a'), 'Ada Drops', 'ada96@example.test', 7000, encode(sha256(convert_to(rpad('967', 64, '0'), 'UTF8')), 'hex')), (test.id('dist:b'), 'Ben Doors', 'ben96@example.test', 7000, null);
select pg_temp.d('tp_ops', 'ops_do', 'distributor_drop_add', jsonb_build_object('distributor_id', test.id('dist:a'), 'run_id', test.id('run:tip'), 'doors', '1000', 'drop_on', (current_date - 2)::text, 'proof', 'Photos')),
  pg_temp.d('tp_ops', 'ops_do', 'distributor_drop_add', jsonb_build_object('distributor_id', test.id('dist:b'), 'run_id', test.id('run:tip'), 'doors', '2000', 'drop_on', (current_date - 2)::text, 'proof', 'Photos'));
create function pg_temp.conf(p_dist text) returns jsonb language sql as $$ select pg_temp.d('tp_ops2', 'ops_do', 'distributor_drop_act', jsonb_build_object('id', (select id from app.distributor_drop where distributor_id = test.id(p_dist)), 'what', 'confirm')) $$;
select pg_temp.conf('dist:a');
select test.eq('one of two drops is confirmed: still waiting', (select count(*) from app.tip_share where distributor_id is not null), 0::bigint);
select pg_temp.conf('dist:b');
create function pg_temp.due(p_dist text) returns bigint language sql as $$ select coalesce(sum(amount_cents), 0)::bigint from app.tip_share where distributor_id = test.id(p_dist) $$;
select test.eq('shared by doors delivered, first', pg_temp.due('dist:a'), 556::bigint);
select test.eq('second', pg_temp.due('dist:b'), 1111::bigint);
select test.eq('the To do is closed', (select count(*) from app.todo where kind = 'tip_waits' and done_at is null), 0::bigint);

-- the books
select app.api_ledger_sweep('{}');
select test.eq('nothing is left to pass on without a name', (select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code = '2050' and party_id is null), 0::numeric);
select test.eq('the salesperson is owed in the books', pg_temp.cr('2050', test.id('staff:tp_sal')), 1668::bigint);
select test.eq('the distributor is owed doors plus tip (70.00 + 5.56)', pg_temp.cr('2000', test.id('dist:a')), 7556::bigint);
select test.eq('no HST and no income from a tip', (select count(*) from app.journal j join app.journal_line l on l.journal_id = j.id where j.ref like 'AR-TP001-TIP%' and l.account_code in ('2100', '4000', '4010')), 0::bigint);

-- the distributor's statement and payout
select test.eq('the statement counts the tip as owed', (app.distributor_portal(rpad('967', 64, '0')) ->> 'owed_cents')::int, 7556);
create temp table rkey as select app.distributor_key_new(test.id('dist:a')) as t;
select test.eq('the link in a route email counts this person''s own tips, never everyone''s', (select (v ->> 'owed_cents') || ' ' || jsonb_array_length(v -> 'tips') from rkey, app.distributor_portal(t) v), '7556 1');
select test.ok('and names the run, never the advertiser', app.distributor_portal(rpad('967', 64, '0')) #>> '{tips,0,area}' = 'Oakville' and position('AR-TP001' in app.distributor_portal(rpad('967', 64, '0'))::text) = 0);
select test.eq('the staff list too', (select (x ->> 'owed_cents')::int from jsonb_array_elements(pg_temp.d('tp_fin', 'staff_read', 'distributors') -> 'rows') x where x ->> 'id' = test.id('dist:a')::text), 7556);
select pg_temp.d('tp_fin', 'staff_do', 'distributor_payout_prepare', jsonb_build_object('id', test.id('dist:a')));
select test.eq('the payout holds the drop and the tip', (select amount_cents from app.distributor_payout where distributor_id = test.id('dist:a') and status = 'prepared'), 7556::bigint);
select pg_temp.d('tp_fin', 'staff_do', 'distributor_payout_cancel', jsonb_build_object('id', (select id from app.distributor_payout where distributor_id = test.id('dist:a') and status = 'prepared')));
select test.eq('cancelled, the tip is free again', (select count(*) from app.tip_share where distributor_id = test.id('dist:a') and payout_id is null), 1::bigint);
select pg_temp.d('tp_fin', 'staff_do', 'distributor_payout_prepare', jsonb_build_object('id', test.id('dist:a')));
create temp table pp as select pg_temp.d('tp_adm', 'admin_do', 'distributor_payout_paid', jsonb_build_object('id', (select id from app.distributor_payout where distributor_id = test.id('dist:a') and status = 'prepared'), 'method', 'etransfer')) r;
select test.eq('the email names the tips in it', (select r #>> '{mail,0,vars,tips_cents}' from pp), '556');

-- a refund takes it back, also from a share that was paid
create temp table rf as select pg_temp.d('tp_fin', 'staff_do', 'refund_ask', jsonb_build_object('id', test.id('book:tip'), 'tip_id', (select id from app.tip), 'amount', '10.01', 'reason', 'Tipped the wrong amount')) r;
select test.eq('the refund is of the tip, not the slot', (select r ->> 'intent_id' from rf), 'int_96a');
select app.refund_event('{"refund_id":"re_96","status":"succeeded","amount":1001,"intent_id":"int_96a"}');
-- 2334 is left: distributors 1167 (389 and 778), salesperson 1167
select test.eq('the salesperson''s share after it', (select sum(amount_cents) from app.tip_share where staff_id = test.id('staff:tp_sal')), 1167::numeric);
select test.eq('the paid distributor owes back 1.67', (select sum(amount_cents) from app.tip_share where distributor_id = test.id('dist:a') and status = 'owed'), -167::numeric);
select test.eq('the other is due 7.78', pg_temp.due('dist:b'), 778::bigint);
select test.eq('the shares are what is held, to the cent', (select sum(amount_cents) from app.tip_share), 2334::numeric);
select test.eq('the ask is done', (select status from app.refund_ask where id = (select (r ->> 'ask_id')::uuid from rf)), 'done');
select test.eq('the advertiser is told', (select count(*) from app.notice where code = 'advertiser_refund_issued' and booking_id = test.id('book:tip')), 1::bigint);

-- a drop that is voided moves its part to the other
select pg_temp.d('tp_ops', 'ops_do', 'distributor_drop_act', jsonb_build_object('id', (select id from app.distributor_drop where distributor_id = test.id('dist:b')), 'what', 'void', 'reason', 'Wrong person'));
select test.eq('one distributor now has the whole half', pg_temp.due('dist:a') * 10000 + pg_temp.due('dist:b'), 11670000::bigint);

-- the salesperson is paid by hand
select test.throws('Sales does not see what others are owed', $$select pg_temp.d('tp_sal', 'staff_read', 'tips')$$, 'Finance');
select test.eq('Finance sees it', (pg_temp.d('tp_fin', 'staff_read', 'tips') #>> '{staff,0,owed_cents}')::int, 1167);
select test.throws('Finance does not record it as sent', $$select pg_temp.d('tp_fin', 'admin_do', 'tip_staff_paid', jsonb_build_object('id', test.id('staff:tp_sal'), 'method', 'payroll'))$$, 'administrators');
select test.throws('an amount that moved is stopped', $$select pg_temp.d('tp_adm', 'admin_do', 'tip_staff_paid', jsonb_build_object('id', test.id('staff:tp_sal'), 'method', 'payroll', 'amount_cents', '1668'))$$, 'changed to $11.67');
select pg_temp.d('tp_adm', 'admin_do', 'tip_staff_paid', jsonb_build_object('id', test.id('staff:tp_sal'), 'method', 'etransfer', 'amount_cents', '1167'));
select test.throws('nor paid twice', $$select pg_temp.d('tp_adm', 'admin_do', 'tip_staff_paid', jsonb_build_object('id', test.id('staff:tp_sal'), 'method', 'payroll'))$$, 'no tips to pay');
select test.eq('its To do closes', (select count(*) from app.todo where kind = 'tip_staff' and done_at is null), 0::bigint);
insert into app.bank_line (line_on, amount_cents, description, fingerprint) values (current_date, -1167, 'E-TRF TIPS', 'fp96');
select test.eq('the bank desk finds it', (select c ->> 'kind' from app.bank_line l, jsonb_array_elements(app.recon_candidates(l.id)) c where l.fingerprint = 'fp96'), 'tip_payout');

-- by e-Transfer, with no salesperson: the distributors get all of it
insert into app.slot_booking (id, number, advertiser_id, area_id, run_id, slot_type_id, status, quote_cents, tax_cents, paid_at) values
  (test.id('book:tip2'), 'AR-TP002', test.id('adv:tip'), (select id from app.area where slug = 'oakville'), test.id('run:tip'), 'door_hanger', 'delivered', 10000, 1300, now());
select test.throws('Sales does not record money', $$select pg_temp.d('tp_sal', 'staff_do', 'tip_manual', jsonb_build_object('id', test.id('book:tip2'), 'amount', '15', 'method', 'etransfer'))$$, 'Finance');
select test.throws('a tip by hand has the same ceiling', $$select pg_temp.d('tp_fin', 'staff_do', 'tip_manual', jsonb_build_object('id', test.id('book:tip2'), 'amount', '1000.01', 'method', 'etransfer'))$$, 'largest tip');
select pg_temp.d('tp_fin', 'staff_do', 'tip_manual', jsonb_build_object('id', test.id('book:tip2'), 'amount', '15', 'method', 'etransfer'));
select test.throws('the same tip sent twice is one tip', $$select pg_temp.d('tp_fin', 'staff_do', 'tip_manual', jsonb_build_object('id', test.id('book:tip2'), 'amount', '15', 'method', 'etransfer'))$$, 'recorded a moment ago');
select test.eq('all of it to the distributor', (select string_agg(coalesce(staff_id::text, 'dist') || ' ' || x.amount_cents, ',') from app.tip_share x join app.tip t on t.id = x.tip_id where t.booking_id = test.id('book:tip2')), 'dist 1500');

-- a run with no distributor: Finance gives it to the salesperson
insert into app.run (id, area_id, run_date, capacity, status) select test.id('run:tip3'), id, current_date - 3, 10, 'done' from app.area where slug = 'oakville';
insert into app.slot_booking (id, number, advertiser_id, area_id, run_id, slot_type_id, status, quote_cents, tax_cents, paid_at, assignee_staff_id) values
  (test.id('book:tip3'), 'AR-TP003', test.id('adv:tip'), (select id from app.area where slug = 'oakville'), test.id('run:tip3'), 'door_hanger', 'delivered', 10000, 1300, now(), test.id('staff:tp_sal'));
select pg_temp.d('tp_fin', 'staff_do', 'tip_manual', jsonb_build_object('id', test.id('book:tip3'), 'amount', '10.01', 'method', 'cash'));
select pg_temp.d('tp_fin', 'staff_do', 'tip_no_distributor', jsonb_build_object('id', (select id from app.tip where booking_id = test.id('book:tip3'))));
select test.eq('all of it to the salesperson', (select sum(x.amount_cents) from app.tip_share x join app.tip t on t.id = x.tip_id where t.booking_id = test.id('book:tip3') and staff_id = test.id('staff:tp_sal')), 1001::numeric);
-- money on a tip link that had closed is still a tip
create temp table t4 as select pg_temp.begin_tip('700', '3') r; create temp table t5 as select pg_temp.begin_tip('900', '4') r;
select test.ok('money on a closed tip link is recorded as the tip', (pg_temp.taken((select r from t4), 'int_96b') ->> 'ok')::boolean);
select test.eq('for what came in', (select amount_cents from app.tip where reference = 'AR-TP001-TIP2'), 700::bigint);
select test.eq('the open link still works', pg_temp.taken((select r from t5), 'int_96c') ->> 'ok', 'true');
select test.eq('both are counted', (select amount_cents from app.tip where reference = 'AR-TP001-TIP2'), 1600::bigint);
select test.ok('no money of a tip is listed as unclaimed', not exists (select 1 from jsonb_array_elements(app.recon_view() -> 'unclaimed') u where u ->> 'reference' like 'AR-TP%'));

-- a tip lost in a dispute is not owed any more
create temp table t6 as select pg_temp.due('dist:a') had;
select app.dispute_event('{"dispute_id":"dp_elsewhere","status":"needs_response","amount":900,"intent_id":"int_of_another_site"}');
select test.eq('a dispute of a payment this site does not know is ignored', (select count(*) from app.payment_dispute where dispute_id = 'dp_elsewhere'), 0::bigint);
select app.dispute_event('{"dispute_id":"dp_96","status":"needs_response","amount":900,"intent_id":"int_96c"}');
select test.eq('an open dispute changes nothing yet', pg_temp.due('dist:a'), (select had from t6));
select app.dispute_event('{"dispute_id":"dp_elsewhere","status":"needs_response","amount":900,"intent_id":"int_of_another_site"}');
select test.eq('a dispute of a payment this site does not know is ignored', (select count(*) from app.payment_dispute where dispute_id = 'dp_elsewhere'), 0::bigint);
select app.dispute_event('{"dispute_id":"dp_96","status":"lost","amount":900,"intent_id":"int_96c"}');
select test.ok('a lost one takes the shares back', pg_temp.due('dist:a') < (select had from t6));
select app.dispute_event('{"dispute_id":"dp_elsewhere","status":"needs_response","amount":900,"intent_id":"int_of_another_site"}');
select test.eq('a dispute of a payment this site does not know is ignored', (select count(*) from app.payment_dispute where dispute_id = 'dp_elsewhere'), 0::bigint);
select app.dispute_event('{"dispute_id":"dp_96","status":"won","amount":900,"intent_id":"int_96c"}');
select test.eq('and winning it after all gives them again', pg_temp.due('dist:a'), (select had from t6));

-- the percentages are a setting
select pg_temp.d('tp_adm', 'admin_do', 'setting_set', '{"key":"tip_percents_bp","value":[500,1250]}');
select test.eq('other percentages', (select string_agg(x ->> 'cents', ',') from jsonb_array_elements(app.my_tip(pg_temp.tok()) -> 'options') x), '1667,4167');

-- everything adds up
select app.api_ledger_sweep('{}');
select test.eq('the books balance', (select sum(debit_cents - credit_cents) from app.journal_line), 0::numeric);
select test.eq('every tip is passed on', (select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code = '2050' and party_id is null), 0::numeric);
select test.eq('what staff are owed is what the books say', (select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code = '2050' and party_id is not null), (select coalesce(sum(amount_cents), 0) from app.tip_share where staff_id is not null and status = 'owed'));
select test.eq('and distributors', (app.recon_view() #>> '{distributors_owed,drops_cents}'), (app.recon_view() #>> '{distributors_owed,books_cents}'));
select test.eq('nothing failed to post', (select count(*) from app.todo where kind = 'ledger_failed' and done_at is null), 0::bigint);
update app.setting set value = 'false' where key = 'ledger_on';
