-- Holiday greetings (REQ-132): nothing without our addresses, half of the day's email limit, who is greeted, and the code: capped, once a
-- person, never added to another saving, not used up by a slot that did not need it. The kit tests its own part.
select test.suite('99_zz_greetings');
select test.ok('greetings are on (0171)', (select enabled from app.greeting_settings));
update app.greeting_settings set enabled = false where id;
select test.eq('and off means nothing opens', app.greeting_open('2027-10-11 15:00+00'), 'off');
update app.greeting_settings set enabled = true where id;
-- greetings wait for the STOP list of the shared line (0143)
select app.text_stops_set('[]');
update app.setting set value = '"https://ads.example.test"' where key = 'site_origin';
update app.setting set value = '""' where key = 'mail_address';
delete from app.notification_outbox;
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-0000000099e1', 'greet-admin@example.test', 'Ada Admin', 'admin', false), ('00000000-0000-0000-0000-0000000099e2', 'greet-sales@example.test', 'Sol Sales', 'sales', false),
  ('00000000-0000-0000-0000-0000000099e3', 'team@greet.example.ca', 'Tia Team', 'ops', false);
create temp table g (key text primary key, id uuid);
with i as (insert into app.advertiser (email, contact_name, blocked) values ('good@greet.example.ca', 'Gia Good', false), ('team@greet.example.ca', 'Tia Team', false), ('probe@example.test', 'Test Person', false), ('blocked@greet.example.ca', 'Bo Blocked', true),
  ('quiet@greet.example.ca', 'Quin Quiet', false), ('angry@greet.example.ca', 'Abe Angry', false), ('owes@greet.example.ca', 'Oz Owes', false), ('noask@greet.example.ca', 'Nia Noask', false) returning id, email)
insert into g select split_part(email, '@', 1), id from i;
insert into app.contact_consent (email, brand_id, channel, status, basis) select email, 'adrunners', 'email', 'granted', 'express' from app.advertiser where email like '%@greet.example.ca' and email not like 'noask%';
insert into app.notify_pref (who, topic, channel, enabled) values (app.nwho('advertiser', 'quiet@greet.example.ca'), 'rewards', 'email', false);
insert into app.run (area_id, run_date, capacity, status) select id, current_date + 83, 20, 'planned' from app.area where slug = 'oakville' on conflict do nothing;
create function pg_temp.slot(p_who text, p_base integer) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into app.slot_booking (advertiser_id, area_id, run_id, slot_type_id, status) select (select id from g where key = p_who), a.id, r.id, (select id from app.slot_type order by id limit 1), 'requested'
    from app.area a join app.run r on r.area_id = a.id and r.run_date = current_date + 83 where a.slug = 'oakville' returning id into v;
  update app.slot_booking set base_cents = p_base, quote_cents = p_base, quote_expires_at = now() + interval '7 days', status = 'quoted' where id = v;
  perform app.quote_reprice(v);
  return v;
end $$;
create function pg_temp.apply(p uuid, p_code text) returns jsonb language sql as $$ select app.promo_apply((select public_token from app.slot_booking where id = p), jsonb_build_object('code', p_code)) $$;
create function pg_temp.money(p uuid) returns text language sql as $$ select promo_cents || ' ' || bundle_cents || ' ' || reward_cents || ' ' || quote_cents from app.slot_booking where id = p $$;
insert into app.incident (kind, body, booking_id) values ('complaint', 'The hangers were wet.', pg_temp.slot('angry', 40000));
insert into g values ('owed', pg_temp.slot('owes', 40000));
update app.slot_booking set status = 'booked' where id = (select id from g where key = 'owed');

-- ---- on hold: no mailing address, or no web address of our own
insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url) values ('good@greet.example.ca', 's', 'h', 't', 'marketing', 'holiday_greeting', 'https://ads.example.test/u');
select test.ok('without a mailing address nothing may be written', app.greeting_room() is null);
select test.eq('and a greeting that waits does not leave', (select status from app.notification_outbox where template = 'holiday_greeting'), 'suppressed');
update app.setting set value = '"1 Sample Street, Toronto, ON"' where key = 'mail_address';
update app.setting set value = '"https://adrunners.ca"' where key = 'site_origin';
select test.ok('nor without a web address of our own', app.greeting_room() is null);
update app.setting set value = '"https://ads.example.test"' where key = 'site_origin';
-- ---- half of the day's limit
update app.setting set value = '10' where key = 'email_daily_cap';
select test.eq('greetings may use half of the limit', app.greeting_room(), 5);
insert into app.notification_outbox (to_address, subject, html, body_text, category, status, sent_at) select 'x@example.test', 's', 'h', 't', 'transactional', 'sent', now() from generate_series(1, 6);
select test.eq('and none once half is used', app.greeting_room(), 0);
update app.setting set value = '200' where key = 'email_daily_cap';

-- ---- who
select test.eq('not the team, a test address, a blocked account, a person who turned offers off, complains or owes us',
  (select string_agg(split_part(email, '@', 1), ' ' order by email) from app.greeting_people() where email like '%greet.example.ca' or email = 'probe@example.test'), 'good noask');
-- 0227: who works with us is greeted too, in words only
insert into app.distributor (name, email, phone, status, rate_per_1000_cents) values ('Dee Dropper', 'Dee@greet.example.ca', '+14165550141', 'active', 7000), ('Good Both', 'good@greet.example.ca', null, 'active', 7000), ('Gone Dropper', 'gone@greet.example.ca', null, 'ended', 7000),
  ('Stop Dropper', 'stop@greet.example.ca', '+14165550142', 'active', 7000), ('No News', 'nonews@greet.example.ca', null, 'paused', 7000), ('Quin Quiet', 'quiet@greet.example.ca', null, 'active', 7000), ('Tia Team', 'team@greet.example.ca', null, 'active', 7000);
insert into app.supplier (name, contact_name, email, status) values ('Sample Print', 'Pia Printer', 'pia@greet.example.ca', 'active');
insert into app.email_suppression (address, reason) values ('nonews@greet.example.ca', 'unsubscribe');
select app.text_stops_set('["+14165550142"]');
create temp table opened as select app.greeting_open('2027-10-11 15:00+00') as r;
begin;
insert into app.notification_outbox (to_address, subject, html, body_text, category, code, status, sent_at, unsubscribe_url, created_at) values ('good@greet.example.ca', 's', 'h', 't', 'marketing', 'advertiser_promo_event', 'sent', '2027-10-10 15:00+00', 'https://ads.example.test/u', '2027-10-10 15:00+00');
select count(*) as gap_greet from jsonb_array_elements(app.greeting_next(25, '2027-10-11 15:00+00')) x where x ->> 'email' = 'good@greet.example.ca' \gset
select reason as gap_why from app.greeting_send where email = 'good@greet.example.ca' \gset
rollback;
select test.eq('a sale email the day before: no greeting on top of it (0226)', :'gap_greet' || ' ' || :'gap_why', '0 another offer email went out within two days');
create temp table pnxt as select x from jsonb_array_elements(app.greeting_next(25, '2027-10-11 15:00+00')) x where x ->> 'email' like '%greet.example.ca';
select test.eq('a distributor and a printer get the words only; not one who left, unsubscribed, texted STOP, turned offers off or is on the team', (select string_agg(x ->> 'email' || ' ' || (x ->> 'points') || ' ' || (x ->> 'offer'), ', ' order by x ->> 'email') from pnxt where (x ->> 'partner')::boolean), 'dee@greet.example.ca 0 {}, pia@greet.example.ca 0 {}');
select app.greeting_queue((x ->> 'run_id')::uuid, x ->> 'email', 'Happy Thanksgiving', 'h', 't', 'https://ads.example.test/u', '2027-10-11 15:00+00') from pnxt where x ->> 'email' = 'dee@greet.example.ca';
select test.ok('it is queued under its own name, once', (select count(*) = 1 and bool_and(code = 'partner_holiday_greeting' and category = 'marketing' and status = 'queued') from app.notification_outbox where to_address = 'dee@greet.example.ca'));
select app.text_stops_set('[]');
create temp table nxt as select x from pnxt where not (x ->> 'partner')::boolean;
select test.eq('only a person who agreed to marketing email is greeted, without points', (select string_agg(x ->> 'email' || ' ' || (x ->> 'points'), ' ') from nxt), 'good@greet.example.ca 0');
select test.eq('the holiday made one capped code with an end', (select percent_bp || ' ' || max_off_cents || ' ' || source || ' ' || (ends_at - starts_at > interval '14 days' and ends_at - starts_at < interval '15 days') from app.promo_code where code = 'THANKSGIVINGGIFT27'), '500 5000 greeting true');
select test.ok('the email and the mark go in one step, once', (select app.greeting_queue((x ->> 'run_id')::uuid, x ->> 'email', 'Happy Thanksgiving', 'h', 't', 'https://ads.example.test/u', '2027-10-11 15:00+00')
  and not app.greeting_queue((x ->> 'run_id')::uuid, x ->> 'email', 'Happy Thanksgiving', 'h', 't', 'https://ads.example.test/u', '2027-10-11 15:00+00') from nxt));

-- ---- the code
select app.greeting_code('GREET99', 'Test greeting', 500, 5000, now() - interval '1 minute', now() + interval '14 days');
select test.ok('a code that exists is not made again', not app.greeting_code('GREET99', 'Test greeting', 2000, 50000, now(), now() + interval '14 days'));
insert into g values ('a', pg_temp.slot('good', 40000)), ('b', pg_temp.slot('good', 200000));
select pg_temp.apply((select id from g where key = 'b'), 'GREET99');
select test.eq('5 percent of $2,000 stops at $50', pg_temp.money((select id from g where key = 'b')), '5000 0 0 195000');
select test.throws('while an open quote has it, another request is refused', format($$select pg_temp.apply('%s', 'GREET99')$$, (select id from g where key = 'a')), 'works once');
-- typed on both requests before either had a quote: the second quote has no discount, and the first can still be paid
update app.slot_booking set promo_id = (select id from app.promo_code where code = 'GREET99') where id = (select id from g where key = 'a');
select app.quote_reprice((select id from g where key = 'a'));
select test.eq('the second quote takes nothing off', pg_temp.money((select id from g where key = 'a')), '0 0 0 40000');
select test.ok('and says why', app.booking_money_public((select id from g where key = 'a')) ->> 'promo_problem' like '%works once%');
select test.ok('the first is not stopped by it', app.booking_money_public((select id from g where key = 'b')) ->> 'promo_problem' is null);
update app.slot_booking set promo_id = null where id = (select id from g where key = 'a');
-- "Book the slot" before the money came in keeps the code
select app.greeting_code('GREET98', 'Test greeting', 500, 5000, now() - interval '1 minute', now() + interval '14 days');
insert into g values ('d', pg_temp.slot('good', 40000));
select pg_temp.apply((select id from g where key = 'd'), 'GREET98');
select app.booking_move(jsonb_build_object('id', (select id from g where key = 'd'), 'to', 'booked'));
select test.eq('booked by the desk, not paid, with the discount', (select status || ' ' || promo_cents || ' ' || (paid_at is null) from app.slot_booking where id = (select id from g where key = 'd')), 'booked 2000 true');
select test.throws('a slot booked and not paid yet still holds the code', format($$select pg_temp.apply('%s', 'GREET98')$$, (select id from g where key = 'a')), 'works once');
-- a quote that ran out lets the code go; when it comes back, the code is not on two slots
update app.slot_booking set quote_expires_at = now() - interval '1 minute' where id = (select id from g where key = 'b');
select app.job_booking_followups();
select test.eq('the quote ran out', (select status || ' ' || promo_cents from app.slot_booking where id = (select id from g where key = 'b')), 'requested 5000');
select pg_temp.apply((select id from g where key = 'a'), 'GREET99');
select test.eq('then the code works on another request', pg_temp.money((select id from g where key = 'a')), '2000 0 0 38000');
select app.booking_move(jsonb_build_object('id', (select id from g where key = 'b'), 'to', 'quoted'));
select test.eq('and the old quote comes back at its full price', pg_temp.money((select id from g where key = 'b')), '0 0 0 200000');
update app.slot_booking set paid_at = now() where id = (select id from g where key = 'b');
select test.eq('a slot paid without the discount does not use the code up', (select count(*)::integer from app.promo_redemption r join app.promo_code c on c.id = r.promo_id where c.code = 'GREET99'), 0);
update app.slot_booking set paid_at = null, status = 'requested' where id = (select id from g where key = 'b');
-- the same for money recorded by hand on a request whose quote ran out
update app.slot_booking set promo_cents = 5000, quote_cents = 195000 where id = (select id from g where key = 'b');
select test.throws('money recorded by hand is held to the full price', format($$select app.slot_manual_payment('{"id": "%s", "amount": "9999999", "method": "cash"}')$$, (select id from g where key = 'b')), '2,260.00');
update app.slot_booking set status = 'cancelled' where id = (select id from g where key = 'a');
update app.slot_booking set status = 'quoted', quote_expires_at = now() + interval '7 days' where id = (select id from g where key = 'b');
select app.quote_reprice((select id from g where key = 'b'));
select test.eq('a cancelled slot lets the code go', pg_temp.money((select id from g where key = 'b')), '5000 0 0 195000');
-- against the repeat saving and the bundle saving: the larger one alone
update app.slot_booking set reward_bp = 200 where id = (select id from g where key = 'b');
select app.quote_reprice((select id from g where key = 'b'));
select test.eq('more than the repeat saving: only the code', pg_temp.money((select id from g where key = 'b')), '5000 0 0 195000');
update app.slot_booking set reward_bp = 800 where id = (select id from g where key = 'b');
select app.quote_reprice((select id from g where key = 'b'));
select test.eq('less than the repeat saving: only the saving', pg_temp.money((select id from g where key = 'b')), '0 0 16000 184000');
select test.ok('a code that is not needed does not stop paying', app.booking_money_public((select id from g where key = 'b')) ->> 'promo_problem' is null);
update app.slot_booking set reward_bp = 0 where id = (select id from g where key = 'b');
create temp table was as select value from app.setting where key = 'bundle_tiers';
update app.setting set value = '[[1, 200]]' where key = 'bundle_tiers';
select app.quote_reprice((select id from g where key = 'b'));
select test.eq('more than the bundle saving: never both', pg_temp.money((select id from g where key = 'b')), '5000 0 0 195000');
update app.setting set value = '[[1, 1000]]' where key = 'bundle_tiers';
select app.quote_reprice((select id from g where key = 'b'));
select test.eq('less than the bundle saving: never both', pg_temp.money((select id from g where key = 'b')), '0 20000 0 180000');
select test.throws('typed on such a quote it is refused in words', format($$select pg_temp.apply('%s', 'GREET99')$$, (select id from g where key = 'b')), 'bundle saving');
update app.setting set value = (select value from was) where key = 'bundle_tiers';
select app.quote_reprice((select id from g where key = 'b'));
update app.slot_booking set paid_at = now() where id = (select id from g where key = 'b');
insert into g values ('c', pg_temp.slot('good', 40000));
select test.throws('once a person: refused after it was paid with', format($$select pg_temp.apply('%s', 'GREET99')$$, (select id from g where key = 'c')), 'already used');

-- ---- the desk
select test.ok('Sales reads the holidays', app.door('00000000-0000-0000-0000-0000000099e2', 'aal2', 'staff_read', 'greetings') -> 'rows' is not null);
select test.throws('Sales changes nothing', $$select app.door('00000000-0000-0000-0000-0000000099e2', 'aal2', 'admin_do', 'greeting_save', '{"enabled": false}')$$, 'administrators');
select app.door('00000000-0000-0000-0000-0000000099e1', 'aal2', 'admin_do', 'greeting_save', '{"enabled": false, "discount_bps": 300}');
select test.eq('an Admin does, with the values in the audit log', (select s.discount_bps || ' ' || s.enabled || ' ' || (select a.detail ->> 'discount_bps' from app.audit_log a where a.action = 'greeting.save' order by a.id desc limit 1) from app.greeting_settings s), '300 false 300');
