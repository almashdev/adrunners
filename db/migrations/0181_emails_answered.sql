-- 0181 Every email to a desk is answered like a form, and a new lead is taken in a minute (platform REQ-142). See docs/changes/0181_emails_answered.md.
-- from the kit's sql/mail-answer.sql.tmpl, then this business's own tables. It stands on the one inbox (0179), which keeps the emails themselves.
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

-- Every email a customer sends is answered like a form (REQ-142): it becomes a lead, and code, the website's AI, an agent and then a person
-- answer it. app.lead as in signals.sql.tmpl. Apply after inbound-mail, role-agents and agents-always-answer, with pg_temp.patch_fn (patch-fn.sql.tmpl) in front. Then write
-- app._mail_lead again with the brand's own lead table. The door (src/mail-in/route.ts) says what they wrote now ("words") and why an email
-- needs no answer ("why": a newsletter, a receipt, a pitch).
-- Each email is its own lead: words added to one that an agent is answering would be missed. The answer goes to the address of the lead, so
-- somebody who pretends to be a customer never reads it. An order named from another address is kept from the answer.
alter table app.inbound_mail add column if not exists lead_id uuid references app.lead (id) on delete cascade, add column if not exists why text check (length(why) <= 40);
create index if not exists inbound_mail_lead on app.inbound_mail (lead_id);
create index inbound_mail_from on app.inbound_mail (from_address, created_at desc);

-- the business writes this again: a new lead that nobody has answered, from an email. note: which order or booking of theirs it names, for the desk
create function app._mail_lead(p_from text, p_name text, p_words text, p_note text) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$ begin raise exception 'write app._mail_lead for this business'; end $$;

-- app.inbound_mail_clean stays the inbox's own: an email of a lead goes with its lead

create function app._mail_desk(p_message text, p jsonb) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare m app.inbound_mail; v_why text := nullif(btrim(p ->> 'why'), ''); v_today integer; v_note text; v_item text; v_other boolean; v_words text := btrim(coalesce(nullif(btrim(p ->> 'words'), ''), p ->> 'body', ''));
begin
  select * into m from app.inbound_mail where message_id = p_message for update;
  perform app.inbound_mail_clean();
  -- a customer we know is answered whatever words they use; a machine never is
  if v_why is not null and (not m.known or v_why in ('automatic', 'code', 'bank')) then
    update app.inbound_mail set status = case when v_why = 'automatic' then 'system' else 'set aside' end, why = v_why, person = null, item = null, how = null, filed_at = null where id = m.id;
    return case when v_why = 'automatic' then 'system' else 'set aside' end;
  end if;
  select count(*) into v_today from app.inbound_mail where from_address = m.from_address and lead_id is not null and created_at > now() - interval '1 day';
  -- two machines that answer each other
  if v_today >= 20 then update app.inbound_mail set status = 'set aside', why = 'too many' where id = m.id; return 'set aside'; end if;
  -- which of our numbers they name, in the subject or in their words: theirs is opened first, somebody else's is kept from them
  with t as (select array_agg(q.person) as people from app._mail_people(m.from_address) q),
  n as (select x.item, x.number, x.person = any (t.people) or exists (select 1 from unnest(t.people) u(person), app._mail_open(u.person) o where o.number = x.number) as theirs
          from t, unnest(app._mail_numbers(m.subject || ' ' || v_words)) k(number), app._mail_items(k.number, null) x)
  select concat_ws(' ', case when bool_or(theirs is not true) then 'They name a number of ours, but their address is not the one on it: tell them nothing about it and ask them to write from the address they gave us.' end,
      'They name ' || string_agg(number, ' and ' order by number) filter (where theirs) || '. Open it first.'), min(item) filter (where theirs), bool_or(theirs is not true)
    into v_note, v_item, v_other from n;
  if v_item is null and not coalesce(v_other, false) and m.person is not null then
    select 'We know this address.' || coalesce(' Theirs: ' || string_agg(x.number, ', ') || '.', '') into v_note from app._mail_open(m.person) x;
  end if;
  m.lead_id := app._mail_lead(m.from_address, m.from_name, left(case when m.subject <> '' and m.subject !~* '^\s*(re|aw|fwd?|tr)\s*:' then m.subject || E'\n\n' else '' end || v_words, 4000), concat_ws(' ', 'This came by email. An address is no proof of who wrote: answer, and change nothing that was agreed.', nullif(v_note, '')));
  update app.inbound_mail set lead_id = m.lead_id, item = v_item, status = 'filed', how = coalesce(how, 'address'), filed_at = coalesce(filed_at, now()) where id = m.id;
  -- more than eight in one day: a person reads on
  if v_today >= 8 then insert into app.agent_person_only (conv) values ('lead:' || m.lead_id) on conflict do nothing; end if;
  return 'filed';
end $$;

-- the business writes this again: the open orders or bookings of one customer (the keys of app._mail_people), newest first, five at most
create function app._mail_open(p_person text) returns table (number text)
language sql stable set search_path = app, pg_temp as $$ select null::text where false $$;

select pg_temp.patch_fn('app.inbound_mail_take(jsonb)'::regprocedure, '  return m.status;', $n$  return app._mail_desk(left(p ->> 'message_id', 300), p);$n$);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_mail_lead', '_mail_desk', '_mail_open') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ---- this business's own tables
create or replace function app._mail_open(p_person text) returns table (number text)
language sql stable set search_path = app, pg_temp as $$
  select b.number from app.slot_booking b where 'customer:' || b.advertiser_id = p_person and b.status in ('requested', 'quoted', 'booked', 'artwork_ok', 'printed') order by b.created_at desc limit 5 $$;
create or replace function app._mail_lead(p_from text, p_name text, p_words text, p_note text) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead;
begin
  -- no advertiser is made of a stranger, and no consent to marketing comes with an email
  insert into app.lead (name, email, message, source, kind, brand_id, status) values (left(coalesce(nullif(btrim(p_name), ''), split_part(p_from, '@', 1)), 120), p_from, p_words, 'email', 'contact', 'adrunners', case when app.message_junk(p_words) then 'spam' else 'new' end) returning * into l;
  perform app.lead_say(l.id, p_note);
  if l.status = 'new' then
    perform app.lead_call_team(l);
    insert into app.activity (kind, summary, url) values ('lead', 'Somebody wrote an email to us', '/staff/leads?lead=' || l.id);
  end if;
  perform app.live_bump(array['leads', 'activity']);
  return l.id;
end $$;
-- a new lead waits one minute for an agent, not ten
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$app._agent_settle('10 minutes')$o$, $n$app._agent_settle('1 minute')$n$);
-- the inbox: an email with a lead is the conversation of that lead. When it answers, from the address we wrote to, an email of ours, it belongs to the conversation
-- that email was in (the page of the advertiser, a chat, an older lead). An email of a lead that a seller has is not shown to the other sellers
select pg_temp.patch_fn('app._inbox_mails(text[])'::regprocedure, $o$m.conv, m.lead_id is not null or m.proven and$o$, $n$m.conv, m.lead_id, m.proven and$n$);
select pg_temp.patch_fn('app._inbox_mails(text[])'::regprocedure, $o$select h.id, case when h.ours and h.sent !~ '^mailx?:' then h.sent else h.conv end, case when h.ours and h.sent ~ '^mailx?:' and h.sent <> h.conv then h.sent end, h.sent$o$,
  $n$select h.id, case when h.lead_id is not null then 'lead:' || h.lead_id when h.ours and h.sent !~ '^mailx?:' then h.sent else h.conv end,
      case when h.ours and case when h.lead_id is not null then h.sent <> 'lead:' || h.lead_id else h.sent ~ '^mailx?:' and h.sent <> h.conv end then h.sent end, coalesce(h.sent, 'lead:' || h.lead_id)$n$);
select pg_temp.patch_fn('app._inbox_mails(text[])'::regprocedure, $o$case when m.lead_id is not null then 'lead:' || m.lead_id when o.id$o$, $n$case when o.id$n$);
select pg_temp.patch_fn('app._inbox_all(text[])'::regprocedure, $o$max(r.parent) as parent from raw r$o$, $n$coalesce(max(r.parent) filter (where r.channel = 'email'), max(r.parent)) as parent from raw r$n$);
select pg_temp.patch_fn('app._inbox_all(text[])'::regprocedure, $o$coalesce(k.lead, n.lead,$o$, $n$coalesce(case when k.parent like 'lead:%' and not exists (select 1 from app.lead w where 'lead:' || w.id = r.conv and w.owner_id is not null) and r.conv in (select m.home from mails m) then substr(k.parent, 6) end, k.lead, n.lead,$n$);
-- somebody who asks to be forgotten: the lead that an email of theirs made keeps no words either, also when they wrote from another address
select pg_temp.patch_fn('app.inbox_forget(text, text, text[])'::regprocedure, $o$  delete from app.inbound_mail where id = any (v_mails);$o$, $n$  update app.lead set name = 'Deleted account', email = null, phone = null, business_name = null, message = null where source = 'email' and id in (select m.lead_id from app.inbound_mail m where m.id = any (v_mails));
  delete from app.inbound_mail where id = any (v_mails);$n$);
-- the note for the agent stands in the inbox only when somebody names a number that is not theirs
select pg_temp.patch_fn('app._inbox_own_lines(text[])'::regprocedure, $o$and n.body not like 'Emailed: %'$o$, $n$and n.body not like 'Emailed: %' and (n.body not like 'This came by email. %' or n.body like '%not the one on it%')$n$);
-- a lead of an email counts as an email there, and waits from the moment the email came
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$a on a.id = l.advertiser_id where (l.source$o$, $n$a on a.id = l.advertiser_id left join lateral (select min(m.received_at) as at from app.inbound_mail m where l.source = 'email' and m.lead_id = l.id) e on true where (l.source$n$);
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$select 'lead:' || l.id, 'form',$o$, $n$select 'lead:' || l.id, case when e.at is null then 'form' else 'email' end,$n$);
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$l.last_contact_at is null then l.created_at end$o$, $n$l.last_contact_at is null then coalesce(e.at, l.created_at) end$n$);
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$where b.lead_id = l.id)), l.created_at, l.message$o$, $n$where b.lead_id = l.id)), coalesce(e.at, l.created_at), l.message$n$);
-- in the inbox the email itself is shown, not its words a second time as a form
select pg_temp.patch_fn('app._inbox_own_lines(text[])'::regprocedure, $o$join app.lead l on l.id = i.id where i.k = 'lead'$o$, $n$join app.lead l on l.id = i.id where i.k = 'lead' and not (l.source = 'email' and exists (select 1 from app.inbound_mail m where m.lead_id = l.id))$n$);

-- the site reaches these through its own functions only
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_mail\_lead' or p.proname like '\_mail\_desk' or p.proname like '\_mail\_open') loop execute format('revoke all on function %s from public, anon, authenticated, service_role', f); end loop;
end $$;

update app.schema_marker set version = 181, applied_at = now();
