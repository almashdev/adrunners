-- 0175 A day in the database is a day in Toronto (almash REQ-120)
-- current_date follows the server's clock (world time): from 7 or 8 p.m. in Toronto it is already tomorrow. To dos made in the
-- evening were due a day late, and lists of runs began a day late. Every function of ours that used it now uses app.today().
do $$
declare f record;
begin
  for f in select p.oid, p.prosrc from pg_proc p where p.pronamespace in ('app'::regnamespace, 'internal_api'::regnamespace) and p.prokind in ('f', 'p') and p.prosrc ~* '\mcurrent_date\M' loop
    execute replace(pg_get_functiondef(f.oid), f.prosrc, regexp_replace(f.prosrc, '\mcurrent_date\M', 'app.today()', 'gi'));
  end loop;
end $$;

update app.schema_marker set version = 175, applied_at = now();
