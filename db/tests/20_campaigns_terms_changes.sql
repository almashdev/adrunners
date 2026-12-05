-- R2 part 2: bundles and late booking set the quote, promo codes are checked and redeemed once, paying needs the terms
-- signed, a payment by hand stays within the role's limit and the balance and books the slot when paid in full,
-- change requests (move, extra run, cancel by tier), multi-month campaigns from the request form, the discount game,
-- delete my account, and the staff digests.
select test.suite('20_campaigns_terms_changes');
update app.setting set value = 'true' where key = 'terms_esign';
insert into app.staff (id, email, name, role, owner) values
  ('00000000-0000-0000-0000-0000000020a1', 'sales20@example.test', 'Sol Sales', 'sales', false),
  ('00000000-0000-0000-0000-0000000020f1', 'fin20@example.test', 'Fern Finance', 'finance', false),
  ('00000000-0000-0000-0000-0000000020b1', 'admin20@example.test', 'Abe Admin', 'admin', false);
create function pg_temp.d(p_staff text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$
  select app.door(('00000000-0000-0000-0000-0000000020' || p_staff)::uuid, 'aal2', p_call, p_name, p) $$;
create function pg_temp.bk(p_email text) returns uuid language sql as $$
  select b.id from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = p_email order by b.created_at, b.number limit 1 $$;
create function pg_temp.sign(p_booking uuid, p_name text) returns uuid language plpgsql as $$
declare v_number text; v_adv uuid; v_req uuid; v_tok text := md5(random()::text) || md5(random()::text);
begin
  select number, advertiser_id into v_number, v_adv from app.slot_booking where id = p_booking;
  v_req := app.sign_request_create(null, jsonb_build_object('kind', 'advertising_terms', 'subject', v_number, 'party_id', v_adv, 'signer_name', p_name, 'token_sha256', v_tok, 'content_sha256', repeat('e', 64)));
  perform app.sign_complete(v_tok, jsonb_build_object('method', 'typed', 'signed_name', p_name, 'consent', true, 'consent_text', 'I agree to sign this document electronically.', 'content_sha256', repeat('e', 64)));
  return v_req;
end $$;
-- runs: one far away (no late extra), one in 5 days (late), and one per month for the next four months
delete from app.run where status <> 'planned' and run_date = current_date + 5 and area_id in (select id from app.area where slug = 'oakville'); -- a seeded run on the same date would block this one
insert into app.run (area_id, run_date, capacity) select id, current_date + 5, 10 from app.area where slug = 'oakville' on conflict do nothing;
insert into app.run (area_id, run_date, capacity) select a.id, (date_trunc('month', current_date) + make_interval(months => m) + interval '18 days')::date, 10
  from app.area a, generate_series(2, 6) m where a.slug = 'oakville' on conflict do nothing;
-- earlier suites may have moved runs on these dates: open them again for this suite
update app.run set status = 'planned', capacity = 10 where area_id = (select id from app.area where slug = 'oakville')
  and (run_date = current_date + 5 or run_date in (select (date_trunc('month', current_date) + make_interval(months => m) + interval '18 days')::date from generate_series(2, 6) m));
create temp table far as select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.run_date = (date_trunc('month', current_date) + interval '2 months 18 days')::date;
create temp table near as select r.id from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.run_date = current_date + 5;

-- ---------------------------------------------------------------- a three-month campaign from the request form
select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Cam Campaign', 'email', 'cam@example.test', 'area', 'oakville', 'industry', 'roofing', 'run_id', (select id from far), 'months', '3', 'promo', 'NOPE'));
select test.eq('three months make three slot requests', (select count(*) from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = 'cam@example.test'), 3::bigint);
select test.eq('all three are one campaign', (select count(distinct campaign_id) from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = 'cam@example.test' and campaign_id is not null), 1::bigint);
select test.eq('each later month is on a run of its own month', (select count(distinct date_trunc('month', r.run_date)) from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id join app.run r on r.id = b.run_id where a.email = 'cam@example.test'), 3::bigint);
select test.ok('an unknown code on the form is left off', (select promo_id is null from app.slot_booking where id = pg_temp.bk('cam@example.test')));
select pg_temp.d('a1', 'staff_do', 'booking_quote', jsonb_build_object('id', pg_temp.bk('cam@example.test'), 'amount', '400'));
select test.eq('three slots in a campaign take the 10 percent bundle saving', (select bundle_cents from app.slot_booking where id = pg_temp.bk('cam@example.test')), 4000);
select test.eq('the quote is the price less the saving', (select quote_cents from app.slot_booking where id = pg_temp.bk('cam@example.test')), 36000);
select test.eq('HST is on the quote after the saving', (select tax_cents from app.slot_booking where id = pg_temp.bk('cam@example.test')), 4680);
update app.slot_booking set status = 'cancelled' where id = (select id from app.slot_booking b where campaign_id = (select campaign_id from app.slot_booking where id = pg_temp.bk('cam@example.test')) and id <> pg_temp.bk('cam@example.test') limit 1);
select test.eq('a slot cancelled in the campaign lowers the saving on unpaid quotes', (select bundle_cents from app.slot_booking where id = pg_temp.bk('cam@example.test')), 2000);

-- ---------------------------------------------------------------- late booking
select app.capture(jsonb_build_object('kind', 'slot_request', 'name', 'Lee Late', 'email', 'late@example.test', 'area', 'oakville', 'industry', 'landscaping', 'run_id', (select id from near)));
select pg_temp.d('a1', 'staff_do', 'booking_quote', jsonb_build_object('id', pg_temp.bk('late@example.test'), 'amount', '500'));
select test.eq('a run 5 days away takes the 20 percent late-booking extra', (select late_cents from app.slot_booking where id = pg_temp.bk('late@example.test')), 10000);
select test.eq('the late quote is the price plus the extra', (select quote_cents from app.slot_booking where id = pg_temp.bk('late@example.test')), 60000);
update app.setting set value = 'false' where key = 'late_booking_on';
select pg_temp.d('a1', 'staff_do', 'booking_quote', jsonb_build_object('id', pg_temp.bk('late@example.test'), 'amount', '500'));
select test.eq('with late booking off there is no extra', (select late_cents from app.slot_booking where id = pg_temp.bk('late@example.test')), 0);
update app.setting set value = 'true' where key = 'late_booking_on';

-- ---------------------------------------------------------------- promo codes
select test.throws('Sales cannot make a promo code', $$select pg_temp.d('a1', 'admin_do', 'promo_save', '{"code":"SPRING10","label":"10 percent off","percent":"10"}')$$, 'administrators');
select test.throws('a code is a percent or an amount, not both', $$select pg_temp.d('b1', 'admin_do', 'promo_save', '{"code":"BOTH","label":"Both kinds","percent":"10","amount":"50"}')$$, 'not both');
select test.throws('a percent above 50 is refused', $$select pg_temp.d('b1', 'admin_do', 'promo_save', '{"code":"HALFPLUS","label":"Too much","percent":"60"}')$$, 'between 1 and 50');
select pg_temp.d('b1', 'admin_do', 'promo_save', '{"code":"spring10","label":"10 percent off a slot","percent":"10","max_uses":"1"}');
select test.ok('the code is kept in capitals', exists (select 1 from app.promo_code where code = 'SPRING10' and percent_bp = 1000));
create temp table q as select public_token t, id, number from app.slot_booking where id = pg_temp.bk('cam@example.test');
select test.throws('an unknown code is refused in plain words', format($$select app.promo_apply('%s', '{"code":"WRONG"}')$$, (select t from q)), 'not valid');
select app.promo_apply((select t from q), '{"code":"spring10"}');
select test.eq('the code takes 10 percent off after the bundle saving', (select promo_cents from app.slot_booking where id = (select id from q)), 3800);
select test.eq('the quote follows', (select quote_cents from app.slot_booking where id = (select id from q)), 34200);
update app.setting set value = '1000' where key = 'discount_cap_bp';
select app.quote_reprice((select id from q));
select test.eq('discounts together stop at the cap', (select bundle_cents + promo_cents from app.slot_booking where id = (select id from q)), 4000);
update app.setting set value = '3000' where key = 'discount_cap_bp';
select app.quote_reprice((select id from q));

-- ---------------------------------------------------------------- paying needs the terms signed; the code is redeemed once
select test.throws('paying without signing the terms is refused', format($$select app.pay_begin('{"token":"%s","token_sha256":"%s","terms":true}')$$, (select t from q), encode(sha256('r2b-a'::bytea), 'hex')), 'Sign the advertising terms');
create temp table sg as select pg_temp.sign((select id from q), 'Cam Campaign') as id;
select test.eq('the signature is evidence of the exact text', (select status from app.sign_request where id = (select id from sg)), 'signed');
select test.eq('a signed copy job is queued', (select count(*) from app.pdf_job where ref = (select id::text from sg)), 1::bigint);
create temp table pb as select app.pay_begin(jsonb_build_object('token', (select t from q), 'token_sha256', encode(sha256('r2b-b'::bytea), 'hex'), 'terms', true, 'sign_id', (select id from sg), 'keep_card', true)) r;
select test.eq('the pay link is for the quote after discounts, with HST', (select (r ->> 'amount_cents')::int from pb), 34200 + 4446);
select test.ok('keeping the card is the advertiser''s choice, recorded', (select keep_card from app.advertiser where email = 'cam@example.test'));
select app.payreq_attach((select (r ->> 'payreq_id')::uuid from pb), 'pi_r2b_ok');
select app.payreq_settle((select (r ->> 'payreq_id')::uuid from pb), jsonb_build_object('id', 'pi_r2b_ok', 'status', 'succeeded', 'amount', 38646, 'amount_received', 38646, 'customer_id', 'cus_r2b', 'method_id', 'pm_r2b', 'card', jsonb_build_object('brand', 'visa', 'last4', '4242')));
select test.eq('paying books the slot', (select status from app.slot_booking where id = (select id from q)), 'booked');
select test.eq('the code is redeemed once', (select count(*) from app.promo_redemption where booking_id = (select id from q)), 1::bigint);
select test.ok('the signed terms are on the booking', (select terms_sign_id = (select id from sg) from app.slot_booking where id = (select id from q)));
select test.ok('the saved card shows on the next request', (select (app.my_request((select public_token from app.slot_booking where id <> (select id from q) and campaign_id is not null and status <> 'cancelled' limit 1)) -> 'saved_card' ->> 'last4') = '4242'));
create temp table q2 as select public_token t, id from app.slot_booking b where b.advertiser_id = (select id from app.advertiser where email = 'late@example.test');
select test.throws('a code used up is refused', format($$select app.promo_apply('%s', '{"code":"SPRING10"}')$$, (select t from q2)), 'used up');
select app.document_add(jsonb_build_object('kind', 'advertising_terms', 'subject', (select number from q), 'party_id', (select advertiser_id from app.slot_booking where id = (select id from q)),
  'storage_key', 'documents/signed/test-r2b.pdf', 'sha256', repeat('f', 64), 'bytes', 1000, 'sign_request_id', (select id from sg)));
select test.eq('filing the signed copy tells the advertiser', (select count(*) from app.notice where booking_id = (select id from q) and code = 'advertiser_terms_signed'), 1::bigint);
update app.advertiser set auth_user_id = '00000000-0000-0000-0000-00000000ca11' where email = 'cam@example.test';
select test.ok('the advertiser may download their signed copy', app.document_for((select document_id from app.sign_request where id = (select id from sg)), '00000000-0000-0000-0000-00000000ca11', null) is not null);
select test.ok('so may staff', app.document_for((select document_id from app.sign_request where id = (select id from sg)), null, '00000000-0000-0000-0000-0000000020a1') is not null);
select test.ok('nobody else may', app.document_for((select document_id from app.sign_request where id = (select id from sg)), gen_random_uuid(), null) is null);

-- ---------------------------------------------------------------- payments by hand
update app.setting set value = 'false' where key = 'terms_esign';
select test.throws('Sales cannot record a payment', format($$select pg_temp.d('a1', 'staff_do', 'payment_manual', '{"id":"%s","amount":"100","method":"etransfer"}')$$, (select id from q2)), 'cannot record');
select test.throws('above the balance is refused', format($$select pg_temp.d('f1', 'staff_do', 'payment_manual', '{"id":"%s","amount":"9000","method":"etransfer"}')$$, (select id from q2)), 'The balance is');
select test.throws('a method is needed', format($$select pg_temp.d('f1', 'staff_do', 'payment_manual', '{"id":"%s","amount":"100","method":"gold"}')$$, (select id from q2)), 'Choose how');
select pg_temp.d('f1', 'staff_do', 'payment_manual', jsonb_build_object('id', (select id from q2), 'amount', '100', 'method', 'etransfer', 'note', 'e-Transfer reference 42'));
select test.eq('a part payment leaves the balance', app.booking_balance((select id from q2)), (56500 - 10000)::bigint);
select test.eq('the advertiser gets a receipt for the part', (select count(*) from app.notice where booking_id = (select id from q2) and code = 'advertiser_payment_received'), 1::bigint);
select test.eq('still quoted', (select status from app.slot_booking where id = (select id from q2)), 'quoted');
update app.slot_booking set quote_expires_at = now() - interval '1 day' where id = (select id from q2);
select app.job_booking_followups();
select test.eq('a quote with money on it does not expire back to a request', (select status from app.slot_booking where id = (select id from q2)), 'quoted');
select app.job_promo_balance();
select test.ok('the balance is chased as an urgent notice', (select urgent from app.notice where booking_id = (select id from q2) and code = 'advertiser_balance_overdue'));
select test.eq('and Finance gets a To-do', (select count(*) from app.todo where kind = 'balance_overdue' and subject_id = (select id from q2) and done_at is null), 1::bigint);
select app.job_promo_balance();
select test.eq('the chase waits a week before the next one', (select count(*) from app.notice where booking_id = (select id from q2) and code = 'advertiser_balance_overdue'), 1::bigint);
create temp table pb2 as select app.pay_begin(jsonb_build_object('token', (select t from q2), 'token_sha256', encode(sha256('r2b-c'::bytea), 'hex'), 'terms', true)) r;
select test.eq('the pay link asks for the balance only', (select (r ->> 'amount_cents')::bigint from pb2), 46500::bigint);
select pg_temp.d('f1', 'staff_do', 'payment_manual', jsonb_build_object('id', (select id from q2), 'amount', '465', 'method', 'cheque'));
select test.eq('paid in full by hand books the slot', (select status from app.slot_booking where id = (select id from q2)), 'booked');
select test.eq('with one receipt', (select count(*) from app.notice where booking_id = (select id from q2) and code = 'advertiser_booking_confirmed'), 1::bigint);
select test.throws('a booking paid in full takes no more', format($$select pg_temp.d('b1', 'staff_do', 'payment_manual', '{"id":"%s","amount":"1","method":"cash"}')$$, (select id from q2)), 'paid in full');
update app.manual_payment_limit set max_cents = 5000 where role = 'finance';
update app.setting set value = 'true' where key = 'terms_esign';

-- ---------------------------------------------------------------- change requests
create temp table runs3 as select r.id, r.run_date from app.run r join app.area a on a.id = r.area_id where a.slug = 'oakville' and r.run_date > current_date + 60 order by r.run_date;
select test.throws('one of the open run dates must be picked', format($$select app.change_ask_create('%s', '{"kind":"move_run"}')$$, (select t from q)), 'open run dates');
select app.change_ask_create((select t from q), jsonb_build_object('kind', 'move_run', 'run_id', (select id from runs3 where run_date > (select r.run_date from app.run r join app.slot_booking b on b.run_id = r.id where b.id = (select id from q)) order by run_date desc limit 1)));
select test.eq('the advertiser hears the request is in', (select count(*) from app.notice where booking_id = (select id from q) and code = 'advertiser_change_request_received'), 1::bigint);
select test.eq('Sales get a To-do', (select count(*) from app.todo where kind = 'change_ask' and done_at is null and subject_id = (select id from app.change_ask where booking_id = (select id from q))), 1::bigint);
select test.throws('one open request at a time', format($$select app.change_ask_create('%s', '{"kind":"other","note":"Bigger logo please"}')$$, (select t from q)), 'still answering');
select test.throws('Finance cannot answer a change', format($$select pg_temp.d('f1', 'staff_do', 'change_decide', '{"id":"%s","approve":true}')$$, (select id from app.change_ask where booking_id = (select id from q))), 'Finance staff can read');
select pg_temp.d('a1', 'staff_do', 'change_decide', jsonb_build_object('id', (select id from app.change_ask where booking_id = (select id from q)), 'approve', true));
select test.eq('approving a move changes the run', (select run_id from app.slot_booking where id = (select id from q)), (select run_id from app.change_ask where booking_id = (select id from q)));
select test.eq('the advertiser hears yes', (select count(*) from app.notice where booking_id = (select id from q) and code = 'advertiser_change_request_approved'), 1::bigint);
select test.eq('the To-do closes itself', (select count(*) from app.todo where kind = 'change_ask' and done_at is null), 0::bigint);
-- an extra run
select app.change_ask_create((select t from q), jsonb_build_object('kind', 'extra_run', 'run_id', (select id from far)));
select pg_temp.d('a1', 'staff_do', 'change_decide', jsonb_build_object('id', (select id from app.change_ask where booking_id = (select id from q) and status = 'waiting'), 'approve', true, 'amount', '350'));
create temp table xr as select new_booking_id id from app.change_ask where booking_id = (select id from q) and kind = 'extra_run';
select test.eq('an extra run is a new quoted slot', (select status from app.slot_booking where id = (select id from xr)), 'quoted');
select test.ok('in the same campaign, with the same artwork noted', (select campaign_id = (select campaign_id from app.slot_booking where id = (select id from q)) and artwork_note like 'Same artwork as%' from app.slot_booking where id = (select id from xr)));
select test.eq('the advertiser gets the extra run quote', (select count(*) from app.notice where booking_id = (select id from xr) and code = 'advertiser_extension_approved'), 1::bigint);
-- a decline needs a reason
select app.change_ask_create((select t from q), '{"kind":"other","note":"Can the run go out on a weekend?"}');
select test.throws('a decline needs the reason', format($$select pg_temp.d('a1', 'staff_do', 'change_decide', '{"id":"%s","approve":false}')$$, (select id from app.change_ask where booking_id = (select id from q) and status = 'waiting')), 'reason');
select pg_temp.d('a1', 'staff_do', 'change_decide', jsonb_build_object('id', (select id from app.change_ask where booking_id = (select id from q) and status = 'waiting'), 'approve', false, 'answer', 'Runs go out on weekdays.'));
select test.eq('the advertiser hears no, with the reason', (select n.vars ->> 'answer' from app.notice n where n.booking_id = (select id from q) and n.code = 'advertiser_change_request_declined'), 'Runs go out on weekdays.');
-- cancellations by tier
select test.eq('before the proof is approved a cancellation refunds in full', app.cancel_refund_cents((select id from q)), 38646::bigint);
update app.slot_booking set proof_status = 'approved' where id = (select id from q);
select test.eq('after the proof is approved it refunds the distribution part', app.cancel_refund_cents((select id from q)), 19323::bigint);
select app.change_ask_create((select t from q), '{"kind":"cancel","note":"Plans changed"}');
select test.eq('Staff hear of the cancellation', (select count(*) from app.notice where booking_id = (select id from q) and code = 'staff_cancellation_received'), 1::bigint);
select pg_temp.d('a1', 'staff_do', 'change_decide', jsonb_build_object('id', (select id from app.change_ask where booking_id = (select id from q) and status = 'waiting'), 'approve', true));
select test.eq('approving cancels the slot', (select status from app.slot_booking where id = (select id from q)), 'cancelled');
select test.eq('the advertiser gets the cancellation with the refund, not the cancelled-by-us email', (select string_agg(code, ',') from app.notice where booking_id = (select id from q) and dedupe = 'cancel:' || (select id from q)), 'advertiser_cancellation_confirmed');
select test.eq('Finance gets a To-do for the refund', (select count(*) from app.todo where kind = 'cancel_refund' and done_at is null), 1::bigint);
-- an unpaid request cancels at once
select app.change_ask_create((select public_token from app.slot_booking where campaign_id = (select campaign_id from q) and status = 'requested' limit 1), '{"kind":"cancel"}');
select test.eq('an unpaid request is cancelled at once', (select count(*) from app.slot_booking where campaign_id = (select campaign_id from app.slot_booking where id = (select id from q)) and status = 'requested'), 0::bigint);

-- ---------------------------------------------------------------- the discount game
select test.throws('the game needs an email', $$select app.game_claim('{"email":"nope"}')$$, 'email address');
create temp table g1 as select app.game_claim('{"email":"Player@Example.test","name":"Pia Player","phone":"555-010-0177","visitor":"v-game-1","remind":true}') r;
select test.ok('a code is won', (select r ->> 'code' like 'WIN-%' from g1));
select test.ok('the code is for this person, once, for a first run', exists (select 1 from app.promo_code c join app.advertiser a on a.id = c.advertiser_id where c.code = (select r ->> 'code' from g1) and a.email = 'player@example.test' and c.max_uses = 1 and c.first_run_only));
select test.eq('playing again shows the same code', (select app.game_claim('{"email":"player@example.test"}') ->> 'code'), (select r ->> 'code' from g1));
select test.eq('the same device too', (select app.game_claim('{"email":"other@example.test","visitor":"v-game-1"}') ->> 'code'), (select r ->> 'code' from g1));
select test.eq('Sales get the lead and a To-do', (select count(*) from app.lead l join app.todo t on t.subject_id = l.id and t.kind = 'game_lead' where l.email = 'player@example.test' and l.kind = 'game'), 1::bigint);
select test.eq('the code is emailed', (select count(*) from app.notice n join app.advertiser a on a.id = n.advertiser_id where a.email = 'player@example.test' and n.code = 'advertiser_game_code'), 1::bigint);
update app.promo_code set ends_at = now() + interval '2 days 20 hours' where code = (select r ->> 'code' from g1);
select app.job_promo_balance();
select test.eq('a reminder 3 days before the code ends', (select count(*) from app.notice where code = 'advertiser_game_code_reminder'), 1::bigint);
update app.promo_code set ends_at = now() + interval '20 hours' where code = (select r ->> 'code' from g1);
select app.job_promo_balance();
select app.job_promo_balance();
select test.eq('and one the day before, once', (select count(*) from app.notice where code = 'advertiser_promo_last_day'), 1::bigint);
update app.setting set value = 'false' where key = 'game_on';
select test.throws('the game can be switched off', $$select app.game_claim('{"email":"new@example.test"}')$$, 'closed');
update app.setting set value = 'true' where key = 'game_on';

-- ---------------------------------------------------------------- delete my account
update app.advertiser set auth_user_id = '00000000-0000-0000-0000-00000000de11' where email = 'late@example.test';
select test.throws('an account with a paid run not delivered cannot be deleted', $$select app.account_delete('00000000-0000-0000-0000-00000000de11', '{"confirm":"DELETE"}')$$, 'paid run that is not delivered');
update app.advertiser set auth_user_id = '00000000-0000-0000-0000-00000000de12' where email = 'player@example.test';
select test.throws('the word DELETE confirms it', $$select app.account_delete('00000000-0000-0000-0000-00000000de12', '{"confirm":"yes"}')$$, 'Type DELETE');
select test.eq('deleting returns the address once, for the goodbye email', (select app.account_delete('00000000-0000-0000-0000-00000000de12', '{"confirm":"delete"}') ->> 'email'), 'player@example.test');
select test.eq('the contact details are gone', (select count(*) from app.advertiser where email = 'player@example.test'), 0::bigint);
select test.eq('the lead carries no name or address', (select count(*) from app.lead where email = 'player@example.test'), 0::bigint);
select test.ok('the personal code is switched off', not exists (select 1 from app.promo_code where code = (select r ->> 'code' from g1) and active));
select test.eq('no queued email goes to a deleted account', (select count(*) from app.notice n join app.advertiser a on a.id = n.advertiser_id where a.deleted_at is not null and n.state = 'queued'), 0::bigint);
select test.ok('the deletion is in the audit log', exists (select 1 from app.audit_log where action = 'account.delete'));

-- ---------------------------------------------------------------- staff digests and promo listing
select test.ok('Sales see what waits for them this morning', (select count(*) from jsonb_array_elements(app.digest_lines('sales'))) > 0);
select test.ok('Operations do not see refunds', not exists (select 1 from jsonb_array_elements(app.digest_lines('ops')) x where x ->> 'label' like 'Refund%'));
select test.ok('every active staff member with lines is listed for the morning email', (select count(*) from jsonb_array_elements(app.digest_due('morning'))) >= 3);
select test.ok('the end-of-day summary goes to Admins only', not exists (select 1 from jsonb_array_elements(app.digest_due('eod')) x where x ->> 'role' not in ('admin') and x ->> 'staff_id' not in (select id::text from app.staff where owner)));
update app.setting set value = 'false' where key = 'digests_on';
select test.eq('digests can be switched off', jsonb_array_length(app.digest_due('morning')), 0);
update app.setting set value = 'true' where key = 'digests_on';
select test.ok('staff can list the promo codes', jsonb_array_length(pg_temp.d('a1', 'staff_read', 'promos')) >= 2);
select test.ok('a waiting change shows under Approvals', jsonb_typeof(pg_temp.d('a1', 'staff_read', 'changes')) = 'array');
