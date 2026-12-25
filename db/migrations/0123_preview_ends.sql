-- 0123 (almash REQ-116): a message longer than its preview stopped in the middle of a word with nothing to show that more follows.
-- The Unanswered desk and "Do this next" on Overview read these previews.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.preview_text(p_text text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when length(p_text) > 140 then rtrim(left(p_text, 137)) || '...' else p_text end $$;
revoke all on function app.preview_text(text) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, 'left(m.body, 140)', 'app.preview_text(m.body)');
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, 'left(l.message, 140)', 'app.preview_text(l.message)');
update app.schema_marker set version = 123, applied_at = now();
