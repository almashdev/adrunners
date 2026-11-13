-- Row level security on every table, and nothing for a browser role.
select test.suite('01_rls');
select test.ok('RLS is on for ' || c.relname, c.relrowsecurity)
from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relkind = 'r';
select test.eq('no table or view grant to public, anon or authenticated', (
  select count(*) from information_schema.role_table_grants where table_schema in ('app', 'internal_api') and grantee in ('PUBLIC', 'anon', 'authenticated')), 0::bigint);
select test.eq('no policy opens a table to anon or public', (select count(*) from pg_policies where schemaname = 'app' and (roles && array['anon', 'public']::name[])), 0::bigint);
-- The kit grants the server role its own platform tables, but row level security has no policy and the role has no
-- BYPASSRLS, so those grants read nothing: the server goes through functions. This business's own tables carry no grant.
select test.eq('the web role has no grant on a business table or a hub view', (
  select count(*) from information_schema.role_table_grants where grantee = 'service_role' and (table_schema = 'internal_api' or (table_schema = 'app'
    and table_name in ('setting', 'status_flow', 'status_history', 'area', 'area_fsa', 'slot_type', 'industry', 'rate', 'run', 'advertiser', 'slot_booking', 'seo_term', 'note', 'artwork_file', 'text_outbox', 'indexnow_url', 'indexnow_run', 'bug_report', 'client_error', 'place', 'place_area', 'gsc_link', 'gsc_page_totals', 'gsc_page_queries', 'gsc_url_inspection', 'gsc_rewrite_queue')))), 0::bigint);
select test.ok('the web role does not bypass row level security', not (select rolbypassrls from pg_roles where rolname = 'service_role'));
insert into app.lead (name, email) values ('Rls Probe', 'probe@example.test');
grant usage on schema test to service_role;
grant execute on all functions in schema test to service_role;
set role service_role;
select test.eq('a direct read of a platform table returns no row to the web role', (select count(*) from app.lead), 0::bigint);
reset role;
delete from app.lead where email = 'probe@example.test';
select test.ok('anon cannot use schema app', not has_schema_privilege('anon', 'app', 'usage'));
select test.ok('anon cannot use schema internal_api', not has_schema_privilege('anon', 'internal_api', 'usage'));
