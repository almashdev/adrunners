-- 0063 (REQ-088): distributor payouts through Airwallex. The distributor gives a bank account on their statement page (the
-- number is encrypted by the server), an Admin verifies it, an Admin's approval of a prepared payout queues and approves it,
-- the tick sends it and records the distributor payout as paid; the hand payment stays and is never a second payment.
select test.suite('99 payouts airwallex');
select test.mk_staff('aw_adm', 'admin'), test.mk_staff('aw_ops', 'ops'), test.mk_staff('aw_ops2', 'ops'), test.mk_staff('aw_fin', 'finance');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create temp table dd as select (pg_temp.d('aw_ops', 'ops_do', 'distributor_save', '{"name": "Bo Bank", "email": "bo.bank@example.test"}') ->> 'id')::uuid id;
create temp table tok as select pg_temp.d('aw_adm', 'admin_do', 'distributor_link', jsonb_build_object('id', (select id from dd))) -> 'mail' -> 0 -> 'vars' ->> 'token' t;
create function pg_temp.drops(p_doors int, p_ago int) returns void language plpgsql as $$
declare v uuid;
begin
  v := (pg_temp.d('aw_ops', 'ops_do', 'distributor_drop_add', jsonb_build_object('distributor_id', (select id from dd), 'doors', p_doors::text, 'drop_on', (current_date - p_ago)::text, 'proof', 'Photos')) ->> 'id')::uuid;
  perform pg_temp.d('aw_ops2', 'ops_do', 'distributor_drop_act', jsonb_build_object('id', id, 'what', 'confirm')) from app.distributor_drop where distributor_id = (select id from dd) and status = 'recorded';
end $$;

-- the bank account from the statement link
select test.throws('a made-up link cannot save a bank account', $$select app.distributor_bank_save(repeat('a', 64), '{}')$$, 'expired');
select test.throws('the transit number is checked', format($$select app.distributor_bank_save(%L, '{"account_holder":"Bo Bank","institution_no":"004","transit_no":"12","account_no":"v1.a.b","account_last4":"4567"}')$$, (select t from tok)), '5 digits');
select app.distributor_bank_save((select t from tok), '{"account_holder":"Bo Bank","institution_no":"004","transit_no":"12345","account_no":"v1.aaa.bbb","account_last4":"4567"}');
select test.eq('the statement page shows the last four digits, not verified', (app.distributor_bank((select t from tok)) ->> 'last4') || ':' || (app.distributor_bank((select t from tok)) ->> 'verified'), '4567:false');
select test.eq('an Admin To-do to verify it', (select count(*) from app.todo where kind = 'payout_bank' and role = 'admin' and done_at is null), 1::bigint);
create temp table bk as select pg_temp.d('aw_fin', 'staff_read', 'distributor_bank', jsonb_build_object('id', (select id from dd))) -> 'bank' ->> 'id' id;
select test.throws('Finance cannot verify a bank', format($$select pg_temp.d('aw_fin', 'admin_do', 'distributor_bank_verify', '{"id": "%s"}')$$, (select id from bk)), 'administrators');

-- prepared before the bank is verified: the Admin cannot send it through Airwallex
select pg_temp.drops(2000, 1);
create temp table p1 as select (pg_temp.d('aw_fin', 'staff_do', 'distributor_payout_prepare', jsonb_build_object('id', (select id from dd))) ->> 'id')::uuid id;
select test.throws('no verified bank: no Airwallex', format($$select pg_temp.d('aw_adm', 'admin_do', 'distributor_payout_approve', '{"id": "%s"}')$$, (select id from p1)), 'no verified bank');
select pg_temp.d('aw_adm', 'admin_do', 'distributor_bank_verify', jsonb_build_object('id', (select id from bk)));
select test.eq('verifying closes its To-do', (select count(*) from app.todo where kind = 'payout_bank' and done_at is null), 0::bigint);
select test.throws('Finance cannot approve for Airwallex', format($$select pg_temp.d('aw_fin', 'admin_do', 'distributor_payout_approve', '{"id": "%s"}')$$, (select id from p1)), 'administrators');
select pg_temp.d('aw_adm', 'admin_do', 'distributor_payout_approve', jsonb_build_object('id', (select id from p1)));
create temp table y1 as select payout_id id from app.distributor_payout where id = (select id from p1);
select test.ok('approved: queued for the distributor, due now, approved', (select party_id = (select id from dd) and approved_at is not null and amount_cents = 14000 and eligible_at <= now() from app.payout where id = (select id from y1)));
select test.throws('a second approval is refused', format($$select pg_temp.d('aw_adm', 'admin_do', 'distributor_payout_approve', '{"id": "%s"}')$$, (select id from p1)), 'already on its way');
select test.throws('no hand payment while Airwallex has it', format($$select pg_temp.d('aw_adm', 'admin_do', 'distributor_payout_paid', '{"id": "%s", "method": "etransfer"}')$$, (select id from p1)), 'being sent through Airwallex');

-- the tick: claim once, send, settle
select test.ok('due', (app.payout_awx_due() -> 'send') ? (select id::text from y1));
select test.eq('claimed once with the verified account', app.payout_awx_claim((select id from y1)) #>> '{bank,account_last4}', '4567');
select test.eq('a second run cannot claim it', app.payout_awx_claim((select id from y1)) ->> 'reason', 'Another run is sending it');
select test.throws('not cancelled while sending', format($$select pg_temp.d('aw_fin', 'staff_do', 'distributor_payout_cancel', '{"id": "%s"}')$$, (select id from p1)), 'on its way');
select app.payout_awx_result((select id from y1), '{"transfer_id":"tr_ar_1","status":"PROCESSING"}');
select test.eq('sent but not yet PAID: not settled', jsonb_array_length(app.distributor_payouts_awx_settle() -> 'mail'), 0);
select app.payout_awx_result((select id from y1), '{"status":"PAID"}');
create temp table st as select app.distributor_payouts_awx_settle() r;
select test.eq('settled: the distributor payout is paid by bank with the transfer id', (select status || ':' || method || ':' || reference from app.distributor_payout where id = (select id from p1)), 'paid:bank:Airwallex tr_ar_1');
select test.eq('the distributor gets the payout email', (select r -> 'mail' -> 0 ->> 'code' from st), 'distributor_payout_sent');
select test.eq('the hand To-do is closed', (select count(*) from app.todo where kind = 'distributor_payout' and subject_id = (select id from p1) and done_at is null), 0::bigint);
select test.eq('settling twice does nothing', jsonb_array_length(app.distributor_payouts_awx_settle() -> 'mail'), 0);

-- switched off: approved but not sent, the hand payment goes ahead and cancels the Airwallex payout
select pg_temp.drops(1000, 2);
create temp table p2 as select (pg_temp.d('aw_fin', 'staff_do', 'distributor_payout_prepare', jsonb_build_object('id', (select id from dd))) ->> 'id')::uuid id;
select pg_temp.d('aw_adm', 'admin_do', 'distributor_payout_approve', jsonb_build_object('id', (select id from p2)));
select app.payout_awx_no_key();
select test.eq('no key: the switch is off', pg_temp.d('aw_adm', 'staff_read', 'distributor_bank', jsonb_build_object('id', (select id from dd))) ->> 'on', 'false');
select test.throws('switched off: no new approval', format($$select pg_temp.d('aw_adm', 'admin_do', 'distributor_payout_approve', '{"id": "%s"}')$$, (select id from p2)), 'switched off');
select pg_temp.d('aw_adm', 'admin_do', 'distributor_payout_paid', jsonb_build_object('id', (select id from p2), 'method', 'etransfer', 'reference', 'ET-1'));
select test.eq('paid by hand: the Airwallex payout is cancelled', (select y.status from app.payout y join app.distributor_payout o on o.payout_id = y.id where o.id = (select id from p2)), 'canceled');
select pg_temp.d('aw_adm', 'admin_do', 'payout_switch', '{"on": true}');
select test.eq('a cancelled one is never claimed', app.payout_awx_claim((select payout_id from app.distributor_payout where id = (select id from p2))) ->> 'reason', 'Not approved');

-- a new bank account takes the approval off; cancelling a prepared payout cancels its Airwallex payout
select pg_temp.drops(500, 3);
create temp table p3 as select (pg_temp.d('aw_fin', 'staff_do', 'distributor_payout_prepare', jsonb_build_object('id', (select id from dd))) ->> 'id')::uuid id;
select pg_temp.d('aw_adm', 'admin_do', 'distributor_payout_approve', jsonb_build_object('id', (select id from p3)));
update tok set t = pg_temp.d('aw_adm', 'admin_do', 'distributor_link', jsonb_build_object('id', (select id from dd))) -> 'mail' -> 0 -> 'vars' ->> 'token';
select app.distributor_bank_save((select t from tok), '{"account_holder":"Bo Bank","institution_no":"010","transit_no":"54321","account_no":"v1.ccc.ddd","account_last4":"9876"}');
select test.ok('a new bank account clears the approval', (select y.approved_at is null from app.payout y join app.distributor_payout o on o.payout_id = y.id where o.id = (select id from p3)));
select pg_temp.d('aw_fin', 'staff_do', 'distributor_payout_cancel', jsonb_build_object('id', (select id from p3), 'note', 'Wrong period'));
select test.eq('cancelled with its Airwallex payout', (select y.status from app.payout y join app.distributor_payout o on o.payout_id = y.id where o.id = (select id from p3)), 'canceled');
select test.throws('a browser role cannot read the bank table', $$set local role anon; select count(*) from app.payout_bank$$, 'permission denied');
select test.throws('the web server role cannot read the bank table', $$set local role service_role; select count(*) from app.payout_bank$$, 'permission denied');
