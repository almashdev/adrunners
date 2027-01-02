-- 0194: what a person wrote and how hot they are reach the hub, an old hot lead stays on the list, and own tips only.
select test.suite('99_zz_staff_tools');
select test.mk_staff('st_adm', 'admin'), test.mk_staff('st_sal', 'sales'), test.mk_staff('st_sal2', 'sales'), test.mk_staff('st_ops', 'ops'), test.mk_staff('st_fin', 'finance');
create function pg_temp.d(p_who text, p_name text) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_read', p_name, '{}') $$;
create function pg_temp.feed(p_view text, p_id uuid) returns jsonb language sql as $$ select x from jsonb_array_elements(app.internal_list(p_view, 200, 0) -> 'rows') x where x ->> 'id' = p_id::text $$;

insert into app.lead (id, name, email, kind, message) values
  (test.id('st:words'), 'Wanda Words', 'st-words@example.test', 'contact', E'  Do you print\n\n menus?  ' || repeat('x', 600)),
  (test.id('st:empty'), 'Nell None', 'st-none@example.test', 'contact', E' \n ');
insert into app.lead (id, name, email, kind, wants) values (test.id('st:deliver'), 'Dee Liver', 'st-deliver@example.test', 'contact', 'deliver');
select test.eq('the words on one line', left(pg_temp.feed('leads', test.id('st:words')) ->> 'message', 23), 'Do you print menus? xxx');
select test.eq('at most 500 characters', length(pg_temp.feed('leads', test.id('st:words')) ->> 'message'), 500);
select test.ok('nothing written reads as null, and the field is there', pg_temp.feed('leads', test.id('st:empty')) -> 'message' = 'null'::jsonb);
select test.eq('somebody who wants to deliver', pg_temp.feed('leads', test.id('st:deliver')) ->> 'message', 'Wants to deliver for us');
select test.eq('the heat is the one of the leads page', (pg_temp.feed('leads', test.id('st:words')) ->> 'heat')::int, (select (app.lead_heat(l) ->> 'score')::int from app.lead l where l.id = test.id('st:words')));
select test.ok('a whole number above zero', (pg_temp.feed('leads', test.id('st:words')) ->> 'heat')::int > 0);
select test.eq('a lead opens its own row', pg_temp.feed('leads', test.id('st:words')) ->> 'url', '/staff/leads?on=' || test.id('st:words'));

-- a slot request without a note says what was asked for, on both feeds
insert into app.advertiser (id, email, contact_name) values (test.id('adv:st'), 'st-adv@example.test', 'Ada Adv');
insert into app.lead (id, name, email, kind, advertiser_id) values (test.id('st:slot'), 'Ada Adv', 'st-adv@example.test', 'slot_request', test.id('adv:st'));
insert into app.slot_booking (id, number, advertiser_id, lead_id, area_id, slot_type_id, status, quantity, service) values
  (test.id('book:st'), 'AR-ST001', test.id('adv:st'), test.id('st:slot'), (select id from app.area where slug = 'oakville'), 'door_hanger', 'requested', 5000, 'Roofing');
select test.ok('what they asked for', pg_temp.feed('orders', test.id('book:st')) ->> 'message' like 'Asked for: %, Oakville, for Roofing, 5,000 doors', pg_temp.feed('orders', test.id('book:st')) ->> 'message');
select test.eq('and the same on the lead', pg_temp.feed('leads', test.id('st:slot')) ->> 'message', pg_temp.feed('orders', test.id('book:st')) ->> 'message');
update app.slot_booking set message = E'The corner\nplease' where id = test.id('book:st');
select test.eq('the note of a request in their words', pg_temp.feed('orders', test.id('book:st')) ->> 'message', 'The corner please');

-- 210 newer cool leads do not push an old hot one off the list of 200
insert into app.lead (name, email, kind, status, created_at) select 'Cool ' || n, 'st-cool-' || n || '@example.test', 'contact', 'contacted', now() - interval '2 hours' from generate_series(1, 210) n;
update app.lead set created_at = now() - interval '30 days' where id = test.id('st:slot');
select test.eq('200 rows', jsonb_array_length(pg_temp.d('st_adm', 'leads')), 200);
select test.ok('the old hot lead is on it', exists (select 1 from jsonb_array_elements(pg_temp.d('st_adm', 'leads')) x where x ->> 'id' = test.id('st:slot')::text));
select test.ok('hottest first', (select bool_and(h >= coalesce(n, 0)) from (select (x ->> 'heat')::int h, lead((x ->> 'heat')::int) over (order by o) n from jsonb_array_elements(pg_temp.d('st_sal', 'leads')) with ordinality t(x, o)) q));
delete from app.lead where email like 'st-cool-%@example.test';

-- own tips
insert into app.tip (id, booking_id, reference, status, amount_cents, sales_staff_id, sales_share_bp, paid_at) values
  (test.id('tip:st'), test.id('book:st'), 'AR-ST001-TIP1', 'paid', 2001, test.id('staff:st_sal'), 5000, now());
delete from app.tip_share where tip_id = test.id('tip:st');
insert into app.tip_share (tip_id, staff_id, amount_cents, status) values (test.id('tip:st'), test.id('staff:st_sal'), 1001, 'owed'), (test.id('tip:st'), test.id('staff:st_sal2'), 1000, 'owed');
insert into app.tip_payout (staff_id, amount_cents, method, paid_on) values (test.id('staff:st_sal2'), 777, 'payroll', current_date);
select test.eq('a salesperson reads their own part', pg_temp.d('st_sal', 'my_tips') #>> '{tips,0,cents}', '1001');
select test.eq('and what is owed to them', pg_temp.d('st_sal', 'my_tips') ->> 'owed_cents', '1001');
select test.eq('not what was sent to another', jsonb_array_length(pg_temp.d('st_sal', 'my_tips') -> 'payouts'), 0);
select test.ok('the other reads theirs', (select v ->> 'owed_cents' = '1000' and v #>> '{payouts,0,amount_cents}' = '777' and v::text !~ '1001' from pg_temp.d('st_sal2', 'my_tips') v));
select test.throws('Operations has no tips page', $$select pg_temp.d('st_ops', 'my_tips')$$, 'Sales and administrators');
select test.throws('nor Finance this one', $$select pg_temp.d('st_fin', 'my_tips')$$, 'Sales and administrators');
select test.throws('a salesperson still cannot read what others are owed', $$select pg_temp.d('st_sal', 'tips')$$, 'Finance and administrators');
select test.eq('the server and visitors cannot call the new functions', (select count(*) from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('my_tips', '_lead_words', '_booking_words', 'reply_todo_words')
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('service_role', p.oid, 'execute'))), 0::bigint);
