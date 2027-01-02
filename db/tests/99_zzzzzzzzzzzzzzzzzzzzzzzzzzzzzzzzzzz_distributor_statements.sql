-- 0209 Distributor statements: each drop, tip and payout on one statement, once; what is open carried forward; drafted by the job, approved by Finance
-- or an Admin, and only then sent.
select test.suite('distributor statements');
select test.mk_staff('ds_adm', 'admin'), test.mk_staff('ds_fin', 'finance'), test.mk_staff('ds_ops', 'ops');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
-- a made-up year far back, so the days of other tests play no part
insert into app.distributor (id, name, email, rate_per_1000_cents) values (test.id('ds:a'), 'Stan Statement', 'stan@example.test', 7000), (test.id('ds:b'), 'Nora Nomail', null, 7000), (test.id('ds:c'), 'Quinn Quiet', 'quinn@example.test', 7000);
create function pg_temp.drop_on(p_who text, p_day date, p_doors integer, p_status text default 'confirmed') returns uuid language sql as $$
  insert into app.distributor_drop (distributor_id, drop_on, doors, rate_per_1000_cents, proof, status, confirmed_at) values (test.id('ds:' || p_who), p_day, p_doors, 7000, 'Photos', p_status, now()) returning id $$;
select pg_temp.drop_on('a', '2019-03-10', 1000) as old_drop \gset
select pg_temp.drop_on('a', '2019-04-05', 2000) as april \gset
select pg_temp.drop_on('a', '2019-04-06', 3000, 'recorded') as unsure \gset
select pg_temp.drop_on('a', '2019-05-02', 1000) as may \gset
select pg_temp.drop_on('b', '2019-04-07', 1000);
select pg_temp.drop_on('c', '2019-01-07', 1000);
-- paid in April: the drop of March
insert into app.distributor_payout (id, distributor_id, status, amount_cents, first_drop_on, last_drop_on, method, paid_on, paid_at) values (test.id('ds:pay'), test.id('ds:a'), 'paid', 7000, '2019-03-10', '2019-03-10', 'etransfer', '2019-04-20', now());
update app.distributor_drop set status = 'paid', payout_id = test.id('ds:pay') where id = :'old_drop';
create temp table seen as select id from app.distributor_statement;
select app.job_distributor_statements('2019-05-01');
create function pg_temp.st(p_who text, p_month date) returns jsonb language sql as $$ select app.statement_json(s) || jsonb_build_object('id', s.id) from app.distributor_statement s where distributor_id = test.id('ds:' || p_who) and month = p_month $$;
create function pg_temp.sums(j jsonb) returns text language sql as $$ select concat_ws(' ', j ->> 'opening_cents', j ->> 'earned_cents', j ->> 'tips_cents', j ->> 'paid_cents', j ->> 'closing_cents', jsonb_array_length(j -> 'lines')) $$;
select test.eq('opening 70, earned 140, paid 70, so 140 is open, in two lines', pg_temp.sums(pg_temp.st('a', '2019-04-01')), '7000 14000 0 7000 14000 2');
select test.ok('a drop nobody confirmed stands on no statement', not exists (select 1 from app.distributor_statement_line where source_id = :'unsure'));
select test.ok('a month in which nothing happened has no statement', pg_temp.st('c', '2019-04-01') is null);
select test.ok('a To do asks Finance, and opens the row', exists (select 1 from app.todo where kind = 'distributor_statement' and role = 'finance' and url = '/staff/statements?on=' || (pg_temp.st('a', '2019-04-01') ->> 'id') and done_at is null));
select app.job_distributor_statements('2019-06-02');
select test.ok('the next month waits until this one is approved', pg_temp.st('a', '2019-05-01') is null);

-- who and how
select test.throws('Operations cannot read them', $$select pg_temp.d('ds_ops', 'staff_read', 'statements')$$, 'Finance and administrators');
select test.throws('nor approve one', format($$select pg_temp.d('ds_ops', 'staff_do', 'statement_approve', '{"id": "%s", "closing_cents": "14000"}')$$, pg_temp.st('a', '2019-04-01') ->> 'id'), 'Finance and administrators');
-- the drop is confirmed late, between the look and the press
update app.distributor_drop set status = 'confirmed' where id = :'unsure';
select test.throws('an amount that changed is looked at again', format($$select pg_temp.d('ds_fin', 'staff_do', 'statement_approve', '{"id": "%s", "closing_cents": "14000"}')$$, pg_temp.st('a', '2019-04-01') ->> 'id'), 'The amounts changed');
select test.eq('the page shows the amount as it is now, so it can be approved', (select x ->> 'closing_cents' from jsonb_array_elements(pg_temp.d('ds_fin', 'staff_read', 'statements') -> 'rows') x where x ->> 'id' = pg_temp.st('a', '2019-04-01') ->> 'id'), '35000');
select app.distributor_key_new(test.id('ds:a')) as key_0 \gset
select test.ok('a draft is not on the private page', app.distributor_statements(:'key_0') = '[]');
create temp table sent as select pg_temp.d('ds_fin', 'staff_do', 'statement_approve', jsonb_build_object('id', pg_temp.st('a', '2019-04-01') ->> 'id', 'closing_cents', '35000')) as r;
select test.eq('approved and sent, one email with the private link', (select concat_ws(' ', r ->> 'sent', jsonb_array_length(r -> 'mail'), r -> 'mail' -> 0 ->> 'code', length(r -> 'mail' -> 0 -> 'vars' ->> 'token')) from sent), 'true 1 distributor_statement_ready 64');
select test.eq('the page behind that link has it', (select app.distributor_statements(r -> 'mail' -> 0 -> 'vars' ->> 'token') -> 0 ->> 'closing_cents' from sent), '35000');
select test.ok('the To do is done', not exists (select 1 from app.todo where kind = 'distributor_statement' and subject_id = (pg_temp.st('a', '2019-04-01') ->> 'id')::uuid and done_at is null));
select test.throws('it is approved once', format($$select pg_temp.d('ds_adm', 'staff_do', 'statement_approve', '{"id": "%s", "closing_cents": "35000"}')$$, pg_temp.st('a', '2019-04-01') ->> 'id'), 'approved already');
select test.eq('no address, no email: it says to give the PDF', (select concat_ws(' ', r ->> 'sent', r ->> 'message') from (select pg_temp.d('ds_adm', 'staff_do', 'statement_approve', jsonb_build_object('id', pg_temp.st('b', '2019-04-01') ->> 'id', 'closing_cents', '7000')) as r) q), 'false Approved. There is no email address for this distributor: open the PDF and give it to them.');

-- the next months: carried forward, a tip, a payout, and a drop taken back after it was on a statement
update app.distributor_drop set status = 'void', voided_at = '2019-05-09 12:00-04', void_reason = 'Counted twice' where id = :'april';
insert into app.advertiser (id, email, contact_name) values (test.id('ds:adv'), 'tipper@example.test', 'Tina Tipper');
insert into app.slot_booking (id, number, public_token, advertiser_id, slot_type_id, status, quantity) values (test.id('ds:book'), 'AR-79901', md5('ds') || md5('book'), test.id('ds:adv'), 'door_hanger', 'delivered', 2500);
insert into app.tip (id, booking_id, reference, status, amount_cents, sales_share_bp, paid_at) values (test.id('ds:tip'), test.id('ds:book'), 'AR-79901-TIP1', 'paid', 1500, 0, now());
insert into app.tip_share (tip_id, distributor_id, amount_cents, created_at) values (test.id('ds:tip'), test.id('ds:a'), 1500, '2019-05-20 12:00-04');
select app.job_distributor_statements('2019-06-02');
select test.eq('May opens with what April left: 350, plus 70, minus the 140 taken back, plus a tip of 15', pg_temp.sums(pg_temp.st('a', '2019-05-01')), '35000 -7000 1500 0 29500 3');
select app.job_distributor_statements('2019-06-03');
select test.eq('a second run of the job changes nothing', pg_temp.sums(pg_temp.st('a', '2019-05-01')), '35000 -7000 1500 0 29500 3');
select test.eq('April stays as it was sent', pg_temp.sums(pg_temp.st('a', '2019-04-01')), '7000 35000 0 7000 35000 3');
select pg_temp.d('ds_adm', 'staff_do', 'statement_approve', jsonb_build_object('id', pg_temp.st('a', '2019-05-01') ->> 'id', 'closing_cents', '29500'));
select test.eq('what the last statement leaves open is what is owed in the records', (pg_temp.st('a', '2019-05-01') ->> 'closing_cents')::bigint,
  (select sum(amount_cents) from app.distributor_drop where distributor_id = test.id('ds:a') and status = 'confirmed')::bigint + app.distributor_tips_owed(test.id('ds:a')));
select test.throws('one drop can never stand on two statements', format($$insert into app.distributor_statement_line (kind, source_id, statement_id, on_day, amount_cents) values ('drop', '%s', '%s', '2019-05-02', 1)$$, :'may', pg_temp.st('b', '2019-04-01') ->> 'id'), 'duplicate key');
select app.distributor_key_new(test.id('ds:a')) as key_a, app.distributor_key_new(test.id('ds:c')) as key_c \gset
select test.ok('the PDF is for the link of that distributor and for Finance and Admin only',
  app.statement_file(:'key_a', '2019-04-01') ->> 'name' = 'Stan Statement' and app.statement_file(:'key_c', '2019-04-01') is null
  and app.statement_file(null, null, test.id('staff:ds_fin'), (pg_temp.st('a', '2019-04-01') ->> 'id')::uuid) is not null and app.statement_file(null, null, test.id('staff:ds_ops'), (pg_temp.st('a', '2019-04-01') ->> 'id')::uuid) is null);
-- leave nothing that the tests after this one would count
delete from app.distributor_statement where distributor_id in (test.id('ds:a'), test.id('ds:b'), test.id('ds:c')) or id not in (select id from seen);
delete from app.todo where kind = 'distributor_statement';
delete from app.tip_share where tip_id = test.id('ds:tip'); delete from app.tip where id = test.id('ds:tip');
