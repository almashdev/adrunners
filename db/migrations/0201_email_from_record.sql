-- 0201 emails staff write from a slot request (REQ-150): kept in its notes, and a reply opens a To do at once. See docs/changes/0201_people_round.md.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_people_round.sql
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


-- an email to the advertiser of a request stands in the notes of that request too, as one to its lead already does
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $o$  perform app.lead_email_done(p_staff, v_id, v_subject, v_body);$o$, $n$  perform app.lead_email_done(p_staff, v_id, v_subject, v_body);
  if p ->> 'booking' is not null then
    insert into app.note (subject_kind, subject_id, body, author) select 'slot_booking', b.id, left('Emailed: ' || v_subject || E'\n\n' || v_body, 2000), p_staff
      from app.slot_booking b where b.id::text = p ->> 'booking' and v_id = 'inbox:customer:' || b.advertiser_id;
    perform app.live_bump(array['bookings']);
  end if;$n$);

-- An answer to an email one of the team wrote is theirs to answer, now. The desk files every email as a lead with a To do for all of Sales;
-- an answer goes to who wrote: they hold the lead (app._lead_seller reads app.mail_writer, 0203), and the To do is theirs and opens the conversation.
create function app._mail_writer(p_answers uuid) returns uuid
language sql stable security definer set search_path = app, pg_temp as $$
  select f.id from app.lead_email_sent e join app.staff f on f.id = e.staff_id and f.active where e.outbox_id = p_answers and not app._agent_is(f.id) limit 1 $$;
create function app._mail_reply_todo(p_mail uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare m app.inbound_mail; v_who uuid; v_url text; v_todo uuid;
begin
  select * into m from app.inbound_mail where id = p_mail;
  v_who := app._mail_writer(m.answers);
  if v_who is null or m.lead_id is null or m.automated or m.status not in ('waiting', 'filed') then return; end if;
  update app.lead set owner_id = v_who where id = m.lead_id and owner_id is null and status = 'new';
  select '/staff/inbox?c=' || x.home into v_url from app._inbox_mails() x where x.id = m.id;
  select id into v_todo from app.todo where kind = 'lead_reply' and subject_id = m.lead_id and done_at is null limit 1;
  if v_todo is null then return; end if;
  if exists (select 1 from app.todo where kind = 'lead_reply' and url = v_url and assignee_staff_id = v_who and done_at is null) then
    update app.todo set done_at = now() where id = v_todo;   -- they wrote twice: one To do
  else
    update app.todo t set title = 'Answer the reply to your email', url = v_url, assignee_staff_id = v_who, role = case when f.role = 'ops' then 'ops' else t.role end from app.staff f where t.id = v_todo and f.id = v_who;
  end if;
  perform app.live_bump(array['todos']);
exception when others then
  raise warning 'a reply found no To do: %', sqlstate;   -- the email and the To do of Sales are kept
end $$;
revoke all on function app._mail_writer(uuid), app._mail_reply_todo(uuid) from public, anon, authenticated;
select pg_temp.patch_fn('app.inbox_mail_in(jsonb)'::regprocedure, $o$  v_status := app.inbound_mail_take($o$, $n$  perform set_config('app.mail_writer', case when v_ours and not v_machine then coalesce(app._mail_writer(v_answers)::text, '') else '' end, true);
  v_status := app.inbound_mail_take($n$);
select pg_temp.patch_fn('app.inbox_mail_in(jsonb)'::regprocedure, $o$  if not v_machine then perform app.recruit_replied($o$, $n$  if v_ours then perform app._mail_reply_todo(m.id); end if;
  perform set_config('app.mail_writer', '', true);
  if not v_machine then perform app.recruit_replied($n$);

update app.schema_marker set version = 201, applied_at = now();
