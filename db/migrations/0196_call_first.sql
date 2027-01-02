-- 0196 Sales calls a lead before the first email or quote (almash REQ-150). See docs/changes/0196_call_first.md.
--   1. A lead who left a phone number is taken and called first. How the call went, answered or not, is what opens the email and the quote.
--   2. An Admin goes on without it. So do the agents and every automatic message: they never pass this check.
--   3. Answering is always free: a person who wrote by email, chat or text, asked not to be called, left no number or is a customer already is never held back.
--   4. "They asked us not to call" is kept on the lead, and the call button stops for them.
-- Nothing goes to old rows.
-- locks-ok: one column with a constant default on lead, no rewrite.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_call_first.sql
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

alter table app.lead add column no_call boolean not null default false;
comment on column app.lead.no_call is 'They asked us not to call. We write to them instead.';

/* What has to happen on a lead before this person sends the first email or quote, or null when they may send: need is call, take or wait. */
create function app.lead_call_first(p_lead uuid, p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.lead; v_role text; v_phone text; v_thread uuid; v_called boolean; v_owner text;
begin
  select role into v_role from app.staff where id = p_staff and role <> 'admin' and not owner;
  if v_role is null or app._agent_is(p_staff) then return null; end if;
  select * into l from app.lead where id = p_lead and status in ('new', 'contacted') and not no_call and wants is distinct from 'deliver' and source not in ('email', 'chat');
  v_phone := app.phone_e164(l.phone);
  if v_phone is null then return null; end if;
  select id into v_thread from app.phone_thread where phone = v_phone;
  -- they wrote to us, or the first email or quote is out already
  if exists (select 1 from app.phone_message m where m.thread_id = v_thread and m.direction = 'in')
    or exists (select 1 from app.inbound_mail m where m.from_address = lower(btrim(l.email)) and not m.automated)
    or exists (select 1 from app.chat_conversation c where c.last_visitor_at is not null and (c.lead_ref = l.id::text or c.advertiser_id = l.advertiser_id or lower(btrim(c.email)) = lower(btrim(l.email))))
    or exists (select 1 from app.note n where n.subject_kind = 'lead' and n.subject_id = l.id and n.body like 'Emailed: %')
    or exists (select 1 from app.slot_booking b where b.lead_id = l.id and (b.quote_sent_at is not null or b.info_asked_at is not null))
    or exists (select 1 from app.slot_booking b where b.advertiser_id = l.advertiser_id and b.status in ('booked', 'artwork_ok', 'printed', 'delivered')) then return null; end if;
  v_called := exists (select 1 from app.note n where n.subject_kind = 'lead' and n.subject_id = l.id and n.body like 'Called: %')
    or exists (select 1 from app.phone_call c where c.thread_id = v_thread and (c.direction = 'out' or c.answered_at is not null));
  if v_called and l.owner_id is not null then return null; end if;
  if v_role <> 'sales' then return jsonb_build_object('lead', l.id, 'need', 'wait', 'words', 'Sales calls this person before the first email or quote. Ask them to call, or an Admin sends it.'); end if;
  if l.owner_id is not null and l.owner_id <> p_staff then
    select name into v_owner from app.staff where id = l.owner_id;
    return jsonb_build_object('lead', l.id, 'need', 'wait', 'words', 'This lead is with ' || coalesce(v_owner, 'somebody else') || ', who calls them before the first email or quote.');
  end if;
  if v_called then return jsonb_build_object('lead', l.id, 'need', 'take', 'words', 'Take this lead first. Then the email and the quote are yours to send.'); end if;
  return jsonb_build_object('lead', l.id, 'mine', l.owner_id is not null, 'need', 'call', 'words', 'Call this person before the first email or quote. Say on the lead how the call went, answered or not, and you can send it.');
end $$;
create function app.lead_call_first_check(p_lead uuid, p_staff uuid) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := app.lead_call_first(p_lead, p_staff) ->> 'words';
begin
  if v is not null then raise exception '%', v using errcode = 'P0001'; end if;
end $$;
/* The lead an email goes to: its own id, or the lead behind a conversation of the inbox. */
create function app._lead_of_mail(p_id text) returns uuid language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_id not like 'inbox:%' then p_id::uuid
    when p_id like 'inbox:customer:%' then (select l.id from app.lead l where l.advertiser_id::text = substr(p_id, 16) and l.status in ('new', 'contacted') order by l.created_at desc limit 1)
    else (select max(a.lead) from app._inbox_thread(substr(p_id, 7)) a where a.lead ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$')::uuid end $$;

create function app.lead_no_call(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_on boolean := coalesce((p ->> 'on')::boolean, true);
begin
  if coalesce(current_setting('app.staff_role', true), '') not in ('sales', 'admin') then raise exception 'Sales does this.' using errcode = '42501'; end if;
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null or not app.lead_seen(l.owner_id) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.no_call = v_on then return jsonb_build_object('ok', true); end if;
  update app.lead set no_call = v_on, owner_id = coalesce(owner_id, p_staff) where id = l.id;
  perform app.note_add('lead', l.id, case when v_on then 'They asked us not to call. Write to them.' else 'They may be called again.' end, p_staff);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.lead_call_first(uuid, uuid), app.lead_call_first_check(uuid, uuid), app._lead_of_mail(text), app.lead_no_call(jsonb, uuid) from public, anon, authenticated;

select pg_temp.patch_fn('app.lead_email_send(uuid,jsonb)'::regprocedure, $o$  if not app.email_may_send(v_to, 'transactional') then$o$, $n$  perform app.lead_call_first_check(app._lead_of_mail(v_id), p_staff);
  if not app.email_may_send(v_to, 'transactional') then$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_do:booking_quote' then return app.quote_send(p);
    when 'staff_do:booking_info_ask' then return app.booking_info_ask(p);$o$, $n$    when 'staff_do:booking_quote', 'staff_do:booking_info_ask' then
      perform app.lead_call_first_check((select b.lead_id from app.slot_booking b where b.id = (p ->> 'id')::uuid), p_staff);
      return case p_name when 'booking_quote' then app.quote_send(p) else app.booking_info_ask(p) end;
    when 'staff_do:lead_no_call' then return app.lead_no_call(p, p_staff);$n$);
select pg_temp.patch_fn('app.call_target(jsonb)'::regprocedure, $o$  if v is null or v ->> 'phone' is null then$o$, $n$  if exists (select 1 from app.lead l left join app.slot_booking b on b.lead_id = l.id where l.no_call and (p ->> 'kind' = 'lead' and l.id = (p ->> 'id')::uuid or p ->> 'kind' = 'booking' and b.id = (p ->> 'id')::uuid)) then raise exception 'They asked us not to call. Write to them instead.' using errcode = 'P0001'; end if;
  if v is null or v ->> 'phone' is null then$n$);

-- what the pages and the app show in place of the email and the quote button
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$'owner_id', l.owner_id,$o$, $n$'owner_id', l.owner_id, 'no_call', l.no_call, 'call_first', app.lead_call_first(l.id, nullif(current_setting('app.staff_id', true), '')::uuid),$n$);
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$'lead_id', b.lead_id,$o$, $n$'lead_id', b.lead_id, 'call_first', case when b.status in ('requested', 'quoted') then app.lead_call_first(b.lead_id, nullif(current_setting('app.staff_id', true), '')::uuid) end,$n$);
select pg_temp.patch_fn('app.staff_advertiser(jsonb)'::regprocedure, $o$'person_only', a.person_only,$o$, $n$'person_only', a.person_only, 'call_first', app.lead_call_first(app._lead_of_mail('inbox:customer:' || a.id), nullif(current_setting('app.staff_id', true), '')::uuid),$n$);

update app.schema_marker set version = 196, applied_at = now();
