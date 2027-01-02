-- 0184 (REQ-150): a bank email finds what an advertiser owes, a person decides what is not certain, and a payment is put right.
set timezone to 'America/Toronto';
select test.suite('99_etransfer_match');
update app.setting set value = '100' where key = 'price_drop_max_pct';
update app.setting set value = 'true' where key = 'ledger_on';
update app.setting set value = 'false' where key = 'terms_esign';
update app.manual_payment_limit set max_cents = 2000000 where role in ('finance', 'admin');
select test.mk_staff('em_adm', 'admin'), test.mk_staff('em_fin', 'finance'), test.mk_staff('em_sal', 'sales');
update app.staff set owner = true where id = test.id('staff:em_adm');
insert into app.run (area_id, run_date, capacity, status) select id, current_date + 391, 60, 'planned' from app.area where slug = 'oakville' on conflict do nothing;
update app.run set status = 'planned', capacity = 60 where run_date = current_date + 391 and area_id = (select id from app.area where slug = 'oakville');
create function pg_temp.d(p_who text, p_name text, p jsonb, p_call text default 'staff_do') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
-- a quote that is accepted and waits for its payment: $400 + HST = $452
create function pg_temp.mk(p_key text, p_name text, p_email text default null, p_amount text default '400') returns uuid language plpgsql as $$
declare v_ad uuid; v uuid;
begin
  select id into v_ad from app.advertiser where email = p_email;
  if v_ad is null then insert into app.advertiser (email, contact_name, auth_user_id) values (coalesce(p_email, p_key || '@em.example.test'), p_name, gen_random_uuid()) returning id into v_ad; end if;
  insert into app.slot_booking (id, advertiser_id, area_id, run_id, slot_type_id, status) select test.id('em:' || p_key), v_ad, r.area_id, r.id, 'door_hanger', 'requested' from app.run r where r.run_date = current_date + 391 and r.area_id = (select id from app.area where slug = 'oakville') returning id into v;
  perform pg_temp.d('em_sal', 'booking_quote', jsonb_build_object('id', v, 'amount', p_amount));
  update app.slot_booking set terms_accepted_at = now() where id = v;
  return v;
end $$;
create function pg_temp.b(p_key text) returns app.slot_booking language sql as $$ select * from app.slot_booking where id = test.id('em:' || p_key) $$;
create function pg_temp.num(p_key text) returns text language sql as $$ select number from app.slot_booking where id = test.id('em:' || p_key) $$;
create function pg_temp.st(p_key text) returns text language sql as $$ select status || '/' || app.booking_balance(id) || '/' || (paid_at is not null) from app.slot_booking where id = test.id('em:' || p_key) $$;
create function pg_temp.said(p_key text, p_code text) returns integer language sql as $$ select count(*)::integer from app.notice where booking_id = test.id('em:' || p_key) and code = p_code and audience = 'advertiser' and state = 'queued' $$;
create function pg_temp.var(p_key text, p_code text) returns jsonb language sql as $$ select vars from app.notice where booking_id = test.id('em:' || p_key) and code = p_code and audience = 'advertiser' order by created_at desc, id desc limit 1 $$;
create function pg_temp.take(p_ref text, p_cents integer, p_from text, p_memo text, p jsonb default '{}') returns text language sql as $$
  select app.bank_receipt_take(jsonb_build_object('ref', p_ref, 'amount_cents', p_cents, 'sender_name', p_from, 'memo', p_memo, 'bank_reference', 'EMREF' || upper(replace(p_ref, '-', '')), 'sent_at', now(), 'verified', true, 'deposited', true) || p) $$;
create function pg_temp.settle(p_ref text, p_item text) returns jsonb language sql as $$ select pg_temp.d('em_fin', 'bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = p_ref), 'do', 'record', 'item', p_item)) $$;
create function pg_temp.hand(p_key text, p_amount text, p jsonb default '{}') returns jsonb language sql as $$ select pg_temp.d('em_fin', 'payment_manual', jsonb_build_object('id', test.id('em:' || p_key), 'amount', p_amount, 'method', 'etransfer') || p) $$;
create function pg_temp.pay(p_key text) returns uuid language sql as $$ select id from app.payment where reference = pg_temp.num(p_key) and status = 'succeeded' order by created_at desc, id limit 1 $$;
create function pg_temp.fix(p_pay uuid, p_do text, p jsonb default '{}') returns jsonb language sql as $$ select pg_temp.d('em_fin', 'payment_fix', jsonb_build_object('payment_id', p_pay, 'do', p_do, 'reason', 'It was for somebody else.') || p) $$;
create function pg_temp.ready(p_key text) returns void language plpgsql as $$ begin
  update app.slot_booking set artwork_status = 'received', status = 'artwork_ok' where id = test.id('em:' || p_key); update app.slot_booking set status = 'printed' where id = test.id('em:' || p_key); update app.slot_booking set status = 'delivered' where id = test.id('em:' || p_key); end $$;
create function pg_temp.todo(p_kind text, p_key text) returns integer language sql as $$ select count(*)::integer from app.todo where kind = p_kind and subject_id = test.id('em:' || p_key) and done_at is null $$;
create function pg_temp.books(p_pay uuid) returns bigint language sql as $$ select coalesce(sum(abs(s)), 0)::bigint from (select sum(l.debit_cents - l.credit_cents) s from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key in ('pay:' || p_pay, 'payback:' || p_pay) group by l.account_code) x $$;

-- ---- the numbers in a message
select test.eq('a slot number, as people write it', app._bank_numbers('flyers ar 10234, thanks'), array['AR10234']);
select test.eq('a tip is not the slot', app._bank_numbers('AR-10234-TIP1') || app._bank_numbers('AR-10234 tip'), array['AR10234TIP1', 'AR10234TIP']);
select test.eq('a house number is no slot', app._bank_numbers('12345 Main Street, car 500'), '{}'::text[]);

-- ---- nothing is recorded by itself until the owner turns it on
select pg_temp.mk('a', 'Tara Vance'), pg_temp.mk('b', 'Omar Quill'), pg_temp.mk('c', 'Ines Roth');
select test.eq('it ships off', (select by_itself from app.bank_receipt_setting), false);
select test.eq('off: it waits', pg_temp.take('e-1', 45200, 'Tara Vance', pg_temp.num('a')), 'new');
update app.bank_receipt set received_at = now() - interval '30 minutes' where ref = 'e-1';
select app.bank_receipt_tick(); select app.bank_receipt_tick();
select test.eq('it waits as one To do of Finance that opens Reconciliation', (select string_agg(role || ' ' || regexp_replace(url, '[0-9a-f-]{36}', 'the payment'), ',') from app.todo where kind = 'bank_receipt' and done_at is null), 'finance /staff/reconciliation?on=the payment#bank');
select test.eq('Finance sees the slot it is for', pg_temp.d('em_fin', 'bank_receipts', '{}', 'staff_read') #>> '{waiting,0,number}', pg_temp.num('a'));
select test.throws('Sales does not read the bank emails', $$select pg_temp.d('em_sal', 'bank_receipts', '{}', 'staff_read')$$, 'access');
select test.throws('Finance does not turn it on', $$select pg_temp.d('em_fin', 'bank_receipt_switch', '{"on":true}')$$, 'Only an owner changes this.');
select test.throws('the same money typed by hand is stopped', $$select pg_temp.hand('a', '452')$$, 'that may be this money waits on Reconciliation');
select test.throws('and the advertiser is not told to send it again', $$select pg_temp.d('em_fin', 'etransfer_act', jsonb_build_object('what', 'not_found', 'booking', test.id('em:a'), 'reason', 'The answer was wrong.'))$$, 'so the advertiser does not pay twice');
select pg_temp.settle('e-1', 'slot:' || test.id('em:a'));
select test.eq('a person records it and the slot is booked', pg_temp.st('a'), 'booked/0/true');
select test.ok('with its bank reference and who did it', exists (select 1 from app.payment where id = pg_temp.pay('a') and bank_reference = 'EMREFE1' and method = 'etransfer' and recorded_by = test.id('staff:em_fin')));
select test.ok('one receipt, and it says how the money came in', pg_temp.said('a', 'advertiser_booking_confirmed') = 1 and pg_temp.var('a', 'advertiser_booking_confirmed') ->> 'paid_cents' = '45200' and (app.booking_money_staff(test.id('em:a')) #>> '{payments,0,from_bank}')::boolean);
select test.eq('its To do is closed', (select count(*)::integer from app.todo where kind = 'bank_receipt' and done_at is null), 0);
select test.throws('typed again it is stopped', $$select pg_temp.hand('a', '452')$$, 'paid in full');

-- ---- on: only what is certain
select pg_temp.d('em_adm', 'bank_receipt_switch', '{"on":true}');
select test.eq('the number and the amount', pg_temp.take('e-2', 45200, 'A Cousin', 'Slot ' || pg_temp.num('b')), 'recorded');
select test.ok('booked, and nobody is named as the one who recorded it', pg_temp.st('b') = 'booked/0/true' and exists (select 1 from app.payment where bank_reference = 'EMREFE2' and recorded_by is null));
select test.eq('the same email again changes nothing', pg_temp.take('e-2', 45200, 'A Cousin', 'Slot ' || pg_temp.num('b')), 'repeat');
select test.eq('not proven: a person', pg_temp.take('e-3', 45200, 'Ines Roth', pg_temp.num('c'), '{"verified":false}'), 'new');
select pg_temp.d('em_fin', 'bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = 'e-3'), 'do', 'ignore', 'note', 'Not in the bank'));
select test.eq('a number we do not know: a person', pg_temp.take('e-4', 45200, 'Ines Roth', 'AR-999999'), 'new');
select test.eq('more than is open: a person', pg_temp.take('e-5', 50000, 'Ines Roth', pg_temp.num('c')), 'new');
update app.slot_booking set terms_accepted_at = null where id = test.id('em:c');
select test.eq('terms that are not accepted: a person', pg_temp.take('e-6', 45200, 'Ines Roth', pg_temp.num('c')), 'new');
update app.bank_receipt set status = 'ignored', how = 'by a person', settled_at = now(), note = 'test' where status = 'new';
update app.slot_booking set terms_accepted_at = now() where id = test.id('em:c');
select pg_temp.mk('p1', 'Pia Stone'), pg_temp.mk('p2', 'Pia Stone');
select test.eq('no number, two open slots that fit: a person', pg_temp.take('e-7', 45200, 'Pia Stone', null), 'new');
update app.bank_receipt set status = 'ignored', how = 'by a person', settled_at = now(), note = 'test' where status = 'new';

-- ---- part by part
select test.eq('a part, by its number', pg_temp.take('e-8', 20000, 'Ines Roth', pg_temp.num('c')), 'recorded');
select test.eq('the rest is open, and every list says so', pg_temp.st('c') || ' ' || app._money_word(pg_temp.b('c'), true) || ' ' || app._money_word(pg_temp.b('c'), false), 'quoted/25200/false Part paid Part paid');
select test.ok('the quotes list has the word', exists (select 1 from jsonb_path_query(pg_temp.d('em_fin', 'bookings', '{}', 'staff_read'), '$.**?(@.money == "Part paid")') x where x ->> 'number' = pg_temp.num('c')));
update app.slot_booking set quote_expires_at = now() - interval '1 day' where id = test.id('em:c');
select app.job_promo_balance(); select app.job_booking_followups();
select test.eq('a part-paid slot never runs out in silence', (pg_temp.b('c')).status, 'quoted');
select pg_temp.hand('c', '252');
select test.eq('the last part books it, and its receipt names that part', pg_temp.st('c') || ' ' || (pg_temp.var('c', 'advertiser_booking_confirmed') ->> 'paid_cents'), 'booked/0/true 25200');

-- ---- an e-Transfer that did not work
select pg_temp.mk('n', 'Nora Lake');
select test.throws('a reason is needed', $$select pg_temp.d('em_fin', 'etransfer_act', jsonb_build_object('what', 'not_found', 'booking', test.id('em:n')))$$, 'Say what went wrong');
select pg_temp.d('em_fin', 'etransfer_act', jsonb_build_object('what', 'not_found', 'booking', test.id('em:n'), 'reason', 'The security answer was wrong.'));
select test.ok('the advertiser hears why, and what is owed', pg_temp.var('n', 'advertiser_etransfer_not_found') ->> 'reason' = 'The security answer was wrong.' and pg_temp.var('n', 'advertiser_etransfer_not_found') ->> 'balance_cents' = '45200');
select test.throws('once, not twice', $$select pg_temp.d('em_fin', 'etransfer_act', jsonb_build_object('what', 'not_found', 'booking', test.id('em:n'), 'reason', 'The security answer was wrong.'))$$, 'Wait ten minutes');
select test.throws('a paid slot has nothing to send again', $$select pg_temp.d('em_fin', 'etransfer_act', jsonb_build_object('what', 'not_found', 'booking', test.id('em:a'), 'reason', 'The answer was wrong.'))$$, 'Nothing is open to pay');
insert into app.etransfer_report (booking_id, reference, amount_cents) select id, number, 45200 from app.slot_booking where id = test.id('em:n');
update app.slot_booking set status = 'cancelled' where id = test.id('em:n');
select test.throws('a cancelled slot says so', $$select pg_temp.d('em_fin', 'etransfer_act', jsonb_build_object('what', 'not_found', 'id', (select id from app.etransfer_report where booking_id = test.id('em:n') and status = 'waiting'), 'reason', 'The answer was wrong.'))$$, 'is cancelled');
select test.eq('and it was not chosen for the bank email either', (select count(*)::integer from app._bank_owed() where item = 'slot:' || test.id('em:n')), 0);

-- ---- taken back: the slot is booked already
insert into app.referral_partner (kind, business_name, email, code, status, rate_kind, rate_bp) values ('agency', 'Match Referrals', 'ref@em.example.test', 'EMREF', 'active', 'percent', 1000) on conflict do nothing;
select app.api_ledger_sweep('{}');
create temp table old as select pg_temp.pay('b') as b, pg_temp.pay('a') as a;
select test.throws('the amount of a bank email stays', $$select pg_temp.fix((select b from old), 'amount', '{"amount":"400"}')$$, 'comes from the bank email');
select test.throws('a reason', $$select pg_temp.fix((select b from old), 'take_back', '{"reason":""}')$$, 'Say why');
select test.throws('Sales does not put payments right', $$select pg_temp.d('em_sal', 'payment_fix', jsonb_build_object('payment_id', (select b from old), 'do', 'take_back', 'reason', 'wrong one'))$$, 'This is for Finance and administrators.');
select pg_temp.fix(b, 'take_back') from old;
select test.eq('it is owed again, the slot is kept', pg_temp.st('b') || ' ' || app._money_word(pg_temp.b('b'), true), 'booked/45200/true Waiting for payment');
select test.ok('a person decides about the slot', pg_temp.todo('taken_back_hold', 'b') = 1 and (select role = 'finance' and url like '%tab=money' from app.todo where kind = 'taken_back_hold' and subject_id = test.id('em:b')));
select test.ok('the advertiser''s list and page ask for it', app.owed_rows((pg_temp.b('b')).advertiser_id, test.id('em:b')) #>> '{0,cents}' = '45200' and (app.my_request((pg_temp.b('b')).public_token)::text like '%45200%'));
select test.ok('the bank match finds it again', exists (select 1 from app._bank_owed() where item = 'slot:' || test.id('em:b') and owed_cents = 45200));
select test.ok('the days to pay count from today', (pg_temp.b('b')).balance_due_on = current_date + app.setting_int('balance_chase_days', 7));
select test.eq('the old payment stays, marked', (select status || ' ' || error from app.payment, old where id = b), 'canceled Taken back: It was for somebody else.');
select test.eq('the bank email is closed', (select status || ' ' || coalesce(payer_of, 'none') from app.bank_receipt where ref = 'e-2'), 'ignored none');
select test.ok('one email says it, with the page to pay on', pg_temp.said('b', 'advertiser_payment_corrected') = 1 and pg_temp.said('b', 'advertiser_booking_confirmed') = 0 and pg_temp.var('b', 'advertiser_payment_corrected') @> '{"kind":"take_back","can_pay":"yes"}' and pg_temp.var('b', 'advertiser_payment_corrected') ->> 'balance_cents' = '45200');
select test.eq('the books are turned round', pg_temp.books(b), 0::bigint) from old;
select test.eq('both entries are there', (select count(*)::integer from app.journal, old where source_key in ('pay:' || b, 'payback:' || b)), 2);
select test.throws('it is taken back once', $$select pg_temp.fix((select b from old), 'take_back')$$, 'taken back already');
select app.job_promo_balance();
select test.eq('no reminder goes today', pg_temp.said('b', 'advertiser_balance_overdue') + pg_temp.said('b', 'advertiser_balance_reminder'), 0);
update app.slot_booking set balance_due_on = current_date - 1, balance_chased_at = now() - interval '8 days' where id = test.id('em:b');
select app.job_promo_balance();
select test.ok('later it is chased like any balance', exists (select 1 from app.notice where booking_id = test.id('em:b') and code = 'advertiser_balance_overdue'));
select test.ok('the run says money is open', exists (select 1 from jsonb_path_query(to_jsonb(app.run_ready((pg_temp.b('b')).run_id)), '$.**') x where x #>> '{}' like 'Money is open on: %' || pg_temp.num('b') || '%'));
select test.eq('paid again it is paid', pg_temp.take('e-9', 45200, 'Omar Quill', pg_temp.num('b')) || ' ' || pg_temp.st('b'), 'recorded booked/0/true');
select test.eq('and its To do closes', pg_temp.todo('taken_back_hold', 'b'), 0);
select app.api_ledger_sweep('{}');
select test.eq('HST is in the books once', (select sum(l.credit_cents - l.debit_cents)::bigint from app.journal j join app.journal_line l on l.journal_id = j.id where l.account_code in (select account_code from app.journal_line x join app.journal k on k.id = x.journal_id, old where k.source_key = 'pay:' || old.a and x.credit_cents = 5200) and j.source_key in (select p || y.id from app.payment y, unnest(array['pay:', 'payback:']) p where y.reference = pg_temp.num('b'))), 5200::bigint);

-- ---- a referral fee follows, and nobody is paid twice
select pg_temp.mk('r', 'Rita Moss'), pg_temp.hand('r', '452');
update app.slot_booking set referral_partner_id = (select id from app.referral_partner where code = 'EMREF') where id = test.id('em:r');
select pg_temp.ready('r');
create function pg_temp.fees() returns text language sql as $$ select coalesce(string_agg(kind || ' ' || status || ' ' || amount_cents, ', ' order by created_at, kind), 'none') from app.referral_earning where booking_id = test.id('em:r') and status <> 'void' $$;
select test.eq('earned', pg_temp.fees(), 'earning pending_approval 4000');
select pg_temp.fix(pg_temp.pay('r'), 'take_back');
select test.eq('not earned while it owes', pg_temp.fees(), 'earning accruing 4000');
select pg_temp.hand('r', '452');
select test.eq('earned once again', pg_temp.fees(), 'earning pending_approval 4000');
update app.referral_earning set status = 'paid', paid_at = now(), approved_at = now() where booking_id = test.id('em:r');
select pg_temp.fix(pg_temp.pay('r'), 'take_back');
select test.ok('paid out already: it comes off the next payout', (select sum(amount_cents) = 0 from app.referral_earning where booking_id = test.id('em:r') and status <> 'void'));
select pg_temp.hand('r', '452');
select test.eq('paid again: the partner has the fee once', (select sum(amount_cents)::bigint from app.referral_earning where booking_id = test.id('em:r') and status <> 'void'), 4000::bigint);

-- ---- taken back on a quote that was part paid: a quote again, with time to pay
select pg_temp.mk('q', 'Quinn Bay'), pg_temp.hand('q', '100');
update app.slot_booking set quote_expires_at = now() - interval '2 days' where id = test.id('em:q');
select pg_temp.fix(pg_temp.pay('q'), 'take_back');
select test.ok('the quote can be paid in full', pg_temp.st('q') = 'quoted/45200/false' and (pg_temp.b('q')).quote_expires_at > now() + interval '4 days' and app._money_word(pg_temp.b('q'), true) = 'Waiting for payment');
select pg_temp.hand('q', '452');
select test.ok('the later confirmation goes', pg_temp.said('q', 'advertiser_booking_confirmed') = 1);

-- ---- moved
select pg_temp.d('em_adm', 'bank_receipt_switch', '{"on":false}');
select pg_temp.mk('m', 'Milo Hart');
select test.throws('no such slot', $$select pg_temp.fix((select a from old), 'move', '{"to":"AR-1"}')$$, 'There is no slot');
select test.throws('not onto itself', $$select pg_temp.fix((select a from old), 'move', jsonb_build_object('to', pg_temp.num('a')))$$, 'already');
select test.throws('not onto a cancelled slot', $$select pg_temp.fix((select a from old), 'move', jsonb_build_object('to', pg_temp.num('n')))$$, 'is cancelled');
select pg_temp.fix(a, 'move', jsonb_build_object('to', lower(replace(pg_temp.num('m'), '-', ' ')))) from old;
select test.eq('the right slot is booked, the wrong one owes', pg_temp.st('m') || ' ' || pg_temp.st('a'), 'booked/0/true booked/45200/true');
select test.ok('the bank reference, the email and the known payer go along', exists (select 1 from app.bank_receipt b join app.payment y on y.id::text = b.payment_ref where b.ref = 'e-1' and b.status = 'recorded' and y.bank_reference = 'EMREFE1' and y.reference = pg_temp.num('m') and b.payer_of = app._bank_name('Milo Hart')));
select test.ok('each advertiser gets one email', pg_temp.said('a', 'advertiser_payment_corrected') = 1 and pg_temp.said('a', 'advertiser_booking_confirmed') = 0 and pg_temp.said('m', 'advertiser_booking_confirmed') = 1 and pg_temp.said('m', 'advertiser_payment_corrected') = 0);
select test.eq('the other advertiser''s number is not in the email', pg_temp.var('a', 'advertiser_payment_corrected') ? 'to_number', false);
select pg_temp.mk('s1', 'Sam Dune', 'sam@em.example.test'), pg_temp.mk('s2', 'Sam Dune', 'sam@em.example.test');
select pg_temp.hand('s1', '200');
select pg_temp.fix(pg_temp.pay('s1'), 'move', jsonb_build_object('to', pg_temp.num('s2')));
select test.ok('the same advertiser: one email names both', pg_temp.said('s1', 'advertiser_payment_corrected') = 1 and pg_temp.var('s1', 'advertiser_payment_corrected') ->> 'to_number' = pg_temp.num('s2') and pg_temp.said('s2', 'advertiser_payment_received') = 0);

-- ---- another amount
select pg_temp.mk('t', 'Tess Ford'), pg_temp.hand('t', '452', '{"method":"cash"}');
select test.throws('an amount is needed', $$select pg_temp.fix(pg_temp.pay('t'), 'amount', '{"amount":""}')$$, 'Enter the right amount');
select pg_temp.fix(pg_temp.pay('t'), 'amount', '{"amount":"400,00"}');
select test.eq('the difference is open', pg_temp.st('t') || ' ' || app._money_word(pg_temp.b('t'), true), 'booked/5200/true Part paid');
select test.throws('not more than is open', $$select pg_temp.fix(pg_temp.pay('t'), 'amount', '{"amount":"500"}')$$, 'more is open');
select pg_temp.fix(pg_temp.pay('t'), 'amount', '{"amount":"452"}');
select test.eq('put right again it is paid, and both stay in the history', pg_temp.st('t') || ' ' || (select count(*) from app.payment_fix where booking_id = test.id('em:t')), 'booked/0/true 2');

-- ---- money on a cancelled slot can still be taken back, with no page to pay on
select pg_temp.mk('x', 'Xena Pike'), pg_temp.hand('x', '100');
update app.slot_booking set status = 'cancelled' where id = test.id('em:x');
select test.throws('its amount does not change', $$select pg_temp.fix(pg_temp.pay('x'), 'amount', '{"amount":"90"}')$$, 'is cancelled');
select pg_temp.fix(pg_temp.pay('x'), 'take_back');
select test.ok('taken back with no page to pay on', pg_temp.var('x', 'advertiser_payment_corrected') ->> 'closed' = 'yes' and not pg_temp.var('x', 'advertiser_payment_corrected') ?| array['can_pay', 'balance_cents'] and app.booking_net_cents(test.id('em:x')) = 0 and pg_temp.todo('taken_back_hold', 'x') = 0);

-- ---- a slot whose money was taken back is cancelled: "Nothing was charged" is not said
select pg_temp.mk('w', 'Wes Hill'), pg_temp.hand('w', '452'), pg_temp.fix(pg_temp.pay('w'), 'take_back');
select test.eq('it waits for a person', pg_temp.todo('taken_back_hold', 'w'), 1);
update app.slot_booking set status = 'cancelled', decline_reason = 'The payment did not come.' where id = test.id('em:w');
select test.ok('the cancellation email knows a payment was on it', exists (select 1 from app.notice where booking_id = test.id('em:w') and audience = 'advertiser' and code = 'advertiser_booking_cancelled_by_us' and vars ->> 'was_paid' = 'true'));
select test.eq('and the To do closes', pg_temp.todo('taken_back_hold', 'w'), 0);

-- ---- part paid, and the run is gone
select pg_temp.mk('g', 'Gus Reed'), pg_temp.hand('g', '100');
update app.slot_booking set status = 'requested' where id = test.id('em:g');
select app.job_promo_balance(); select app.job_promo_balance();
select test.eq('Finance and Sales settle it, one To do', pg_temp.todo('part_paid_stuck', 'g'), 1);
select test.eq('a bank email for it goes to a person', (select app._bank_stop(r, 'slot:' || test.id('em:g')) like 'The quote of %' from app.bank_receipt r limit 1), true);

-- ---- a tip
select pg_temp.mk('tp', 'Theo Lark'), pg_temp.hand('tp', '452'), pg_temp.ready('tp');
update app.setting set value = 'true' where key like 'tip%enabled' or key = 'tips_on';
select pg_temp.d('em_fin', 'tip_manual', jsonb_build_object('id', test.id('em:tp'), 'amount', '15', 'method', 'etransfer'));
create temp table tip as select t.id, y.id as pay from app.tip t join app.payment y on y.reference = t.reference where t.booking_id = test.id('em:tp');
select test.throws('a tip is taken back, not changed', $$select pg_temp.fix((select pay from tip), 'amount', '{"amount":"10"}')$$, 'This is a tip');
select pg_temp.fix(pay, 'take_back') from tip;
select test.ok('nothing of it is owed to the team, and the slot stays paid', (select t.refunded_cents = t.amount_cents from app.tip t join tip on tip.id = t.id) and pg_temp.st('tp') = 'delivered/0/true' and pg_temp.var('tp', 'advertiser_payment_corrected') ->> 'tip' = 'yes');

-- ---- card money and e-Transfer count together
select pg_temp.mk('cd', 'Cleo Dart');
insert into app.payment (reference, kind, method, status, amount_cents, captured_cents, intent_id) values (pg_temp.num('cd'), 'charge', 'card', 'succeeded', 20000, 20000, 'int_em_cd');
select test.eq('the bank match counts what came by card', (select owed_cents from app._bank_owed() where item = 'slot:' || test.id('em:cd')), 25200::bigint);
select pg_temp.hand('cd', '252');
select test.eq('and the rest books it', pg_temp.st('cd'), 'booked/0/true');
select test.throws('a card payment is refunded, not put right', $$select pg_temp.fix((select id from app.payment where intent_id = 'int_em_cd'), 'take_back')$$, 'A card payment is refunded');
select test.throws('typed twice it is stopped while it is open elsewhere', $$select app._bank_hand_check('{"method":"etransfer"}', 'slot:x', pg_temp.num('m'), 45200)$$, 'from its bank email');
select app._bank_hand_check('{"method":"etransfer","anyway":true}', 'slot:x', pg_temp.num('m'), 45200);

-- ---- the GST/HST return (lines 103, 104 and 109): tax counts once after take back and pay again, a move and another amount
create function pg_temp.tax(p_from date default (now() at time zone 'America/Toronto')::date, p_to date default (now() at time zone 'America/Toronto')::date) returns bigint[] language sql as $$ select array_agg((l ->> 'cents')::bigint order by l ->> 'line') from jsonb_array_elements(app.ledger_report(jsonb_build_object('view', 'tax', 'from', p_from, 'to', p_to)) -> 'lines') l where l ->> 'line' in ('103', '104', '109') $$;
create temp table tx (v bigint[]);
create function pg_temp.grew() returns text language plpgsql as $$ declare n bigint[]; o bigint[]; begin perform app.api_ledger_sweep('{}'); n := pg_temp.tax(); select v into o from tx; update tx set v = n; return (n[1] - o[1]) || ' ' || (n[2] - o[2]) || ' ' || (n[3] - o[3]); end $$;
select app.api_ledger_sweep('{}'); insert into tx select pg_temp.tax();
select pg_temp.mk('x1', 'Xena Moor'), pg_temp.mk('x2', 'Yuri Pell'), pg_temp.hand('x1', '452');
select test.eq('paid: tax collected', pg_temp.grew(), '5200 0 5200');
select pg_temp.fix(pg_temp.pay('x1'), 'take_back');
select test.eq('taken back: an adjustment', pg_temp.grew(), '0 -5200 -5200');
select pg_temp.hand('x1', '452');
select test.eq('paid again: once in all', pg_temp.grew(), '5200 0 5200');
select pg_temp.fix(pg_temp.pay('x1'), 'move', jsonb_build_object('to', pg_temp.num('x2')));
select test.eq('moved: no net change', pg_temp.grew(), '5200 -5200 0');
select pg_temp.fix(pg_temp.pay('x2'), 'amount', '{"amount":"226"}');
select test.eq('half the amount: half the tax', pg_temp.grew(), '2600 -5200 -2600');
insert into app.ledger_period (month, closed_at) values (date_trunc('month', now() at time zone 'America/Toronto')::date, now()) on conflict (month) do update set closed_at = now();
create temp table cl as select pg_temp.pay('x2') as pay;
select pg_temp.fix(pay, 'take_back') from cl;
select test.eq('this month is closed: it goes in the next open one', (select j.posted_on || ' ' || (select sum(l.debit_cents) from app.journal_line l where l.journal_id = j.id and l.account_code = '2100') from app.journal j, cl where j.source_key = 'payback:' || cl.pay), (date_trunc('month', now() at time zone 'America/Toronto') + interval '1 month')::date || ' 2600');
update app.ledger_period set closed_at = null where month = date_trunc('month', now() at time zone 'America/Toronto')::date;

-- ---- booked by staff with only a part on record: nothing is made up, and no refund is asked
create function pg_temp.part(p_key text, p_name text) returns uuid language plpgsql as $$ begin
  perform pg_temp.mk(p_key, p_name), pg_temp.hand(p_key, '100'); perform pg_temp.d('em_adm', 'booking_move', jsonb_build_object('id', test.id('em:' || p_key), 'to', 'booked')); return pg_temp.pay(p_key); end $$;
create function pg_temp.asked(p_key text) returns bigint language sql as $$ select count(*) from app.refund_ask where booking_id = test.id('em:' || p_key) $$;
create temp table pt as select pg_temp.part('k1', 'Kit Lowe') as k1, pg_temp.part('k2', 'Lou Mars') as k2, pg_temp.part('k3', 'Mia Nash') as k3; select pg_temp.mk('k4', 'Ned Ochs');
select test.eq('the state is the one meant', (select pg_temp.st('k1') || ' ' || coalesce((pg_temp.b('k1')).settled_cents::text, 'null')), 'booked/35200/false null');
select pg_temp.fix(k1, 'amount', '{"amount":"150"}'), pg_temp.fix(k2, 'take_back'), pg_temp.fix(k3, 'move', jsonb_build_object('to', pg_temp.num('k4'))) from pt;
select test.eq('another amount', pg_temp.st('k1') || ' ' || app.booking_net_cents(test.id('em:k1')) || ' ' || pg_temp.asked('k1'), 'booked/30200/false 15000 0');
select test.eq('taken back', pg_temp.st('k2') || ' ' || app.booking_net_cents(test.id('em:k2')) || ' ' || pg_temp.asked('k2'), 'booked/45200/false 0 0');
select test.eq('moved', pg_temp.st('k3') || ' ' || pg_temp.st('k4') || ' ' || pg_temp.asked('k3') || pg_temp.asked('k4'), 'booked/45200/false quoted/35200/false 00');
select test.eq('a person decides about the two slots with no money on them', pg_temp.todo('taken_back_hold', 'k1') || '/' || pg_temp.todo('taken_back_hold', 'k2') || '/' || pg_temp.todo('taken_back_hold', 'k3'), '0/1/1');
select test.ok('the advertiser reads what is open and is not asked to pay before staff say so', (select v ->> 'balance_cents' = '45200' and v ->> 'can_pay' is null from (select pg_temp.var('k2', 'advertiser_payment_corrected') as v) z) and app.booking_due_cents(test.id('em:k2')) = 0);

-- ---- correcting one payment leaves another "I sent it" alone
create function pg_temp.sent(p_key text, p_cents integer) returns void language sql as $$ insert into app.etransfer_report (booking_id, reference, amount_cents) values (test.id('em:' || p_key), pg_temp.num(p_key), p_cents) $$;
create function pg_temp.rep(p_key text) returns text language sql as $$ select string_agg(amount_cents || ' ' || status || ' ' || coalesce((select captured_cents || ' ' || status from app.payment y where y.id = e.payment_id), 'none'), ', ' order by created_at, amount_cents) from app.etransfer_report e where booking_id = test.id('em:' || p_key) $$;
select pg_temp.mk('r1', 'Rhea Stone'), pg_temp.mk('r2', 'Sol Tate'), pg_temp.mk('r3', 'Tia Upton'), pg_temp.mk('r4', 'Uma Voss');
select pg_temp.sent('r1', 10000); select pg_temp.hand('r1', '100'); select pg_temp.sent('r1', 30000);
select pg_temp.fix(pg_temp.pay('r1'), 'amount', '{"amount":"120"}');
select test.eq('another amount: its own report follows, the other still waits', pg_temp.rep('r1'), '10000 confirmed 12000 succeeded, 30000 waiting none');
select pg_temp.sent('r2', 20000); select pg_temp.hand('r3', '150');
select pg_temp.fix(pg_temp.pay('r3'), 'move', jsonb_build_object('to', pg_temp.num('r2')));
select test.eq('moved here with another amount: it still waits', pg_temp.rep('r2'), '20000 waiting none');
select pg_temp.hand('r3', '200');
select pg_temp.fix(pg_temp.pay('r3'), 'move', jsonb_build_object('to', pg_temp.num('r2')));
select test.eq('moved here with the same amount: that is the one', pg_temp.rep('r2'), '20000 confirmed 20000 succeeded');
select pg_temp.sent('r4', 45200); select pg_temp.hand('r4', '452');
select test.eq('a new payment still answers it', pg_temp.rep('r4'), '45200 confirmed 45200 succeeded');

-- ---- a bank email for money that a person wrote down
select pg_temp.mk('h1', 'Hugo Wynn'), pg_temp.hand('h1', '200'), pg_temp.take('h-1', 20000, 'Hugo Wynn', pg_temp.num('h1'));
create temp table hp as select pg_temp.pay('h1') as pay;
select test.throws('recording it is stopped', $$select pg_temp.settle('h-1', 'slot:' || test.id('em:h1'))$$, 'recorded by hand on');
select test.eq('the page offers the payment that is there', (select w -> 'hand' -> 0 ->> 'payment' || ' ' || (w -> 'hand' -> 0 ->> 'number') from jsonb_array_elements(pg_temp.d('em_fin', 'bank_receipts', '{}', 'staff_read') -> 'waiting') w where w ->> 'sender' = 'Hugo Wynn'), (select pay || ' ' || pg_temp.num('h1') from hp));
select test.throws('not any payment', $$select pg_temp.d('em_fin', 'bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = 'h-1'), 'do', 'link', 'payment', pg_temp.pay('a')))$$, 'cannot be this e-Transfer');
select pg_temp.d('em_fin', 'bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = 'h-1'), 'do', 'link', 'payment', (select pay from hp)));
select test.eq('linked: one payment, and the email is settled', pg_temp.st('h1') || ' ' || (select status || ' ' || (payment_ref = (select pay::text from hp)) from app.bank_receipt where ref = 'h-1'), 'quoted/25200/false recorded true');
select pg_temp.mk('h2', 'Iris Yates'), pg_temp.hand('h2', '200'), pg_temp.take('h-2', 20000, 'Iris Yates', pg_temp.num('h2'));
select pg_temp.d('em_fin', 'bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = 'h-2'), 'do', 'record', 'item', 'slot:' || test.id('em:h2'), 'anyway', 'on'));
select test.eq('ticked, it is another payment', pg_temp.st('h2'), 'quoted/5200/false');

-- ---- 200 stuck ones with a To do never hide the next, and the fast read says what the slow one does
select test.ok('the watch leaves out what has a To do before it counts to 200', pg_get_functiondef('app._part_paid_watch()'::regprocedure) ~ 'not exists[^;]*order by[^;]*limit 200');
select test.eq('what the bank match reads is app.booking_balance for every slot', (select count(*) from (select 'slot:' || id as item, app.booking_balance(id) as cents from app.slot_booking where status <> 'cancelled' and quote_cents > 0 and app.booking_balance(id) > 0) a full join (select item, owed_cents from app._bank_owed() where item like 'slot:%') b using (item) where a.cents is distinct from b.owed_cents), 0::bigint);

-- ---- who may call what
select test.ok('the server calls four of these, a browser none', (select count(*) filter (where has_function_privilege('service_role', p.oid, 'execute')) = 4 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
  from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_bank\_%' or p.proname like 'bank\_receipt\_%' or p.proname in ('payment_fix', '_etransfer_no', '_taken_back', '_was_fixed', '_money_word', '_part_paid_watch'))));
