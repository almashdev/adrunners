-- Suppliers (REQ-112). The rules of steps and quotes are the kit's own test; here is what AdRunners adds: the steps of a new
-- distributor, the reminders and the To dos, who works with print prices, the distributor who is asked first and the money on the page.
select test.suite('99 suppliers');
select test.mk_staff('su_adm', 'admin'), test.mk_staff('su_ops', 'ops'), test.mk_staff('su_fin', 'finance'), test.mk_staff('su_sal', 'sales');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:su_' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.at(p uuid) returns text language sql as $$ select concat_ws(' ', t ->> 'stage', t ->> 'actor', t ->> 'done' || '/' || (t ->> 'total')) from app.step_track('distributor', p) t $$;
create function pg_temp.todos(p uuid) returns text language sql as $$ select string_agg(role || ': ' || title, '; ' order by title) from app.todo where kind in ('distributor_step', 'distributor_link') and subject_id = p and done_at is null $$;
create function pg_temp.dist(p jsonb) returns uuid language sql as $$ select (pg_temp.d('adm', 'ops_do', 'distributor_save', p) ->> 'id')::uuid $$;
/** The emails of this distributor the job gives at the first 14:00 in Toronto at least p days after the step began. */
create function pg_temp.tick(p uuid, p_days int) returns jsonb language sql as $$
  select coalesce(jsonb_agg(m), '[]') from (select since at time zone 'America/Toronto' as t from app.step_pipeline where flow = 'distributor' and subject_id = p) x,
    jsonb_array_elements(app.distributor_steps_tick((t::date + p_days + (t::time > '14:00')::int + time '14:00') at time zone 'America/Toronto') -> 'mail') m where m ->> 'to' = (select email from app.distributor where id = p) $$;
create temp table u as with r as (insert into app.run (area_id, run_date, status, capacity) select id, app.today() + 400, 'planned', 8 from app.area order by slug limit 1 returning id) select id from r;
create function pg_temp.route(p_name text, p jsonb default '{}') returns uuid language sql as $$
  select (pg_temp.d('ops', 'ops_do', 'route_save', jsonb_build_object('run_id', (select id from u), 'name', p_name, 'hood', 'L5B', 'doors_planned', '600', 'due_from', (app.today() + 5)::text, 'due_to', (app.today() + 6)::text) || p) ->> 'id')::uuid $$;

-- ---------------------------------------------------------------- the steps, paid by e-Transfer
select pg_temp.dist('{"name": "Newly Nine", "email": "newly@example.test"}') as n \gset
select test.eq('a new distributor starts with their details', pg_temp.at(:'n'), 'contact ops 0/3');
select test.eq('staff read what is missing', (select x ->> 'blockers' from jsonb_array_elements(pg_temp.d('ops', 'staff_read', 'distributor', jsonb_build_object('id', :'n')) #> '{steps,stages}') x where x ->> 'code' = 'contact'), '["Your phone number"]');
select pg_temp.d('ops', 'ops_do', 'distributor_save', jsonb_build_object('id', :'n', 'phone', '+1 555 010 0151')) is not null;
select app.distributor_steps_tick() is not null;
select test.eq('then we plan the first route; nothing about a bank account for an e-Transfer', pg_temp.at(:'n'), 'offer ops 1/3');
select test.eq('no email while it waits for us', pg_temp.tick(:'n', 30), '[]'::jsonb);
select test.eq('and no private link to send', pg_temp.todos(:'n'), null);
select pg_temp.route('First of Nine', jsonb_build_object('distributor_id', :'n')) as r1 \gset
select app.distributor_steps_tick() is not null;
select test.eq('offered: now they accept or decline', pg_temp.at(:'n'), 'accept owner 2/3');
select test.eq('nothing before the first day', pg_temp.tick(:'n', 0), '[]'::jsonb);
create temp table m1 as select pg_temp.tick(:'n', 1) as m;
select test.eq('one email after a day: what and how long', (select concat_ws('|', jsonb_array_length(m), m #>> '{0,code}', m #>> '{0,vars,action}', m #>> '{0,vars,time}', m #>> '{0,vars,name}') from m1), '1|distributor_step|Accept or decline your first route|1 minute|Newly Nine');
select test.eq('once', pg_temp.tick(:'n', 1), '[]'::jsonb);
create temp table pg as select app.distributor_routes(substr(m #>> '{0,vars,path}', 12)) as p from m1;
select test.eq('its link opens the page with the step and the money first', (select concat_ws('|', p #>> '{steps,stage}', p -> 'money') from pg), 'accept|{"owed_cents": 0, "paid_cents": 0, "waiting_cents": 0}');
select test.eq('what staff say to each other stays with staff', (select count(*) from pg, jsonb_array_elements(p #> '{steps,stages}') x where x ->> 'staff_action' <> '' or x ->> 'call_script' <> ''), 0::bigint);
select test.throws('no second reminder by hand on the same day', format('select pg_temp.d(''ops'', ''ops_do'', ''distributor_step_nudge'', %L)', jsonb_build_object('id', :'n')), 'last day');
select test.throws('Sales sends none', format('select pg_temp.d(''sal'', ''ops_do'', ''distributor_step_nudge'', %L)', jsonb_build_object('id', :'n')), 'operations staff');
select test.eq('a second after 3 days, no To do yet', jsonb_array_length(pg_temp.tick(:'n', 3)) || coalesce(pg_temp.todos(:'n'), ''), '1');
select test.eq('the last after 6 days', jsonb_array_length(pg_temp.tick(:'n', 6)) || ' ' || jsonb_array_length(pg_temp.tick(:'n', 12)), '1 0');
select test.eq('then Operations call', pg_temp.todos(:'n'), 'ops: Call Newly Nine, still open: first route accepted');
select app.route_do(substr(m #>> '{0,vars,path}', 12), jsonb_build_object('what', 'accept', 'id', :'r1')) is not null from m1;
select app.distributor_steps_tick() is not null;
select test.eq('accepted: no steps and no call left', coalesce(app.distributor_steps(:'n')::text, 'none') || coalesce(pg_temp.todos(:'n'), ' none'), 'none none');
select test.eq('staff see none either', pg_temp.d('fin', 'staff_read', 'distributor', jsonb_build_object('id', :'n')) -> 'steps', 'null'::jsonb);
select test.throws('and no reminder can go out', format('select pg_temp.d(''ops'', ''ops_do'', ''distributor_step_nudge'', %L)', jsonb_build_object('id', :'n')), 'not being set up');

-- ---------------------------------------------------------------- paid by bank transfer
select pg_temp.dist('{"name": "Banks Nine", "email": "banks@example.test", "phone": "+1 555 010 0151", "payout_method": "bank"}') as b \gset
select app.distributor_steps_tick() is not null; select app.distributor_steps_tick() is not null;
select test.eq('an Admin sends the private link', concat_ws('|', pg_temp.at(:'b'), pg_temp.todos(:'b')), 'link admin 1/6|admin: Email Banks Nine their private link');
create temp table bl as select pg_temp.d('adm', 'admin_do', 'distributor_link', jsonb_build_object('id', :'b')) #>> '{mail,0,vars,token}' as t;
select app.distributor_steps_tick() is not null;
select test.eq('sent: the bank account is theirs to add, the To do is gone', concat_ws('|', pg_temp.at(:'b'), pg_temp.todos(:'b')), 'bank owner 2/6');
create temp table m2 as select pg_temp.tick(:'b', 1) as m;
select test.eq('the reminder never holds the private link: its page asks for it', (select concat_ws('|', m #>> '{0,vars,action}', app.distributor_portal(substr(m #>> '{0,vars,path}', 12)) ->> 'bank_link') from m2), 'Add your bank account from our statement email|false');
select app.distributor_bank_save(t, '{"account_holder": "Banks Nine", "institution_no": "001", "transit_no": "00011", "account_no": "x", "account_last4": "1111"}') is not null from bl;
select test.eq('added: an Admin confirms it', pg_temp.at(:'b'), 'bank_check admin 3/6');
select pg_temp.d('adm', 'admin_do', 'distributor_bank_verify', jsonb_build_object('id', (select id from app.payout_bank where party_id = :'b' and is_current))) is not null;
select test.eq('confirmed: the first route is next', pg_temp.at(:'b'), 'offer ops 4/6');
select pg_temp.d('ops', 'ops_do', 'distributor_save', jsonb_build_object('id', :'b', 'status', 'paused')) is not null;
select test.eq('a paused distributor has no steps', app.distributor_steps(:'b'), null);
select pg_temp.d('ops', 'ops_do', 'distributor_save', jsonb_build_object('id', :'b', 'status', 'active')) is not null;

-- ---------------------------------------------------------------- a route accepted before the bank account
select pg_temp.dist('{"name": "Early Nine", "email": "early@example.test", "phone": "+1 555 010 0151", "payout_method": "bank"}') as e \gset
select pg_temp.route('Early route', jsonb_build_object('distributor_id', :'e')) as re \gset
select app.route_do(app.distributor_key_new(:'e'), jsonb_build_object('what', 'accept', 'id', :'re')) is not null;
select app.distributor_steps_tick() is not null;
select test.eq('a route accepted first does not end the bank steps', concat_ws('|', pg_temp.at(:'e'), pg_temp.todos(:'e')), 'link admin 3/6|admin: Email Early Nine their private link');
select pg_temp.dist('{"name": "Later Nine", "email": "later@example.test", "phone": "+1 555 010 0151"}') as l \gset
select pg_temp.route('Old offer', jsonb_build_object('distributor_id', :'l')) as rl \gset
select test.eq('an offer waits for them', pg_temp.at(:'l'), 'accept owner 2/3');
update app.route set due_from = app.today() - 9, due_to = app.today() - 8 where id = :'rl';
select test.eq('an offer whose days are over does not', pg_temp.at(:'l'), 'offer ops 1/3');
update app.route set status = 'cancelled' where id in (:'re', :'rl');

-- ---------------------------------------------------------------- the first choice
create function pg_temp.who(p uuid) returns text language sql as $$ select r.status || ' ' || coalesce(d.name, 'nobody') from app.route r left join app.distributor d on d.id = r.distributor_id where r.id = p $$;
create function pg_temp.run(p_later interval default '20 minutes') returns integer language sql as $$ select jsonb_array_length(app.first_distributor_run(now() + p_later) -> 'mail') $$;
select pg_temp.route('Open one') as r2 \gset
select test.eq('without a first choice a route waits for Operations', pg_temp.run() || pg_temp.who(:'r2'), '0unassigned nobody');
select test.throws('only an Admin chooses', format('select pg_temp.d(''ops'', ''admin_do'', ''distributor_first'', %L)', jsonb_build_object('id', :'n', 'on', true)), 'administrators');
select pg_temp.dist('{"name": "Mailless Nine"}') as x \gset
select test.throws('someone with no email cannot be it', format('select pg_temp.d(''adm'', ''admin_do'', ''distributor_first'', %L)', jsonb_build_object('id', :'x', 'on', true)), 'email first');
select pg_temp.d('adm', 'admin_do', 'distributor_first', jsonb_build_object('id', :'b', 'on', true)) is not null;
select pg_temp.d('adm', 'admin_do', 'distributor_first', jsonb_build_object('id', :'n', 'on', true)) is not null;
select test.eq('one at a time', (select string_agg(x ->> 'name', ',') from jsonb_array_elements(pg_temp.d('fin', 'staff_read', 'distributors') -> 'rows') x where (x ->> 'first_choice')::boolean), 'Newly Nine');
select test.eq('not in the first 15 minutes: Operations may still be writing it', pg_temp.run('5 minutes') || pg_temp.who(:'r2'), '0unassigned nobody');
select test.eq('then it is offered by email', pg_temp.run()::boolean || ' ' || pg_temp.who(:'r2'), 'true offered Newly Nine');
select test.eq('the route says who offered it', (select who from app.route_event where route_id = :'r2' and kind = 'offered'), 'First choice');
select test.eq('once', pg_temp.run(), 0);
select app.route_do(substr(m #>> '{0,vars,path}', 12), jsonb_build_object('what', 'decline', 'id', :'r2', 'reason', 'Away that day')) is not null from m1;
select test.eq('declined: not asked again for these days', pg_temp.run() || pg_temp.who(:'r2'), '0unassigned nobody');
select pg_temp.d('ops', 'ops_do', 'route_save', jsonb_build_object('id', :'r2', 'due_from', (app.today() + 9)::text, 'due_to', (app.today() + 9)::text)) is not null;
select test.eq('the route moves: asked again', pg_temp.run() || pg_temp.who(:'r2'), '1offered Newly Nine');
select pg_temp.d('ops', 'ops_do', 'route_save', jsonb_build_object('id', :'r2', 'distributor_id', '')) is not null;
select test.eq('Operations take it off: it stays with them', pg_temp.run() || pg_temp.who(:'r2'), '0unassigned nobody');
select pg_temp.route('Chosen by hand', jsonb_build_object('distributor_id', :'b')) as r3 \gset
select test.eq('a route given by hand stays', pg_temp.run() || pg_temp.who(:'r3'), '0offered Banks Nine');
update app.run set status = 'skipped' where id = (select id from u);
select pg_temp.route('Skipped run') as r5 \gset
select test.eq('a route of a skipped run is not offered', pg_temp.run() || pg_temp.who(:'r5'), '0unassigned nobody');
update app.run set status = 'planned' where id = (select id from u);
select test.eq('the run is on again: offered', pg_temp.run() || pg_temp.who(:'r5'), '1offered Newly Nine');
select pg_temp.d('ops', 'ops_do', 'distributor_save', jsonb_build_object('id', :'n', 'status', 'paused')) is not null;
select pg_temp.route('While paused') as r4 \gset
select test.eq('a paused first choice is not asked', pg_temp.run() || pg_temp.who(:'r4'), '0unassigned nobody');
select test.throws('and cannot be chosen', format('select pg_temp.d(''adm'', ''admin_do'', ''distributor_first'', %L)', jsonb_build_object('id', :'n', 'on', true)), 'Only an active distributor');
select pg_temp.d('adm', 'admin_do', 'distributor_first', jsonb_build_object('id', :'n', 'on', false)) is not null;
select test.eq('nobody is the first choice again', (select count(*) from app.distributor where first_choice), 0::bigint);

-- ---------------------------------------------------------------- the money on the page
insert into app.distributor_drop (distributor_id, drop_on, doors, rate_per_1000_cents, proof, status) values (:'b', app.today(), 1000, 7000, 'Photos', 'recorded'), (:'b', app.today() - 1, 500, 7000, 'Photos', 'confirmed');
create temp table k as select app.distributor_key_new(:'b') as t;
select test.eq('being checked and to be paid, as on the statement', (select app.distributor_routes(t) -> 'money' from k), '{"owed_cents": 3500, "paid_cents": 0, "waiting_cents": 7000}'::jsonb);
insert into app.distributor_drop (distributor_id, drop_on, doors, rate_per_1000_cents, proof, status) values (:'b', app.today() - 2, 900, 7000, 'Photos', 'void');
select pg_temp.d('fin', 'staff_do', 'distributor_payout_prepare', jsonb_build_object('id', :'b')) is not null;
select test.eq('prepared: still to be paid, once; a void drop never counts', (select app.distributor_routes(t) -> 'money' from k), '{"owed_cents": 3500, "paid_cents": 0, "waiting_cents": 7000}'::jsonb);
select pg_temp.d('adm', 'admin_do', 'distributor_payout_paid', jsonb_build_object('id', (select id from app.distributor_payout where distributor_id = :'b' and status = 'prepared'), 'method', 'etransfer')) is not null;
select test.eq('sent: it moves to paid', (select app.distributor_routes(t) -> 'money' from k), '{"owed_cents": 0, "paid_cents": 3500, "waiting_cents": 7000}'::jsonb);

-- ---------------------------------------------------------------- print prices
insert into app.supplier (name, email) values ('Ink Nine', 'ink9@example.test');
select pg_temp.d('ops', 'staff_do', 'sourcing_item_save', jsonb_build_object('title', 'Door hangers for the run', 'quantity', '5000', 'about_kind', 'run', 'about_ref', (select id from u))) is not null;
select test.eq('Operations compare prices for a run', (select concat_ws('|', x ->> 'title', x #>> '{about,href}') from jsonb_array_elements(pg_temp.d('ops', 'staff_read', 'sourcing') -> 'items') x where x ->> 'title' = 'Door hangers for the run'), 'Door hangers for the run|/staff/runs/' || (select id from u));
select test.ok('our printers are in the list', pg_temp.d('fin', 'staff_read', 'sourcing')::text like '%Ink Nine%');
select pg_temp.d('fin', 'staff_do', 'sourcing_item_save', '{"title": "Card stock", "quantity": "10"}') is not null;
select test.ok('Finance add one too', exists (select 1 from app.sourcing_item where title = 'Card stock'));
select test.throws('Sales do not read prices', 'select pg_temp.d(''sal'', ''staff_read'', ''sourcing'')', 'do not have access to supplier quotes');
