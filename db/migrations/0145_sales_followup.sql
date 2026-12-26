-- 0145 A form left unfinished is a lead, and the result of a call in one tap (almash REQ-112). See docs/changes/0145_sales_followup.md.
-- locks-ok: the locks last milliseconds: new columns without a rewrite, and one new row of legal text.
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

-- ---------------------------------------------------------------- a form left unfinished
alter table app.lead add column follow_up_at timestamptz;
create index lead_follow_up on app.lead (follow_up_at) where follow_up_at is not null;
create table app.lead_capture (
  id         uuid primary key default gen_random_uuid(),
  browser    uuid not null,
  form       text not null check (form ~ '^[a-z][a-z0-9_]{1,39}$'),
  about      text check (length(about) <= 200),
  name       text check (length(name) <= 80),
  email      text check (email ~ '^[^@[:space:]]+@[^@[:space:]]+$' and length(email) <= 254),
  phone      text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  visitor    text,                             -- the daily key of an address, for the limits only
  lead_id    uuid references app.lead (id) on delete cascade,
  made       boolean not null default false,   -- this row made that lead; another browser's contact only joined it
  retired    boolean not null default false,   -- closed because another person used the form or the lead was over: never sent
  created_at timestamptz not null default now(),
  typed_at   timestamptz not null default now(),
  sent_at    timestamptz,
  check (email is not null or phone is not null)
);
create unique index lead_capture_open on app.lead_capture (browser, form) where sent_at is null;
create index lead_capture_waiting on app.lead_capture (typed_at) where sent_at is null;
create index lead_capture_lead on app.lead_capture (lead_id);
alter table app.lead_capture enable row level security;
revoke all on app.lead_capture from public, anon, authenticated;

-- what staff read as the name of a form
create function app.lead_form_name(p_form text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case p_form when 'contact' then 'contact form' when 'estimate' then 'price estimate' when 'slot_request' then 'slot request' when 'place_lead' then 'search page form' when 'landing' then 'landing page form' else 'form' end $$;
create function app.lead_say(p_lead uuid, p_text text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.note (subject_kind, subject_id, body) values ('lead', p_lead, left(p_text, 2000));
  perform app.live_bump(array['leads']);
end $$;
-- the one follow-up To do of a lead; no title closes it. The title may name the person, so it goes when the lead goes
create function app.lead_todo(p_lead uuid, p_title text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.todo_close('lead_again', p_lead);
  if not exists (select 1 from app.lead where id = p_lead) then delete from app.todo where kind = 'lead_again' and subject_id = p_lead; delete from app.note where subject_kind = 'lead' and subject_id = p_lead; return; end if;
  if p_title is not null then perform app.todo_open('lead_again', p_lead, p_title, 'sales', '/staff/leads?lead=' || p_lead); end if;
end $$;
-- did this person write to us since, in any way?
create function app.lead_sent_since(p_email text, p_phone text, p_since timestamptz) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.lead l where l.source <> 'unfinished_form' and l.kind <> 'game' and l.created_at >= p_since and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)))) $$;
-- somebody who told us to stop writing is never a lead of ours for an unsent form
create function app.lead_quiet(p_email text, p_phone text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select not app.email_may_send(p_email, 'marketing') or coalesce((select c.status = 'withdrawn' from app.contact_consent c where c.email = app.email_norm(p_email, false) and c.brand_id = 'adrunners' and c.channel = 'email' order by c.at desc, c.id desc limit 1), false) $$;
-- the open lead of this person gets a line; else a new lead, which staff see at once and which opens a To do after half an hour
create function app.lead_open(p app.lead_capture) returns uuid language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid; p_email text := p.email; p_phone text := p.phone;
begin
  select l.id into v from app.lead l where l.status in ('new', 'contacted', 'qualified', 'quoted') and l.kind <> 'game' and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10))) order by l.created_at desc limit 1;
  if v is not null then
    perform app.lead_say(v, 'Began the ' || app.lead_form_name(p.form) || ' and did not send it.');
    return v;
  end if;
  insert into app.lead (name, email, phone, source, path, kind, brand_id, follow_up_at)
  values (p.name, p.email, p.phone, 'unfinished_form', p.about, 'unfinished', 'adrunners', now() + interval '30 minutes') returning id into v;
  perform app.lead_say(v, 'Left a contact in the ' || app.lead_form_name(p.form) || coalesce(' on ' || p.about, '') || ' and did not send it.');
  return v;
end $$;
-- they sent it after all, or wrote another way: the unfinished lead goes into the newer one, unless somebody works on it already
create function app.lead_form_sent(p_lead uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.lead; v_into uuid; p_email text; p_phone text;
begin
  select * into o from app.lead where id = p_lead for update;
  if o.source is distinct from 'unfinished_form' then return; end if;
  p_email := o.email; p_phone := o.phone;
  select l.id into v_into from app.lead l where l.id <> o.id and l.source <> 'unfinished_form' and l.kind <> 'game' and l.status in ('new', 'contacted', 'qualified', 'quoted') and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10))) order by l.created_at desc limit 1;
  perform app.lead_say(o.id, 'They wrote to us after all.');
  if o.status <> 'new' or o.last_contact_at is not null then return; end if;
  update app.lead set repeat_of = null where id = v_into and repeat_of = o.id;
  update app.lead set status = 'merged', repeat_of = v_into where id = o.id;
  perform app.lead_todo(o.id, null);
end $$;

-- what a person left in a form, as soon as they leave the field. One open row for each browser and form.
create function app.lead_typed(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_browser uuid := (p ->> 'browser')::uuid; c app.lead_capture; o app.lead_capture; v_other boolean := false; v_over boolean := false; v_saved boolean := false;
  v_name text := left(nullif(p ->> 'name', ''), 80); v_email text := lower(nullif(p ->> 'email', '')); v_phone text := nullif(p ->> 'phone', '');
begin
  if app.setting_int('unfinished_forms_on', 1) <> 1 then return jsonb_build_object('ok', false); end if;
  if v_email !~ '^[ -~]+$' then v_email := null; end if;   -- an address no mail server of ours can use
  if v_email is null and v_phone is null then return jsonb_build_object('ok', false); end if;
  -- another email, or another phone with no email that matches: another person, whose contact never mixes with the one before.
  -- The first one's row stands with its lead. A lead that is over is not opened again either: a new row starts.
  select * into o from app.lead_capture where browser = v_browser and form = p ->> 'form' and sent_at is null for update;
  if o.id is not null then
    v_other := case when v_email is not null and o.email is not null then v_email <> o.email else coalesce(v_phone <> o.phone, false) end;
    v_over := exists (select 1 from app.lead l where l.id = o.lead_id and l.status not in ('new', 'contacted', 'qualified', 'quoted'));
    if o.lead_id is not null and (v_other or v_over) then update app.lead_capture set sent_at = now(), retired = true where id = o.id; o := null; v_other := false; end if;
  end if;
  -- a new row: at most ten a day from one address and 300 a day in all, so nobody fills the list of leads
  if o.id is null and not ((nullif(p ->> 'visitor', '') is null or app.rate_check('lead_new:' || (p ->> 'visitor'), 10, '1 day')) and app.rate_check('lead_new', 300, '1 day')) then
    return jsonb_build_object('ok', false);
  end if;
  insert into app.lead_capture as t (browser, form, about, name, email, phone, visitor) values (v_browser, p ->> 'form', left(p ->> 'about', 200), v_name, v_email, v_phone, p ->> 'visitor')
  on conflict (browser, form) where sent_at is null do update set about = coalesce(excluded.about, t.about),
    name = case when v_other then excluded.name else coalesce(excluded.name, t.name) end, email = case when v_other then excluded.email else coalesce(excluded.email, t.email) end,
    phone = case when v_other then excluded.phone else coalesce(excluded.phone, t.phone) end, created_at = case when v_other then now() else t.created_at end, typed_at = now()
  returning * into c;
  -- already a lead: a corrected or added contact goes on it only when this browser alone made it and nobody has used the old one.
  -- Else it is a note: anyone can type the number or address of somebody else.
  if c.lead_id is not null then
    if c.made and not exists (select 1 from app.lead_capture x where x.lead_id = c.lead_id and x.browser <> v_browser) then
      update app.lead ld set name = coalesce(c.name, ld.name), email = coalesce(c.email, ld.email), phone = coalesce(c.phone, ld.phone) where ld.id = c.lead_id and ld.source = 'unfinished_form' and ld.status = 'new' and not (ld.last_contact_at is not null);
      v_saved := found;
    end if;
    if not v_saved and (c.email, c.phone) is distinct from (o.email, o.phone) then perform app.lead_say(c.lead_id, 'Typed in the ' || app.lead_form_name(c.form) || ' since, and not checked: ' || concat_ws(', ', c.name, c.email, c.phone) || '.'); end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;
-- the form went through: nobody follows up on it any more. A lead that another browser made, or left a contact on, stands.
create function app.lead_form_done(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.lead_capture;
begin
  update app.lead_capture set sent_at = now() where browser = (p ->> 'browser')::uuid and form = p ->> 'form' and sent_at is null returning * into c;
  if c.made and not exists (select 1 from app.lead_capture y where y.lead_id = c.lead_id and y.browser <> c.browser and y.sent_at is null) then perform app.lead_form_sent(c.lead_id); end if;
  return jsonb_build_object('ok', c.id is not null);
end $$;
-- the visitor chose the least: what this browser typed and did not send is deleted, and the lead that it alone made and nobody contacted
create function app.lead_forget(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_leads uuid[]; v_lead uuid;
begin
  with gone as (delete from app.lead_capture where browser = (p ->> 'browser')::uuid and (sent_at is null or retired) returning lead_id, made) select array_agg(distinct lead_id) into v_leads from gone where made;
  for v_lead in delete from app.lead o where o.id = any(v_leads) and o.source = 'unfinished_form' and o.status = 'new' and not o.last_contact_at is not null and not exists (select 1 from app.lead_capture y where y.lead_id = o.id and not y.retired and (y.sent_at is null or y.made or y.browser = (p ->> 'browser')::uuid)) returning o.id loop
    perform app.lead_todo(v_lead, null);
  end loop;
  return jsonb_build_object('ok', true);
end $$;
-- a person's data is erased: what they typed and never sent goes too, with the leads made of it
create function app.lead_erase(p_email text, p_phone text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_lead uuid;
begin
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 then p_phone := null; end if;   -- half a number would match everybody without one
  delete from app.lead_capture l where (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)));
  for v_lead in delete from app.lead l where l.source = 'unfinished_form' and (lower(l.email) = lower(p_email) or (p_phone is not null and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10))) returning l.id loop
    perform app.lead_todo(v_lead, null);
  end loop;
end $$;
-- The job, every five minutes. It sends nothing: a person writes or calls.
create function app.lead_follow(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.lead_capture; r record; v uuid; n_new integer := 0; n_todo integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('app.lead_follow', 0));
  -- 1. typed, left alone for ten minutes and not sent: a lead, unless the person wrote another way (a late save after "sent" counts)
  for c in select * from app.lead_capture where sent_at is null and lead_id is null and typed_at < p_now - interval '10 minutes' order by typed_at limit 200 for update skip locked loop
    begin   -- one row the rules refuse never stops the others
      if app.lead_quiet(c.email, c.phone) or app.lead_sent_since(c.email, c.phone, c.created_at - interval '10 minutes') then update app.lead_capture set sent_at = p_now where id = c.id; continue; end if;
      v := app.lead_open(c);
      update app.lead_capture t set lead_id = v, made = exists (select 1 from app.lead l where l.id = v and l.source = 'unfinished_form' and l.created_at = now()) and not exists (select 1 from app.lead_capture x where x.lead_id = v and x.made) where t.id = c.id; n_new := n_new + 1;
    exception when others then
      raise warning 'lead_follow: a typed form was left out (%)', sqlstate;
      update app.lead_capture set sent_at = p_now where id = c.id;
    end;
  end loop;
  -- 2. an unfinished form of a person who wrote another way since goes into the newer lead
  for r in select o.id from app.lead o where o.source = 'unfinished_form' and o.status = 'new' and not o.last_contact_at is not null and app.lead_sent_since(o.email, o.phone, o.created_at) loop perform app.lead_form_sent(r.id); end loop;
  -- 3. the follow-up is due: one open To do
  for r in update app.lead o set follow_up_at = null where o.follow_up_at <= p_now and o.status in ('new', 'contacted', 'qualified', 'quoted') returning o.id, o.source, coalesce(o.name, o.phone, o.email::text, 'no name') as who, o.last_contact_at is not null as again loop
    perform app.lead_todo(r.id, left(case when r.again then 'Contact this lead again: ' else 'Help them finish the form: ' end || r.who, 160)); n_todo := n_todo + 1;
  end loop;
  -- 4. nothing typed is kept longer than 90 days, nor a lead made of it that nobody contacted
  delete from app.lead_capture where typed_at < p_now - interval '90 days';
  for r in delete from app.lead o where o.source = 'unfinished_form' and o.created_at < p_now - interval '90 days' and not o.last_contact_at is not null and o.status not in ('contacted', 'qualified', 'quoted', 'won') and not exists (select 1 from app.lead_capture y where y.lead_id = o.id) returning o.id loop perform app.lead_todo(r.id, null); end loop;
  return jsonb_build_object('new', n_new, 'todos', n_todo);
end $$;
-- the To do is done when somebody made contact, or the lead is over
create function app.lead_todo_over() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if app._agent_undoing('app.lead', new.id::text) then return new; end if;   -- an Admin puts a change back: its day and its To do come back with it
  new.follow_up_at := null; perform app.lead_todo(new.id, null); return new;
end $$;
create trigger lead_todo_over before update of status, last_contact_at on app.lead for each row when (new.status is distinct from old.status or new.last_contact_at is distinct from old.last_contact_at) execute function app.lead_todo_over();
-- an undo of what an agent did is a line on the lead's history
create or replace function app._agent_undone(p_staff uuid, p_table text, p_id text, p_text text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p_table = 'app.lead' then
    perform app.lead_say(p_id::uuid, p_text);
  end if;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('lead_form_name', 'lead_say', 'lead_todo', 'lead_sent_since', 'lead_open', 'lead_form_sent', 'lead_typed', 'lead_form_done', 'lead_forget', 'lead_follow', 'lead_todo_over', 'lead_quiet', 'lead_erase') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  grant execute on function app.lead_typed(jsonb), app.lead_form_done(jsonb), app.lead_forget(jsonb), app.lead_follow(timestamptz) to service_role;
end $$;

-- ---------------------------------------------------------------- what the rest of the site does with it
insert into app.setting (key, value, label, section) values ('unfinished_forms_on', '1', 'Keep the contact a visitor typed in a form they did not send, as a lead (1 on, 0 off)', 'leads');
-- they sent us nothing: no text thanks them for a message, no answer is late, and no agent writes
select pg_temp.patch_fn('app.lead_text()'::regprocedure, $o$if v_phone is null or$o$, $n$if new.source = 'unfinished_form' or v_phone is null or$n$);
select pg_temp.patch_fn('app.leads_waiting()'::regprocedure, $o$where x.status = 'new' and$o$, $n$where x.source <> 'unfinished_form' and x.status = 'new' and$n$);
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, $o$from app.lead l where l.status = 'new'$o$, $n$from app.lead l where l.source <> 'unfinished_form' and l.status = 'new'$n$);
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$where l.status = 'new' and l.last_contact_at is null$o$, $n$where l.source <> 'unfinished_form' and l.status = 'new' and l.last_contact_at is null$n$);
select pg_temp.patch_fn('app.lead_heat(app.lead)'::regprocedure, $o$select 10, 'Sent a message' where$o$, $n$select 10, case when l.source = 'unfinished_form' then 'Left a form unfinished' else 'Sent a message' end where$n$);
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$'repeat_of_name',$o$, $n$'follow_up_at', l.follow_up_at, 'areas', case when l.status in ('new', 'contacted') and not exists (select 1 from app.slot_booking b where b.lead_id = l.id) then (select jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name) order by a.sort, a.name) from app.area a where a.active) end, 'repeat_of_name',$n$);

-- ---------------------------------------------------------------- the result of a call, in one tap
create function app.lead_outcome(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_said text := case p ->> 'result' when 'reached' then 'We talked' when 'no_answer' then 'No answer' when 'left_message' then 'Left a message' when 'later' then 'They asked us to call later' when 'lost' then 'Not interested' end;
  v_again integer := nullif(p ->> 'again', '')::integer;
begin
  if coalesce(current_setting('app.staff_role', true), '') not in ('sales', 'admin') then raise exception 'Sales does this.' using errcode = '42501'; end if;
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null or not app.lead_seen(l.owner_id) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.status not in ('new', 'contacted') then raise exception 'This lead is closed. Open it again first.' using errcode = 'P0001'; end if;
  if v_said is null then raise exception 'Say what came of the call.' using errcode = 'P0001'; end if;
  if v_again is not null and v_again not between 5 and 129600 then raise exception 'Choose a time within 90 days.' using errcode = 'P0001'; end if;
  perform app.note_add('lead', l.id, left('Called: ' || v_said || '.' || coalesce(E'\n' || nullif(btrim(p ->> 'note'), ''), ''), 2000), p_staff);
  update app.lead set status = case when p ->> 'result' = 'lost' then 'lost' else 'contacted' end, last_contact_at = now(), owner_id = coalesce(owner_id, p_staff) where id = l.id;
  if v_again is not null then update app.lead set follow_up_at = now() + make_interval(mins => v_again) where id = l.id; end if;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.lead_outcome(jsonb, uuid) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:lead_email' then$o$, $n$when 'staff_do:lead_outcome' then return app.lead_outcome(p, p_staff);
    when 'staff_do:lead_email' then$n$);

-- ---------------------------------------------------------------- a slot request straight from a lead that never sent the request form
create function app.lead_request(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; a app.area; v_adv uuid; b app.slot_booking; v_name text;
begin
  if coalesce(current_setting('app.staff_role', true), '') not in ('sales', 'admin') then raise exception 'Sales does this.' using errcode = '42501'; end if;
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null or not app.lead_seen(l.owner_id) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.status not in ('new', 'contacted') then raise exception 'This lead is closed. Open it again first.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.slot_booking x where x.lead_id = l.id) then raise exception 'This lead has a request already. Open it from the lead.' using errcode = 'P0001'; end if;
  select * into a from app.area where slug = p ->> 'area' and active;
  if a.id is null then raise exception 'Pick an area.' using errcode = 'P0001'; end if;
  v_name := coalesce(l.name, l.business_name, l.email, l.phone);
  v_adv := coalesce(l.advertiser_id, (select x.id from app.advertiser x where x.email = l.email), (select x.id from app.advertiser x where l.email is null and x.phone = l.phone order by x.created_at limit 1));
  if v_adv is null then insert into app.advertiser (business_name, contact_name, email, phone) values (l.business_name, v_name, l.email, l.phone) returning id into v_adv; end if;
  insert into app.slot_booking (advertiser_id, lead_id, area_id, slot_type_id, message, assignee_staff_id)
  values (v_adv, l.id, a.id, 'door_hanger', l.message, case when exists (select 1 from app.staff s where s.id = coalesce(l.owner_id, p_staff) and s.active and s.role in ('sales', 'admin')) then coalesce(l.owner_id, p_staff) end)
  returning * into b;
  update app.lead set advertiser_id = v_adv, status = 'contacted', owner_id = coalesce(owner_id, p_staff) where id = l.id;
  perform app.todo_close('lead_reply', l.id);
  perform app.todo_open('slot_request_reply', b.id, 'Send the quote for slot request ' || b.number, 'sales', '/staff/bookings/' || b.id, null, 1);
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', 'Slot request ' || b.number || ' made from a lead in ' || a.name, '/staff/bookings/' || b.id, p_staff::text);
  perform app.live_bump(array['leads', 'bookings', 'activity']);
  return jsonb_build_object('ok', true, 'id', b.id, 'number', b.number);
end $$;
revoke all on function app.lead_request(jsonb, uuid) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:lead_outcome' then$o$, $n$when 'staff_do:lead_request' then return app.lead_request(p, p_staff);
    when 'staff_do:lead_outcome' then$n$);

-- the reminder a visitor was promised about their slot request still goes: an unfinished form is no answer to it
select pg_temp.patch_fn('app.request_drafts_due()'::regprocedure, $o$where lower(l.email) = x.email and$o$, $n$where l.source <> 'unfinished_form' and lower(l.email) = x.email and$n$);
-- an undo puts back when we last wrote: today's date does not come over it
select pg_temp.patch_fn('app.lead_todos()'::regprocedure, $o$if new.status is distinct from old.status and new.status = 'contacted' then$o$, $n$if new.status is distinct from old.status and new.status = 'contacted' and not app._agent_undoing('app.lead', new.id::text) then$n$);

-- ---------------------------------------------------------------- an erased person's unfinished forms go too
select pg_temp.patch_fn('app.account_delete(uuid,jsonb)'::regprocedure, $o$  update app.lead set name = 'Deleted account',$o$, $n$  perform app.lead_erase(ad.email, ad.phone);
  update app.lead set name = 'Deleted account',$n$);

update app.schema_marker set version = 145, applied_at = now();
