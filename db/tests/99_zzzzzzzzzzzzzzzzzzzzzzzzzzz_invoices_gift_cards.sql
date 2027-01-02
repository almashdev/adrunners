-- 0195: invoices to anyone and gift cards (almash REQ-150). What must be refused comes first: paid twice, a wrong code, more than the balance,
-- a card that is not paid, money on a void invoice. Then rounding, tax, the books and reconciliation.
select test.suite('invoices and gift cards');
insert into app.staff (id, email, name, role, active) values (test.id('iv:sal'), 'iv-sal@example.test', 'Sol Sales', 'sales', true),
  (test.id('iv:fin'), 'iv-fin@example.test', 'Fay Finance', 'finance', true), (test.id('iv:adm'), 'iv-adm@example.test', 'Ade Admin', 'admin', true), (test.id('iv:ad2'), 'iv-ad2@example.test', 'Abe Admin', 'admin', true);
insert into app.advertiser (id, email, contact_name, business_name, auth_user_id) values (test.id('iv:a'), 'iv-nora@people.example', 'Nora North', 'North Cafe', test.id('iv:auth'));
insert into app.area (id, slug, name, headline, intro, meta_title, meta_description) values (test.id('iv:area'), 'iv-area', 'Invoiceville', 'h', 'i', 't', 'd');
insert into app.run (id, area_id, run_date, capacity) values (test.id('iv:run'), test.id('iv:area'), (now() at time zone 'America/Toronto')::date + 30, 10);
update app.setting set value = 'true' where key = 'ledger_on';
create function pg_temp.fin(p_call text, p jsonb default '{}', p_who text default 'iv:fin') returns jsonb language sql as $$ select app.door(test.id(p_who), 'aal2', split_part(p_call, ':', 1), split_part(p_call, ':', 2), p) $$;
create function pg_temp.slot(p_key text, p_no text, p_quote bigint, p_tax bigint) returns void language sql as $$
  insert into app.slot_booking (id, number, public_token, advertiser_id, slot_type_id, status, quantity, run_id, industry_id, quote_cents, tax_cents, base_cents, quote_sent_at, quote_expires_at, terms_accepted_at, terms_version)
  values (test.id(p_key), p_no, md5(p_key) || md5('t'), test.id('iv:a'), 'door_hanger', 'quoted', 2500, test.id('iv:run'), (select id from app.industry order by id offset (select count(*) from app.slot_booking where number like 'AR-8800%') limit 1), p_quote, p_tax, p_quote, now(), now() + interval '9 days', now(), 'v1') $$;
create function pg_temp.sha(p text) returns text language sql as $$ select md5(p) || md5(p || '2') $$;
create function pg_temp.link(p_key text, p_sha text) returns void language sql as $$
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at) select pg_temp.sha(p_sha), number, advertiser_id, 'charge', app.booking_balance(id), 'Slot ' || number, now() + interval '2 hours' from app.slot_booking where id = test.id(p_key) $$;
create function pg_temp.mails(p_code text, p_to text) returns bigint language sql as $$ select count(*) from app.notice where code = p_code and vars #>> '{mail,to}' = p_to $$;
create function pg_temp.acct(p_code text, p_ref text) returns bigint language sql as $$ select coalesce(sum(l.credit_cents - l.debit_cents), 0)::bigint from app.journal j join app.journal_line l on l.journal_id = j.id where l.account_code = p_code and j.ref = p_ref $$;
create function pg_temp.card_pays(p_sha text, p_intent text) returns jsonb language plpgsql as $$ declare r app.payment_request; begin
  select * into r from app.payment_request where token_sha256 = pg_temp.sha(p_sha);
  if r.intent_id is null then perform app.payreq_attach(r.id, p_intent); end if;
  return app.payreq_settle(r.id, jsonb_build_object('id', p_intent, 'status', 'succeeded', 'amount', r.amount_cents, 'amount_captured', r.amount_cents, 'currency', 'cad', 'card_last4', '4242')); end $$;

-- Who may
select test.throws('Sales writes no invoice', $$select pg_temp.fin('staff_do:invoice_save', '{}', 'iv:sal')$$, 'Finance and administrators');
select test.throws('Sales reads no gift card', $$select pg_temp.fin('staff_read:gift_cards', '{}', 'iv:sal')$$, 'Finance and administrators');

-- An invoice: lines, rounding and tax
create function pg_temp.inv(p_lines text, p_more jsonb default '{}') returns jsonb language sql as $$
  select pg_temp.fin('staff_do:invoice_save', jsonb_build_object('bill_to', 'Pat Partner Inc', 'email', 'Pat@Partners.example', 'due_on', (now() at time zone 'America/Toronto')::date + 14, 'lines', p_lines::jsonb) || p_more) $$;
select test.throws('no lines', $$select pg_temp.inv('[]')$$, 'at least one line');
select test.throws('no address', $$select pg_temp.inv('[{"label":"x","quantity":"1","unit":"5"}]', '{"email":"nobody"}')$$, 'email address');
select test.throws('a line with no words', $$select pg_temp.inv('[{"label":" ","quantity":"1","unit":"5"}]')$$, 'Line 1: say what it is for');
select test.throws('none of it', $$select pg_temp.inv('[{"label":"x","quantity":"0","unit":"5"}]')$$, 'Line 1: enter how many');
select test.throws('half a cent', $$select pg_temp.inv('[{"label":"x","quantity":"1","unit":"5.005"}]')$$, 'Line 1: enter the price');
select test.throws('a discount above the price', $$select pg_temp.inv('[{"label":"x","quantity":"1","unit":"5"},{"label":"less","quantity":"1","unit":"-5"}]')$$, 'nothing to pay');
select test.throws('above the cap', $$select pg_temp.inv('[{"label":"x","quantity":"1","unit":"90000"}]')$$, 'up to $100,000');
select pg_temp.inv('[{"label":"Design work","quantity":"2.5","unit":"33.33"},{"label":"Discount","quantity":"1","unit":"-10"}]') ->> 'id' as inv \gset
select test.eq('2.5 x 33.33 rounds to the cent, less 10, and 13% on the sum', (select subtotal_cents || ' ' || tax_cents || ' ' || total_cents from app.invoice where id = :'inv'), '7333 953 8286');
select test.throws('the button pressed twice makes one', $$select pg_temp.inv('[{"label":"Design work","quantity":"2.5","unit":"33.33"},{"label":"Discount","quantity":"1","unit":"-10"}]')$$, 'Nothing was made twice');
select test.ok('a draft has no page', app.invoice_public((select public_token from app.invoice where id = :'inv')) is null);
select number as no, public_token as tok from app.invoice where id = :'inv' \gset
select test.throws('no money on a draft', format($$select pg_temp.fin('staff_do:side_payment', '{"ref":"%s","amount":"5","method":"cash"}')$$, :'no'), 'Send the invoice first');
select pg_temp.fin('staff_do:invoice_act', jsonb_build_object('id', :'inv', 'what', 'send'));
select test.eq('sent: one email with its page', (select vars #>> '{mail,vars,path}' from app.notice where code = 'payer_invoice'), '/invoice/' || :'tok');
select test.throws('once', format($$select pg_temp.fin('staff_do:invoice_act', '{"id":"%s","what":"send"}')$$, :'inv'), 'was sent already');
select test.throws('sent, it stays as it is', format($$select pg_temp.inv('[{"label":"x","quantity":"1","unit":"5"}]', '{"id":"%s"}')$$, :'inv'), 'stays as it is');
select test.eq('the day it was sent counts as told', (select count(*) from app.notice where code = 'payer_invoice_reminder'), 0::bigint);
select test.throws('no reminder on the same day', format($$select pg_temp.fin('staff_do:invoice_act', '{"id":"%s","what":"remind"}')$$, :'inv'), 'less than a day ago');
select test.eq('what customers owe has it once', (select count(*) || ' ' || min(x ->> 'owed_cents') from jsonb_array_elements(app.recon_view() -> 'owing') x where x ->> 'number' = :'no'), '1 8286');

-- Paid in two parts: nothing above what is open, and the HST of the parts adds up
select test.throws('more than is open', format($$select pg_temp.fin('staff_do:side_payment', '{"ref":"%s","amount":"82.87","method":"cheque"}')$$, :'no'), 'Only $82.86 is open');
select test.throws('a method that only the site may name', format($$select pg_temp.fin('staff_do:side_payment', '{"ref":"%s","amount":"5","method":"gift_card"}')$$, :'no'), 'Choose how');
select app.invoice_begin(jsonb_build_object('token', :'tok', 'token_sha256', pg_temp.sha('i1'))) ->> 'amount_cents' as open1 \gset
select test.eq('the link asks for all of it', :'open1', '8286');
select pg_temp.fin('staff_do:side_payment', jsonb_build_object('ref', :'no', 'amount', '33.33', 'method', 'cheque'));
select test.eq('part paid stays open', (select status from app.invoice where id = :'inv'), 'open');
select test.eq('and the link for the old amount is closed', (select status from app.payment_request where token_sha256 = pg_temp.sha('i1')), 'canceled');
select test.eq('the payer is told what is left', (select vars #>> '{mail,vars,balance_cents}' from app.notice where code = 'payer_payment_received'), '4953');
select test.throws('not void with money on it', format($$select pg_temp.fin('staff_do:invoice_act', '{"id":"%s","what":"void","reason":"wrong"}')$$, :'inv'), 'has money on it');
select app.invoice_begin(jsonb_build_object('token', :'tok', 'token_sha256', pg_temp.sha('i2')));
select test.eq('the rest by card', pg_temp.card_pays('i2', 'pi_iv2') ->> 'ok', 'true');
select test.eq('paid', (select status from app.invoice where id = :'inv'), 'paid');
select pg_temp.card_pays('i2', 'pi_iv2');
select test.eq('the same card payment told twice counts once', (select count(*) || ' ' || sum(captured_cents) from app.payment where reference = :'no'), '2 8286');
select test.ok('paid: nothing more to pay', (app.invoice_begin(jsonb_build_object('token', :'tok', 'token_sha256', pg_temp.sha('i3'))) ->> 'nothing_due')::boolean);
select test.throws('nor by hand', format($$select pg_temp.fin('staff_do:side_payment', '{"ref":"%s","amount":"1","method":"cash"}')$$, :'no'), 'paid in full');
select app.api_ledger_sweep('{}');
select test.eq('the books: price, HST and nothing waiting', pg_temp.acct('4030', :'no') || ' ' || pg_temp.acct('2100', :'no') || ' ' || pg_temp.acct('2400', :'no'), '7333 953 0');
select test.eq('not in what customers owe any more', (select count(*) from jsonb_array_elements(app.recon_view() -> 'owing') x where x ->> 'number' = :'no'), 0::bigint);
select test.eq('and never money without a home', (select count(*) from jsonb_array_elements(app.recon_view() -> 'unclaimed') x where x ->> 'reference' = :'no'), 0::bigint);

-- Void: never deleted, and money that still comes is never "paid"
select pg_temp.inv('[{"label":"Banner","quantity":"1","unit":"100"}]', '{"send":"true"}') ->> 'id' as vid \gset
select number as vno, public_token as vtok from app.invoice where id = :'vid' \gset
select app.invoice_begin(jsonb_build_object('token', :'vtok', 'token_sha256', pg_temp.sha('v1')));
select app.payreq_attach((select id from app.payment_request where token_sha256 = pg_temp.sha('v1')), 'pi_void');
select test.throws('void needs a reason', format($$select pg_temp.fin('staff_do:invoice_act', '{"id":"%s","what":"void"}')$$, :'vid'), 'Say why');
select pg_temp.fin('staff_do:invoice_act', jsonb_build_object('id', :'vid', 'what', 'void', 'reason', 'Written twice'));
select test.throws('a void invoice opens no payment', format($$select app.invoice_begin('{"token":"%s","token_sha256":"%s"}')$$, :'vtok', pg_temp.sha('v2')), 'nothing to pay');
select test.throws('nor takes one by hand', format($$select pg_temp.fin('staff_do:side_payment', '{"ref":"%s","amount":"113","method":"cash"}')$$, :'vno'), 'is closed');
select pg_temp.card_pays('v1', 'pi_void');
select test.eq('a card that went through at the same moment: the money is kept in view and the invoice stays void', (select i.status || ' ' || s.extra_cents from app.invoice i, app.side_item(i.number) s where i.id = :'vid'), 'void 11300');
select test.eq('with a To do for Finance', (select role || ' ' || url from app.todo where kind = 'side_extra' and subject_id = :'vid' and done_at is null), 'finance /staff/invoices/' || :'vid');
select app.api_ledger_sweep('{}');
select test.eq('it is not income: it waits', pg_temp.acct('4030', :'vno') || ' ' || pg_temp.acct('2100', :'vno') || ' ' || pg_temp.acct('2400', :'vno'), '0 0 11300');
select test.ok('Finance sends it back', (pg_temp.fin('staff_do:side_refund_ask', jsonb_build_object('ref', :'vno', 'amount', '113', 'reason', 'The invoice was void')) ->> 'ready')::boolean);
select app.refund_event(jsonb_build_object('refund_id', 're_void', 'intent_id', 'pi_void', 'amount', 11300, 'status', 'succeeded', 'ask_id', (select a.id from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = :'vno')));
select app.api_ledger_sweep('{}');
select test.eq('and nothing waits any more', pg_temp.acct('2400', :'vno') || ' ' || (select count(*) from app.todo where kind = 'side_extra' and subject_id = :'vid' and done_at is null), '0 0');
select pg_temp.fin('staff_do:invoice_act', jsonb_build_object('id', :'vid', 'what', 'copy')) ->> 'id' as cid \gset
select test.eq('a copy is a new draft', (select i.status || ' ' || i.total_cents || ' ' || count(l.*) from app.invoice i join app.invoice_line l on l.invoice_id = i.id where i.id = :'cid' group by i.id), 'draft 11300 1');

-- Recorded by mistake: taken back, open again, and the books turned round
select pg_temp.inv('[{"label":"Sign","quantity":"1","unit":"50"}]', '{"send":"true"}') ->> 'id' as tid \gset
select number as tno from app.invoice where id = :'tid' \gset
select pg_temp.fin('staff_do:side_payment', jsonb_build_object('ref', :'tno', 'amount', '56.50', 'method', 'cheque')) ->> 'id' as tpay \gset
select app.api_ledger_sweep('{}');
select pg_temp.fin('staff_do:side_take_back', jsonb_build_object('payment_id', :'tpay', 'reason', 'It was for somebody else'));
select test.eq('open again with nothing paid', (select i.status || ' ' || s.owed_cents from app.invoice i, app.side_item(i.number) s where i.id = :'tid'), 'open 5650');
select test.eq('and no income from it', pg_temp.acct('4030', :'tno') + pg_temp.acct('2100', :'tno') + pg_temp.acct('1010', :'tno'), 0::numeric);
select test.throws('once', format($$select pg_temp.fin('staff_do:side_take_back', '{"payment_id":"%s","reason":"again please"}')$$, :'tpay'), 'taken back already');
-- an e-Transfer the payer told us about, and the bank email by its number
select app.invoice_begin(jsonb_build_object('token', (select public_token from app.invoice where id = :'tid'), 'token_sha256', pg_temp.sha('t1')));
select app.etransfer_sent(jsonb_build_object('token_sha256', pg_temp.sha('t1'), 'amount', '56.50'));
select test.throws('not void while an e-Transfer is looked for', format($$select pg_temp.fin('staff_do:invoice_act', '{"id":"%s","what":"void","reason":"wrong"}')$$, :'tid'), 'on its way');
select test.eq('Reconciliation shows it with its page', (select x ->> 'url' || ' ' || (x ->> 'owed_cents') from jsonb_array_elements(app.recon_view() -> 'etransfers') x where x ->> 'number' = :'tno'), '/staff/invoices/' || :'tid' || ' 5650');
select test.eq('the bank email finds it by its number', (select string_agg(k.item, ',') from app._bank_owed() k where regexp_replace(k.number, '[^A-Z0-9]', '', 'g') = any (app._bank_numbers('payment for ' || lower(:'tno') || ' thanks'))), 'invoice:' || :'tid');
select pg_temp.fin('staff_do:etransfer_act', jsonb_build_object('what', 'confirm', 'id', (select id from app.etransfer_report where reference = :'tno')));
select test.eq('found: paid, once', (select i.status || ' ' || (select count(*) from app.payment y where y.reference = i.number and y.status = 'succeeded') from app.invoice i where i.id = :'tid'), 'paid 1');
-- paid by hand, so the money goes back by hand: an Admin sends it and records it
select pg_temp.fin('staff_do:side_refund_ask', jsonb_build_object('ref', :'tno', 'amount', '6.50', 'reason', 'A kindness'));
select test.eq('the To do is the Admin''s and opens the invoice', (select role || ' ' || url from app.todo where kind = 'refund_by_hand' and title like '%' || :'tno' || '%' and done_at is null), 'admin /staff/invoices/' || :'tid');
select pg_temp.fin('admin_do:refund_sent', jsonb_build_object('method', 'etransfer', 'id', (select a.id from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = :'tno')), 'iv:adm');
select test.eq('a refund does not make a paid invoice owed again', (select i.status || ' ' || s.owed_cents from app.invoice i, app.side_item(i.number) s where i.id = :'tid'), 'paid 0');
-- overdue
select pg_temp.inv('[{"label":"Late","quantity":"1","unit":"10"}]', '{"send":"true"}') ->> 'id' as lid \gset
update app.invoice set due_on = (now() at time zone 'America/Toronto')::date - 1, sent_at = now() - interval '3 days' where id = :'lid';
select app.job_booking_followups();
select app.job_booking_followups();
select test.eq('overdue: one To do that opens the invoice', (select count(*) || ' ' || min(url) from app.todo where kind = 'invoice_overdue' and subject_id = :'lid'), '1 /staff/invoices/' || :'lid');
select pg_temp.fin('staff_do:invoice_act', jsonb_build_object('id', :'lid', 'what', 'remind'));
select test.eq('the reminder closes it', (select count(*) from app.todo where kind = 'invoice_overdue' and subject_id = :'lid' and done_at is null), 0::bigint);

-- Gift cards: off until the owner turns them on
create function pg_temp.buy(p_sha text, p jsonb default '{}') returns jsonb language sql as $$
  select app.gift_begin(jsonb_build_object('amount', '100', 'buyer_name', 'Gil Giver', 'buyer_email', 'gil@givers.example', 'to_name', 'Rae', 'to_email', 'rae@friends.example', 'message', 'Enjoy', 'token_sha256', pg_temp.sha(p_sha)) || p) $$;
select test.throws('off by default', $$select pg_temp.buy('g0')$$, 'not on sale');
update app.setting set value = 'true' where key = 'gift_cards_on';
select test.throws('below the smallest', $$select pg_temp.buy('g0', '{"amount":"24.99"}')$$, '$25.00 to $1,000.00');
select test.throws('above the largest', $$select pg_temp.buy('g0', '{"amount":"1000.01"}')$$, '$25.00 to $1,000.00');
select test.throws('no address for the receipt', $$select pg_temp.buy('g0', '{"buyer_email":"x"}')$$, 'Your receipt goes there');
select test.throws('a day with nobody to send it to', $$select pg_temp.buy('g0', '{"to_email":"","send_on":"2099-01-01"}')$$, 'Choose a day');
select pg_temp.buy('g1') ->> 'reference' as gno \gset
select id as gid, code as gcode, public_token as gtok from app.gift_card where number = :'gno' \gset
select pg_temp.slot('iv:s1', 'AR-88001', 5000, 650), pg_temp.slot('iv:s2', 'AR-88002', 10000, 1300), pg_temp.slot('iv:s3', 'AR-88003', 4000, 520);
select pg_temp.link('iv:s1', 's1');
create function pg_temp.use(p_link text, p_code text, p_next text default 'next') returns jsonb language sql as $$ select app.gift_use(jsonb_build_object('token_sha256', pg_temp.sha(p_link), 'code', p_code, 'next_sha256', pg_temp.sha(p_next))) $$;
select test.throws('a card that is not paid cannot be used', format($$select pg_temp.use('s1', %L)$$, :'gcode'), 'not paid yet');
select test.throws('nor looked up', format($$select app.gift_balance(%L)$$, :'gcode'), 'not paid yet');
select test.ok('its own page shows no code yet', app.gift_public(:'gtok') ->> 'code' is null);
select test.eq('nobody is told yet', (select count(*) from app.notice where code like 'gift\_%'), 0::bigint);
select pg_temp.fin('staff_do:side_payment', jsonb_build_object('ref', :'gno', 'amount', '60', 'method', 'etransfer'));
select test.throws('part of the money is not a card', format($$select pg_temp.use('s1', %L)$$, :'gcode'), 'not paid yet');
select pg_temp.fin('staff_do:side_payment', jsonb_build_object('ref', :'gno', 'amount', '40', 'method', 'etransfer'));
select test.eq('paid in full: it works', (select status || ' ' || balance_cents from app.gift_card where id = :'gid'), 'active 10000');
select test.eq('the buyer, the receiver and the team are told', pg_temp.mails('gift_bought', 'gil@givers.example') || ' ' || pg_temp.mails('gift_delivered', 'rae@friends.example') || ' ' || (select count(distinct code) from app.alert where code = 'gift_card_sold'), '1 1 1');
select app.api_ledger_sweep('{}');
select test.eq('the books: money we owe, no income and no HST', pg_temp.acct('2300', :'gno') || ' ' || pg_temp.acct('4000', :'gno') || ' ' || pg_temp.acct('2100', :'gno'), '10000 0 0');

-- Using it
select test.throws('a wrong code', $$select pg_temp.use('s1', 'ABCD-ABCD-ABCD-ABCD')$$, 'does not match');
select test.throws('an empty code', $$select pg_temp.use('s1', '')$$, 'does not match');
select test.throws('a wrong link', format($$select pg_temp.use('nothing', %L)$$, :'gcode'), 'not found');
select test.throws('staff cannot name the method', format($$select pg_temp.fin('staff_do:payment_manual', '{"id":"%s","amount":"5","method":"gift_card"}')$$, test.id('iv:s1')), 'Choose how the payment was made');
update app.slot_booking set terms_accepted_at = null where id = test.id('iv:s1');
select test.throws('the terms are signed first', format($$select pg_temp.use('s1', %L)$$, :'gcode'), 'Sign the advertising terms');
update app.slot_booking set terms_accepted_at = now() where id = test.id('iv:s1');
select test.eq('typed with dashes, small letters and O for 0: what the slot needs and no more', (select (x ->> 'used_cents') || ' ' || (x ->> 'card_left_cents') || ' ' || (x ->> 'nothing_due') from pg_temp.use('s1', lower(translate(app.gift_code_words(:'gcode'), '01', 'OI'))) x), '5650 4350 true');
select test.eq('the slot is booked', (select status || ' ' || (paid_at is not null) from app.slot_booking where id = test.id('iv:s1')), 'booked true');
select test.throws('the same page does not take it twice', format($$select pg_temp.use('s1', %L)$$, :'gcode'), 'no longer open');
select pg_temp.link('iv:s2', 's2');
select test.eq('a bigger slot takes what is left, and the next link asks for the rest', (select (x ->> 'used_cents') || ' ' || (x ->> 'card_left_cents') || ' ' || (x ->> 'amount_cents') from pg_temp.use('s2', :'gcode', 's2b') x), '4350 0 6950');
select test.eq('that slot is not booked yet', (select status from app.slot_booking where id = test.id('iv:s2')), 'quoted');
select test.throws('used up', format($$select pg_temp.use('s2b', %L, 's2c')$$, :'gcode'), 'used up');
select test.throws('never below zero', format($$update app.gift_card set balance_cents = -1 where id = %L$$, :'gid'), 'check constraint');
select test.throws('never above what was paid', format($$update app.gift_card set balance_cents = 20000, value_cents = 20000 where id = %L$$, :'gid'), 'check constraint');
select app.api_ledger_sweep('{}');
select test.eq('the books: the liability is gone, and income and HST are on the slots', (select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code = '2300') || ' ' || (pg_temp.acct('4000', 'AR-88001') + pg_temp.acct('4010', 'AR-88001')) || ' ' || pg_temp.acct('2100', 'AR-88001'), '0 5000 650');
select test.eq('no bank line is looked for', (select count(*) from jsonb_array_elements(app.recon_view() -> 'not_on_bank') x where x ->> 'label' like '%AR-8800%'), 0::bigint);
select test.eq('the holder hears of each use', pg_temp.mails('gift_used', 'rae@friends.example'), 2::bigint);

-- The money of a slot paid with a card goes back on the card
select test.throws('it is not moved or taken back by hand', format($$select pg_temp.fin('staff_do:payment_fix', '{"do":"take_back","reason":"wrong one","payment_id":"%s"}')$$, (select id from app.payment where reference = 'AR-88001')), 'goes back on the card');
select test.eq('a refund goes back on the card at once', pg_temp.fin('staff_do:refund_ask', jsonb_build_object('id', test.id('iv:s1'), 'amount', '20', 'reason', 'A kindness')) ->> 'to_card', 'true');
select test.eq('with its balance', (select balance_cents from app.gift_card where id = :'gid'), 2000::bigint);
select app.api_ledger_sweep('{}');
select test.eq('and its liability', (select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code = '2300'), 2000::numeric);

-- Refund of a card: unused only, whole, and an Admin decides
select test.throws('a used card is not refunded', format($$select pg_temp.fin('staff_do:side_refund_ask', '{"ref":"%s","amount":"20","reason":"changed mind"}')$$, :'gno'), 'was used');
select pg_temp.buy('g2', '{"to_email":"","to_name":""}') ->> 'reference' as rno \gset
select id as rid, code as rcode from app.gift_card where number = :'rno' \gset
select test.eq('by card', pg_temp.card_pays('g2', 'pi_g2') ->> 'ok', 'true');
select test.throws('not a part of it', format($$select pg_temp.fin('staff_do:side_refund_ask', '{"ref":"%s","amount":"20","reason":"changed mind"}')$$, :'rno'), 'refunded as a whole');
select test.eq('Finance asks: nothing is sent', pg_temp.fin('staff_do:side_refund_ask', jsonb_build_object('ref', :'rno', 'amount', '100', 'reason', 'Changed their mind')) ->> 'ready', 'false');
select pg_temp.link('iv:s3', 's3');
select test.throws('on hold meanwhile', format($$select pg_temp.use('s3', %L)$$, :'rcode'), 'on hold');
select test.eq('Approvals shows it with its page', (select (x ->> 'number') || ' ' || (x ->> 'url') from jsonb_array_elements(app.staff_approvals()) x where x ->> 'status' = 'waiting' and x ->> 'number' = :'rno'), :'rno' || ' /staff/gift-cards#' || :'rno');
select test.eq('a refund on a slot still opens the slot', (select string_agg(distinct x ->> 'url', ' ') from jsonb_array_elements(app.staff_approvals()) x where x ->> 'booking_id' = test.id('iv:s1')::text), '/staff/bookings/' || test.id('iv:s1'));
select test.ok('every row in Approvals opens a page', not exists (select 1 from jsonb_array_elements(app.staff_approvals()) x where x ->> 'url' is null));
select test.throws('Finance does not approve', format($$select pg_temp.fin('admin_do:refund_decide', '{"id":"%s","approve":true}')$$, (select a.id from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = :'rno')), 'administrators');
select pg_temp.fin('admin_do:refund_decide', jsonb_build_object('approve', false, 'id', (select a.id from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = :'rno')), 'iv:adm');
select test.ok('declined: it works again', not app.gift_hold(g)) from app.gift_card g where g.id = :'rid';
select pg_temp.fin('staff_do:side_refund_ask', jsonb_build_object('ref', :'rno', 'amount', '100', 'reason', 'They asked again'));
select test.eq('approved: the card processor may be asked', pg_temp.fin('admin_do:refund_decide', jsonb_build_object('approve', true, 'id', (select a.id from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = :'rno' and a.status = 'waiting')), 'iv:adm') ->> 'intent_id', 'pi_g2');
select app.refund_event(jsonb_build_object('refund_id', 're_g2', 'intent_id', 'pi_g2', 'amount', 10000, 'status', 'succeeded', 'ask_id', (select a.id from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = :'rno' and a.status = 'approved')));
select test.eq('refunded: closed and empty', (select status || ' ' || balance_cents from app.gift_card where id = :'rid'), 'closed 0');
select test.throws('and of no use', format($$select pg_temp.use('s3', %L)$$, :'rcode'), 'is closed');
select test.eq('the buyer is told', pg_temp.mails('payer_refund', 'gil@givers.example'), 1::bigint);

-- Paid twice: loaded once, and the second payment is shown to Finance
select pg_temp.buy('g3', '{"send_on":""}') ->> 'reference' as dno \gset
select id as did, code as dcode, public_token as dtok from app.gift_card where number = :'dno' \gset
select app.payreq_attach((select id from app.payment_request where token_sha256 = pg_temp.sha('g3')), 'pi_g3');
select pg_temp.fin('staff_do:side_payment', jsonb_build_object('ref', :'dno', 'amount', '100', 'method', 'cash'));
select pg_temp.card_pays('g3', 'pi_g3');
select test.eq('two payments, one card', (select g.balance_cents || ' ' || s.extra_cents from app.gift_card g, app.side_item(g.number) s where g.id = :'did'), '10000 10000');
select test.ok('and it is overpaid on Reconciliation', exists (select 1 from jsonb_array_elements(app.recon_view() -> 'overpaid') x where x ->> 'number' = :'dno' and x ->> 'extra_cents' = '10000'));

-- Two uses at the same moment
create extension if not exists dblink;
select pg_temp.slot('iv:r1', 'AR-88004', 8000, 1040), pg_temp.slot('iv:r2', 'AR-88005', 8000, 1040);
select pg_temp.link('iv:r1', 'r1'), pg_temp.link('iv:r2', 'r2');
do $$ declare n integer; v_dsn text := 'dbname=' || current_database() || ' host=127.0.0.1 port=' || inet_server_port() || ' user=' || current_user; v_code text := (select code from app.gift_card where status = 'active' order by created_at desc, balance_cents desc limit 1); x text; begin
  for n in 1..2 loop
    perform dblink_connect('race' || n, v_dsn);
    perform dblink_exec('race' || n, 'begin');
    perform dblink_send_query('race' || n, format($q$select (app.gift_use(jsonb_build_object('token_sha256', %L, 'code', %L, 'next_sha256', %L)) ->> 'used_cents')$q$, pg_temp.sha('r' || n), v_code, pg_temp.sha('rn' || n)));
    perform pg_sleep(0.4);
  end loop;
  perform test.eq('the second use waits for the first', dblink_is_busy('race1') || ' ' || dblink_is_busy('race2'), '0 1');
  select r into x from dblink_get_result('race1') t(r text); perform test.eq('the first takes what its slot needs', x, '9040'); perform r from dblink_get_result('race1') t(r text);
  perform dblink_exec('race1', 'commit');
  select r into x from dblink_get_result('race2') t(r text); perform test.eq('the second takes only what is left', x, '960'); perform r from dblink_get_result('race2') t(r text);
  perform dblink_exec('race2', 'commit');
  perform dblink_disconnect('race1'); perform dblink_disconnect('race2');
end $$;
select app.api_ledger_sweep('{}');
select test.eq('the liability is what the cards hold, and the payment that came twice', (select sum(credit_cents - debit_cents) from app.journal_line where account_code = '2300'), (select sum(balance_cents) + 10000 from app.gift_card));

-- A lost dispute empties the card
select pg_temp.buy('g4', '{"amount":"50"}') ->> 'reference' as lno \gset
select pg_temp.card_pays('g4', 'pi_g4');
select app.api_ledger_sweep('{}');
select app.dispute_event('{"dispute_id":"dp_g4","intent_id":"pi_g4","status":"needs_response","amount":5000}');
select pg_temp.link('iv:s3', 's3b') where not exists (select 1 from app.payment_request where token_sha256 = pg_temp.sha('s3') and status = 'open');
select test.throws('a disputed card waits', format($$select pg_temp.use('s3', %L)$$, (select code from app.gift_card where number = :'lno')), 'on hold');
select app.dispute_event('{"dispute_id":"dp_g4","intent_id":"pi_g4","status":"lost","amount":5000}');
select test.eq('lost: closed', (select status || ' ' || balance_cents from app.gift_card where number = :'lno'), 'closed 0');
select app.api_ledger_sweep('{}');
select test.eq('and its liability is gone', (select sum(credit_cents - debit_cents) from app.journal_line where account_code = '2300'), (select sum(balance_cents) + 10000 from app.gift_card));
-- a day to send it
select pg_temp.buy('g5', jsonb_build_object('send_on', (now() at time zone 'America/Toronto')::date + 5, 'to_email', 'later@friends.example')) ->> 'reference' as sno \gset
select pg_temp.fin('staff_do:side_payment', jsonb_build_object('ref', :'sno', 'amount', '100', 'method', 'cash'));
select test.ok('the email waits for its day', exists (select 1 from app.notice where code = 'gift_delivered' and vars #>> '{mail,to}' = 'later@friends.example' and created_at > now() + interval '4 days')
  and not exists (select 1 from jsonb_array_elements(app.notices_due(200)) x where x #>> '{vars,mail,to}' = 'later@friends.example'));
-- an order nobody paid
select pg_temp.buy('g6', '{"to_email":""}') ->> 'reference' as cno \gset
select test.throws('a paid card is not cancelled', format($$select pg_temp.fin('staff_do:gift_act', '{"id":"%s","what":"cancel","reason":"no money"}')$$, :'did'), 'not paid is closed here');
select pg_temp.fin('staff_do:gift_act', jsonb_build_object('id', (select id from app.gift_card where number = :'cno'), 'what', 'cancel', 'reason', 'The money never came'));
select test.throws('closed: no new payment page', format($$select app.gift_begin('{"token":"%s","token_sha256":"%s"}')$$, (select public_token from app.gift_card where number = :'cno'), pg_temp.sha('g7')), 'is closed');
select test.eq('staff see the last four of a code and no more', (select count(*) from jsonb_array_elements(app.gift_cards_view() -> 'rows') x where x ? 'code'), 0::bigint);

-- The account
select test.eq('the account lists the cards it was given by its proven address only', (select jsonb_array_length(app.account_data(test.id('iv:auth')) -> 'gift_cards')), 0);
insert into app.invoice (bill_to, email, due_on, tax_rate_bp, subtotal_cents, tax_cents, total_cents, status, sent_at) values ('North Cafe', 'iv-nora@people.example', now()::date + 3, 1300, 1000, 130, 1130, 'open', now());
select test.eq('and its invoices', (select jsonb_array_length(app.account_data(test.id('iv:auth')) -> 'invoices')), 1);
select test.eq('on sale', app.gift_cards_state(), 'on');
update app.setting set value = 'false' where key in ('gift_cards_on', 'ledger_on');
select test.eq('off sale, a card that was sold still pays for a slot', app.gift_cards_state(), 'use');
select test.ok('the invoice page prints the HST number, or none', app.invoice_public((select public_token from app.invoice where sent_at is not null limit 1)) ? 'hst_number');

-- Review: money given back, asked twice, part paid, and what is queued on a card that closes
update app.setting set value = 'true' where key in ('gift_cards_on', 'ledger_on');
create function pg_temp.pay(p_ref text, p_amount text) returns text language sql as $$ select pg_temp.fin('staff_do:side_payment', jsonb_build_object('ref', p_ref, 'amount', p_amount, 'method', 'cash', 'anyway', 'true')) ->> 'id' $$;
create function pg_temp.ask(p_ref text, p_amount text, p_pay text default null, p_who text default 'iv:fin') returns jsonb language sql as $$
  select pg_temp.fin('staff_do:side_refund_ask', jsonb_build_object('ref', p_ref, 'amount', p_amount, 'reason', 'Review case', 'payment_id', p_pay), p_who) $$;
create function pg_temp.hand_back(p_ask text) returns jsonb language sql as $$ select pg_temp.fin('admin_do:refund_sent', jsonb_build_object('method', 'etransfer', 'id', p_ask), 'iv:adm') $$;
create function pg_temp.queued(p_to text) returns bigint language sql as $$ select count(*) from app.notice where code = 'gift_delivered' and state = 'queued' and vars #>> '{mail,to}' = p_to $$;

-- money given back on an open invoice is still owed, and the books count it once
select pg_temp.inv('[{"label":"Review","quantity":"1","unit":"100"}]', '{"send":"true"}') ->> 'id' as rvi \gset
select number as rvn from app.invoice where id = :'rvi' \gset
select pg_temp.pay(:'rvn', '50') as rvp \gset
select pg_temp.ask(:'rvn', '50', :'rvp') ->> 'ask_id' as rva \gset
select pg_temp.hand_back(:'rva');
select pg_temp.pay(:'rvn', '63');
select test.eq('review: money given back is still owed', (select i.status || ' ' || s.owed_cents from app.invoice i, app.side_item(i.number) s where i.id = :'rvi'), 'open 5000');
select pg_temp.pay(:'rvn', '50') where (select status from app.invoice where id = :'rvi') = 'open';
select app.api_ledger_sweep('{}');
select test.eq('review: the income is the invoice, once', (pg_temp.acct('4030', :'rvn') + pg_temp.acct('4900', :'rvn')) || ' ' || pg_temp.acct('2100', :'rvn') || ' ' || pg_temp.acct('2400', :'rvn'), '10000 1300 0');

-- the same extra money is not asked for twice without an Admin
select pg_temp.buy('v1g', '{"to_email":""}') ->> 'reference' as dbl \gset
select app.payreq_attach((select id from app.payment_request where token_sha256 = pg_temp.sha('v1g')), 'pi_v1g');
select pg_temp.pay(:'dbl', '100') as dblcash \gset
select pg_temp.card_pays('v1g', 'pi_v1g');
select pg_temp.ask(:'dbl', '100', (select id::text from app.payment where reference = :'dbl' and kind = 'charge'));
select pg_temp.ask(:'dbl', '100', :'dblcash');
select test.eq('review: one goes at once, the second waits for an Admin', (select string_agg(a.status, ' ' order by a.status) from app.refund_ask a join app.payment y on y.id = a.payment_id where y.reference = :'dbl'), 'approved waiting');

-- a card that is only part paid can give its money back, by an Admin
select pg_temp.buy('v2g', '{"to_email":""}') ->> 'reference' as part \gset
select pg_temp.pay(:'part', '40') as partpay \gset
create function pg_temp.try_ask(p_ref text, p_amount text, p_pay text) returns text language plpgsql as $$ begin
  perform pg_temp.ask(p_ref, p_amount, p_pay); return (select a.status from app.refund_ask a where a.payment_id = p_pay::uuid order by a.created_at desc limit 1);
exception when others then return sqlerrm; end $$;
select test.eq('review: part paid, Finance asks and an Admin decides', pg_temp.try_ask(:'part', '40', :'partpay'), 'waiting');

-- a card that closes does not send its gift email later
select pg_temp.buy('v3g', jsonb_build_object('send_on', (now() at time zone 'America/Toronto')::date + 5, 'to_email', 'closed@friends.example')) ->> 'reference' as cls \gset
select pg_temp.pay(:'cls', '100') as clspay \gset
select pg_temp.ask(:'cls', '100', :'clspay', 'iv:adm') ->> 'ask_id' as clsask \gset
select pg_temp.hand_back(:'clsask');
select test.eq('review: refunded, its gift email does not go out', (select status from app.gift_card where number = :'cls') || ' ' || pg_temp.queued('closed@friends.example'), 'closed 0');

-- taking back the second payment keeps the gift email, and a card paid again after a take back gets one
select pg_temp.buy('v4g', jsonb_build_object('send_on', (now() at time zone 'America/Toronto')::date + 5, 'to_email', 'kept@friends.example')) ->> 'reference' as kp \gset
select app.payreq_attach((select id from app.payment_request where token_sha256 = pg_temp.sha('v4g')), 'pi_v4g');
select pg_temp.pay(:'kp', '100') as kp1 \gset
select pg_temp.card_pays('v4g', 'pi_v4g');
select pg_temp.fin('staff_do:side_take_back', jsonb_build_object('payment_id', :'kp1', 'reason', 'Written twice'));
select test.eq('review: the extra is taken back, the gift email stays', pg_temp.queued('kept@friends.example'), 1::bigint);
select pg_temp.buy('v5g', jsonb_build_object('send_on', (now() at time zone 'America/Toronto')::date + 5, 'to_email', 'again@friends.example')) ->> 'reference' as ag \gset
select pg_temp.pay(:'ag', '100') as ag1 \gset
select pg_temp.fin('staff_do:side_take_back', jsonb_build_object('payment_id', :'ag1', 'reason', 'Wrong card'));
select test.eq('review: taken back, no gift email waits', pg_temp.queued('again@friends.example'), 0::bigint);
select pg_temp.pay(:'ag', '100');
select test.eq('review: paid again, the gift email waits again', pg_temp.queued('again@friends.example'), 1::bigint);

-- a take back that would leave a used card without its money, while the extra is going back
select pg_temp.buy('v6g', '{"to_email":""}') ->> 'reference' as tk \gset
select app.payreq_attach((select id from app.payment_request where token_sha256 = pg_temp.sha('v6g')), 'pi_v6g');
select pg_temp.pay(:'tk', '100') as tk1 \gset
select pg_temp.card_pays('v6g', 'pi_v6g');
select pg_temp.slot('iv:v6', 'AR-88006', 2000, 260), pg_temp.link('iv:v6', 'v6s');
select app.gift_use(jsonb_build_object('token_sha256', pg_temp.sha('v6s'), 'code', (select code from app.gift_card where number = :'tk'), 'next_sha256', pg_temp.sha('v6n')));
select pg_temp.ask(:'tk', '100', (select id::text from app.payment where reference = :'tk' and kind = 'charge'));
select test.throws('review: the extra is spoken for, so the other payment stays', format($$select pg_temp.fin('staff_do:side_take_back', '{"payment_id":"%s","reason":"wrong one"}')$$, :'tk1'), 'used already');

-- anyone may order a card under any name, so only its number ties a bank email to it
select pg_temp.buy('v7g', '{"buyer_name":"Vera Vantongeren","amount":"77.77","to_email":""}') ->> 'reference' as bk \gset
create function pg_temp.mail(p_memo text) returns app.bank_receipt language sql as $$
  select jsonb_populate_record(null::app.bank_receipt, jsonb_build_object('id', gen_random_uuid(), 'sender_name', 'Vera Vantongeren', 'memo', p_memo, 'amount_cents', 7777, 'sent_at', now(), 'received_at', now(), 'verified', true, 'deposited', true, 'status', 'new')) $$;
select test.eq('review: a name and an amount are not enough for a gift card', app._bank_judge(pg_temp.mail('')) ->> 'do', 'ask');
select test.eq('review: its number is', app._bank_judge(pg_temp.mail(:'bk')) ->> 'do', 'record');
update app.setting set value = 'false' where key in ('gift_cards_on', 'ledger_on');
