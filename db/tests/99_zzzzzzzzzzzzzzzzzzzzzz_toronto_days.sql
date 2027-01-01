-- 0175: a day in the database is a day in Toronto, also when the server's own day is already tomorrow.
select test.suite('99_toronto_days');
select test.eq('no function uses the day of the server', (select coalesce(string_agg(p.proname, ', '), '') from pg_proc p where p.pronamespace in ('app'::regnamespace, 'internal_api'::regnamespace) and p.prosrc ~* '\mcurrent_date\M'), '');
select test.eq('9 p.m. in Toronto is still that day', ((timestamptz '2026-12-27 02:00+00' at time zone 'America/Toronto')::date)::text, '2026-12-26');
-- the clock of this session is 23 hours ahead of world time: its day is later than the day in Toronto, whatever the hour
begin;
set local timezone = '<+23>-23';
select test.ok('the session is on a later day', current_date > app.today());
select app.bug_report_create((select id from app.staff where active order by id limit 1), '{"page_path":"/staff/runs","happened":"Nobody can open the page of a run this evening","severity":"blocks_work"}');
select test.eq('a To do made in the evening is due today in Toronto', (select due::text from app.todo where title like '%Nobody can open the page of a run this evening%'), app.today()::text);
commit;
