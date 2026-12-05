-- 0053 Unanswered desk lists chats (REQ-068): a visitor waiting in live chat (0052) joins the list, late after the
-- setting unanswered_late_minutes. A chat is the most urgent, so it sorts first in the page.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.unanswered_list()'::regprocedure,
  $o$    ) x limit 300$o$,
  $n$      union all
      select jsonb_build_object('kind', 'chat', 'id', c.id, 'name', coalesce(nullif(c.name, ''), 'Chat visitor'),
        'preview', (select left(m.body, 140) from app.chat_message m where m.conversation_id = c.id and m.sender = 'visitor' order by m.id desc limit 1),
        'waiting_since', coalesce(c.human_requested_at, c.last_message_at), 'minutes', greatest(0, floor(extract(epoch from now() - coalesce(c.human_requested_at, c.last_message_at)) / 60))::integer,
        'late', coalesce(c.human_requested_at, c.last_message_at) < now() - make_interval(mins => app.setting_int('unanswered_late_minutes', 30)), 'url', '/staff/chat')
        from app.chat_conversation c where c.status = 'waiting'
    ) x limit 300$n$);
update app.schema_marker set version = 53, applied_at = now();
