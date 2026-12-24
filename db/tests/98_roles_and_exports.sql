-- 0098: who may close a To do, who may export contacts, and the role of every staff action kept as a list.
select test.suite('98_roles_and_exports');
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

-- Every action the door knows, tried by every role with an unknown id. Refused by role = 42501; anything else means the role
-- got past the gate. A new action that opens or closes to a role must be added here on purpose.
create temp table mx (role text, call text, name text, let_in boolean);
do $$ declare r record; ro text; st text; begin
  foreach ro in array array['admin', 'finance', 'sales', 'ops'] loop
    for r in select distinct m[1] call, m[2] name from regexp_matches(pg_get_functiondef('app.door(uuid,text,text,text,jsonb)'::regprocedure), '''((?:staff|admin|ops)_(?:read|do)):([a-z_]+)''', 'g') m loop
      begin perform app.door(test.id('staff:ro_' || ro), 'aal2', r.call, r.name, '{"id":"00000000-0000-4000-8000-00000000dead","key":"x"}'); st := 'ok';
      exception when others then get stacked diagnostics st = returned_sqlstate; end;
      insert into mx values (ro, r.call, r.name, st <> '42501');
    end loop;
  end loop; end $$;
select test.ok('the list has every action', (select count(distinct call || name) from mx) > 100);
select test.eq('an administrator reaches everything', (select string_agg(name, ',' order by name) from mx where role = 'admin' and not let_in and name <> 'lead_take'), null); -- lead_take answers so for a lead that is not there
select test.eq('no other role reaches an Admin action', (select string_agg(role || ':' || name, ',') from mx where call like 'admin\_%' and role <> 'admin' and let_in), null);
select test.eq('Operations actions are for Operations and Admin', (select string_agg(role || ':' || name, ',') from mx where call like 'ops\_%' and role in ('finance', 'sales') and let_in), null);
select test.eq('Sales and Operations reach no action that moves or matches money', (select string_agg(role || ':' || name, ',') from mx where role in ('sales', 'ops') and let_in
  and name in ('reconciliation', 'bank_lines_add', 'bank_line_act', 'distributor_payout_prepare', 'distributor_payout_cancel', 'referral_payout_prepare', 'referral_payout_cancel', 'referral_earning_act',
    'tips', 'tip_manual', 'tip_no_distributor', 'evidence', 'fee_evidence_act', 'disputes', 'dispute_kit', 'accounting')), null);
select test.eq('Finance changes nothing outside the money', (select string_agg(name, ',' order by name) from mx where role = 'finance' and let_in and call = 'staff_do'
  and name in ('booking_move', 'booking_set', 'booking_quote', 'proof_send', 'change_decide', 'lead_status', 'lead_merge', 'text_send', 'referral_partner_save', 'social_act', 'incident_add')), null);
