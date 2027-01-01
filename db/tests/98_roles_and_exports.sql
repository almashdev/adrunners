-- 0100: who may close a To do, who may export contacts, and the role of every staff action kept as a list.
select test.suite('98_roles_and_exports');
update app.manual_payment_limit set max_cents = case role when 'finance' then 500000 else 2000000 end where role in ('finance', 'admin'); -- an earlier file lowers it
select test.mk_staff('ro_admin', 'admin'), test.mk_staff('ro_finance', 'finance'), test.mk_staff('ro_sales', 'sales'), test.mk_staff('ro_ops', 'ops');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:ro_' || p_who), 'aal2', p_call, p_name, p) $$;
insert into app.todo (id, title, kind, role, source) values
  (test.id('todo:ro1'), 'Send the money', 'refund_by_hand', 'admin', 'auto'), (test.id('todo:ro2'), 'Match the payment', 'bank_line', 'finance', 'auto'),
  (test.id('todo:ro3'), 'Order paper', 'manual', null, 'staff');
select test.throws('Sales cannot close an Admin To do', $$select pg_temp.d('sales', 'staff_do', 'todo_close', jsonb_build_object('id', test.id('todo:ro1')))$$, 'for another role');
select test.throws('nor Finance', $$select pg_temp.d('finance', 'staff_do', 'todo_close', jsonb_build_object('id', test.id('todo:ro1')))$$, 'for another role');
select test.throws('Operations cannot close a Finance one', $$select pg_temp.d('ops', 'staff_do', 'todo_close', jsonb_build_object('id', test.id('todo:ro2')))$$, 'for another role');
select test.eq('all three are still open', (select count(*) from app.todo where id in (test.id('todo:ro1'), test.id('todo:ro2'), test.id('todo:ro3')) and done_at is null), 3::bigint);
select pg_temp.d('finance', 'staff_do', 'todo_close', jsonb_build_object('id', test.id('todo:ro2'))), pg_temp.d('ops', 'staff_do', 'todo_close', jsonb_build_object('id', test.id('todo:ro3'))),
  pg_temp.d('admin', 'staff_do', 'todo_close', jsonb_build_object('id', test.id('todo:ro1')));
select test.eq('its own role, anyone for an open one, and an Admin for any', (select count(*) from app.todo where id in (test.id('todo:ro1'), test.id('todo:ro2'), test.id('todo:ro3')) and done_at is not null), 3::bigint);
select test.throws('Operations cannot export the contacts', $$select pg_temp.d('ops', 'staff_read', 'export', '{"kind":"advertisers"}')$$, 'Sales and Admin');
select test.throws('nor Finance', $$select pg_temp.d('finance', 'staff_read', 'export', '{"kind":"advertisers"}')$$, 'Sales and Admin');
select test.ok('Sales can', pg_temp.d('sales', 'staff_read', 'export', '{"kind":"advertisers"}') ? 'rows');
select test.eq('Finance closes the what is new panel', pg_temp.d('finance', 'staff_do', 'release_seen_mark', '{"release":"r1"}') ->> 'ok', 'true');

-- the salesperson who sends the first quote sold the slot; only an Admin changes it
insert into app.advertiser (id, email) values (test.id('adv:ro'), 'ro98@example.test');
insert into app.run (id, area_id, run_date, capacity) select test.id('run:ro'), id, (select max(run_date) + 1 from app.run), 10 from app.area where slug = 'oakville';
insert into app.slot_booking (id, number, advertiser_id, area_id, run_id, slot_type_id) values (test.id('book:ro'), 'AR-RO001', test.id('adv:ro'), (select id from app.area where slug = 'oakville'), test.id('run:ro'), 'door_hanger');
select pg_temp.d('ops', 'staff_do', 'booking_quote', jsonb_build_object('id', test.id('book:ro'), 'amount', '100'));
select test.eq('a quote by Operations names no salesperson', (select assignee_staff_id from app.slot_booking where id = test.id('book:ro')), null::uuid);
select pg_temp.d('sales', 'staff_do', 'booking_quote', jsonb_build_object('id', test.id('book:ro'), 'amount', '120'));
select test.eq('a quote by Sales does', (select assignee_staff_id from app.slot_booking where id = test.id('book:ro')), test.id('staff:ro_sales'));
select test.throws('Sales cannot name themselves on another slot', $$select pg_temp.d('sales', 'staff_do', 'booking_set', jsonb_build_object('id', test.id('book:ro'), 'assignee_staff_id', test.id('staff:ro_sales')))$$, 'Only an administrator');
select test.throws('and Finance is not a salesperson', $$select pg_temp.d('admin', 'staff_do', 'booking_set', jsonb_build_object('id', test.id('book:ro'), 'assignee_staff_id', test.id('staff:ro_finance')))$$, 'from the list');
select pg_temp.d('admin', 'staff_do', 'booking_set', jsonb_build_object('id', test.id('book:ro'), 'assignee_staff_id', ''));
select test.eq('an Admin takes it off', (pg_temp.d('admin', 'staff_read', 'booking', jsonb_build_object('id', test.id('book:ro'))) -> 'salesperson'), 'null'::jsonb);
select test.ok('the list offers Sales and Admin only', (select bool_and(x ->> 'id' <> test.id('staff:ro_finance')::text) and count(*) >= 2 from jsonb_array_elements(pg_temp.d('admin', 'staff_read', 'booking', jsonb_build_object('id', test.id('book:ro'))) -> 'sellers') x));

-- a slot paid in two parts and cancelled by us: the To do stays until both parts are asked back
select pg_temp.d('finance', 'staff_do', 'payment_manual', jsonb_build_object('id', test.id('book:ro'), 'amount', '35.60', 'method', 'etransfer'));
select pg_temp.d('finance', 'staff_do', 'payment_manual', jsonb_build_object('id', test.id('book:ro'), 'amount', '100', 'method', 'cheque'));
select test.eq('paid in full books it (120.00 and 15.60 HST)', (select status from app.slot_booking where id = test.id('book:ro')), 'booked');
select pg_temp.d('sales', 'staff_do', 'booking_move', jsonb_build_object('id', test.id('book:ro'), 'to', 'cancelled'));
select pg_temp.d('finance', 'staff_do', 'refund_ask', jsonb_build_object('id', test.id('book:ro'), 'amount', '35.60', 'reason', 'We cancelled', 'payment_id', (select id from app.payment where reference = 'AR-RO001' and amount_cents = 3560)));
select test.eq('one part asked back: still open', (select count(*) from app.todo where kind = 'cancel_refund' and subject_id = test.id('book:ro') and done_at is null), 1::bigint);
select pg_temp.d('finance', 'staff_do', 'refund_ask', jsonb_build_object('id', test.id('book:ro'), 'amount', '100', 'reason', 'We cancelled', 'payment_id', (select id from app.payment where reference = 'AR-RO001' and amount_cents = 10000)));
select test.eq('both parts: closed', (select count(*) from app.todo where kind = 'cancel_refund' and subject_id = test.id('book:ro') and done_at is null), 0::bigint);

-- Every action the door knows, tried by every role with an unknown id. Refused by role = 42501; anything else means the role
-- got past the gate. A new action that opens or closes to a role must be added here on purpose.
create temp table mx (role text, call text, name text, let_in boolean);
do $$ declare r record; ro text; st text; begin
  foreach ro in array array['admin', 'finance', 'sales', 'ops'] loop
    for r in select distinct m[1] call, m[2] name from regexp_matches(pg_get_functiondef('app.door(uuid,text,text,text,jsonb)'::regprocedure), '''((?:staff|admin|ops)_(?:read|do)):([a-z_]+)''', 'g') m loop
      begin perform app.door(test.id('staff:ro_' || ro), 'aal2', r.call, r.name, '{"id":"00000000-0000-4000-8000-00000000dead","key":"x"}'); raise exception 'undo' using errcode = 'P0099'; -- nothing a role tries here is kept
      exception when others then get stacked diagnostics st = returned_sqlstate; end;
      insert into mx values (ro, r.call, r.name, st <> '42501');
    end loop;
  end loop; end $$;
select test.ok('the list has every action', (select count(distinct call || name) from mx) > 100);
select test.eq('an administrator reaches everything', (select string_agg(name, ',' order by name) from mx where role = 'admin' and not let_in and name not in ('lead_take', 'my_page', 'page_save', 'page_publish', 'page_domain', 'page_plan', 'bank_receipt_switch')), null); -- lead_take answers so for a lead that is not there; a page of one's own comes with the Sales role (0088); the e-Transfer switch is the owner's alone
select test.eq('no other role reaches an Admin action', (select string_agg(role || ':' || name, ',') from mx where call like 'admin\_%' and role <> 'admin' and let_in), null);
select test.eq('Operations actions are for Operations and Admin', (select string_agg(role || ':' || name, ',') from mx where call like 'ops\_%' and role in ('finance', 'sales') and let_in), null);
select test.eq('Sales and Operations reach no action that moves or matches money', (select string_agg(role || ':' || name, ',') from mx where role in ('sales', 'ops') and let_in
  and name in ('reconciliation', 'bank_lines_add', 'bank_line_act', 'distributor_payout_prepare', 'distributor_payout_cancel', 'referral_payout_prepare', 'referral_payout_cancel', 'referral_earning_act',
    'tips', 'tip_manual', 'tip_no_distributor', 'evidence', 'fee_evidence_act', 'disputes', 'dispute_kit', 'accounting')), null);
select test.eq('Finance changes nothing outside the money', (select string_agg(name, ',' order by name) from mx where role = 'finance' and let_in and call = 'staff_do'
  and name in ('booking_move', 'booking_set', 'booking_quote', 'proof_send', 'change_decide', 'lead_status', 'lead_merge', 'text_send', 'referral_partner_save', 'social_act', 'incident_add')), null);
