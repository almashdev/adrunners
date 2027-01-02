-- 0205 who gets a lead, and when (REQ-150). See docs/changes/0203_people_round.md.
--   1. Waves: the salesperson of a returning advertiser, then all of Sales, then an Admin. A claim nobody used ends. One alert for a rush.
--   2. A missed call from a number nobody knows becomes a lead, once.
-- locks-ok: three columns without a rewrite; lead holds a few thousand rows at most.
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


-- 1. Waves -----------------------------------------------------------------------------------------------------------------------------
insert into app.setting (key, value, label, section, is_public) values
  ('lead_claim_minutes', '120', 'Minutes somebody keeps a lead they took without doing anything with it. Then it is open to everybody in Sales again (0 for always)', 'leads', false),
  ('lead_burst_count', '10', 'Leads within half an hour that count as a rush and alert Sales and Admins once (0 for never)', 'leads', false);
update app.setting set label = 'Minutes each step of a new lead lasts: first the salesperson of a returning advertiser, then everybody in Sales, then an Admin' where key = 'lead_unassigned_minutes';

-- offered_to: the salesperson a returning advertiser knows, who may take it before the others. offered_until: the end of that turn, and
-- after it (or without one) the moment the lead was offered to all of Sales. claimed_at: when the owner took it. Old rows have none.
alter table app.lead add column offered_to uuid references app.staff (id) on delete set null, add column offered_until timestamptz, add column claimed_at timestamptz;
create index lead_offered on app.lead (offered_to) where offered_to is not null;

create function app._lead_seller(l app.lead) returns uuid
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(nullif(current_setting('app.mail_writer', true), '')::uuid, (select x.who from (select b.assignee_staff_id as who, b.created_at as at from app.slot_booking b where b.advertiser_id = l.advertiser_id and b.lead_id is distinct from l.id
      union all select o.owner_id, o.created_at from app.lead o where o.advertiser_id = l.advertiser_id and o.id <> l.id) x
    join app.staff s on s.id = x.who and s.active and s.role in ('sales', 'admin') and not app._agent_is(s.id) order by x.at desc limit 1)) $$;

-- an alert of one rule to some of the people it is for
create function app._lead_tell_who(p_rule text, p_staff uuid, p_role text, p_title text, p_body text, p_url text) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  insert into app.alert (staff_id, code, tier, title, body, url, grp) select s.id, r.rule, r.tier, p_title, p_body, p_url, r.grp
    from app.alert_rule r join app.staff s on s.active and not app._agent_is(s.id) and (s.id = p_staff or p_role = any (r.who) and (s.role = p_role or p_role = 'admin' and s.owner)) where r.rule = p_rule and r.enabled;
  get diagnostics n = row_count;
  perform app.live_bump(array['alerts']);
  return n;
end $$;
create function app._lead_url(p_lead uuid) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select '/staff/bookings/' || b.id from app.slot_booking b where b.lead_id = p_lead order by b.created_at limit 1), '/staff/leads?lead=' || p_lead) $$;
create function app._lead_todo_to(p_lead uuid, p_who uuid) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.todo set assignee_staff_id = p_who where done_at is null and (kind = 'lead_reply' and subject_id = p_lead or kind = 'slot_request_reply' and subject_id in (select id from app.slot_booking where lead_id = p_lead)) $$;

-- a new lead is offered. Somebody has it already (it came by their page): as before, everybody of the rule hears it and the page keeps only them
create function app.lead_tell(p_lead uuid, p_title text, p_body text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_url text := app._lead_url(p_lead); v_who uuid;
begin
  select * into l from app.lead where id = p_lead;
  if l.owner_id is not null then
    perform app._lead_tell_who('lead_new', l.owner_id, 'admin', p_title, p_body, v_url);
    return;
  end if;
  v_who := app._lead_seller(l);
  if v_who is not null then
    update app.lead set offered_to = v_who, offered_until = app.text_hours(now()) + make_interval(mins => greatest(1, app.setting_int('lead_unassigned_minutes', 10))) where id = p_lead;
    perform app._lead_todo_to(p_lead, v_who);
    perform app._lead_tell_who('lead_new', v_who, null, p_title, concat_ws('. ', p_body, 'You know this advertiser, so you have it first'), v_url);
  else
    update app.lead set offered_until = now() where id = p_lead;
    if app._lead_tell_who('lead_new', null, 'sales', p_title, p_body, v_url) = 0 then perform app.alert_raise('lead_new', p_title, p_body, v_url); end if;   -- nobody in Sales: an Admin at once
  end if;
end $$;

-- who takes it: one person, and not before the turn of the one it is offered to is over
create function app.lead_claim() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.owner_id is not distinct from old.owner_id then return new; end if;
  if new.owner_id is not null and old.offered_to is not null and old.offered_until > now() and new.owner_id <> old.offered_to
     and current_setting('app.staff_role', true) = 'sales' and not app._agent_is(new.owner_id) then
    raise exception 'This lead is offered to % first, who knows this advertiser. It opens to everybody at %.', (select name from app.staff where id = old.offered_to), to_char(old.offered_until at time zone 'America/Toronto', 'FMHH12:MI am') using errcode = 'P0001';
  end if;
  new.claimed_at := case when new.owner_id is not null then now() end;
  if new.owner_id is not null then new.offered_to := null; end if;
  return new;
end $$;
create trigger lead_claim before update of owner_id on app.lead for each row execute function app.lead_claim();
-- Operations could take a lead over from a salesperson: only an Admin does
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$update app.lead set owner_id = p_staff where id = (p ->> 'id')::uuid and app.lead_seen(owner_id);$o$,
  $n$update app.lead set owner_id = p_staff where id = (p ->> 'id')::uuid and (owner_id is null or owner_id = p_staff or v_role = 'admin' or v_owner);$n$);

-- every five minutes: the turn of one person ends, and a lead somebody took and left opens again
create function app.lead_waves(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare l record; n_open integer := 0; n_back integer := 0; n_rush integer; v_keep integer := app.setting_int('lead_claim_minutes', 120); v_rush integer := app.setting_int('lead_burst_count', 10);
begin
  for l in select x.id, x.status, x.last_contact_at from app.lead x where x.offered_to is not null and x.owner_id is null and x.offered_until <= p_now order by x.offered_until limit 50 for update skip locked loop
    update app.lead set offered_to = null, offered_until = p_now where id = l.id;
    perform app._lead_todo_to(l.id, null);
    continue when l.status <> 'new' or l.last_contact_at is not null;
    if app._lead_tell_who('lead_new', null, 'sales', 'A lead is open to everybody in Sales', 'The first to take it has it.', app._lead_url(l.id)) = 0 then
      perform app.alert_raise('lead_new', 'A lead waits for a first answer', null, app._lead_url(l.id)); end if;
    n_open := n_open + 1;
  end loop;
  -- by day only, and never when something was done: a contact, a note, a booked call, a time to call again, a quote or a question
  if v_keep > 0 and app.text_hours(p_now) = p_now then
    for l in select x.id, x.owner_id, s.name from app.lead x join app.staff s on s.id = x.owner_id
      where x.status = 'new' and x.claimed_at <= p_now - make_interval(mins => v_keep) and x.last_contact_at is null and x.follow_up_at is null and x.wants is null and not app._agent_is(x.owner_id)
        and not exists (select 1 from app.call_booking c where c.lead_id = x.id and c.status = 'booked')
        and not exists (select 1 from app.slot_booking b where b.lead_id = x.id and (b.status <> 'requested' or b.quote_sent_at is not null or b.info_asked_at is not null))
        and not exists (select 1 from app.note n where n.at >= x.claimed_at and n.author = x.owner_id and (n.subject_kind = 'lead' and n.subject_id = x.id or n.subject_kind = 'slot_booking' and n.subject_id in (select b.id from app.slot_booking b where b.lead_id = x.id)))
      order by x.claimed_at limit 50 for update of x skip locked loop
      update app.lead set owner_id = null, offered_until = p_now where id = l.id;
      update app.slot_booking set assignee_staff_id = null where lead_id = l.id and assignee_staff_id = l.owner_id;
      perform app._lead_todo_to(l.id, null);
      perform app.alert_raise('lead_unassigned', 'A lead is open again', l.name || ' took it and nothing was done since. The first to take it has it.', app._lead_url(l.id));
      n_back := n_back + 1;
    end loop;
  end if;
  -- a rush: once, then quiet for six hours
  select count(*) into n_rush from app.lead x where x.created_at > p_now - interval '30 minutes' and x.source <> 'unfinished_form' and x.status <> 'spam';
  if v_rush > 0 and n_rush >= v_rush and not exists (select 1 from app.alert a where a.code = 'lead_burst' and a.created_at > p_now - interval '6 hours') then
    perform app.alert_raise('lead_burst', n_rush || ' leads came in within half an hour', 'Look at where they come from. A busy ad needs more people to call, and a form somebody misuses needs an Admin.', '/staff/leads');
  end if;
  return jsonb_build_object('opened', n_open, 'back', n_back);
end $$;
insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('lead_burst', 'A rush of leads in a short time', 'leads', '{admin,sales}', 'urgent', 'leads', 'Once for each rush. The number that counts as one is in Settings, Leads.');
-- the last step: nobody of Sales took it, so the Admins hear it too
select pg_temp.patch_fn('app.leads_waiting()'::regprocedure, $o$      and not exists (select 1 from app.alert a$o$, $n$      and x.offered_to is null and coalesce(x.offered_until, x.created_at) <= now() - make_interval(mins => greatest(1, app.setting_int('lead_unassigned_minutes', 10)))
      and not exists (select 1 from app.alert a$n$);
update app.alert_rule set hint = 'A returning advertiser goes to their own salesperson first, every other lead to all of Sales. An Admin hears it when nobody took it. Without anybody in Sales it goes to the Admins at once.' where rule = 'lead_new';

-- where leads come in
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$
    perform app.alert_raise('lead_new', 'New slot request ' || v_number, coalesce(v_area_name, 'Area to confirm'), '/staff/bookings/' || v_booking);$o$, '');
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$
    perform app.alert_raise('lead_new', 'New enquiry from the website', null, '/staff/leads?lead=' || v_lead);$o$, '');
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$  perform app.page_credit(v_lead, v_booking, p ->> 'page_ref');$o$, $n$  perform app.page_credit(v_lead, v_booking, p ->> 'page_ref');
  if v_booking is not null then perform app.lead_tell(v_lead, 'New slot request ' || v_number, coalesce(v_area_name, 'Area to confirm'));
  elsif not v_junk and v_wants is distinct from 'deliver' then perform app.lead_tell(v_lead, 'New enquiry from the website', null);
  end if;$n$);
select pg_temp.patch_fn('app.lead_call_team(app.lead)'::regprocedure, $o$perform app.alert_raise('lead_new', 'An enquiry waits for an answer', null, '/staff/leads?lead=' || l.id);$o$, $n$perform app.lead_tell(l.id, 'An enquiry waits for an answer', null);$n$);

-- the list says whose turn it is
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$'no_call', l.no_call,$o$, $n$'no_call', l.no_call, 'offered', case when l.owner_id is null and l.offered_until > now() then (select jsonb_build_object('name', f.name, 'until', l.offered_until, 'mine', f.id = nullif(current_setting('app.staff_id', true), '')::uuid) from app.staff f where f.id = l.offered_to) end,
      'keep_until', case when l.status = 'new' and l.last_contact_at is null and l.claimed_at is not null and l.follow_up_at is null and app.setting_int('lead_claim_minutes', 120) > 0 then l.claimed_at + make_interval(mins => app.setting_int('lead_claim_minutes', 120)) end,$n$);

-- 2. A missed call from a number nobody knows --------------------------------------------------------------------------------------------
create function app._phone_ours(p_phone text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from (select phone from app.distributor union all select phone from app.referral_partner union all select phone from app.supplier union all select phone from app.recruit_prospect
      union all select phone from app.waitlist union all select phone from app.chat_conversation union all select app.setting_text('phone')) x where app.phone_e164(x.phone) = p_phone) $$;
-- once for a number: with the lead it is somebody we know, and the next missed call is a call back
create function app.missed_caller(p_phone text, p_thread uuid, p_at timestamptz) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('missed_caller:' || p_phone, 0));
  if p_at < now() - interval '2 days' or (app.phone_person(p_phone) ->> 'known')::boolean or app._phone_ours(p_phone)
     or exists (select 1 from app.phone_thread t where t.id = p_thread and (t.marketing_opt_out or t.tagged_brand <> 'adrunners' or exists (select 1 from app.phone_call c where c.thread_id = t.id and (c.direction = 'out' or c.answered_at is not null) and c.started_at > p_at)))
     or exists (select 1 from app.text_stop x where x.phone_key = app.text_stop_key(p_phone)) then return null; end if;
  insert into app.lead (phone, message, source, source_label, brand_id, kind) values (p_phone, 'They called and nobody answered.', 'missed_call', 'Phone', 'adrunners', 'missed_call') returning id into v;
  perform app.todo_open('lead_reply', v, 'Call back a new number', 'sales', '/staff/leads?lead=' || v, null, 1);
  perform app.lead_tell(v, 'Missed call from a new number', 'Call them back from the lead.');
  insert into app.activity (kind, summary, url) values ('lead', 'Missed call from a new number', '/staff/leads');
  perform app.live_bump(array['leads', 'activity']);
  return v;
end $$;
select pg_temp.patch_fn('app.phone_event(jsonb)'::regprocedure, $o$      perform app.alert_raise('missed_call', 'Missed call from ' || coalesce(v_name, 'a known number'), null, '/staff/phone?thread=' || v_thread);
    end if;$o$, $n$      perform app.alert_raise('missed_call', 'Missed call from ' || coalesce(v_name, 'a known number'), null, '/staff/phone?thread=' || v_thread);
    elsif v_dir = 'in' and coalesce((p ->> 'missed')::boolean, false) and not v_known and app.setting_bool('missed_call_todo', true) then perform app.missed_caller(v_phone, v_thread, v_at);
    end if;$n$);
-- the lead and its To do stand for the call: the same call sent twice, or a second try, opens no second To do
select pg_temp.patch_fn('app.phone_event(jsonb)'::regprocedure, $o$coalesce((p ->> 'missed')::boolean, false) and v_known and app.setting_bool('missed_call_todo', true) then$o$, $n$coalesce((p ->> 'missed')::boolean, false) and v_known and app.setting_bool('missed_call_todo', true)
       and not exists (select 1 from app.lead l join app.todo t on t.kind = 'lead_reply' and t.subject_id = l.id and t.done_at is null where l.source = 'missed_call' and l.phone = v_phone) then$n$);
update app.setting set label = 'A missed call opens a To do. From a number we do not know it becomes a lead, once for each number' where key = 'missed_call_todo';
-- nobody is texted for it: they left no message
select pg_temp.patch_fn('app.lead_text()'::regprocedure, $o$if new.source = 'unfinished_form' or$o$, $n$if new.source in ('unfinished_form', 'missed_call') or$n$);
-- the call itself is on Unanswered, so its lead is not listed a second time
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, $o$where l.source <> 'unfinished_form' and l.status = 'new'$o$, $n$where l.source <> 'unfinished_form' and not (l.source = 'missed_call' and l.created_at > now() - interval '3 days') and l.status = 'new'$n$);

-- one answer to several people (0204) leaves out a lead that is a colleague's turn
select pg_temp.patch_fn('app.answer_batch(uuid)'::regprocedure, $o$then 'A colleague has this lead'$o$, $n$then 'A colleague has this lead'
        when w.role = 'sales' and d.owner_id is null and d.offered_to <> p_staff and d.offered_until > now() then 'A colleague has it first'$n$);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_lead_seller', '_lead_tell_who', '_lead_url', '_lead_todo_to', 'lead_tell', 'lead_claim', 'lead_waves', '_phone_ours', 'missed_caller') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function app.lead_waves(timestamptz) to service_role;   -- the minute tick

update app.schema_marker set version = 203, applied_at = now();
