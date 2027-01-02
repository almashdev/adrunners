-- 0210 One payout run: everybody who is due money, live, approved once by an Admin. Approving prepares; it never pays.
select test.suite('payout run');
select test.mk_staff('pr_adm', 'admin'), test.mk_staff('pr_fin', 'finance'), test.mk_staff('pr_ops', 'ops'), test.mk_staff('pr_sal', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
-- what the tests before this one left due is kept out of this run
insert into app.payout_run_left (kind, party_id) select kind, party_id from app._payout_due();
insert into app.distributor (id, name, email, rate_per_1000_cents) values (test.id('prun:a'), 'Dora Due', 'dora@example.test', 7000), (test.id('prun:b'), 'Lars Later', 'lars@example.test', 7000);
insert into app.distributor_drop (distributor_id, drop_on, doors, rate_per_1000_cents, proof, status, confirmed_at) values (test.id('prun:a'), '2026-01-05', 1000, 7000, 'Photos', 'confirmed', now()), (test.id('prun:a'), '2026-01-06', 900, 7000, 'Photos', 'recorded', null), (test.id('prun:b'), '2026-01-05', 500, 7000, 'Photos', 'confirmed', now());
insert into app.referral_partner (id, kind, business_name, email, code, status) values (test.id('prun:p'), 'print_shop', 'Paula Print', 'paula@example.test', 'PRPAULA', 'active');
insert into app.advertiser (id, email, contact_name) values (test.id('prun:adv'), 'prun@example.test', 'Peter Run');
insert into app.slot_booking (id, number, public_token, advertiser_id, slot_type_id, status, quantity) values (test.id('prun:book'), 'AR-79911', md5('pr') || md5('book'), test.id('prun:adv'), 'door_hanger', 'delivered', 2500);
insert into app.referral_earning (booking_id, partner_id, rate_kind, flat_cents, rate_bp, base_cents, amount_cents, status, approved_at) values (test.id('prun:book'), test.id('prun:p'), 'flat', 2500, 0, 50000, 2500, 'approved', now());
insert into app.tip (id, booking_id, reference, status, amount_cents, sales_share_bp, paid_at) values (test.id('prun:tip'), test.id('prun:book'), 'AR-79911-TIP1', 'paid', 2000, 5000, now());
insert into app.tip_share (tip_id, staff_id, distributor_id, amount_cents) values (test.id('prun:tip'), test.id('staff:pr_sal'), null, 1000), (test.id('prun:tip'), null, test.id('prun:a'), 1000);
create function pg_temp.v() returns jsonb language sql as $$ select pg_temp.d('pr_fin', 'staff_read', 'payout_run') $$;
create function pg_temp.due() returns text language sql as $$ select string_agg(x ->> 'name' || ' ' || (x ->> 'amount_cents'), ', ' order by x ->> 'name') from jsonb_array_elements(pg_temp.v() -> 'due') x where not (x ->> 'left_out')::boolean $$;
select test.eq('everybody due, drops and tips of one person together, an unconfirmed drop not', pg_temp.due(), 'Dora Due 8000, Lars Later 3500, Paula Print 2500, pr_sal 1000');
select test.eq('and the total', pg_temp.v() ->> 'total_cents', '15000');
select test.throws('Operations cannot read it', $$select pg_temp.d('pr_ops', 'staff_read', 'payout_run')$$, 'Finance and administrators');
select test.throws('Finance cannot approve it', $$select pg_temp.d('pr_fin', 'admin_do', 'payout_run_approve', '{"amount_cents": "15000"}')$$, 'administrators');
select pg_temp.d('pr_fin', 'staff_do', 'payout_run_act', jsonb_build_object('what', 'leave', 'kind', 'distributor', 'id', test.id('prun:b')));
select test.eq('one person is kept for a later run', pg_temp.v() ->> 'total_cents', '11500');
select pg_temp.d('pr_fin', 'staff_do', 'payout_run_act', '{"what": "ask"}');
select test.ok('Finance asks an Admin', exists (select 1 from app.todo where kind = 'payout_run' and role = 'admin' and url = '/staff/payout-run' and done_at is null));
-- Finance prepared one the old way before: the run takes it as it is, and what came later waits
select pg_temp.d('pr_fin', 'staff_do', 'referral_payout_prepare', jsonb_build_object('id', test.id('prun:p')));
select test.eq('a payout prepared before counts once', pg_temp.v() ->> 'total_cents', '11500');
select test.throws('a total that changed is looked at again', $$select pg_temp.d('pr_adm', 'admin_do', 'payout_run_approve', '{"amount_cents": "15000"}')$$, 'The amounts changed');
-- somebody is kept out between the count and the payouts (a second person pressing at the same moment): nothing is approved
create function pg_temp.meanwhile() returns trigger language plpgsql as $$ begin insert into app.payout_run_left (kind, party_id) values ('distributor', test.id('prun:a')); return new; end $$;
create trigger meanwhile after insert on app.payout_run for each row execute function pg_temp.meanwhile();
select test.throws('a run never says more than it holds', $$select pg_temp.d('pr_adm', 'admin_do', 'payout_run_approve', '{"amount_cents": "11500"}')$$, 'The amounts changed');
drop trigger meanwhile on app.payout_run;
create temp table paid_before as select (select count(*) from app.distributor_payout where status = 'paid') + (select count(*) from app.referral_payout where status = 'paid') + (select count(*) from app.tip_payout) + (select count(*) from app.payout) as n;
select pg_temp.d('pr_adm', 'admin_do', 'payout_run_approve', '{"amount_cents": "11500"}');
select test.eq('approving pays nobody and sends nothing to the bank', (select count(*) from app.distributor_payout where status = 'paid') + (select count(*) from app.referral_payout where status = 'paid') + (select count(*) from app.tip_payout) + (select count(*) from app.payout), (select n from paid_before));
create function pg_temp.items() returns text language sql as $$ select string_agg(concat_ws(' ', i ->> 'name', i ->> 'amount_cents', i ->> 'status'), ', ' order by i ->> 'name') from jsonb_array_elements(pg_temp.v() -> 'runs' -> 0 -> 'items') i $$;
select test.eq('each is prepared, to be paid by its own rules', pg_temp.items(), 'Dora Due 8000 prepared, Paula Print 2500 prepared, pr_sal 1000 prepared');
select test.ok('the run adds up', (select r.amount_cents = sum(i.amount_cents) from app.payout_run r join app.payout_run_item i on i.run_id = r.id where r.id = (pg_temp.v() -> 'runs' -> 0 ->> 'id')::uuid group by r.id));
select test.ok('the one kept out is due again, nobody else is', (select bool_and(x ->> 'name' not in ('Dora Due', 'Paula Print', 'pr_sal')) and bool_or(x ->> 'name' = 'Lars Later' and not (x ->> 'left_out')::boolean) from jsonb_array_elements(pg_temp.v() -> 'due') x));
-- paid one by one
select pg_temp.d('pr_adm', 'admin_do', 'distributor_payout_paid', jsonb_build_object('id', (select id from app.distributor_payout where distributor_id = test.id('prun:a')), 'method', 'etransfer'));
insert into app.tip_share (tip_id, staff_id, amount_cents) values (test.id('prun:tip'), test.id('staff:pr_sal'), -400);
select test.eq('a tip refunded after the run: the amount changed, so it waits for the next run', pg_temp.items(), 'Dora Due 8000 paid, Paula Print 2500 prepared, pr_sal 1000 changed');
select test.ok('which has the right amount', pg_temp.due() like '%pr_sal 600%');
select pg_temp.d('pr_fin', 'staff_do', 'referral_payout_cancel', jsonb_build_object('id', (select id from app.referral_payout where partner_id = test.id('prun:p'))));
select test.ok('a payout that is cancelled is due again', pg_temp.due() like '%Paula Print 2500%' and pg_temp.items() like '%Paula Print 2500 cancelled%');
insert into app.payout_run_left (kind, party_id) select kind, party_id from app._payout_due() where party_id not in (test.id('prun:p'), test.id('staff:pr_sal')) on conflict do nothing;
select pg_temp.d('pr_adm', 'admin_do', 'payout_run_approve', '{"amount_cents": "3100"}');
select pg_temp.d('pr_adm', 'admin_do', 'tip_staff_paid', jsonb_build_object('id', test.id('staff:pr_sal'), 'method', 'payroll', 'amount_cents', '600'));
select test.eq('the second run is paid on its own', pg_temp.items(), 'Paula Print 2500 prepared, pr_sal 600 paid');
select test.throws('an amount nobody saw is refused', $$select pg_temp.d('pr_adm', 'admin_do', 'payout_run_approve', '{"amount_cents": "-1"}')$$, 'The amounts changed');
