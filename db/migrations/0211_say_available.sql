-- 0211 A day, a slot or a run is "available", never "free" (almash REQ-150). "Free" stays where something costs nothing. See docs/changes/0211_say_available.md.
-- Test: db/tests/99_zz_run_start.sql and scripts/check-text.sh
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.run_near_words(uuid, text)'::regprocedure, ' Free close to it: ', ' Available close to it: ');
update app.setting set label = 'Hours a place that opens is held for the first business on the waitlist' where key = 'waitlist_hold_hours';
update app.schema_marker set version = 211, applied_at = now();
