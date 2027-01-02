-- 0198 Outreach to people who could deliver for us or send businesses our way (almash REQ-150). See docs/changes/0198_recruit_outreach.md.
--   1. A list of people, delivery companies and business partners, kept by Operations and Admin: by hand or pasted, each with the place the address was published.
--   2. The message is written from our template for each one. An Admin reads, changes and approves it: nothing goes without that.
--   3. Approved messages leave through the normal outbox, a few a day, once each and one short reminder at most, with one-click unsubscribe.
--      The stop lists of email and text both count. Off until an Admin switches it on (recruit_mail_on).
--   4. An answer by email marks the row, stops the reminder and opens a To do for Operations.
-- Nothing is sent and nobody is added here.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_recruit_outreach.sql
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

create table app.recruit_prospect (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('person', 'company', 'partner')),
  name        text not null check (length(btrim(name)) between 1 and 120),
  email       text unique check (email = lower(btrim(email)) and email ~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' and length(email) <= 200),
  phone       text check (length(phone) <= 40),
  area        text check (length(area) <= 80),
  source      text not null check (length(btrim(source)) between 5 and 300),
  note        text check (length(note) <= 1000),
  status      text not null default 'to_contact' check (status in ('to_contact', 'contacted', 'replied', 'joined', 'not_interested', 'do_not_contact')),
  status_at   timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  created_by  uuid references app.staff(id) on delete set null,
  subject     text check (length(subject) between 3 and 150),
  body        text check (length(body) between 20 and 3000),
  approved_by uuid references app.staff(id) on delete set null,
  approved_at timestamptz,
  sent_at     timestamptz,
  followed_at timestamptz,
  replied_at  timestamptz,
  check (email is not null or phone is not null),
  check ((approved_at is null) = (body is null) and (approved_at is null) = (subject is null)),
  check (sent_at is null or approved_at is not null),
  check (followed_at is null or sent_at is not null)
);
comment on column app.recruit_prospect.source is 'Where the address is published for business contact. Canadian anti-spam rules: no source, no email.';
comment on column app.recruit_prospect.body is 'The exact words an Admin approved.';
create index recruit_prospect_status on app.recruit_prospect (status, created_at desc);
create index recruit_prospect_created_by on app.recruit_prospect (created_by);
create index recruit_prospect_approved_by on app.recruit_prospect (approved_by);
alter table app.recruit_prospect enable row level security;

insert into app.setting (key, value, label, section) values
  ('recruit_mail_on', 'false', 'Outreach: approved messages to possible distributors and partners go out', 'runs'),
  ('recruit_mail_daily', '10', 'Outreach: the most messages in one day, the reminders counted', 'runs'),
  ('recruit_follow_days', '7', 'Outreach: days without an answer before the one short reminder (0 for none)', 'runs') on conflict (key) do nothing;
insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('recruit_reply', 'Somebody answered our outreach', 'runs', array['admin', 'ops'], 'normal', 'runs', 'Answer them from the inbox, then set what came of it.') on conflict (rule) do nothing;

/* The words we start from. An Admin changes them before they approve. */
create function app._recruit_words(r app.recruit_prospect) returns jsonb language sql immutable set search_path = app, pg_temp as $$
  select case r.kind
    when 'partner' then jsonb_build_object('subject', 'A referral fee for the businesses you send us', 'body', E'Hello ' || r.name || E',\n\nWe are AdRunners. We deliver door hangers and flyers for local businesses' || coalesce(' in ' || nullif(btrim(r.area), ''), '') || E', on planned runs with photo proof.\n\nYour customers may ask you how to reach the homes around them. Send them to us with your own code, and we pay you a fee for each slot that is delivered and paid.\n\nIt costs nothing and there is no contract to keep. Would you like a code? Answer this email and a person sets it up with you.')
    when 'company' then jsonb_build_object('subject', 'Delivery runs for your team', 'body', E'Hello ' || r.name || E',\n\nWe are AdRunners. We plan door hanger and flyer runs for local businesses' || coalesce(' in ' || nullif(btrim(r.area), ''), '') || E', and we look for a delivery team that can take routes from us.\n\nEach route comes with its map, its number of doors and the days to do it in. You accept the ones that suit you. We pay by the door, on a statement you can read at any time.\n\nDo you take on work like this? Answer this email with the areas you cover and we send you the details.')
    else jsonb_build_object('subject', 'Paid delivery routes near you', 'body', E'Hello ' || r.name || E',\n\nWe are AdRunners. We deliver door hangers and flyers for local businesses' || coalesce(' in ' || nullif(btrim(r.area), ''), '') || E', and we look for people to walk our routes.\n\nYou see the map, the doors and the days first, and you accept only the routes you want. You take photos on your phone as you go. We pay by the door, on a statement you can read at any time.\n\nWould you like to try one route? Answer this email and a person tells you more.') end $$;

create function app._recruit_today() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select (select count(*) from app.recruit_prospect where (sent_at at time zone 'America/Toronto')::date = app.today())::int + (select count(*) from app.recruit_prospect where (followed_at at time zone 'America/Toronto')::date = app.today())::int $$;

create function app.outreach_read(p jsonb default '{}') returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('recruit_mail_on', false), 'daily', app.setting_int('recruit_mail_daily', 10), 'follow_days', app.setting_int('recruit_follow_days', 7), 'sent_today', app._recruit_today(),
    'ready', app.own_address() is not null and nullif(app.setting_text('mail_address'), '') is not null,
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'name', r.name, 'email', r.email, 'phone', r.phone, 'area', r.area, 'source', r.source, 'note', r.note, 'status', r.status, 'created_at', r.created_at, 'added_by', s.name,
        'approved_at', r.approved_at, 'approved_by', a.name, 'sent_at', r.sent_at, 'followed_at', r.followed_at, 'replied_at', r.replied_at, 'lead_id', case when r.replied_at is not null then (select l.id from app.lead l where lower(btrim(l.email)) = r.email order by l.created_at desc limit 1) end,
        'stopped', r.email is not null and not app.email_may_send(r.email, 'marketing'),
        'message', case when r.approved_at is not null then jsonb_build_object('subject', r.subject, 'body', r.body) else app._recruit_words(r) end) order by case r.status when 'replied' then 0 when 'to_contact' then 1 when 'contacted' then 2 else 3 end, r.created_at desc, r.id), '[]')
      from (select * from app.recruit_prospect order by case status when 'replied' then 0 when 'to_contact' then 1 when 'contacted' then 2 else 3 end, created_at desc, id limit 500) r left join app.staff s on s.id = r.created_by left join app.staff a on a.id = r.approved_by)) $$;

/* One line for each: a name, an email, a phone and an area, in any order, with commas between them. The source and the promise count for the whole list. */
create function app.outreach_add(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_kind text := p ->> 'kind'; v_source text := nullif(btrim(regexp_replace(left(p ->> 'source', 300), '\s+', ' ', 'g')), ''); v_line text; v_part text; r app.recruit_prospect; n int := 0; v_had int := 0; v_bad text[] := '{}'; v_lines text[];
begin
  if coalesce(v_kind, '') not in ('person', 'company', 'partner') then raise exception 'Choose who they are.' using errcode = 'P0001'; end if;
  if length(coalesce(v_source, '')) < 5 then raise exception 'Say where the address is published, for example the web page. Without it we may not write to them.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'published', '') not in ('true', 'on') then raise exception 'Confirm that the address is published for business contact. Without that we may not write to them.' using errcode = 'P0001'; end if;
  v_lines := array(select x from regexp_split_to_table(left(coalesce(p ->> 'list', ''), 20000), '\r?\n') x where btrim(x, E' \t,;') <> '');
  if cardinality(v_lines) = 0 then raise exception 'Write at least one person: a name with an email address or a phone number.' using errcode = 'P0001'; end if;
  if cardinality(v_lines) > 200 then raise exception 'Add up to 200 lines at a time.' using errcode = 'P0001'; end if;
  foreach v_line in array v_lines loop
    r := null;
    for v_part in select btrim(x) from regexp_split_to_table(v_line, '[,;\t]') x loop
      if v_part = '' then continue;
      elsif v_part like '%@%' and r.email is null then r.email := lower(v_part);
      elsif v_part ~ '^[+0-9(][0-9 ().+x-]{6,}$' and r.phone is null then r.phone := left(v_part, 40);
      elsif r.name is null then r.name := left(v_part, 120);
      elsif r.area is null then r.area := left(v_part, 80);
      end if;
    end loop;
    if r.name is null or (r.email is null and r.phone is null) or r.email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' or length(r.email) > 200 then v_bad := v_bad || left(v_line, 60); continue; end if;
    -- on the list already (also when they said no), or working with us already
    if exists (select 1 from app.recruit_prospect x where x.email = r.email or (r.email is null and app.text_stop_key(x.phone) = app.text_stop_key(r.phone)))
      or exists (select 1 from app.distributor x where lower(btrim(x.email)) = r.email) or exists (select 1 from app.referral_partner x where lower(btrim(x.email)) = r.email) then v_had := v_had + 1; continue; end if;
    insert into app.recruit_prospect (kind, name, email, phone, area, source, note, created_by) values (v_kind, r.name, r.email, r.phone, r.area, v_source, nullif(btrim(left(p ->> 'note', 1000)), ''), p_staff);
    n := n + 1;
  end loop;
  if n = 0 and cardinality(v_bad) > 0 then raise exception 'Nobody was added. Each line needs a name with an email address or a phone number. Look at: %', v_bad[1] using errcode = 'P0001'; end if;
  perform app.live_bump(array['outreach']);
  return jsonb_build_object('ok', true, 'message', concat_ws(' ', case n when 0 then 'Nobody new.' when 1 then 'One added.' else n || ' added.' end, case when v_had > 0 then v_had || ' were on the list or work with us already.' end,
    case when cardinality(v_bad) > 0 then cardinality(v_bad) || ' lines did not read: ' || array_to_string(v_bad[1:3], ' / ') end));
end $$;

create function app.outreach_act(p jsonb, p_staff uuid, p_admin boolean) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.recruit_prospect; v_what text := p ->> 'what'; v_subject text := btrim(regexp_replace(coalesce(p ->> 'subject', ''), '\s+', ' ', 'g')); v_body text := btrim(replace(coalesce(p ->> 'body', ''), E'\r', '')); n int;
begin
  if v_what in ('approve', 'approve_all', 'hold') and not p_admin then raise exception 'An Admin approves what we send.' using errcode = '42501'; end if;
  if v_what = 'approve_all' then
    update app.recruit_prospect x set subject = app._recruit_words(x) ->> 'subject', body = app._recruit_words(x) ->> 'body', approved_by = p_staff, approved_at = now()
     where x.status = 'to_contact' and x.approved_at is null and x.email is not null and x.kind = p ->> 'kind';
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Nobody waits for an approval here.' using errcode = 'P0001'; end if;
    perform app.live_bump(array['outreach']);
    return jsonb_build_object('ok', true, 'message', n || ' approved.');
  end if;
  select * into r from app.recruit_prospect where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'That person is not on the list.' using errcode = 'P0001'; end if;
  case v_what
    when 'approve' then
      if r.status <> 'to_contact' or r.sent_at is not null then raise exception 'We wrote to them already.' using errcode = 'P0001'; end if;
      if r.email is null then raise exception 'They have no email address. Call them.' using errcode = 'P0001'; end if;
      if length(v_subject) not between 3 and 150 then raise exception 'Write a subject of up to 150 characters.' using errcode = 'P0001'; end if;
      if length(v_body) not between 20 and 3000 then raise exception 'Write a message of 20 to 3,000 characters.' using errcode = 'P0001'; end if;
      update app.recruit_prospect set subject = v_subject, body = v_body, approved_by = p_staff, approved_at = now() where id = r.id;
    when 'hold' then
      if r.sent_at is not null then raise exception 'We wrote to them already.' using errcode = 'P0001'; end if;
      update app.recruit_prospect set subject = null, body = null, approved_by = null, approved_at = null where id = r.id;
    when 'note' then update app.recruit_prospect set note = nullif(btrim(left(p ->> 'note', 1000)), '') where id = r.id;
    when 'remove' then
      if r.sent_at is not null or r.status <> 'to_contact' then raise exception 'We were in contact with them, so the row stays. Set what came of it.' using errcode = 'P0001'; end if;
      delete from app.recruit_prospect where id = r.id;
    when 'contacted', 'replied', 'joined', 'not_interested', 'do_not_contact' then
      if r.status = 'do_not_contact' then raise exception 'They asked us not to contact them. That stays.' using errcode = 'P0001'; end if;
      perform app._recruit_set(r.id, v_what);
    else raise exception 'Choose what to do.' using errcode = 'P0001';
  end case;
  perform app.live_bump(array['outreach']);
  return jsonb_build_object('ok', true);
end $$;

create function app._recruit_set(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text;
begin
  update app.recruit_prospect set status = p_status, status_at = now(), replied_at = case when p_status = 'replied' then coalesce(replied_at, now()) else replied_at end where id = p_id returning email into v_email;
  if p_status <> 'replied' then perform app.todo_close('recruit_reply', p_id); end if;
  if p_status = 'do_not_contact' and v_email is not null then perform app.email_suppress(v_email, 'unsubscribe'); end if;
  perform app.live_bump(array['outreach']);
end $$;

/* Who gets a message now: the reminders first. Nobody while it is off, outside working hours or when the day is full. */
create function app.recruit_next(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v timestamp := p_now at time zone 'America/Toronto'; v_days int := app.setting_int('recruit_follow_days', 7); v_room int;
begin
  -- they stopped our email or texts, or they are with us already: said before anything goes
  perform app._recruit_set(r.id, 'do_not_contact') from app.recruit_prospect r where r.status in ('to_contact', 'contacted') and r.email is not null and exists (select 1 from app.email_suppression s where s.address = app.email_norm(r.email, false)) ;
  perform app._recruit_set(r.id, 'do_not_contact') from app.recruit_prospect r where r.status in ('to_contact', 'contacted') and r.email is not null and app.email_texted_stop(r.email);
  perform app._recruit_set(r.id, 'joined') from app.recruit_prospect r where r.status in ('to_contact', 'contacted') and r.email is not null
    and (exists (select 1 from app.distributor d where lower(btrim(d.email)) = r.email) or exists (select 1 from app.referral_partner d where lower(btrim(d.email)) = r.email));
  if not app.setting_bool('recruit_mail_on', false) or extract(isodow from v) > 5 or extract(hour from v) not between 9 and 16 then return '[]'; end if;
  v_room := least(app.setting_int('recruit_mail_daily', 10), 50) - app._recruit_today();
  if v_room <= 0 then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'name', q.name, 'email', q.email, 'step', q.step, 'subject', q.subject, 'body', q.body)), '[]') from (
    select r.id, r.kind, r.name, r.email, r.subject, r.body, case when r.sent_at is null then 1 else 2 end as step from app.recruit_prospect r
     where r.email is not null and r.approved_at is not null and (r.status = 'to_contact' and r.sent_at is null
       or r.status = 'contacted' and r.sent_at is not null and r.followed_at is null and r.replied_at is null and v_days > 0 and r.sent_at < p_now - make_interval(days => v_days)
         -- the reminder never overtakes a first message that still waits in the outbox
         and not exists (select 1 from app.notification_outbox o where o.dedupe_key = 'recruit:' || r.id || ':1' and o.status = 'queued'))
     order by r.sent_at nulls last, r.approved_at, r.id limit v_room) q);
end $$;

/* Puts one message in the outbox. Everything is asked again under the lock, so a row changed in between is left alone. */
create function app.recruit_queue(p_id uuid, p_step integer, p_subject text, p_html text, p_text text, p_unsubscribe text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.recruit_prospect;
begin
  perform pg_advisory_xact_lock(hashtextextended('recruit_mail', 0));
  select * into r from app.recruit_prospect where id = p_id for update;
  if not app.setting_bool('recruit_mail_on', false) or r.approved_at is null or r.email is null or coalesce(p_unsubscribe, '') !~ '^https?://' or app._recruit_today() >= least(app.setting_int('recruit_mail_daily', 10), 50)
    or not app.email_may_send(r.email, 'marketing') or not (p_step = 1 and r.status = 'to_contact' and r.sent_at is null or p_step = 2 and r.status = 'contacted' and r.sent_at is not null and r.followed_at is null and r.replied_at is null) then return false; end if;
  perform app.email_queue(r.email, 'recruit_outreach', p_subject, p_html, p_text, 'marketing', p_unsubscribe, 'recruit:' || r.id || ':' || p_step);
  if p_step = 1 then update app.recruit_prospect set sent_at = now() where id = r.id; perform app._recruit_set(r.id, 'contacted');
  else update app.recruit_prospect set followed_at = now() where id = r.id; perform app.live_bump(array['outreach']); end if;
  return true;
end $$;

/* An email came in from somebody we wrote to. "Stop" in any words we know ends it. */
create function app.recruit_replied(p_from text, p_words text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.recruit_prospect;
begin
  select * into r from app.recruit_prospect where email = lower(btrim(p_from)) and sent_at is not null and status in ('contacted', 'replied', 'not_interested') for update;
  if r.id is null then return; end if;
  if btrim(coalesce(p_words, '')) ~* '^(please )?(stop|unsubscribe|remove me|take me off|do not (contact|email|write)|don''?t (contact|email|write))\M' then perform app._recruit_set(r.id, 'do_not_contact'); return; end if;
  if r.status <> 'replied' then
    perform app._recruit_set(r.id, 'replied');
    perform app.alert_raise('recruit_reply', r.name || ' answered our outreach', null, '/staff/outreach?id=' || r.id || '#p-' || r.id);
  end if;
  perform app.todo_open('recruit_reply', r.id, 'Answer ' || r.name || ', who replied to our outreach', 'ops', '/staff/outreach?id=' || r.id || '#p-' || r.id, null, 1);
end $$;
revoke all on function app._recruit_words(app.recruit_prospect), app.outreach_read(jsonb), app._recruit_today(), app.outreach_add(jsonb, uuid), app.outreach_act(jsonb, uuid, boolean), app._recruit_set(uuid, text), app.recruit_next(timestamptz),
  app.recruit_queue(uuid, integer, text, text, text, text), app.recruit_replied(text, text) from public, anon, authenticated;
grant execute on function app.recruit_next(timestamptz), app.recruit_queue(uuid, integer, text, text, text, text) to service_role;

select pg_temp.patch_fn('app.inbox_mail_in(jsonb)'::regprocedure, $o$  perform app.live_bump(array['messages']);
  return m.status;$o$, $n$  if not v_machine then perform app.recruit_replied(v_from, coalesce(m.words, m.body)); end if;
  perform app.live_bump(array['messages']);
  return m.status;$n$);
-- their answer is for Operations, not a new enquiry for Sales
select pg_temp.patch_fn('app._mail_lead(text,text,text,text)'::regprocedure, $o$insert into app.lead (name, email, message, source, kind, brand_id, status) values ($o$, $n$insert into app.lead (wants, name, email, message, source, kind, brand_id, status) values ((select 'deliver' from app.recruit_prospect r where r.email = lower(btrim(p_from)) and r.kind <> 'partner' and r.sent_at is not null), $n$);
-- and it opens one To do, the one of the row (app.recruit_replied)
select pg_temp.patch_fn('app._mail_lead(text,text,text,text)'::regprocedure, $o$    perform app.lead_call_team(l);$o$, $n$    if not exists (select 1 from app.recruit_prospect r where r.email = lower(btrim(p_from)) and r.sent_at is not null and r.status in ('contacted', 'replied', 'not_interested')) then perform app.lead_call_team(l); end if;$n$);
-- switched off, what already waits in the outbox does not leave either
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$send_after <= now() and (claimed_at is null$o$,
  $n$send_after <= now() and (code is distinct from 'recruit_outreach' or app.setting_bool('recruit_mail_on', false)) and (claimed_at is null$n$);
-- a STOP texted from the number on the row counts for their email too
select pg_temp.patch_fn('app.text_stop_phones(text)'::regprocedure, $o$  select phone from app.supplier where$o$, $n$  select phone from app.recruit_prospect where email = lower(btrim(p_email)) and phone is not null
  union all
  select phone from app.supplier where$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'admin_do:distributor_first'$o$, $n$    when 'ops_read:outreach' then return app.outreach_read(p);
    when 'ops_do:outreach_add' then return app.outreach_add(p, p_staff);
    when 'ops_do:outreach_act' then return app.outreach_act(p, p_staff, v_owner or v_role = 'admin');
    when 'admin_do:distributor_first'$n$);

update app.schema_marker set version = 198, applied_at = now();
