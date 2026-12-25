-- 0127 (almash REQ-050): a visitor who asks for a person waits again. From @almash/kit 0.73.3 sql/reply-watch.sql.tmpl.
--   An automatic answer closes a chat in the reply watch. "Talk to a person" after it wrote only the handover line, which the watch
--   skipped: no To do after ten minutes. The handover line now opens the chat again, from that moment.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.reply_watch_row()'::regprocedure, $o$  if coalesce((r -> 'meta' ->> 'staff_only')::boolean, false) or$o$,
  $n$  if coalesce((r -> 'meta' ->> 'handoff')::boolean, false) then
    perform app.reply_in(jsonb_build_object('channel', tg_argv[0], 'ref', v_ref, 'at', v_at));
    return new;
  end if;
  if coalesce((r -> 'meta' ->> 'staff_only')::boolean, false) or$n$);
update app.schema_marker set version = 127, applied_at = now();
