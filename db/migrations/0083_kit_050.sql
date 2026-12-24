-- 0083 The second round of shared changes (REQ-112, REQ-103), from @almash/kit 0.50.0.
--   1. Staff email a lead from the site, and one person's alerts carry one mark (lead-email, alert-who).
--   2. The hub's customer lookup sends the contact person as the name, the business as the company, and the open items.
--   3. Payouts: the wallet pays what fits, a payout that was tried is looked up and never paid by hand, a payout that hangs is
--      told, To dos close themselves (airwallex-payout-proven, with the distributor payout steps of 0063 brought in line).
--   4. A card payment that cannot open is told to the Admins and Finance (card-refused).
--   5. The list of unknown card payments keeps only what needs a person (payments-webhook-guards, part 2; part 1 is in place).
--   6. A chat that waits for a person still answers what the site knows, and a bare "thanks" waits for nobody (chat-waiting).
--   7. A new academy section does not lock staff who had finished (learn-new-section).

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ================================================================ 1. email a lead
-- what is this brand's own
create function app.lead_email_to(p_staff uuid, p_id text) returns text
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text;
begin
  if current_setting('app.staff_role', true) not in ('admin', 'sales') then raise exception 'Emails to leads are sent by the people who work leads.' using errcode = '42501'; end if;
  select email into v from app.lead where id = p_id::uuid and app.lead_seen(owner_id);
  if not found then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  return v;
end $$;
create function app.lead_email_put(p_to text, p_subject text, p_html text, p_text text) returns void
language sql security definer set search_path = app, pg_temp as $$
  select app.email_queue(p_to, 'lead_email', p_subject, p_html, p_text, 'transactional') $$;
create function app.lead_email_done(p_staff uuid, p_id text, p_subject text, p_body text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_booking uuid;
begin
  update app.lead set status = case when status = 'new' then 'contacted' else status end, owner_id = coalesce(owner_id, p_staff), last_contact_at = now() where id = p_id::uuid;
  insert into app.note (subject_kind, subject_id, body, author) values ('lead', p_id::uuid, left('Emailed: ' || p_subject || E'\n\n' || p_body, 2000), p_staff);
  -- the slot request made from this lead shows the email in its notes too
  select id into v_booking from app.slot_booking where lead_id = p_id::uuid order by created_at desc limit 1;
  if v_booking is not null then insert into app.note (subject_kind, subject_id, body, author) values ('slot_booking', v_booking, left('Emailed: ' || p_subject || E'\n\n' || p_body, 2000), p_staff); end if;
  update app.todo set done_at = now() where kind = 'lead_reply' and subject_id = p_id::uuid and done_at is null;
  insert into app.activity (kind, summary, url, actor) values ('lead_email', 'Emailed a lead: ' || left(p_subject, 120), coalesce('/staff/bookings/' || v_booking, '/staff/leads'), p_staff::text);
  perform app.live_bump(array['leads', 'bookings', 'todos', 'activity']);
end $$;
-- Staff email a lead from the site (kit email, REQ-112; reference platform REQ-1280). The email is queued in the brand's own outbox as a
-- transactional reply (no unsubscribe link needed), from the brand's own address, and kept on the lead with who sent it.
-- Apply after platform.sql.tmpl. Placeholder: app.staff.
-- The brand writes three functions BEFORE this file, over its own tables:
--   app.lead_email_to(p_staff uuid, p_id text) returns text      the lead's address; refuses a lead this person may not see; null when none
--   app.lead_email_put(p_to text, p_subject text, p_html text, p_text text) returns void       one row in the outbox, category transactional
--   app.lead_email_done(p_staff uuid, p_id text, p_subject text, p_body text) returns void
--                                  the note on the lead, the first reply and last contact, new to contacted, its To do, the activity
-- and its door calls app.lead_email_send(staff, p) for the roles that work leads.
create table app.lead_email_sent (
  id        bigint generated always as identity primary key,
  lead_id   text not null check (length(lead_id) between 1 and 80),
  staff_id  uuid references app.staff (id) on delete set null,
  subject   text not null check (length(subject) between 1 and 200),
  body_hash text not null,
  sent_at   timestamptz not null default now()
);
create index lead_email_sent_lead on app.lead_email_sent (lead_id, sent_at desc);
create index lead_email_sent_staff on app.lead_email_sent (staff_id);
alter table app.lead_email_sent enable row level security;
revoke all on app.lead_email_sent from public, anon, authenticated;
grant select on app.lead_email_sent to service_role;

-- p: id (the lead), subject and body as typed, html and text as the server made them from those (kit email, sendLeadEmail)
create function app.lead_email_send(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_id text := left(btrim(coalesce(p ->> 'id', '')), 80);
  v_subject text := btrim(regexp_replace(coalesce(p ->> 'subject', ''), '\s+', ' ', 'g'));
  v_body text := btrim(replace(coalesce(p ->> 'body', ''), E'\r', ''), E' \n\t');
  v_to text; v_first boolean;
begin
  if p_staff is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if length(v_subject) not between 1 and 200 then raise exception 'Write a subject of up to 200 characters.' using errcode = 'P0001'; end if;
  if length(v_body) not between 2 and 20000 then raise exception 'Write a message of 2 to 20,000 characters.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'html', '') = '' or coalesce(p ->> 'text', '') = '' then raise exception 'The email was not made. Try again.' using errcode = 'P0001'; end if;
  v_to := nullif(lower(btrim(app.lead_email_to(p_staff, v_id))), '');
  if v_to is null then raise exception 'This lead left no email address.' using errcode = 'P0001'; end if;
  if not app.email_may_send(v_to, 'transactional') then raise exception 'Email to this address does not arrive. Reach them another way.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lead_email:' || v_id, 0));
  -- Send tapped twice is one email
  if exists (select 1 from app.lead_email_sent where lead_id = v_id and staff_id = p_staff and body_hash = md5(v_subject || v_body) and sent_at > now() - interval '2 minutes') then
    return jsonb_build_object('ok', true, 'again', true);
  end if;
  if not app.rate_check('lead_email:' || p_staff, 60, '1 hour') then raise exception 'That is a lot of emails in one hour. Wait a little, then send the next one.' using errcode = 'P0001'; end if;
  v_first := not exists (select 1 from app.lead_email_sent where lead_id = v_id);
  insert into app.lead_email_sent (lead_id, staff_id, subject, body_hash) values (v_id, p_staff, v_subject, md5(v_subject || v_body));
  perform app.lead_email_put(v_to, v_subject, p ->> 'html', p ->> 'text');
  perform app.lead_email_done(p_staff, v_id, v_subject, v_body);
  return jsonb_build_object('ok', true, 'first', v_first);
end $$;
revoke all on function app.lead_email_send(uuid, jsonb), app.lead_email_to(uuid, text), app.lead_email_put(text, text, text, text), app.lead_email_done(uuid, text, text, text) from public, anon, authenticated;
grant execute on function app.lead_email_send(uuid, jsonb), app.lead_email_to(uuid, text), app.lead_email_put(text, text, text, text), app.lead_email_done(uuid, text, text, text) to service_role;
-- the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:lead_status' then$o$, $n$    when 'staff_do:lead_email' then return app.lead_email_send(p_staff, p);
    when 'staff_do:lead_status' then$n$);

-- who an alert is about: the person behind the record its address opens
create function app.alert_about(p_url text) returns table (visitor text, email text, phone text)
language sql stable security definer set search_path = app, pg_temp as $$
  select l.visitor, l.email, l.phone from app.lead l where l.id = substring(p_url from '^/staff/leads\?lead=([0-9a-f]{8}-[0-9a-f-]{27})')::uuid
  union all select c.visitor_id::text, c.email, c.phone from app.chat_conversation c where c.id = substring(p_url from '^/staff/chat\?c=([0-9a-f]{8}-[0-9a-f-]{27})')::uuid
  union all select l.visitor, coalesce(l.email, a.email), coalesce(l.phone, a.phone) from app.slot_booking b left join app.lead l on l.id = b.lead_id left join app.advertiser a on a.id = b.advertiser_id where b.id = substring(p_url from '^/staff/bookings/([0-9a-f]{8}-[0-9a-f-]{27})')::uuid $$;
-- Who an alert is about, as marks (kit alerts, REQ-112; reference platform REQ-1247): alerts that share a mark are about one person, so a
-- visit, a chat, a form and a booking of one person become one card (groupPerson). A mark is a hash of the browser id, the email or the
-- phone, never the value itself, and the page drops the marks before anything leaves the server.
-- Apply after signals.sql.tmpl. Placeholder: app.lead (a lead table with email and visitor).
-- The brand writes app.alert_about(p_url text) returns table (visitor text, email text, phone text) BEFORE this file: the person behind the
-- record an alert's address opens (a lead, a chat, a booking, /staff/visitors?v=<visitor>), and adds
--   'who', app.alert_who(url)
-- to each row its alerts read returns.
create index if not exists lead_visitor on app.lead (visitor);
create function app.alert_who(p_url text) returns text[]
language sql stable security definer set search_path = app, pg_temp as $$
  select array_agg(distinct md5(m.k || m.v)) from app.alert_about(p_url) a
  cross join lateral (values
    -- a browser two people gave their address in (a shared computer) joins nobody
    ('v:', case when (select count(distinct lower(l.email)) from app.lead l where l.visitor = a.visitor) < 2 then nullif(a.visitor, '') end),
    ('e:', nullif(lower(btrim(a.email)), '')),
    ('p:', case when length(regexp_replace(a.phone, '\D', '', 'g')) >= 10 then right(regexp_replace(a.phone, '\D', '', 'g'), 10) end)) m (k, v)
  where m.v is not null $$;
revoke all on function app.alert_who(text), app.alert_about(text) from public, anon, authenticated;
grant execute on function app.alert_who(text), app.alert_about(text) to service_role;
select pg_temp.patch_fn('app.staff_alerts(uuid)'::regprocedure, $o$'url', a.url,$o$, $n$'url', a.url, 'who', app.alert_who(a.url),$n$);
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$jsonb_build_object('id', b.id, 'number', b.number,$o$, $n$jsonb_build_object('id', b.id, 'lead_id', b.lead_id, 'number', b.number,$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$'role', v_role, 'owner', v_owner)$o$, $n$'role', v_role, 'owner', v_owner, 'name', (select name from app.staff where id = p_staff))$n$);
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$'New enquiry from the website', null, '/staff/leads')$o$, $n$'New enquiry from the website', null, '/staff/leads?lead=' || v_lead)$n$);

-- ================================================================ 2. the caller's company and open items
select pg_temp.patch_fn('app.internal_customer(jsonb)'::regprocedure,
  $o$select id, kind, name, since,$o$,
  $n$select id, kind, coalesce((select nullif(btrim(ad.contact_name), '') from app.advertiser ad where ad.id = c.id::uuid), name) as name,
      (select nullif(btrim(left(btrim(ad.business_name), 120)), '') from app.advertiser ad where ad.id = c.id::uuid) as company, since,$n$);

-- the caller's open slot requests and leads, newest first: the call pop-up lists them and opens the one in hand
select pg_temp.patch_fn('app.internal_customer(jsonb)'::regprocedure, $o$consent, flags, url
    from$o$, $n$consent, flags, url,
      (select coalesce(jsonb_agg(to_jsonb(i) order by i.at desc), '[]'::jsonb) from (
         select 'booking' as kind, b.id::text as id, b.number || coalesce(', ' || a.name, '') as label, b.status, '/staff/bookings/' || b.id as url, b.created_at as at
           from app.slot_booking b left join app.area a on a.id = b.area_id where b.advertiser_id = c.id::uuid and b.status not in ('delivered', 'cancelled')
         union all
         select 'lead', l.id::text, coalesce(nullif(left(btrim(l.message), 80), ''), 'Enquiry'), l.status, '/staff/leads?lead=' || l.id, l.created_at
           from app.lead l where (l.advertiser_id = c.id::uuid or lower(l.email) = lower(c.email)) and l.status in ('new', 'contacted')
            and not exists (select 1 from app.slot_booking b where b.lead_id = l.id)
         order by at desc limit 20) i) as open_items
    from$n$);

-- ================================================================ 3. payouts
-- What the first real payouts of the reference platform taught (kit 0.50.0, REQ-112). Apply right after
-- airwallex-payout-guards.sql.tmpl in a new business; a business that already has payouts takes this as its next migration.
--   1. app.payout_awx_fit(p): the server job tells the money in the wallet and gets back the payouts that fit, in the order
--      given (oldest approval first). One large payout never holds up the small ones, nothing is sent into an empty wallet,
--      what does not fit stays approved for the next run, and the Admins get one To do a day that closes itself.
--   2. An approved payout whose payment was refunded or is disputed raised no word to anyone: now one To do.
--   3. A payout To do closes itself once the payout is paid, held, canceled or reversed, and a released payout gets a new one.
--   4. A transfer that failed at Airwallex is sent again under a new request id (the old one only finds the failed transfer),
--      and a payout that was ever tried is looked up at Airwallex before a transfer is made, also after a hold and a release.
--   5. A payout that was tried is never asked for by hand while Airwallex may hold it, and one that hangs is told (payout_awx_watch).
-- Money still moves only for a payout an Admin approved.

-- A payout the claim will refuse (its payment was refunded or is disputed, its bank account is not the verified current one, a
-- hand payment To do is open): it is passed on, so the claim says why, but it reserves no money.
create function app.payout_awx_refused(p_id uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from app.payout o where o.id = p_id and (
       exists (select 1 from app.payment s where s.id = o.source_payment and (s.disputed or s.status <> 'succeeded' or s.refunded_cents >= s.captured_cents))
    or not exists (select 1 from app.payout_bank b where b.id = o.bank_id and b.is_current and b.verified_at is not null)
    or exists (select 1 from app.todo t where t.source = 'payout:' || o.id::text and t.done_at is null)))
$$;

-- p: {ids: [the due payouts in order], available_cents}. No ids: nothing waits, so an open wallet To do is over.
create function app.payout_awx_fit(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  r record;
  v_left bigint := greatest((p ->> 'available_cents')::bigint, 0);
  v_send uuid[] := '{}';
  v_n integer := 0;
  v_wait bigint := 0;
  v_title text;
begin
  if jsonb_array_length(coalesce(p -> 'ids', '[]')) > 0 and p ->> 'available_cents' is null then raise exception 'No wallet amount' using errcode = '22023'; end if;
  for r in select o.id, o.amount_cents, o.request_id from jsonb_array_elements_text(coalesce(p -> 'ids', '[]')) with ordinality x (id, n)
             join app.payout o on o.id = x.id::uuid order by x.n loop
    if app.payout_awx_refused(r.id) then v_send := v_send || r.id; continue; end if;
    -- one that was tried before may already be at Airwallex: it always goes on, so its answer is looked up
    if r.amount_cents <= v_left or r.request_id is not null then
      v_send := v_send || r.id; v_left := greatest(v_left - r.amount_cents, 0);
    else
      v_n := v_n + 1; v_wait := v_wait + r.amount_cents;
    end if;
  end loop;
  if v_n = 0 then
    update app.todo set done_at = now() where source = 'payout_wallet' and done_at is null;
  else
    v_title := format('Add $%s CAD to the Airwallex wallet: %s approved payout%s wait%s. Then %s by %s.', to_char((v_wait - v_left) / 100.0, 'FM999999990.00'), v_n,
      case when v_n = 1 then '' else 's' end, case when v_n = 1 then 's' else '' end, case when v_n = 1 then 'it goes' else 'they go' end, case when v_n = 1 then 'itself' else 'themselves' end);
    update app.todo set title = v_title where source = 'payout_wallet' and done_at is null and title <> v_title;
    if not exists (select 1 from app.todo t where t.source = 'payout_wallet' and (t.done_at is null or t.created_at > now() - interval '1 day')) then
      insert into app.todo (title, due, priority, source) values (v_title, current_date, 1, 'payout_wallet');
    end if;
  end if;
  return jsonb_build_object('send', to_jsonb(v_send), 'waiting', v_n, 'waiting_cents', v_wait);
end $$;

create function app.payout_awx_blocked(p_id uuid) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into app.todo (title, due, priority, source)
  select format('The approved payout for %s is not sent: the payment behind it was refunded or is disputed. Cancel it on the distributor''s page.', o.reference), current_date, 1, 'payout_failed:' || o.id::text || ':payment'
    from app.payout o where o.id = p_id and not exists (select 1 from app.todo t where t.source = 'payout_failed:' || p_id::text || ':payment')
$$;
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure,
  $old$    return jsonb_build_object('ok', false, 'reason', 'The payment behind it$old$,
  $new$    perform app.payout_awx_blocked(r.id);
    return jsonb_build_object('ok', false, 'reason', 'The payment behind it$new$);

-- What nobody would hear about otherwise. One To do a payout at a time, closed by app.payout_todos_over.
--   tried, answer lost, and no way through Airwallex now (switched off, no verified account): Airwallex may hold the transfer,
--     so it is never asked for by hand;
--   a run that died on the last try, or before the switch went off, leaves 'sending': after an hour it is failed;
--   sent, and Airwallex did not approve the transfer, or has not paid it in ten days.
create function app.payout_awx_watch() returns integer language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_n integer; v_on boolean := (select on_ from app.payout_switch);
begin
  update app.payout set status = 'failed', claimed_at = null, updated_at = now(), error = coalesce(error, 'The run stopped before Airwallex answered')
   where status = 'sending' and request_id is not null and transfer_id is null and claimed_at < now() - interval '1 hour' and (attempts >= 5 or not v_on or approved_at is null);
  insert into app.todo (title, due, priority, source)
  select format(case when o.status = 'sent' and o.awx_status in ('APPROVAL_REJECTED', 'APPROVAL_BLOCKED', 'APPROVAL_RECALLED') then 'The payout for %s was not approved in Airwallex. Approve the transfer there. Or cancel it there, then an Admin cancels the payout on the distributor''s page.'
      when o.status = 'sent' then 'The payout for %s was sent but is not paid. Look at the transfer in Airwallex before anything is sent again.'
      else 'The payout for %s was tried and Airwallex may hold it. Do not pay it by hand: with Airwallex payouts on, press Send it through Airwallex on the distributor''s page, and the first try is looked up. Or an Admin looks in Airwallex, then cancels the payout on that page.' end, o.reference),
      current_date, 1, 'payout_failed:' || o.id::text || case when o.status = 'sent' then ':unpaid' else ':unsure' end
    from app.payout o
   where o.request_id is not null
     and ((o.transfer_id is null and o.eligible_at <= now() and (o.status = 'failed' or (o.status = 'pending' and not (v_on and app.payout_bank_of(o.party_id) is not null))))
       or (o.status = 'sent' and o.transfer_id not like 'manual:%' and o.awx_status is distinct from 'PAID' and o.sent_at > now() - interval '60 days'
         and (o.sent_at < now() - interval '10 days' or o.awx_status in ('APPROVAL_REJECTED', 'APPROVAL_BLOCKED', 'APPROVAL_RECALLED'))))
     and not exists (select 1 from app.todo t where t.source like 'payout_failed:' || o.id::text || ':%' and (t.done_at is null or t.done_at > now() - interval '1 day'));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
-- a sent payout that is not paid yet is looked up for 60 days; a paid one for 10, for a bank that sends it back
select pg_temp.patch_fn('app.payout_awx_due()'::regprocedure, $old$and o.sent_at > now() - interval '10 days'$old$,
  $new$and o.sent_at > now() - case when o.awx_status = 'PAID' then interval '10 days' else interval '60 days' end$new$);

-- A closed approval To do never stands in the way of the next one (held and released, or the approval taken off). A failed payout
-- has its own To do and cannot be approved before it is released. One that was tried is never asked for by hand.
select pg_temp.patch_fn('app.payouts_manual_todos(integer)'::regprocedure,
  $old$t.source in ('payout:' || o.id::text, 'payout_approve:' || o.id::text))$old$,
  $new$t.source = 'payout:' || o.id::text or (t.source = 'payout_approve:' || o.id::text and t.done_at is null))
       and not (v_awx and app.payout_bank_of(o.party_id) is not null and o.status = 'failed')
       and not (o.request_id is not null and not (v_awx and app.payout_bank_of(o.party_id) is not null))$new$);
select pg_temp.patch_fn('app.payouts_manual_todos(integer)'::regprocedure, $old$return v_n;$old$, $new$return v_n + app.payout_awx_watch();$new$);

alter table app.payout add column awx_gen integer not null default 0;   -- raised when a transfer failed: part of the next request id
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure,
  $old$request_id = coalesce(request_id, 'payout_' || replace(id::text, '-', ''))$old$,
  $new$request_id = coalesce(request_id, 'payout_' || replace(id::text, '-', '') || case when awx_gen > 0 then '_' || awx_gen else '' end)$new$);
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure, $old$declare r app.payout; b app.payout_bank;$old$, $new$declare r app.payout; b app.payout_bank; v_tried boolean;$new$);
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure,
  $old$  update app.payout set status = 'sending', claimed_at = now()$old$, $new$  v_tried := r.request_id is not null;
  update app.payout set status = 'sending', claimed_at = now()$new$);
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure, $old$'recover', r.attempts > 1$old$, $new$'recover', v_tried$new$);
-- a first try refused for good made no transfer: the next claim starts clean
select pg_temp.patch_fn('app.payout_awx_result(uuid, jsonb)'::regprocedure,
  $old$set status = 'failed', error = v_err, claimed_at = null$old$, $new$set status = 'failed', request_id = null, error = v_err, claimed_at = null$new$);
select pg_temp.patch_fn('app.payout_awx_result(uuid, jsonb)'::regprocedure,
  $old$transfer_id = null, request_id = null, attempts = 0$old$, $new$transfer_id = null, request_id = null, awx_gen = awx_gen + 1, attempts = 0$new$);

create function app.payout_todos_close(p_id uuid) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.todo set done_at = now() where done_at is null and (source = 'payout_approve:' || p_id::text or source like 'payout_failed:' || p_id::text || ':%')
$$;
create function app.payout_todos_over() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  perform app.payout_todos_close(new.id);
  return new;
end $$;
create trigger payout_todos_over after update of status, awx_status, transfer_id on app.payout for each row
  when (new.status in ('held', 'canceled', 'reversed') or (new.status = 'sent' and (new.awx_status = 'PAID' or new.transfer_id like 'manual:%'))) execute function app.payout_todos_over();

revoke all on function app.payout_awx_fit(jsonb), app.payout_awx_refused(uuid), app.payout_awx_watch(), app.payout_awx_blocked(uuid), app.payout_todos_close(uuid), app.payout_todos_over() from public, anon, authenticated;
grant execute on function app.payout_awx_fit(jsonb), app.payout_awx_refused(uuid), app.payout_awx_watch(), app.payout_awx_blocked(uuid), app.payout_todos_close(uuid) to service_role;

-- AdRunners: app.payouts_manual_todos is not in this tick (a distributor payout has its own Admin To do), so the watch runs with
-- the settle step, and with the no key step when Airwallex has no key on the server.
select pg_temp.patch_fn('app.distributor_payouts_awx_settle()'::regprocedure, $old$  return jsonb_build_object('mail', v_mail);$old$,
  $new$  perform app.payout_awx_watch();
  return jsonb_build_object('mail', v_mail);$new$);
select pg_temp.patch_fn('app.payout_awx_no_key()'::regprocedure, $old$'{"on": false, "why": "no key"}'::jsonb); end if;$old$,
  $new$'{"on": false, "why": "no key"}'::jsonb); end if;
  perform app.payout_awx_watch();$new$);
-- sent, and not approved in Airwallex's own approval step: it can still be approved there, or be cancelled there
create function app.payout_awx_stopped(y app.payout) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$
  select y.status = 'sent' and y.transfer_id not like 'manual:%' and coalesce(y.awx_status, '') in ('APPROVAL_REJECTED', 'APPROVAL_BLOCKED', 'APPROVAL_RECALLED') $$;
-- A payout that was tried and has no answer yet may be at Airwallex already. Sending it again keeps the same payout, so the first
-- try is looked up before anything is made. It is not recorded as paid by hand, and voiding one of its drops waits: an Admin
-- sends it again, or cancels it after a look in Airwallex.
select pg_temp.patch_fn('app.distributor_payout_approve(jsonb, uuid)'::regprocedure, $old$    update app.payout set status = 'canceled', updated_at = now() where id = o.payout_id and$old$,
  $new$    if exists (select 1 from app.distributor_payout dpo join app.payout y on y.id = dpo.payout_id where dpo.id = o.id and y.request_id is not null and y.transfer_id is null and y.status in ('pending', 'failed', 'held')) then
      update app.payout set status = 'pending', attempts = 0, error = null, held_by = null, hold_reason = null, eligible_at = now(), updated_at = now() where id = o.payout_id;
      perform app.payout_approve(p_staff, o.payout_id);
      insert into app.activity (kind, summary, url) values ('payout', 'Distributor payout approved for Airwallex again', '/staff/distributors/' || o.distributor_id);
      perform app.live_bump(array['money', 'activity']);
      return jsonb_build_object('ok', true);
    end if;
    update app.payout set status = 'canceled', updated_at = now() where id = o.payout_id and$new$);
select pg_temp.patch_fn('app.distributor_payout_paid(jsonb, uuid)'::regprocedure,
  $old$      raise exception 'This payout is being sent through Airwallex. Do not pay it by hand.' using errcode = 'P0001';
    end if;$old$,
  $new$      raise exception 'This payout is being sent through Airwallex. Do not pay it by hand.' using errcode = 'P0001';
    end if;
    if exists (select 1 from app.distributor_payout dpo join app.payout y on y.id = dpo.payout_id where dpo.id = (p ->> 'id')::uuid and y.request_id is not null and y.transfer_id is null and y.status in ('pending', 'failed', 'held')) then
      raise exception 'Airwallex may already hold this payout. Send it through Airwallex again, so the first try is looked up, or an Admin cancels it after a look in Airwallex.' using errcode = 'P0001';
    end if;$new$);
select pg_temp.patch_fn('app.distributor_drop_act(jsonb, uuid, boolean)'::regprocedure, $old$    if x.payout_id is not null then perform$old$,
  $new$    if exists (select 1 from app.distributor_payout dpo join app.payout y on y.id = dpo.payout_id where dpo.id = x.payout_id and y.request_id is not null and y.transfer_id is null and y.status in ('pending', 'failed', 'held')) then
      raise exception 'Airwallex may already hold the payout this drop is in. An Admin looks in Airwallex and cancels the payout first, then the drop can be voided.' using errcode = 'P0001';
    end if;
    if x.payout_id is not null then perform$new$);
select pg_temp.patch_fn('app.distributor_bank_view(jsonb)'::regprocedure, $old$'approved', y.approved_at is not null, $old$,
  $new$'approved', y.approved_at is not null, 'tried', y.request_id is not null and y.transfer_id is null and y.status in ('pending', 'failed', 'held'), 'stopped', app.payout_awx_stopped(y),
      'ref', case when app.payout_awx_stopped(y) then y.transfer_id when y.transfer_id is null and y.status in ('pending', 'failed', 'held') then y.request_id end, $new$);
-- Cancelling frees the drops for a new payout with a new request id. So one that was tried, or whose transfer was not approved in
-- Airwallex, is cancelled only by an Admin who looked there: no transfer has its request id, or the transfer is cancelled.
drop function app.distributor_payout_cancel(jsonb);
create function app.distributor_payout_cancel(p jsonb, p_staff uuid, p_admin boolean) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.distributor_payout; y app.payout; v_tried boolean; v_stopped boolean;
begin
  select * into o from app.distributor_payout where id = (p ->> 'id')::uuid for update;
  if o.id is null or o.status <> 'prepared' then raise exception 'Only a prepared payout can be cancelled.' using errcode = 'P0001'; end if;
  select * into y from app.payout where id = o.payout_id for update;
  v_tried := coalesce(y.request_id is not null and y.transfer_id is null and y.status in ('pending', 'failed', 'held'), false);
  v_stopped := coalesce(app.payout_awx_stopped(y), false);
  if v_tried or v_stopped then
    if p_admin is not true then raise exception 'Airwallex may already hold this payout. An Admin looks in Airwallex first, then cancels it.' using errcode = '42501'; end if;
    if coalesce(p ->> 'checked', '') <> 'true' then
      if v_stopped then raise exception 'Cancel the transfer % in Airwallex first, then tick the box.', y.transfer_id using errcode = 'P0001'; end if;
      raise exception 'Check in Airwallex that no transfer has the request id % first, then tick the box.', y.request_id using errcode = 'P0001';
    end if;
    if v_stopped then update app.payout set status = 'canceled', updated_at = now() where id = y.id; end if;
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payout.airwallex_checked', y.id::text,
      jsonb_build_object('request_id', y.request_id, 'transfer_id', y.transfer_id, 'amount_cents', y.amount_cents, 'distributor_payout', o.id));
  end if;
  perform app.distributor_payout_cancel_(o.id, coalesce(nullif(left(btrim(p ->> 'note'), 300), ''), 'Cancelled by staff'));
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.distributor_payout_cancel(jsonb, uuid, boolean), app.payout_awx_stopped(app.payout) from public, anon, authenticated;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$else app.distributor_payout_cancel(p) end;$old$, $new$else app.distributor_payout_cancel(p, p_staff, v_owner or v_role = 'admin') end;$new$);
-- The To dos name the button the distributor's page has.
select pg_temp.patch_fn('app.payout_awx_result(uuid, jsonb)'::regprocedure, $old$Check the bank details, then release it.$old$, $new$Check the bank details, then press Send it through Airwallex on the distributor''s page.$new$);
select pg_temp.patch_fn('app.payout_awx_result(uuid, jsonb)'::regprocedure, $old$Release it to send again after approval.$old$, $new$Press Send it through Airwallex on the distributor''s page to send it again.$new$);

-- ================================================================ 4. a card payment that cannot open
-- The card processor refused to open a payment (kit 0.50; reference platform REQ-1290). After platform.sql.tmpl and
-- alerts.sql.tmpl (and payments.sql.tmpl when the business has it). The site calls app.card_payment_refused from the
-- card adapter's onRefused (kit payments cardRefusedAlert) when a payment a customer is making could not open: one urgent
-- alert to the Admins and Finance and one To do, with the reference and the reason, at most once every 30 minutes a
-- reference. The answer carries the Admins' addresses and the words, so the site sends the email in its own branding.
-- A bank's decline is not this: the customer sees it and uses another card.
-- The To do closes by itself when the reference is paid: at once where app.payment is the kit's (payments.sql.tmpl); a
-- business that records payments elsewhere calls app.card_refused_done(key) when its order or booking is paid or ends.

create table app.card_refused (
  key        text primary key check (char_length(key) between 1 and 200),
  title      text not null,
  reason     text not null,
  times      integer not null default 1 check (times >= 1),
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  alerted_at timestamptz
);
create index card_refused_last on app.card_refused (last_at);
alter table app.card_refused enable row level security;
revoke all on app.card_refused from public, anon, authenticated;
grant select on app.card_refused to service_role;

insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) values
  ('card_payment_refused', 'A customer cannot pay by card', 'money', array['admin', 'finance'], 'urgent', 'payments', true, false,
   'The card processor refused to open the payment. At most once every 30 minutes for each order or booking.')
on conflict (rule) do nothing;

-- p: key, reference (or null), what (what was being paid), reason, url. Answers {alerted: false}, or {alerted: true, title,
-- detail, url, to: [the Admins' addresses]}.
create function app.card_payment_refused(p jsonb, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_key    text := left(coalesce(nullif(btrim(p ->> 'key'), ''), 'unknown'), 200);
  v_reason text := left(coalesce(nullif(btrim(p ->> 'reason'), ''), 'no reason given'), 300);
  v_url    text := case when p ->> 'url' ~ '^/[^/\\]' then left(p ->> 'url', 300) else '/staff' end;
  v_title  text := left(coalesce(nullif(btrim(p ->> 'reference'), ''), nullif(btrim(p ->> 'what'), ''), 'A payment'), 80) || ': the customer cannot pay by card';
  v_detail text;
  v_last   timestamptz;
  v_todo   uuid;
  r        app.alert_rule;
begin
  delete from app.card_refused where last_at < p_now - interval '30 days';
  -- the row lock makes two refusals at the same moment one alert
  insert into app.card_refused as c (key, title, reason, first_at, last_at) values (v_key, v_title, v_reason, p_now, p_now)
  on conflict (key) do update set title = excluded.title, reason = excluded.reason, times = c.times + 1, last_at = excluded.last_at
  returning alerted_at into v_last;
  if v_last > p_now - interval '30 minutes' then return jsonb_build_object('alerted', false); end if;
  update app.card_refused set alerted_at = p_now where key = v_key;

  v_detail := 'The card processor refused to open the payment: ' || v_reason || '. Nothing was charged. Tell the customer we are on it, offer e-Transfer, and tell an Admin.';
  if not exists (select 1 from app.todo where source = 'card_refused:' || v_key and done_at is null) then
    insert into app.todo (title, priority, source) values (left(v_title || ' (' || v_reason || ')', 300), 1, 'card_refused:' || v_key) returning id into v_todo;
    -- a business whose To dos have an owner role and a link gets them filled
    if exists (select 1 from pg_attribute where attrelid = 'app.todo'::regclass and attname = 'role' and not attisdropped) then
      execute 'update app.todo set role = ''finance'' where id = $1' using v_todo; end if;
    if exists (select 1 from pg_attribute where attrelid = 'app.todo'::regclass and attname = 'url' and not attisdropped) then
      execute 'update app.todo set url = $2 where id = $1' using v_todo, v_url; end if;
  end if;
  select * into r from app.alert_rule where rule = 'card_payment_refused' and enabled;
  if r.rule is not null then
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, r.rule, r.tier, v_title, left(v_detail, 400), v_url, r.grp
      from app.staff s where s.active and (s.role = any (r.who) or (s.owner and 'admin' = any (r.who)));
  end if;
  return jsonb_build_object('alerted', true, 'title', v_title, 'detail', v_detail, 'url', v_url,
    'to', coalesce((select jsonb_agg(s.email order by s.email) from app.staff s where s.active and (s.role = 'admin' or s.owner)), '[]'::jsonb));
end $$;

-- the reference was paid, or it ended: its To do closes, and a later refusal alerts at once
create function app.card_refused_done(p_key text) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_n integer;
begin
  update app.todo set done_at = now() where source = 'card_refused:' || p_key and done_at is null;
  get diagnostics v_n = row_count;
  delete from app.card_refused where key = p_key;
  return v_n;
end $$;

revoke all on function app.card_payment_refused(jsonb, timestamptz), app.card_refused_done(text) from public, anon, authenticated;
grant execute on function app.card_payment_refused(jsonb, timestamptz), app.card_refused_done(text) to service_role;

-- the kit's payment ledger closes it: only a database whose app.payment has a reference gets the trigger
do $do$
begin
  if exists (select 1 from pg_attribute where attrelid = to_regclass('app.payment') and attname = 'reference' and not attisdropped)
     and exists (select 1 from pg_attribute where attrelid = to_regclass('app.payment') and attname = 'kind' and not attisdropped) then
    create function app.card_refused_paid() returns trigger language plpgsql set search_path = app, pg_temp as $$
    begin
      if tg_op = 'UPDATE' and old.status = new.status then return null; end if;   -- an old payment recorded again pays nothing new
      perform app.card_refused_done(new.reference);
      return null;
    exception when others then
      raise warning 'card_refused_paid: the To do of % was not closed: %', new.reference, sqlerrm;   -- a payment is never lost to this
      return null;
    end $$;
    revoke all on function app.card_refused_paid() from public, anon, authenticated;
    -- money taken, or a hold the customer placed. Not: a card only saved, a charge authorized and not taken yet, a hold
    -- placed on the saved card, or a hold captured later (it was placed before the refusal)
    create trigger payment_card_refused_done after insert or update of status on app.payment for each row
      when ((new.status = 'succeeded' and new.kind in ('charge', 'manual')) or (new.status = 'authorized' and new.kind = 'hold' and not new.off_session))
      execute function app.card_refused_paid();
  end if;
end $do$;

-- where the Admin's inbox is quiet (admin-email-quiet.sql.tmpl), this email goes at once and not in the daily one: send it
-- with the template code card_payment_refused
do $do$
begin
  if to_regclass('app.admin_email_rule') is not null then
    insert into app.admin_email_rule (template, mode, label) values ('card_payment_refused', 'now', 'A customer cannot pay by card') on conflict (template) do nothing;
  end if;
end $do$;
-- a cancelled slot is not paid any more: its To do closes too
create function app.card_refused_slot() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  perform app.card_refused_done(new.number);
  return null;
end $$;
create trigger slot_booking_card_refused_ended after update of status on app.slot_booking for each row
  when (new.status = 'cancelled' and old.status is distinct from new.status) execute function app.card_refused_slot();

-- ================================================================ 5. unknown card payments
select pg_temp.patch_fn('app.payment_intent_event(jsonb)'::regprocedure,
  $old$    return jsonb_build_object('known', true, 'payment_id', v_row.id);$old$,
  $new$    update app.payment_unlinked set status = p ->> 'status', resolution = 'linked', payment_id = v_row.id, resolved_at = now()
      where intent_id = p ->> 'id' and resolution is null;
    return jsonb_build_object('known', true, 'payment_id', v_row.id);$new$);
select pg_temp.patch_fn('app.payment_intent_event(jsonb)'::regprocedure,
  $old$  if coalesce((p ->> 'setup')::boolean, false) or p ->> 'status' not in ('succeeded', 'requires_capture') then return$old$,
  $new$  if p ->> 'status' = 'canceled' then
    update app.payment_unlinked set status = 'canceled', resolution = 'ignored', resolved_at = now() where intent_id = p ->> 'id' and resolution is null;
  end if;
  if coalesce((p ->> 'setup')::boolean, false) or p ->> 'status' not in ('succeeded', 'requires_capture') then return$new$);
-- the ones already recorded leave the list now
update app.payment_unlinked u set resolution = 'linked', payment_id = p.id, resolved_at = now()
  from app.payment p where p.intent_id = u.intent_id and u.resolution is null;

-- ================================================================ 6. a chat that waits
-- A chat that waits for a person still answers what the site knows, and a bare "thanks" waits for nobody (kit chat, REQ-103;
-- reference platform REQ-1145). Apply after chat.sql.tmpl, and after reply-watch.sql.tmpl when the business has it: a new
-- business applies it right after them, a business that has them takes this as its next migration. No placeholders.
--   1. app.chat_visitor_message also answers facts_only: the chat waits for a person and none wrote in the last 30 minutes.
--      A chat a person took stays theirs alone.
--   2. app.chat_ai_reply keeps a reply sent with facts_only in such a chat, marked meta.waiting. The chat keeps its status.
--   3. app.message_is_closing: "ok", "thanks", "thank you so much". Such a message needs no reply; a question before it still does.
--   4. The reply watch: a closing word opens nothing, and the automatic answer of a waiting chat closes nothing, so the person's
--      To do stays.
-- The words come from the brand's FAQ entries only (kit chat/agent.ts knownAnswer): no model, no tool, no price worked out.

create function app.message_is_closing(p_body text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select lower(regexp_replace(coalesce(p_body, ''), '[^[:alnum:]]+', ' ', 'g')) ~
    '^ *((ok|okay|k|kk|alright|all right|great|perfect|cool|awesome|got it|sounds good|no problem|thanks|thank you|thank u|thx|ty|so much|a lot|very much|will do|bye|have a (good|great|nice) (day|night|one)) *)+$'
$$;
revoke all on function app.message_is_closing(text) from public, anon, authenticated;
grant execute on function app.message_is_closing(text) to service_role;

select pg_temp.patch_fn('app.chat_visitor_message(text, text)'::regprocedure,
  $old$    'name', c.name, 'email', c.email,$old$,
  $new$    'facts_only', c.status = 'waiting' and not exists (select 1 from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff' and m.at > now() - interval '30 minutes'),
    'name', c.name, 'email', c.email,$new$);

select pg_temp.patch_fn('app.chat_ai_reply(text, jsonb)'::regprocedure,
  $old$  if c.status <> 'ai' or$old$,
  $new$  if (c.status <> 'ai' and not (c.status = 'waiting' and coalesce((p ->> 'facts_only')::boolean, false))) or$new$);
select pg_temp.patch_fn('app.chat_ai_reply(text, jsonb)'::regprocedure,
  $old$coalesce(p -> 'meta', '{}'::jsonb)) returning$old$,
  $new$coalesce(p -> 'meta', '{}'::jsonb) || case when c.status = 'waiting' then '{"waiting": true}'::jsonb else '{}'::jsonb end) returning$new$);

-- the newest message that asks something, after the last word of a person
select pg_temp.patch_fn('app.chat_inbox(uuid, jsonb)'::regprocedure,
  $old$c.last_visitor_at is not null and c.last_visitor_at >= coalesce((select max(m.at) from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff'), '-infinity')$old$,
  $new$c.last_visitor_at is not null and exists (select 1 from app.chat_message v where v.conversation_id = c.id and v.sender = 'visitor' and not app.message_is_closing(v.body)
          and v.at >= coalesce((select max(m.at) from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff'), '-infinity'))$new$);

do $$ begin
  if to_regprocedure('app.reply_watch_row()') is not null then
    perform pg_temp.patch_fn('app.reply_watch_row()'::regprocedure,
      $old$or coalesce((r -> 'meta' ->> 'handoff')::boolean, false) then$old$,
      $new$or coalesce((r -> 'meta' ->> 'handoff')::boolean, false) or coalesce((r -> 'meta' ->> 'waiting')::boolean, false) then$new$);
    perform pg_temp.patch_fn('app.reply_watch_row()'::regprocedure,
      $old$  if v_who = any (string_to_array(tg_argv[3], ',')) then$old$,
      $new$  if v_who = any (string_to_array(tg_argv[3], ',')) then
    if app.message_is_closing(r ->> 'body') then return new; end if;$new$);
  end if;
end $$;

-- ================================================================ 7. a new academy section
-- A new academy section never takes the portal from staff who had finished (kit learn, REQ-112; reference platform REQ-795).
-- Apply after learn.sql.tmpl: a new business right after it, a business that has it as its next migration, BEFORE its next
-- learn content migration. Placeholder: app.staff, as in learn.sql.tmpl.
-- app.learn_seed (every content migration) first notes who has finished: every section on the paths of their role is passed or
-- excused. After the paths are rebuilt, those people are excused from whatever section is new to them, so app.learn_gate keeps
-- their portal open. The section shows as open, and its lessons and quiz stay there to take. Everyone else must pass it.
-- A person who moves to another role takes that role's sections: only sections are excused, never a person.

create table app.academy_excused (
  staff_id   uuid not null references app.staff (id) on delete cascade,
  section_id uuid not null references app.academy_section (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (staff_id, section_id)
);
create index academy_excused_section on app.academy_excused (section_id);
comment on table app.academy_excused is 'Sections added to a path after this person had finished it: the academy gate does not ask for them.';
alter table app.academy_excused enable row level security;
revoke all on app.academy_excused from public, anon, authenticated, service_role;
-- leave this line out where learn.config.json sets sql.tableSelect false (the site reaches tables through functions only)
grant select on app.academy_excused to service_role;

select pg_temp.patch_fn('app.learn_gate(uuid)'::regprocedure,
  $old$and a.section_id = ps.section_id and a.passed)))$old$,
  $new$and a.section_id = ps.section_id and a.passed)
       and not exists (select 1 from app.academy_excused x where x.staff_id = p_staff and x.section_id = ps.section_id)))$new$);

select pg_temp.patch_fn('app.learn_seed(jsonb)'::regprocedure, $old$v_i integer;$old$, $new$v_i integer; v_done uuid[];$new$);
select pg_temp.patch_fn('app.learn_seed(jsonb)'::regprocedure,
  $old$  delete from app.academy_path where code not in ($old$,
  $new$  -- who has finished, before the paths change
  select coalesce(array_agg(s.id), '{}') into v_done from app.staff s
   where exists (select 1 from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code where s.role = any (p.roles))
     and not exists (select 1 from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code
                      where s.role = any (p.roles)
                        and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed)
                        and not exists (select 1 from app.academy_excused x where x.staff_id = s.id and x.section_id = ps.section_id));
  delete from app.academy_path where code not in ($new$);
select pg_temp.patch_fn('app.learn_seed(jsonb)'::regprocedure,
  $old$  return jsonb_build_object('guides', (select count(*) from app.guide), 'sections',$old$,
  $new$  insert into app.academy_excused (staff_id, section_id)
  select distinct s.id, ps.section_id from app.staff s join app.academy_path p on s.role = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code
   where s.id = any (v_done) and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed)
  on conflict do nothing;
  return jsonb_build_object('guides', (select count(*) from app.guide), 'sections',$new$);

-- The web server calls only the functions pinned in db/tests/02_security.sql: these run inside the door, a trigger or the tick's
-- own functions, so it gets none of them.
revoke all on function app.card_refused_slot() from public, anon, authenticated;
revoke all on function app.lead_email_send(uuid, jsonb), app.lead_email_to(uuid, text), app.lead_email_put(text, text, text, text), app.lead_email_done(uuid, text, text, text),
  app.alert_who(text), app.alert_about(text), app.payout_awx_refused(uuid), app.payout_awx_watch(), app.payout_awx_blocked(uuid), app.payout_todos_close(uuid),
  app.payout_todos_over(), app.card_refused_done(text), app.card_refused_paid(), app.card_refused_slot() from service_role;

update app.schema_marker set version = 83, applied_at = now();
