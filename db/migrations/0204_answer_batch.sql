-- 0204 one answer to several people who wait (REQ-150). This is the dry run: who gets it, how, and who is left out and why.
-- Nothing is sent here: the server sends to the people picked, one by one, through the doors of a single email and a single text.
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


create function app.answer_batch(p_staff uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with who as (select coalesce(current_setting('app.staff_role', true), '') as role,
      not app.setting_bool('texts_on', true) or nullif(app.setting_text('phone'), '') is null as no_texts),
  r as (select x ->> 'kind' as kind, x ->> 'id' as id, x ->> 'name' as name, x ->> 'preview' as preview, (x ->> 'waiting_since')::timestamptz as since from jsonb_array_elements(app.unanswered_list() -> 'rows') x),
  l as (select r.*, case when nullif(btrim(d.email), '') is not null then 'email' when app.phone_e164(d.phone) is not null then 'text' end as channel,
      coalesce(nullif(lower(btrim(d.email)), ''), app.phone_e164(d.phone)) as target, d.id::text as send_id, d.name as first_from,
      case when w.role not in ('admin', 'sales') then 'Sales answers leads'
        when d.wants = 'deliver' then 'They want to deliver: answer them on the lead'
        when w.role = 'sales' and d.owner_id is not null and d.owner_id <> p_staff then 'A colleague has this lead'
        when app.lead_call_first(d.id, p_staff) is not null then 'Call them first'
        when nullif(btrim(d.email), '') is not null and app.lead_quiet(d.email, d.phone) then 'They asked for no emails' end as stop
      from r join app.lead d on r.kind = 'lead' and d.id::text = r.id cross join who w),
  t as (select r.*, 'text' as channel, h.phone as target, h.id::text as send_id, app.phone_person(h.phone) ->> 'name' as first_from, null::text as stop
      from r join app.phone_thread h on h.id = coalesce((select c.thread_id from app.phone_call c where r.kind = 'missed_call' and c.id = r.id), case when r.kind = 'text' then r.id::uuid end) where r.kind in ('text', 'missed_call')),
  c as (select r.*, null::text as channel, null::text as target, null::text as send_id, null::text as first_from, 'Answer in the chat' as stop from r where r.kind = 'chat'),
  a as (select * from l union all select * from t union all select * from c),
  s as (select a.*, coalesce(a.stop, case when a.channel is null then 'No email address and no phone number'
      when a.channel = 'email' and not app.email_may_send(a.target, 'transactional') then 'Email to them does not arrive'
      when a.channel = 'text' and (exists (select 1 from app.phone_thread h where h.phone = a.target and h.marketing_opt_out) or exists (select 1 from app.text_stop x where x.phone_key = app.text_stop_key(a.target))) then 'They asked for no texts'
      when a.channel = 'text' and w.no_texts then 'Texts are off'
      when exists (select 1 from app.advertiser v where (v.email = a.target or app.phone_e164(v.phone) = a.target) and (v.blocked or v.deleted_at is not null)) then 'Their account is closed' end) as skip from a cross join who w),
  -- one person is written to once, for the message that waits longest
  n as (select s.*, row_number() over (partition by s.target, s.skip is null order by s.since, s.id) as nth from s)
  select coalesce(jsonb_agg(jsonb_build_object('key', kind || ':' || id, 'kind', kind, 'name', name, 'preview', preview, 'since', since, 'channel', channel, 'to', target, 'send_id', send_id,
      'first', (regexp_match(btrim(coalesce(first_from, '')), '^([[:alpha:]][[:alpha:]''-]{0,29})(\s|$)'))[1], 'skip', coalesce(skip, case when nth > 1 then 'Already on this list' end)) order by since, id), '[]') from n $$;
revoke all on function app.answer_batch(uuid) from public, anon, authenticated;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$      return app.unanswered_list();$o$, $n$      return app.unanswered_list();
    when 'staff_read:answer_batch' then
      if v_role not in ('admin', 'sales', 'ops') and not v_owner then raise exception 'This is for Sales, Operations and administrators.' using errcode = '42501'; end if;
      return app.answer_batch(p_staff);$n$);

-- A batch says since when each person waits. Somebody else, or an earlier press, may have answered while it ran: then nothing more goes.
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $o$  if not app.rate_check('lead_email:' || p_staff, 60, '1 hour')$o$, $n$  if p ->> 'since' is not null and (exists (select 1 from app.lead_email_sent where lead_id = v_id and sent_at >= (p ->> 'since')::timestamptz)
      or exists (select 1 from app.lead where id::text = v_id and last_contact_at >= (p ->> 'since')::timestamptz)) then
    raise exception 'Somebody answered them just now. Nothing more was sent.' using errcode = 'P0001';
  end if;
  if not app.rate_check('lead_email:' || p_staff, 60, '1 hour')$n$);
select pg_temp.patch_fn('app.text_send(jsonb, uuid)'::regprocedure, $o$  v_signer := app._staff_first_name(p_staff);$o$, $n$  if p ->> 'since' is not null then
    perform pg_advisory_xact_lock(hashtextextended('text_send:' || v_thread, 0));
    if exists (select 1 from app.text_outbox where thread_id = v_thread and sent_by is not null and created_at >= (p ->> 'since')::timestamptz) then
      raise exception 'Somebody answered them just now. Nothing more was sent.' using errcode = 'P0001';
    end if;
  end if;
  v_signer := app._staff_first_name(p_staff);$n$);

update app.schema_marker set version = 204, applied_at = now();
