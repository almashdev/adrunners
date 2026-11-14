-- Release 44 port (0021): Sales read their own leads and the open pool, never a lead someone else owns, and cannot take
-- one from a colleague; the hub list follows the rule; a Call reads the number on the server for the owner.
select test.suite('18_r44_port');
insert into app.staff (id, email, name, role, owner) values ('00000000-0000-0000-0000-0000000044a1', 'sa1@example.test', 'Sam Sales', 'sales', false),
  ('00000000-0000-0000-0000-0000000044a2', 'sa2@example.test', 'Sia Sales', 'sales', false), ('00000000-0000-0000-0000-0000000044b1', 'ad44@example.test', 'Ada Admin', 'admin', false);
insert into app.lead (name, email, phone) values ('Pool Person', 'pool44@example.test', '+15550100401'), ('Held Person', 'held44@example.test', '+15550100402');
update app.lead set owner_id = '00000000-0000-0000-0000-0000000044a2' where email = 'held44@example.test';
select id as pool from app.lead where email = 'pool44@example.test' \gset
select id as held from app.lead where email = 'held44@example.test' \gset
create function pg_temp.d(p_staff text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$
  select app.door(('00000000-0000-0000-0000-0000000044' || p_staff)::uuid, 'aal2', p_call, p_name, p) $$;
select test.ok('Sales sees the open pool', pg_temp.d('a1', 'staff_read', 'leads')::text like '%Pool Person%');
select test.ok('but not a lead another person owns', pg_temp.d('a1', 'staff_read', 'leads')::text not like '%Held Person%');
select test.throws('nor takes it', format($$select pg_temp.d('a1', 'staff_do', 'lead_take', '{"id":"%s"}')$$, :'held'), 'colleague');
select test.throws('a Call needs the lead taken', format($$select pg_temp.d('a1', 'staff_read', 'call_target', '{"kind":"lead","id":"%s"}')$$, :'pool'), 'Take the lead');
select pg_temp.d('a1', 'staff_do', 'lead_take', jsonb_build_object('id', :'pool'));
select test.eq('once taken, the Call reads the number on the server', pg_temp.d('a1', 'staff_read', 'call_target', jsonb_build_object('kind', 'lead', 'id', :'pool')) ->> 'phone', '+15550100401');
select test.ok('an Admin sees every lead', pg_temp.d('b1', 'staff_read', 'leads')::text like '%Held Person%');
select test.ok('the hub list for a Sales actor leaves out other people''s leads',
  app.internal_list('leads', 100, 0, jsonb_build_object('only_owner', '00000000-0000-0000-0000-0000000044a1'))::text not like '%Held Person%');
