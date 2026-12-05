-- 0054: referral partners. Sign-up, approval and the private link, attribution by code (once per slot), the fee from
-- accruing to paid at the partner's rate, refunds taking it back, payouts only as an Admin To-do recorded by an Admin.
select test.suite('41 referral partners');
select test.mk_staff('rp_adm', 'admin'), test.mk_staff('rp_sal', 'sales'), test.mk_staff('rp_fin', 'finance'), test.mk_staff('rp_ops', 'ops');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
update app.setting set value = 'true' where key = 'ledger_on';

-- sign-up from /partners: pending, a To-do and an alert; a repeat changes nothing
select test.eq('a sign-up is taken', (app.referral_partner_signup('{"kind": "print_shop", "business_name": "Quick Print Oakville", "contact_name": "Pria Print", "email": "Pria@Example.test", "city": "Oakville"}') ->> 'repeat')::boolean, false);
select test.eq('it waits for approval', (select status from app.referral_partner where email = 'pria@example.test'), 'pending');
select test.ok('it has a code of 6 characters', (select code ~ '^[A-Z0-9]{6}$' from app.referral_partner where email = 'pria@example.test'));
select test.ok('a To-do opens for Sales', exists (select 1 from app.todo where kind = 'referral_signup' and done_at is null and subject_id = (select id from app.referral_partner where email = 'pria@example.test')));
select test.eq('the same address again is a repeat', (app.referral_partner_signup('{"kind": "print_shop", "business_name": "Quick Print", "email": "pria@example.test"}') ->> 'repeat')::boolean, true);
select test.throws('a kind is needed', $$select app.referral_partner_signup('{"business_name": "No Kind", "email": "nokind@example.test"}')$$, 'what kind');
select test.eq('the page link of a pending partner shows nothing', app.referral_portal(repeat('a', 64)), null::jsonb);

-- approval: Admin only, with the welcome email that carries the private link (only its hash is kept)
select test.throws('Sales cannot approve', format($$select pg_temp.d('rp_sal', 'admin_do', 'referral_partner_decide', '{"id": "%s", "to": "approve"}')$$, (select id from app.referral_partner where email = 'pria@example.test')), 'administrators');
create temp table ok1 as select pg_temp.d('rp_adm', 'admin_do', 'referral_partner_decide', jsonb_build_object('id', (select id from app.referral_partner where email = 'pria@example.test'), 'to', 'approve')) r;
select test.eq('approved', (select status from app.referral_partner where email = 'pria@example.test'), 'active');
select test.eq('the welcome email goes to the partner', (select r -> 'mail' -> 0 ->> 'code' from ok1), 'partner_approved');
select test.ok('the email carries a 64 character link token', (select (r -> 'mail' -> 0 -> 'vars' ->> 'token') ~ '^[0-9a-f]{64}$' from ok1));
select test.ok('the token itself is not stored', not exists (select 1 from app.referral_partner p, ok1 where p.link_hash = ok1.r -> 'mail' -> 0 -> 'vars' ->> 'token'));
select test.eq('the private page opens with the token', (select app.referral_portal(r -> 'mail' -> 0 -> 'vars' ->> 'token') ->> 'business_name' from ok1), 'Quick Print Oakville');
select test.ok('the sign-up To-do closed', not exists (select 1 from app.todo where kind = 'referral_signup' and done_at is null and subject_id = (select id from app.referral_partner where email = 'pria@example.test')));
create temp table lk as select pg_temp.d('rp_adm', 'admin_do', 'referral_partner_link', jsonb_build_object('id', (select id from app.referral_partner where email = 'pria@example.test'))) r;
select test.eq('a new link ends the old one', (select app.referral_portal(r -> 'mail' -> 0 -> 'vars' ->> 'token') from ok1), null::jsonb);
select test.eq('the new link works', (select app.referral_portal(r -> 'mail' -> 0 -> 'vars' ->> 'token') ->> 'code' from lk), (select code from app.referral_partner where email = 'pria@example.test'));

-- rates: Admin only; Sales adds a partner as pending
select test.throws('Sales cannot set a rate', $$select pg_temp.d('rp_sal', 'staff_do', 'referral_partner_save', '{"business_name": "Agency Two", "rate_kind": "percent", "percent": "12"}')$$, 'Only an administrator');
select pg_temp.d('rp_sal', 'staff_do', 'referral_partner_save', '{"kind": "agency", "business_name": "Agency Two", "email": "agency2@example.test"}');
select test.eq('Sales adds a partner as pending', (select status from app.referral_partner where email = 'agency2@example.test'), 'pending');
select test.throws('Operations cannot add a partner', $$select pg_temp.d('rp_ops', 'staff_do', 'referral_partner_save', '{"business_name": "Ops Shop"}')$$, 'Sales and administrators');
select pg_temp.d('rp_adm', 'staff_do', 'referral_partner_save', '{"kind": "agency", "business_name": "Share Agency", "email": "share@example.test", "rate_kind": "percent", "percent": "10"}');
select test.eq('an Admin adds an active partner at 10 percent', (select status || ':' || rate_kind || ':' || rate_bp from app.referral_partner where email = 'share@example.test'), 'active:percent:1000');
select test.throws('a share above 50 percent is refused', format($$select pg_temp.d('rp_adm', 'staff_do', 'referral_partner_save', '{"id": "%s", "percent": "60"}')$$, (select id from app.referral_partner where email = 'share@example.test')), 'from 0 to 50');
select test.throws('Operations cannot read partners', $$select pg_temp.d('rp_ops', 'staff_read', 'referral_partners')$$, 'Sales, Finance');

-- attribution: the request form's code ties the new slot request, in any case of letters
insert into app.run (area_id, run_date, capacity) select id, current_date + 120, 10 from app.area where slug = 'oakville' on conflict do nothing;
create temp table cap as select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Ria Referred', 'business_name', 'Referred Roofing', 'email', 'ria@example.test', 'area', 'oakville',
  'slot_type', 'door_hanger', 'referral', lower((select code from app.referral_partner where email = 'pria@example.test')))) r;
select test.eq('the slot request is tied to the partner', (select referral_partner_id from app.slot_booking where id = (select (r ->> 'booking_id')::uuid from cap)), (select id from app.referral_partner where email = 'pria@example.test'));
select test.eq('a fee starts accruing', (select status from app.referral_earning where booking_id = (select (r ->> 'booking_id')::uuid from cap)), 'accruing');
create temp table cap2 as select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Una Known', 'email', 'una@example.test', 'area', 'oakville', 'referral', 'NOPE99')) r
  union all select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Pen Ding', 'email', 'pend@example.test', 'area', 'oakville', 'referral', (select code from app.referral_partner where email = 'agency2@example.test')));
select test.eq('an unknown code or a pending partner''s code ties nothing', (select count(*) from app.slot_booking where id in (select (r ->> 'booking_id')::uuid from cap2) and referral_partner_id is null), 2::bigint);

-- the fee: earned when delivered and paid in full, on the price before HST
insert into app.advertiser (id, email, business_name, contact_name) values (test.id('adv:rp'), 'rp-adv@example.test', 'Fee Plumbing', 'Fay Fee');
insert into app.slot_booking (id, number, advertiser_id, slot_type_id, status, quote_cents, tax_cents, referral_partner_id)
  values (test.id('book:rp1'), 'AR-RP001', test.id('adv:rp'), 'door_hanger', 'printed', 40000, 5200, (select id from app.referral_partner where email = 'pria@example.test')),
         (test.id('book:rp2'), 'AR-RP002', test.id('adv:rp'), 'door_hanger', 'printed', 40000, 5200, (select id from app.referral_partner where email = 'share@example.test'));
select test.eq('flat: $25 accruing', (select status || ':' || amount_cents from app.referral_earning where booking_id = test.id('book:rp1')), 'accruing:2500');
insert into app.payment (reference, kind, status, amount_cents, captured_cents, method, recorded_by) values ('AR-RP001', 'manual', 'succeeded', 45200, 45200, 'etransfer', test.id('staff:rp_fin')), ('AR-RP002', 'manual', 'succeeded', 45200, 45200, 'etransfer', test.id('staff:rp_fin'));
select test.eq('paid but not delivered still accrues', (select status from app.referral_earning where booking_id = test.id('book:rp1')), 'accruing');
update app.slot_booking set status = 'delivered' where id in (test.id('book:rp1'), test.id('book:rp2'));
select test.eq('delivered and paid: waiting for approval', (select status from app.referral_earning where booking_id = test.id('book:rp1')), 'pending_approval');
select test.eq('percent: 10 percent of $400 before HST', (select amount_cents from app.referral_earning where booking_id = test.id('book:rp2')), 4000::bigint);
select test.ok('an alert asks Finance to approve', exists (select 1 from app.alert where title = 'Referral fee to approve: AR-RP001'));
update app.payment set refunded_cents = 22600 where reference = 'AR-RP002';
select test.eq('a half refund halves the base and the share', (select base_cents || ':' || amount_cents from app.referral_earning where booking_id = test.id('book:rp2')), '20000:2000');
select test.eq('a slot is credited once, however often it changes', (select count(*) from app.referral_earning where booking_id = test.id('book:rp1') and kind = 'earning'), 1::bigint);

-- approval and payouts
select test.throws('Sales cannot approve a fee', format($$select pg_temp.d('rp_sal', 'staff_do', 'referral_earning_act', '{"id": "%s", "what": "approve"}')$$, (select id from app.referral_earning where booking_id = test.id('book:rp1'))), 'Finance and administrators');
select pg_temp.d('rp_fin', 'staff_do', 'referral_earning_act', jsonb_build_object('id', (select id from app.referral_earning where booking_id = test.id('book:rp1')), 'what', 'approve'));
select test.eq('Finance approved it', (select status from app.referral_earning where booking_id = test.id('book:rp1')), 'approved');
select test.throws('Finance cannot reverse a fee', format($$select pg_temp.d('rp_fin', 'staff_do', 'referral_earning_act', '{"id": "%s", "what": "reverse", "reason": "test"}')$$, (select id from app.referral_earning where booking_id = test.id('book:rp1'))), 'Only an administrator');
select test.throws('nothing approved, nothing to pay', format($$select pg_temp.d('rp_fin', 'staff_do', 'referral_payout_prepare', '{"id": "%s"}')$$, (select id from app.referral_partner where email = 'share@example.test')), 'nothing approved');
select pg_temp.d('rp_fin', 'staff_do', 'referral_payout_prepare', jsonb_build_object('id', (select id from app.referral_partner where email = 'pria@example.test')));
select test.eq('a payout is prepared for the approved fee', (select amount_cents || ':' || status from app.referral_payout where partner_id = (select id from app.referral_partner where email = 'pria@example.test')), '2500:prepared');
select test.ok('an Admin To-do says what to send', exists (select 1 from app.todo where kind = 'referral_payout' and role = 'admin' and done_at is null and title = 'Send $25.00 to referral partner Quick Print Oakville by e-Transfer to pria@example.test'));
select test.throws('one prepared payout at a time', format($$select pg_temp.d('rp_fin', 'staff_do', 'referral_payout_prepare', '{"id": "%s"}')$$, (select id from app.referral_partner where email = 'pria@example.test')), 'already prepared');
select test.throws('Finance cannot record it as paid', format($$select pg_temp.d('rp_fin', 'admin_do', 'referral_payout_paid', '{"id": "%s", "method": "etransfer"}')$$, (select id from app.referral_payout where status = 'prepared' limit 1)), 'administrators');
select test.throws('a future date is refused', format($$select pg_temp.d('rp_adm', 'admin_do', 'referral_payout_paid', '{"id": "%s", "method": "etransfer", "paid_on": "%s"}')$$, (select id from app.referral_payout where status = 'prepared' limit 1), current_date + 5), 'future');
create temp table pd as select pg_temp.d('rp_adm', 'admin_do', 'referral_payout_paid', jsonb_build_object('id', (select id from app.referral_payout where status = 'prepared' limit 1), 'method', 'etransfer', 'reference', 'ET 1001')) r;
select test.eq('the fee is paid', (select status from app.referral_earning where booking_id = test.id('book:rp1')), 'paid');
select test.eq('the partner is emailed', (select r -> 'mail' -> 0 ->> 'code' from pd), 'partner_payout_sent');
select test.ok('the Admin To-do closed', not exists (select 1 from app.todo where kind = 'referral_payout' and done_at is null));
select app.api_ledger_sweep('{}');
select test.eq('the books show the fee paid from the bank', (select sum(l.debit_cents) from app.journal j join app.journal_line l on l.journal_id = j.id where j.kind = 'referral_payout' and l.account_code = '5120'), 2500::bigint);

-- a paid fee later refunded in full is taken back from the next payout
update app.payment set refunded_cents = 45200 where reference = 'AR-RP001';
select test.eq('a take-back of $25 is waiting', (select amount_cents || ':' || status from app.referral_earning where booking_id = test.id('book:rp1') and kind = 'clawback'), '-2500:approved');
select test.ok('the paid fee is marked as taken back', (select taken_back from app.referral_earning where booking_id = test.id('book:rp1') and kind = 'earning'));
select test.eq('the partner page shows it', (select count(*) from jsonb_array_elements(app.referral_portal((select r -> 'mail' -> 0 -> 'vars' ->> 'token' from lk)) -> 'rows') x where x ->> 'status' = 'taken_back'), 1::bigint);

-- a cancelled slot earns nothing; a credit moved to another partner moves the fee
insert into app.slot_booking (id, number, advertiser_id, slot_type_id, status, quote_cents, tax_cents, referral_partner_id)
  values (test.id('book:rp3'), 'AR-RP003', test.id('adv:rp'), 'door_hanger', 'printed', 10000, 1300, (select id from app.referral_partner where email = 'pria@example.test'));
select pg_temp.d('rp_sal', 'staff_do', 'referral_booking_credit', jsonb_build_object('number', 'ar-rp003', 'code', (select code from app.referral_partner where email = 'share@example.test')));
select test.eq('the first partner''s fee stops', (select status from app.referral_earning where booking_id = test.id('book:rp3') and partner_id = (select id from app.referral_partner where email = 'pria@example.test')), 'void');
select test.eq('the new partner''s fee accrues', (select status from app.referral_earning where booking_id = test.id('book:rp3') and partner_id = (select id from app.referral_partner where email = 'share@example.test')), 'accruing');
select test.throws('an unknown code is refused', $$select pg_temp.d('rp_sal', 'staff_do', 'referral_booking_credit', '{"number": "AR-RP003", "code": "ZZZZZZ"}')$$, 'No active partner');
update app.slot_booking set status = 'cancelled' where id = test.id('book:rp3');
select test.eq('a cancelled slot earns nothing', (select status from app.referral_earning where booking_id = test.id('book:rp3') and partner_id = (select id from app.referral_partner where email = 'share@example.test')), 'void');

-- an approved fee in a prepared payout that stops being due cancels the payout
select pg_temp.d('rp_fin', 'staff_do', 'referral_earning_act', jsonb_build_object('id', (select id from app.referral_earning where booking_id = test.id('book:rp2')), 'what', 'approve'));
select pg_temp.d('rp_fin', 'staff_do', 'referral_payout_prepare', jsonb_build_object('id', (select id from app.referral_partner where email = 'share@example.test')));
update app.payment set refunded_cents = 45200 where reference = 'AR-RP002';
select test.eq('the payout is cancelled', (select status from app.referral_payout where partner_id = (select id from app.referral_partner where email = 'share@example.test')), 'cancelled');
select test.eq('the fee is reversed', (select status from app.referral_earning where booking_id = test.id('book:rp2')), 'reversed');
select test.ok('its To-do closed', not exists (select 1 from app.todo where kind = 'referral_payout' and done_at is null));
-- a paid share fee, then a part refund, then a full refund: taken back in two parts, never more than was paid
insert into app.slot_booking (id, number, advertiser_id, slot_type_id, status, quote_cents, tax_cents, referral_partner_id)
  values (test.id('book:rp4'), 'AR-RP004', test.id('adv:rp'), 'door_hanger', 'printed', 40000, 5200, (select id from app.referral_partner where email = 'share@example.test'));
insert into app.payment (reference, kind, status, amount_cents, captured_cents, method, recorded_by) values ('AR-RP004', 'manual', 'succeeded', 45200, 45200, 'etransfer', test.id('staff:rp_fin'));
update app.slot_booking set status = 'delivered' where id = test.id('book:rp4');
select pg_temp.d('rp_fin', 'staff_do', 'referral_earning_act', jsonb_build_object('id', (select id from app.referral_earning where booking_id = test.id('book:rp4') and kind = 'earning'), 'what', 'approve'));
select pg_temp.d('rp_fin', 'staff_do', 'referral_payout_prepare', jsonb_build_object('id', (select id from app.referral_partner where email = 'share@example.test')));
select pg_temp.d('rp_adm', 'admin_do', 'referral_payout_paid', jsonb_build_object('id', (select id from app.referral_payout where status = 'prepared' and partner_id = (select id from app.referral_partner where email = 'share@example.test')), 'method', 'etransfer'));
select test.eq('the $40 share is paid', (select amount_cents || ':' || status from app.referral_earning where booking_id = test.id('book:rp4') and kind = 'earning'), '4000:paid');
update app.payment set refunded_cents = 22600 where reference = 'AR-RP004';
select test.eq('a half refund after payment takes $20 back', (select sum(amount_cents) from app.referral_earning where booking_id = test.id('book:rp4') and kind = 'clawback' and status <> 'void'), -2000::numeric);
update app.payment set refunded_cents = 45200 where reference = 'AR-RP004';
select test.eq('the full refund takes back only the $20 left', (select sum(amount_cents) || ':' || count(*) from app.referral_earning where booking_id = test.id('book:rp4') and kind = 'clawback' and status <> 'void'), '-4000:2');
select test.throws('Sales cannot change where a partner is paid', format($$select pg_temp.d('rp_sal', 'staff_do', 'referral_partner_save', '{"id": "%s", "payout_email": "other@example.test"}')$$, (select id from app.referral_partner where email = 'agency2@example.test')), 'Only an administrator changes');
select test.ok('Sales can still save a partner with the same payout details', (pg_temp.d('rp_sal', 'staff_do', 'referral_partner_save', jsonb_build_object('id', (select id from app.referral_partner where email = 'agency2@example.test'), 'city', 'Milton', 'payout_method', 'etransfer', 'payout_email', 'agency2@example.test')) ->> 'ok')::boolean);
select test.eq('the browser roles cannot run the functions', has_function_privilege('anon', 'app.referral_partner_signup(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.referral_portal(text)', 'execute'), false);
