-- 0073: A reminder that did not send no longer locks staff out (REQ-029 review). app.data_check_remind (0072) writes the
-- reminder row before the server queues the email; when the email then fails to queue, the 20 hour limit held the
-- reminder back for a day. app.data_check_remind_undo clears the row the same staff member wrote in the last 10 minutes,
-- and the server calls it when the send fails (src/server/choices.ts).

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

create function app.data_check_remind_undo(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid; v_subject text := coalesce(nullif(p ->> 'subject', ''), 'advertiser'); n integer;
begin
  begin v_id := (p ->> 'id')::uuid; exception when invalid_text_representation then v_id := null; end;
  if v_id is null or v_subject not in ('advertiser', 'distributor') then raise exception 'That record was not found.' using errcode = 'P0001'; end if;
  delete from app.data_check_reminder where subject = v_subject and subject_id = v_id and by_staff = p_staff and sent_at > now() - interval '10 minutes';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'cleared', n > 0);
end $$;
revoke all on function app.data_check_remind_undo(jsonb, uuid) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'data_check_answer', 'data_check_remind')$o$,
  $n$'data_check_answer', 'data_check_remind', 'data_check_remind_undo')$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:data_check_answer' then return app.data_check_answer_staff(p, p_staff);$o$,
  $n$when 'staff_do:data_check_answer' then return app.data_check_answer_staff(p, p_staff);
    when 'staff_do:data_check_remind_undo' then return app.data_check_remind_undo(p, p_staff);$n$);

update app.schema_marker set version = 73, applied_at = now();
