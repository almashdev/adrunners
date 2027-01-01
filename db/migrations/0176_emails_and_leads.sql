-- 0176 Emails and leads (almash REQ-150). Every moment below had no email, or nobody was told:
--   advertisers   a quote not paid (one link to finish), more information needed, a request declined with the reason, a quote withdrawn,
--                 the days before their run, a new run date staff propose (accept or decline, one reminder, an end day)
--   Sales         a new request nobody took comes back in the day, a lead who returns to the site, an answer from an advertiser
--   distributors  their offer to deliver and the answer to it, welcome, the first route, a route approved, the week, a new rate or new terms ahead of time
--   everybody     an email or a text of staff carries no outside phone number or email address; sales pitches and codes are no leads
-- Test: db/tests/99_zzzz_emails_leads.sql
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

-- 1. Settings, alerts, how long an email stays true -----------------------------------------------------------------------------------
insert into app.setting (key, value, label, section, is_public) values
  ('quote_unfinished_hours', '24', 'Hours after a quote is sent when an advertiser who did not pay gets one link to finish (0 for none)', 'payments', false),
  ('change_offer_days', '5', 'Days an advertiser has to answer a new run date that staff propose', 'runs', false),
  ('run_soon_days', '3', 'Days before a run when its advertisers are told the day and the area (0 for none)', 'runs', false),
  ('distributor_notice_days', '14', 'Days of notice a distributor gets before a lower rate or new terms start', 'runs', false),
  ('lead_alert_again_minutes', '30', 'Minutes before a lead nobody took alerts again in the day. Each wait is twice as long as the last (0 for never)', 'leads', false),
  ('lead_hot_score', '50', 'Score from which Sales hears that a lead is back on the site (0 for never)', 'leads', false);
insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('lead_hot', 'A hot lead is on the site now', 'leads', '{admin,sales}', 'urgent', 'leads', 'Once a day for each lead. A lead with an owner alerts that person only.'),
  ('advertiser_answered', 'An advertiser answered our question or a new run date', 'bookings', '{admin,sales}', 'normal', 'bookings', 'Open the slot booking to read the answer.'),
  ('deliver_new', 'Somebody wants to deliver for us', 'runs', '{admin,ops}', 'normal', 'runs', 'Add them as a distributor from the lead, or decline.');
insert into app.todo_rule (src, role) values ('deliver_reply', 'ops'), ('distributor_rate_tell', 'ops'), ('distributor_terms_tell', 'ops');
insert into app.email_life (code, hours) values ('advertiser_quote_unfinished', 24), ('advertiser_run_soon', 20), ('advertiser_change_proposed', 48), ('distributor_first_live', 16), ('distributor_week', 48);

-- 2. New columns and one table ----------------------------------------------------------------------------------------------------------
alter table app.distributor
  add column next_rate_cents integer check (next_rate_cents between 0 and 100000), add column next_rate_on date,
  add column rate_was_cents integer check (rate_was_cents between 0 and 100000), add column rate_since date, add column live_told_at timestamptz,
  add constraint distributor_next_rate check ((next_rate_cents is null) = (next_rate_on is null));
-- who worked already had a first route before this
-- locks-ok: the distributor table holds tens of rows, each looked up by an index
update app.distributor d set live_told_at = now() where app.distributor_worked(d.id);
alter table app.slot_booking
  add column info_ask text check (length(info_ask) <= 1000), add column info_asked_at timestamptz,
  add column info_answer text check (length(info_answer) <= 2000), add column info_answered_at timestamptz,
  add column decline_reason text check (length(decline_reason) <= 1000);
alter table app.lead add column wants text check (wants in ('deliver'));
alter table app.terms_version add column starts_on date;
alter table app.terms_version drop constraint terms_version_audience_check, add constraint terms_version_audience_check check (audience in ('advertiser', 'staff', 'distributor'));

create table app.change_offer (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  booking_id uuid not null references app.slot_booking on delete cascade,
  from_run uuid not null references app.run, to_run uuid not null references app.run,
  note text check (length(note) <= 1000),
  status text not null default 'waiting' check (status in ('waiting', 'accepted', 'declined', 'expired', 'withdrawn')),
  expires_at timestamptz not null, reminded_at timestamptz, answered_at timestamptz,
  created_by uuid references app.staff
);
create unique index change_offer_one on app.change_offer (booking_id) where status = 'waiting';
create index change_offer_booking on app.change_offer (booking_id);
create index change_offer_from on app.change_offer (from_run);
create index change_offer_to on app.change_offer (to_run);
create index change_offer_by on app.change_offer (created_by);
alter table app.change_offer enable row level security;
revoke all on app.change_offer from public, anon, authenticated, service_role;

-- 3. Which topic an advertiser's choice covers ------------------------------------------------------------------------------------------
-- an answer we need (also to a new run date), a decline and a withdrawn quote always reach them, as a cancellation does
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$when p_code in ('advertiser_booking_confirmed', 'advertiser_booking_cancelled_by_us') then 'booking'$o$,
  $n$when p_code in ('advertiser_booking_confirmed', 'advertiser_booking_cancelled_by_us', 'advertiser_request_needs_info', 'advertiser_request_declined', 'advertiser_quote_withdrawn', 'advertiser_change_proposed') then 'booking'$n$);
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$when p_code in ('advertiser_run_started', 'advertiser_run_done') then 'runs'$o$,
  $n$when p_code in ('advertiser_run_started', 'advertiser_run_done', 'advertiser_run_soon') then 'runs'$n$);
select pg_temp.patch_fn('app.mail_unasked(text)'::regprocedure, $o$'advertiser_quote_reminder', 'advertiser_quote_expired',$o$, $n$'advertiser_quote_reminder', 'advertiser_quote_unfinished', 'advertiser_run_soon', 'advertiser_quote_expired',$n$);

-- 4. More information, decline, withdraw ------------------------------------------------------------------------------------------------
-- somebody of the team wrote to them: the lead is answered, so Unanswered and the agents leave it
create function app.booking_lead_answered(p_lead uuid) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.lead set status = case when status = 'new' then 'contacted' else status end, owner_id = coalesce(owner_id, nullif(current_setting('app.staff_id', true), '')::uuid), last_contact_at = now() where id = p_lead $$;
create function app.booking_info_ask(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_note text := nullif(btrim(left(p ->> 'note', 1000)), ''); v_email text;
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if b.status not in ('requested', 'quoted') then raise exception 'This slot is past the request. Write to the advertiser from the lead, or call.' using errcode = 'P0001'; end if;
  if v_note is null or length(v_note) < 3 then raise exception 'Write what you need to know.' using errcode = 'P0001'; end if;
  select email into v_email from app.advertiser where id = b.advertiser_id;
  if v_email is null then raise exception 'This advertiser left no email address. Call or text them.' using errcode = 'P0001'; end if;
  if b.info_ask = v_note and b.info_asked_at > now() - interval '10 minutes' then return jsonb_build_object('ok', true, 'again', true); end if;   -- pressed twice
  update app.slot_booking set info_ask = v_note, info_asked_at = clock_timestamp(), info_answer = null, info_answered_at = null where id = b.id returning * into b;
  perform app.notify('advertiser_request_needs_info', b.id, jsonb_build_object('note', v_note), false, 'advertiser', 'info:' || b.id || ':' || b.info_asked_at);
  perform app.todo_close('slot_request_reply', b.id);
  perform app.booking_lead_answered(b.lead_id);
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', 'Asked for more information on ' || b.number, '/staff/bookings/' || b.id, current_setting('app.staff_id', true));
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

create function app.booking_info_answer(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_a text := nullif(btrim(left(p ->> 'answer', 2000)), '');
begin
  select * into b from app.slot_booking where id = app.booking_by_token(p_token) for update;
  if b.info_ask is null or b.status not in ('requested', 'quoted') then raise exception 'There is no open question on this request.' using errcode = 'P0001'; end if;
  if b.info_answered_at is not null then raise exception 'We have your answer already. Thank you.' using errcode = 'P0001'; end if;
  if v_a is null or length(v_a) < 2 then raise exception 'Write your answer.' using errcode = 'P0001'; end if;
  update app.slot_booking set info_answer = v_a, info_answered_at = now() where id = b.id;
  perform app.todo_open('slot_request_reply', b.id, 'Read the answer on ' || b.number, 'sales', '/staff/bookings/' || b.id, null, 1);
  perform app.alert_raise('advertiser_answered', 'An answer on ' || b.number, left(v_a, 200), '/staff/bookings/' || b.id);
  insert into app.activity (kind, summary, url) values ('slot_booking', 'The advertiser answered our question on ' || b.number, '/staff/bookings/' || b.id);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

-- a request is declined, or the quote on it withdrawn, with the reason the advertiser reads
create function app.booking_decline(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_why text := nullif(btrim(left(p ->> 'reason', 1000)), '');
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if b.status not in ('requested', 'quoted') then raise exception 'Only a request or an open quote can be declined. Cancel a booked slot under Change the status.' using errcode = 'P0001'; end if;
  if v_why is null or length(v_why) < 3 then raise exception 'Write the reason. The advertiser reads it.' using errcode = 'P0001'; end if;
  if b.paid_at is not null or app.booking_held_cents(b.number) > 0 or app.etransfer_waiting(b.number) then raise exception 'Money came in on this request. Cancel it under Change the status, so the refund is prepared.' using errcode = 'P0001'; end if;
  update app.payment_request set status = 'canceled' where reference = b.number and status = 'open';
  update app.slot_booking set status = 'cancelled', decline_reason = v_why where id = b.id;
  perform app.booking_lead_answered(b.lead_id);
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', case when b.status = 'quoted' then 'Quote withdrawn: ' else 'Request declined: ' end || b.number, '/staff/bookings/' || b.id, current_setting('app.staff_id', true));
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

-- nothing paid: a quote is withdrawn and a request declined, each in its own words. With money in, it stays a cancellation with its refund.
select pg_temp.patch_fn('app.slot_booking_notices()'::regprocedure, $o$perform app.notify('advertiser_booking_cancelled_by_us', new.id, jsonb_build_object('paid', v_held > 0, 'paid_cents', nullif(v_held, 0)), false,$o$,
  $n$perform app.notify(case when v_held > 0 then 'advertiser_booking_cancelled_by_us' when old.status = 'quoted' then 'advertiser_quote_withdrawn' when new.decline_reason is not null then 'advertiser_request_declined' else 'advertiser_booking_cancelled_by_us' end,
          new.id, jsonb_build_object('paid', v_held > 0, 'paid_cents', nullif(v_held, 0), 'reason', new.decline_reason), false,$n$);

-- 5. A new run date that staff propose --------------------------------------------------------------------------------------------------
create function app.change_offer_create(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; v_to app.run; v_from app.run; v_end timestamptz; v_id uuid; v_note text := nullif(btrim(left(p ->> 'note', 1000)), '');
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if b.status not in ('booked', 'artwork_ok') then raise exception 'Propose a new run date for a booked slot that is not printed. On a request, send a quote for the other run.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.advertiser where id = b.advertiser_id and email is not null and not blocked) then raise exception 'This advertiser has no email address. Call them.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.change_offer where booking_id = b.id and status = 'waiting') then raise exception 'A new run date waits for their answer already.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.change_ask where booking_id = b.id and status = 'waiting') then raise exception 'They asked for a change themselves. Answer that one first.' using errcode = 'P0001'; end if;
  select * into v_from from app.run where id = b.run_id;
  select * into v_to from app.run where id = nullif(p ->> 'run_id', '')::uuid and area_id = b.area_id;
  if v_to.id is null or v_to.id = v_from.id then raise exception 'Pick another run date in the same area.' using errcode = 'P0001'; end if;
  perform app.run_check(v_to.id, b.industry_id, b.id);
  v_end := least(now() + make_interval(days => greatest(1, app.setting_int('change_offer_days', 5))), least(v_from.run_date, v_to.run_date)::timestamp at time zone 'America/Toronto' - interval '12 hours');
  if v_end < now() + interval '12 hours' then raise exception 'The run is too close to wait for an answer by email. Call them.' using errcode = 'P0001'; end if;
  insert into app.change_offer (booking_id, from_run, to_run, note, expires_at, created_by) values (b.id, v_from.id, v_to.id, v_note, v_end, p_staff) returning id into v_id;
  perform app.notify('advertiser_change_proposed', b.id, jsonb_build_object('old_run_date', v_from.run_date, 'new_run_date', v_to.run_date, 'note', v_note, 'until', v_end), false, 'advertiser', 'offer:' || v_id);
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', 'New run date proposed for ' || b.number, '/staff/bookings/' || b.id, p_staff::text);
  perform app.live_bump(array['bookings', 'activity']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create function app.change_offer_withdraw(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.change_offer set status = 'withdrawn', answered_at = now() where booking_id = (p ->> 'id')::uuid and status = 'waiting';
  if not found then raise exception 'No new run date waits for an answer.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['bookings']);
  return jsonb_build_object('ok', true);
end $$;

create function app.change_offer_answer(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; o app.change_offer; v_yes boolean := coalesce((p ->> 'accept')::boolean, false); v_day date;
begin
  select * into b from app.slot_booking where id = app.booking_by_token(p_token) for update;
  select * into o from app.change_offer where booking_id = b.id and status = 'waiting' for update;
  if o.id is null or o.expires_at <= now() or b.run_id is distinct from o.from_run or b.status not in ('booked', 'artwork_ok') then
    raise exception 'This new run date is no longer open. Your slot stays as it is. Write to us if you want to change it.' using errcode = 'P0001'; end if;
  select run_date into v_day from app.run where id = o.to_run;
  if v_yes then
    perform app.run_check(o.to_run, b.industry_id, b.id);
    update app.slot_booking set run_id = o.to_run, artwork_reminded_at = null where id = b.id;
    perform app.notify('advertiser_change_request_approved', b.id, jsonb_build_object('what', app.change_words('move_run'), 'new_run_date', v_day), false, 'advertiser', 'offerok:' || o.id);
  end if;
  update app.change_offer set status = case when v_yes then 'accepted' else 'declined' end, answered_at = now() where id = o.id;
  perform app.alert_raise('advertiser_answered', b.number || case when v_yes then ' moves to ' else ' stays as it is, not ' end || to_char(v_day, 'FMMonth FMDD'), null, '/staff/bookings/' || b.id);
  insert into app.activity (kind, summary, url) values ('slot_booking', case when v_yes then 'The advertiser accepted the new run date of ' else 'The advertiser kept the run date of ' end || b.number, '/staff/bookings/' || b.id);
  perform app.live_bump(array['bookings', 'runs', 'activity']);
  return jsonb_build_object('ok', true, 'accepted', v_yes);
end $$;

create function app.job_change_offers(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; n_rem integer := 0; n_exp integer := 0;
begin
  for r in select o.*, b.number, b.run_id, b.status as slot, f.run_date as old_day, t.run_date as new_day from app.change_offer o join app.slot_booking b on b.id = o.booking_id join app.run f on f.id = o.from_run join app.run t on t.id = o.to_run where o.status = 'waiting' for update of o skip locked loop
    if r.run_id is distinct from r.from_run or r.slot not in ('booked', 'artwork_ok') then   -- the slot moved on another way: nothing is left to answer
      update app.change_offer set status = 'withdrawn', answered_at = p_now where id = r.id;
    elsif r.expires_at <= p_now then
      update app.change_offer set status = 'expired', answered_at = p_now where id = r.id;
      perform app.notify('advertiser_change_proposal_expired', r.booking_id, jsonb_build_object('old_run_date', r.old_day, 'new_run_date', r.new_day), false, 'advertiser', 'offerend:' || r.id);
      perform app.alert_raise('advertiser_answered', 'No answer about the new run date of ' || r.number, 'The slot stays on its run. Call them if it has to move.', '/staff/bookings/' || r.booking_id);
      n_exp := n_exp + 1;
    elsif r.reminded_at is null and p_now > r.created_at + (r.expires_at - r.created_at) / 2 and r.expires_at > p_now + interval '6 hours' and app.text_hours(p_now) = p_now then
      update app.change_offer set reminded_at = p_now where id = r.id;
      perform app.notify('advertiser_change_proposed', r.booking_id, jsonb_build_object('old_run_date', r.old_day, 'new_run_date', r.new_day, 'note', r.note, 'until', r.expires_at, 'again', true), false, 'advertiser', 'offeragain:' || r.id);
      n_rem := n_rem + 1;
    end if;
  end loop;
  return jsonb_build_object('reminded', n_rem, 'expired', n_exp);
end $$;

-- 6. A quote left unpaid, and the days before the run -----------------------------------------------------------------------------------
-- One link to finish for each quote: an hour after they started to pay and left, or a day after the quote when they did not start.
-- Their card was refused, they told us of an e-Transfer, they asked something: that has its own email, so this one stays away.
create function app.job_unfinished_quotes(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare b record; n integer := 0; v_h integer := app.setting_int('quote_unfinished_hours', 24);
begin
  if app.text_hours(p_now) is distinct from p_now then return 0; end if;   -- by day
  if v_h > 0 then
    for b in select s.id, s.number, s.quote_sent_at, q.at as begun from app.slot_booking s left join lateral (select max(y.created_at) as at from app.payment_request y where y.reference = s.number and y.party_id = s.advertiser_id and y.created_at > s.quote_sent_at) q on true
      where s.status = 'quoted' and s.paid_at is null and s.quote_cents is not null and s.quote_reminded_at is null and s.quote_expires_at > p_now + interval '12 hours'
        and s.quote_sent_at > p_now - make_interval(hours => v_h + 72)
        and (q.at < p_now - interval '1 hour' or (q.at is null and s.quote_sent_at < p_now - make_interval(hours => v_h)))
        and not exists (select 1 from app.notice x where x.dedupe = 'unfinished:' || s.id || ':' || s.quote_sent_at)
        and not exists (select 1 from app.notice x where x.booking_id = s.id and x.code = 'advertiser_payment_failed' and x.created_at > s.quote_sent_at)
        and not exists (select 1 from app.change_ask a where a.booking_id = s.id and a.status = 'waiting')
        and not (s.info_asked_at is not null and s.info_answered_at is null)
        and app.booking_held_cents(s.number) = 0 and not exists (select 1 from app.payment y where y.reference = s.number and y.status in ('pending', 'authorized'))   -- their money is on its way or looked at
        and app.booking_net_cents(s.id) = 0 and not app.etransfer_waiting(s.number) and not app.price_untold(s.id) and app.run_problem(s.id) is null
      for update of s skip locked loop
      perform app.notify('advertiser_quote_unfinished', b.id, jsonb_build_object('begun', b.begun is not null), false, 'advertiser', 'unfinished:' || b.id || ':' || b.quote_sent_at);
      n := n + 1;
    end loop;
  end if;
  -- three days without an answer to our question: somebody calls, once
  for b in select s.id, s.number, s.info_asked_at from app.slot_booking s where s.status in ('requested', 'quoted') and s.info_asked_at between p_now - interval '10 days' and p_now - interval '3 days' and s.info_answered_at is null
      and not exists (select 1 from app.todo t where t.kind = 'slot_request_reply' and t.subject_id = s.id and t.created_at > s.info_asked_at) loop
    perform app.todo_open('slot_request_reply', b.id, 'No answer to our question: call about ' || b.number, 'sales', '/staff/bookings/' || b.id, null, 1);
  end loop;
  return n;
end $$;

create function app.job_run_soon(p_today date default (now() at time zone 'America/Toronto')::date) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare b record; n integer := 0;
begin
  for b in select s.id, r.run_date from app.slot_booking s join app.run r on r.id = s.run_id
    where s.status in ('booked', 'artwork_ok', 'printed') and r.status in ('planned', 'printing') and r.run_date between p_today + 1 and p_today + app.setting_int('run_soon_days', 3)
      and not exists (select 1 from app.notice x where x.dedupe = 'runsoon:' || s.id || ':' || r.run_date)
      and not exists (select 1 from app.change_offer o where o.booking_id = s.id and o.status = 'waiting') loop
    -- a run that moves to another day is told again: the key holds the day
    perform app.notify('advertiser_run_soon', b.id, '{}'::jsonb, false, 'advertiser', 'runsoon:' || b.id || ':' || b.run_date);
    n := n + 1;
  end loop;
  return n;
end $$;

-- 7. Leads: nobody took it, back on the site --------------------------------------------------------------------------------------------
create function app.lead_alerts(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare l record; r app.alert_rule; h jsonb; v_gap integer := app.setting_int('lead_alert_again_minutes', 30); v_hot integer := app.setting_int('lead_hot_score', 50); v_url text; n_again integer := 0; n_hot integer := 0;
begin
  if app.text_hours(p_now) is distinct from p_now then return jsonb_build_object('again', 0, 'hot', 0); end if;
  if v_gap > 0 then
    for l in select x.id, x.created_at, a.n, a.last from app.lead x
        cross join lateral (select count(distinct y.created_at) as n, max(y.created_at) as last from app.alert y where y.code = 'lead_unassigned' and y.url = '/staff/leads?lead=' || x.id) a
      where x.status = 'new' and x.owner_id is null and x.last_contact_at is null and x.source <> 'unfinished_form' and x.wants is null and x.created_at > p_now - interval '2 days'
        and a.n between 1 and 9 and a.last <= p_now - make_interval(mins => v_gap * (2 ^ (a.n - 1))::integer)
        and not exists (select 1 from app.slot_booking b where b.lead_id = x.id and (b.status <> 'requested' or b.assignee_staff_id is not null or b.quote_sent_at is not null or b.info_asked_at is not null))
      order by x.created_at limit 20 loop
      v_url := '/staff/leads?lead=' || l.id;
      update app.alert set read_at = p_now where code = 'lead_unassigned' and url = v_url and read_at is null;   -- one open alert a person, never a pile
      perform app.alert_raise('lead_unassigned', 'Nobody took this lead yet', 'It came in ' || to_char(l.created_at at time zone 'America/Toronto', 'FMMonth FMDD "at" FMHH12:MI AM') || '. Press Take it and answer.', v_url);
      n_again := n_again + 1;
    end loop;
  end if;
  if v_hot > 0 then
    select * into r from app.alert_rule where rule = 'lead_hot' and enabled;
    for l in select x.* from app.lead x where r.rule is not null and x.status in ('new', 'contacted') and x.wants is null and x.visitor is not null and x.created_at between p_now - interval '60 days' and p_now - interval '1 hour'
        and exists (select 1 from app.visitor_signal v where v.visitor = x.visitor and v.at > p_now - interval '15 minutes')
        and not exists (select 1 from app.alert y where y.code = 'lead_hot' and y.url = '/staff/leads?lead=' || x.id and y.created_at > p_now - interval '24 hours')
      order by x.created_at desc limit 20 loop
      select app.lead_heat(x) into h from app.lead x where x.id = l.id;
      continue when (h ->> 'score')::integer < v_hot;
      v_url := '/staff/leads?lead=' || l.id;
      if exists (select 1 from app.staff s where s.id = l.owner_id and s.active and not app._agent_is(s.id)) then
        insert into app.alert (staff_id, code, tier, title, body, url, grp) values (l.owner_id, 'lead_hot', r.tier, 'Your lead is on the site now: ' || left(coalesce(l.business_name, l.name, 'a visitor'), 80), (select string_agg(t, ', ') from jsonb_array_elements_text(h -> 'why') t), v_url, r.grp);
        perform app.live_bump(array['alerts']);
      else
        perform app.alert_raise('lead_hot', 'A hot lead is on the site now: ' || left(coalesce(l.business_name, l.name, 'a visitor'), 80), (select string_agg(t, ', ') from jsonb_array_elements_text(h -> 'why') t), v_url);
      end if;
      n_hot := n_hot + 1;
    end loop;
  end if;
  return jsonb_build_object('again', n_again, 'hot', n_hot);
end $$;
select pg_temp.patch_fn('app.leads_waiting()'::regprocedure, $o$where x.source <> 'unfinished_form' and x.status = 'new'$o$, $n$where x.source <> 'unfinished_form' and x.wants is null and x.status = 'new'$n$);

-- 8. What a message is: their own choice on the form, to deliver for us, or no lead at all ----------------------------------------------------------------
-- Only what cannot be a customer: a code, a bank's notice, or an offer of search ranking, links or leads for our own business.
-- A lost customer costs more than a pitch in the list, so a message with one buying word is always a lead, and so is a doubt.
create function app.message_junk(p_message text) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(p_message !~* '(flyer|flier|hanger|\mslots?\M|\mpric(e|es|ing)\M|\mquotes?\M|\mdeposits?\M|\mcosts?\M|how much|advert|campaign|\mprint|\mdeliver|\mdistribut|\mbook(ing)?\M|\morders?\M|\mareas?\M|neighbou?rhood|\mdoors?\M)'
    and (p_message ~* '\myour (verification|security|one[- ]time|login) (code|password|passcode) is:? *[0-9]{4,8}\M'
    or p_message ~* '\minterac e-?transfer\M[^.?\n]{0,60}\m(has been|was|will be|is) (automatically )?(deposited|accepted|expired)\M'
    or p_message ~* '\mwe (can|will|could|would like to|provide|offer|sell)\M[^.?\n]{0,60}\m(seo|backlinks?|guest posts?|sponsored posts?|web(site)? (design|development|redesign)|qualified leads|email lists?|rank)\M[^.?\n]{0,60}\m(your (web)?site|your (business|company)|first page of google)\M'), false) $$;

select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$v_adv uuid; v_lead uuid; v_booking uuid; v_number text; v_token text; v_area_name text;
begin$o$, $n$v_adv uuid; v_lead uuid; v_booking uuid; v_number text; v_token text; v_area_name text;
  v_wants text := case when v_kind = 'contact' and p ->> 'service' = 'Deliver for AdRunners' then 'deliver' end;
  v_junk boolean := v_kind = 'contact' and app.message_junk(v_message);
begin$n$);
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$visitor, brand_id, kind, advertiser_id, form_data)$o$, $n$visitor, brand_id, kind, advertiser_id, wants, status, form_data)$n$);
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$'adrunners', v_kind, v_adv,$o$, $n$'adrunners', v_kind, v_adv, v_wants, case when v_junk then 'spam' else 'new' end,$n$);
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$  else
    perform app.todo_open('lead_reply', v_lead, 'Reply to a new enquiry',$o$, $n$  elsif v_junk then
    null;   -- kept under Spam on the leads page, and nobody is called for it
  elsif v_wants = 'deliver' then
    perform app.lead_call_team(x) from app.lead x where x.id = v_lead;
    insert into app.activity (kind, summary, url) values ('lead', 'Somebody wants to deliver for us', '/staff/leads');
  else
    perform app.todo_open('lead_reply', v_lead, 'Reply to a new enquiry',$n$);
select pg_temp.patch_fn('app.capture(jsonb)'::regprocedure, $o$'token', v_token, 'repeat', false);$o$, $n$'token', v_token, 'repeat', false, 'wants', v_wants, 'junk', v_junk);$n$);
-- Spam is kept where staff find it, above the closed ones, and a person can take a lead out of it: it is new again, with its To do and alert
insert into app.status_flow (entity, from_status, to_status) values ('lead', 'spam', 'new');
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$order by (l.status in ('new', 'contacted')) desc, l.created_at desc$o$,
  $n$order by case when l.status in ('new', 'contacted') then 0 when l.status = 'spam' and l.created_at > now() - interval '60 days' then 1 else 2 end, l.created_at desc$n$);
create function app.lead_call_team(l app.lead) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if l.wants = 'deliver' then
    perform app.todo_open('deliver_reply', l.id, 'Answer ' || coalesce(l.name, 'somebody') || ', who wants to deliver', 'ops', '/staff/leads?lead=' || l.id, null, 1);
    perform app.alert_raise('deliver_new', 'Somebody wants to deliver for us', null, '/staff/leads?lead=' || l.id);
  else
    perform app.todo_open('lead_reply', l.id, 'Reply to a new enquiry', 'sales', '/staff/leads?lead=' || l.id, null, 1);
    perform app.alert_raise('lead_new', 'An enquiry waits for an answer', null, '/staff/leads?lead=' || l.id);
  end if;
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$      update app.lead set status = p ->> 'to', owner_id = coalesce(owner_id, p_staff) where id = (p ->> 'id')::uuid and app.lead_seen(owner_id);$o$,
  $n$      if p ->> 'to' = 'new' then   -- not spam: the team is called for it as for a new lead, and it keeps no owner it did not have
        perform app.lead_not_spam((p ->> 'id')::uuid); return jsonb_build_object('ok', true);
      end if;
      update app.lead set status = p ->> 'to', owner_id = coalesce(owner_id, p_staff) where id = (p ->> 'id')::uuid and app.lead_seen(owner_id);$n$);
create function app.lead_not_spam(p_id uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead;
begin
  update app.lead set status = 'new' where id = p_id and status = 'spam' and app.lead_seen(owner_id) returning * into l;
  if l.id is null then raise exception 'This lead is not under Spam any more. Reload the page.' using errcode = 'P0001'; end if;
  perform app.lead_call_team(l);
  perform app.live_bump(array['leads']);
end $$;
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$'kind', l.kind,$o$, $n$'kind', l.kind, 'wants', l.wants,$n$);

-- an agent answers advertisers: a person who wants to deliver waits for Operations
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$where l.source <> 'unfinished_form' and l.status = 'new'$o$, $n$where l.source <> 'unfinished_form' and l.wants is null and l.status = 'new'$n$);

-- a request with our question open is not one that went quiet
select pg_temp.patch_fn('app._agent_daily(text)'::regprocedure, $o$where b.status = 'requested' and b.created_at between now() - interval '14 days'$o$, $n$where b.status = 'requested' and b.info_asked_at is null and b.created_at between now() - interval '14 days'$n$);

-- Operations answer a person who wants to deliver: they become a distributor, or hear no with a reason
create function app.lead_deliver(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v jsonb := '{}'; v_why text := nullif(btrim(left(p ->> 'reason', 500)), '');
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid and wants = 'deliver' for update;
  if l.id is null then raise exception 'That person was not found.' using errcode = 'P0001'; end if;
  if l.status not in ('new', 'contacted') then raise exception 'This one is answered already.' using errcode = 'P0001'; end if;
  if p ->> 'what' = 'customer' then   -- they want to buy: Sales answer them
    update app.lead set wants = null, status = case when status = 'contacted' then status else 'new' end where id = l.id returning * into l;
    perform app.lead_call_team(l);
  elsif p ->> 'what' = 'accept' then
    if exists (select 1 from app.distributor d where (l.email is not null and lower(l.email) in (lower(d.email), lower(d.payout_email))) or app.phone_e164(d.phone) = app.phone_e164(l.phone)) then raise exception 'This person is a distributor already. Mark the lead as won.' using errcode = 'P0001'; end if;
    v := app.distributor_save(jsonb_build_object('name', l.name, 'email', l.email, 'phone', l.phone), p_staff, false);
    update app.lead set status = 'won', owner_id = coalesce(owner_id, p_staff), last_contact_at = now() where id = l.id;
  elsif p ->> 'what' = 'decline' then
    update app.lead set status = 'lost', owner_id = coalesce(owner_id, p_staff), last_contact_at = now() where id = l.id;
    if l.email is not null then v := jsonb_build_object('mail', jsonb_build_array(jsonb_build_object('code', 'distributor_declined', 'to', l.email, 'dedupe', 'ddecline:' || l.id, 'vars', jsonb_build_object('name', l.name, 'reason', v_why, 'path', '/deliver')))); end if;
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  perform app.todo_close('deliver_reply', l.id);
  perform app.live_bump(array['leads', 'runs']);
  return jsonb_build_object('ok', true) || v;
end $$;

-- 9. Distributors -----------------------------------------------------------------------------------------------------------------------
-- The rate of a day: a new rate counts from its day, and doors of an earlier day keep the rate of that day.
create function app.distributor_rate_on(d app.distributor, p_day date) returns integer
language sql stable set search_path = app, pg_temp as $$
  select case when p_day >= d.next_rate_on then d.next_rate_cents when p_day < d.rate_since then coalesce(d.rate_was_cents, d.rate_per_1000_cents) else d.rate_per_1000_cents end $$;
select pg_temp.patch_fn('app.distributor_drop_add(jsonb, uuid)'::regprocedure, $o$(p ->> 'doors')::integer, d.rate_per_1000_cents,$o$, $n$(p ->> 'doors')::integer, app.distributor_rate_on(d, v_on),$n$);
select pg_temp.patch_fn('app.route_do(text, jsonb)'::regprocedure, $o$app.today(), v_doors, d.rate_per_1000_cents,$o$, $n$app.today(), v_doors, app.distributor_rate_on(d, app.today()),$n$);

-- A distributor without an email address hears it from a person: a To do for Operations with the words to say
create function app.distributor_tell(d app.distributor, p_kind text, p_what text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if coalesce(d.email, d.payout_email) is not null then return; end if;
  perform app.todo_close(p_kind, d.id);   -- the last word counts
  perform app.todo_open(p_kind, d.id, 'No email address: tell ' || d.name || ' that ' || p_what, 'ops', '/staff/distributors/' || d.id, null, 1);
end $$;

-- A lower rate for somebody who works for us waits the days of notice; a higher one may start today. Either way they are told by email.
create function app.distributor_rate_set(d app.distributor, p_rate integer, p_from text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_today date := app.today(); v_days integer := greatest(0, app.setting_int('distributor_notice_days', 14)); v_from date; v_notice boolean;
begin
  if p_rate = d.rate_per_1000_cents then return '[]'::jsonb; end if;   -- the form sends the rate of today with every save
  begin v_from := nullif(btrim(p_from), '')::date; exception when others then raise exception 'Enter the day as YYYY-MM-DD.' using errcode = 'P0001'; end;
  v_notice := p_rate < d.rate_per_1000_cents and d.status <> 'ended' and app.distributor_worked(d.id)
    and not coalesce(d.rate_since >= v_today - 1 and p_rate >= d.rate_was_cents, false);   -- a rise typed wrong is put right at once
  v_from := coalesce(v_from, case when v_notice then v_today + v_days else v_today end);
  if v_notice and v_from < v_today + v_days then raise exception 'A lower rate needs % days of notice. Pick % or later.', v_days, to_char(v_today + v_days, 'FMMonth FMDD, YYYY') using errcode = 'P0001'; end if;
  if v_from > v_today + 365 then raise exception 'Pick a day within a year.' using errcode = 'P0001'; end if;
  if v_from <= v_today then
    -- who never worked has no earlier rate to keep, and a rate put right the same day or the next keeps the one from before the mistake
    update app.distributor set rate_was_cents = case when rate_since >= v_today - 1 then rate_was_cents when app.distributor_worked(d.id) then rate_per_1000_cents end,
      rate_since = case when rate_since >= v_today - 1 then rate_since when app.distributor_worked(d.id) then v_today end, rate_per_1000_cents = p_rate, next_rate_cents = null, next_rate_on = null where id = d.id;
  else
    if d.next_rate_cents = p_rate and d.next_rate_on = v_from then return '[]'::jsonb; end if;
    update app.distributor set next_rate_cents = p_rate, next_rate_on = v_from where id = d.id;
  end if;
  if d.status = 'ended' then return '[]'::jsonb; end if;
  if app.distributor_worked(d.id) then perform app.distributor_tell(d, 'distributor_rate_tell', 'their rate per 1,000 doors is ' || app.money_text(p_rate) || ' from ' || to_char(greatest(v_from, v_today), 'FMMonth FMDD')); end if;
  return app.distributor_mail(d, 'distributor_rate_changed', jsonb_build_object('path', '/my-routes/' || app.distributor_key_new(d.id), 'old_cents', d.rate_per_1000_cents, 'new_cents', p_rate, 'from_on', greatest(v_from, v_today)), 'drate:' || d.id || ':' || p_rate || ':' || v_from || ':' || extract(epoch from now())::bigint);
end $$;

-- the rate that was to come does not come
create function app.distributor_rate_keep(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor;
begin
  select * into d from app.distributor where id = (p ->> 'id')::uuid for update;
  if d.next_rate_on is null then raise exception 'No new rate is planned for this distributor.' using errcode = 'P0001'; end if;
  update app.distributor set next_rate_cents = null, next_rate_on = null, updated_at = now() where id = d.id;
  perform app.distributor_tell(d, 'distributor_rate_tell', 'their rate stays ' || app.money_text(d.rate_per_1000_cents) || ' per 1,000 doors');
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'mail', app.distributor_mail(d, 'distributor_rate_changed', jsonb_build_object('path', '/my-routes/' || app.distributor_key_new(d.id), 'old_cents', d.rate_per_1000_cents, 'new_cents', d.next_rate_cents, 'from_on', d.next_rate_on, 'stays', 'yes'),
    'dratekeep:' || d.id || ':' || extract(epoch from now())::bigint));
end $$;

select pg_temp.patch_fn('app.distributor_save(jsonb, uuid, boolean)'::regprocedure, $o$declare v app.distributor; v_rate integer;$o$, $n$declare v app.distributor; v_rate integer; v_mail jsonb := '[]';$n$);
select pg_temp.patch_fn('app.distributor_save(jsonb, uuid, boolean)'::regprocedure, $o$    return jsonb_build_object('ok', true, 'id', v.id);$o$,
  $n$    return jsonb_build_object('ok', true, 'id', v.id, 'mail', app.distributor_mail(v, 'distributor_approved', jsonb_build_object('path', '/my-routes/' || app.distributor_key_new(v.id), 'new_cents', v.rate_per_1000_cents), 'dwelcome:' || v.id));$n$);
select pg_temp.patch_fn('app.distributor_save(jsonb, uuid, boolean)'::regprocedure, $o$status = coalesce(nullif(p ->> 'status', ''), status), rate_per_1000_cents = coalesce(v_rate, rate_per_1000_cents),$o$, $n$status = coalesce(nullif(p ->> 'status', ''), status),$n$);
select pg_temp.patch_fn('app.distributor_save(jsonb, uuid, boolean)'::regprocedure, $o$  if not found then raise exception 'That distributor was not found.' using errcode = 'P0001'; end if;$o$,
  $n$  if not found then raise exception 'That distributor was not found.' using errcode = 'P0001'; end if;
  if v_rate is not null then
    select * into v from app.distributor where id = (p ->> 'id')::uuid for update;
    v_mail := app.distributor_rate_set(v, v_rate, p ->> 'rate_from');
  end if;$n$);
select pg_temp.patch_fn('app.distributor_save(jsonb, uuid, boolean)'::regprocedure, $o$return jsonb_build_object('ok', true, 'id', p ->> 'id');$o$, $n$return jsonb_build_object('ok', true, 'id', p ->> 'id', 'mail', v_mail);$n$);

select pg_temp.patch_fn('app.route_tell(uuid, uuid, text, text, text)'::regprocedure, $o$when 'distributor_route_back' then$o$, $n$when 'distributor_route_approved' then 'Your route is approved' when 'distributor_first_live' then 'Your first route is on' when 'distributor_route_back' then$n$);
-- a route approved: the doors and the amount that stand on their statement
select pg_temp.patch_fn('app.route_drop_changed(uuid, text, text, uuid)'::regprocedure, $o$    perform app.route_log(r.id, 'approved', v_who);
    return '{}'::jsonb;$o$, $n$    perform app.route_log(r.id, 'approved', v_who);
    return jsonb_build_object('mail', (select coalesce(jsonb_agg(jsonb_set(m, '{vars}', (m -> 'vars') || jsonb_build_object('doors', x.doors, 'amount_cents', x.amount_cents))), '[]')
      from app.distributor_drop x, jsonb_array_elements(app.route_tell(r.id, r.distributor_id, 'distributor_route_approved', null, 'rok:' || p_drop)) m where x.id = p_drop));$n$);

-- each day: a rate that starts today is in place, and a distributor whose first route is on hears what to do
create function app.distributor_news(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_today date := (p_now at time zone 'America/Toronto')::date; r record; v_mail jsonb := '[]';
begin
  update app.distributor set rate_was_cents = rate_per_1000_cents, rate_since = next_rate_on, rate_per_1000_cents = next_rate_cents, next_rate_cents = null, next_rate_on = null, updated_at = now() where next_rate_on <= v_today;
  if app.text_hours(p_now) is distinct from p_now then return jsonb_build_object('mail', v_mail); end if;
  for r in select distinct on (d.id) d.id, x.id as route from app.distributor d join app.route x on x.distributor_id = d.id join app.run u on u.id = x.run_id
      where d.status = 'active' and d.live_told_at is null and x.status in ('accepted', 'started') and (u.status = 'out' or x.due_from <= v_today) and x.due_to >= v_today order by d.id, x.due_from loop
    update app.distributor set live_told_at = p_now where id = r.id;
    v_mail := v_mail || app.route_tell(r.route, r.id, 'distributor_first_live', null, 'dlive:' || r.id);
  end loop;
  return jsonb_build_object('mail', v_mail);
end $$;

-- Mondays: what last week brought and what comes this week. Nothing happened and nothing comes: no email.
create function app.job_distributor_week(p_today date default (now() at time zone 'America/Toronto')::date) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor; w record; v_next integer; v_mail jsonb := '[]';
begin
  for d in select * from app.distributor where status = 'active' and coalesce(email, payout_email) is not null loop
    select count(*) filter (where status in ('confirmed', 'paid')) as drops, coalesce(sum(doors) filter (where status in ('confirmed', 'paid')), 0) as doors, coalesce(sum(amount_cents) filter (where status in ('confirmed', 'paid')), 0) as cents,
      count(*) filter (where status = 'recorded') as waiting into w from app.distributor_drop where distributor_id = d.id and drop_on between p_today - 7 and p_today - 1;
    select count(*) into v_next from app.route where distributor_id = d.id and status in ('accepted', 'started') and due_from <= p_today + 6 and due_to >= p_today;
    continue when w.drops + w.waiting + v_next = 0;
    v_mail := v_mail || app.distributor_mail(d, 'distributor_week', jsonb_build_object('token', app.distributor_key_new(d.id), 'first_drop_on', p_today - 7, 'last_drop_on', p_today - 1,
      'drops', w.drops, 'doors', w.doors, 'amount_cents', w.cents, 'waiting', w.waiting, 'next', v_next), 'dweek:' || d.id || ':' || p_today);
  end loop;
  return jsonb_build_object('mail', v_mail);
end $$;

-- new terms for distributors: each one reads them the days of notice before they start
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$v_ver integer; v_mail jsonb;$o$, $n$v_ver integer; v_mail jsonb; v_from date := case when p ->> 'audience' = 'distributor' then app.today() + greatest(0, app.setting_int('distributor_notice_days', 14)) end;$n$);
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$if v_aud not in ('advertiser', 'staff') then$o$, $n$if v_aud not in ('advertiser', 'staff', 'distributor') then$n$);
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$(audience, version, summary, url, published_by) values (v_aud, v_ver, left(v_sum, 600), coalesce(nullif(p ->> 'url', ''), '/terms'), p_staff);$o$,
  $n$(audience, version, summary, url, published_by, starts_on) values (v_aud, v_ver, left(v_sum, 600), coalesce(nullif(p ->> 'url', ''), '/terms'), p_staff, v_from);$n$);
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$    union select email from app.staff where v_aud = 'staff'$o$, $n$    union select coalesce(email, payout_email) from app.distributor where v_aud = 'distributor' and status in ('active', 'paused') and coalesce(email, payout_email) is not null
    union select email from app.staff where v_aud = 'staff'$n$);
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$'summary', left(v_sum, 600), 'emails'$o$, $n$'summary', left(v_sum, 600), 'starts_on', v_from, 'emails'$n$);
select pg_temp.patch_fn('app.terms_publish(jsonb, uuid)'::regprocedure, $o$  return jsonb_build_object('ok', true, 'version', v_ver,$o$, $n$  if v_aud = 'distributor' then
    perform app.distributor_tell(d, 'distributor_terms_tell', 'our terms change on ' || to_char(v_from, 'FMMonth FMDD')) from app.distributor d where d.status in ('active', 'paused');
  end if;
  return jsonb_build_object('ok', true, 'version', v_ver,$n$);
select pg_temp.patch_fn('app.terms_admin()'::regprocedure, $o$'published_at', v.published_at,$o$, $n$'published_at', v.published_at, 'starts_on', v.starts_on,$n$);

-- 10. Staff write with our own contact details ------------------------------------------------------------------------------------------
-- A phone number or an email address in a message of staff is ours, or the reader's own. What is wrong with it, or null.
create function app.contact_error(p_body text, p_email text, p_phone text) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  with ours as (select lower(m[1]) as a from app.setting s, regexp_matches(s.value #>> '{}', '([[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,})', 'g') m where s.key in ('support_email', 'staff_alert_email', 'etransfer_email', 'from_email')),
  mails as (select lower(m[1]) as a from regexp_matches(coalesce(p_body, ''), '([[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,})', 'g') m),
  phones as (select app.phone_e164(m[1]) as n from regexp_matches(coalesce(p_body, ''), '(?<![[:alnum:]/#-])((?:\+?1[ .-]?)?\(?[2-9][0-9]{2}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4})(?![[:alnum:]-])', 'g') m)
  select case
    when exists (select 1 from mails where a is distinct from lower(btrim(p_email)) and a not in (select a from ours) and split_part(a, '@', 2) not in (select split_part(a, '@', 2) from ours)) then 'Write with our own email address. Take the other address out of the message.'
    when exists (select 1 from phones where n is not null and n is distinct from app.phone_e164(p_phone) and n is distinct from app.phone_e164(app.setting_text('phone'))) then 'Write with our own phone number. Take the other number out of the message.' end $$;
select pg_temp.patch_fn('app.text_send(jsonb, uuid)'::regprocedure, $o$  v_signer := app._staff_first_name(p_staff);$o$, $n$  if app.contact_error(v_body, (select email from app.advertiser where app.phone_e164(phone) = v_phone order by created_at limit 1), v_phone) is not null then
    raise exception '%', app.contact_error(v_body, (select email from app.advertiser where app.phone_e164(phone) = v_phone order by created_at limit 1), v_phone) using errcode = 'P0001'; end if;
  v_signer := app._staff_first_name(p_staff);$n$);
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $o$  perform pg_advisory_xact_lock(hashtextextended('lead_email:' || v_id, 0));$o$, $n$  if app.contact_error(v_subject || ' ' || v_body, v_to, (select phone from app.lead where id::text = v_id)) is not null then
    raise exception '%', app.contact_error(v_subject || ' ' || v_body, v_to, (select phone from app.lead where id::text = v_id)) using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lead_email:' || v_id, 0));$n$);

-- 11. What the pages read, the door, erasing ---------------------------------------------------------------------------------------------
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$'id', b.id) || app.booking_money_public(b.id)$o$, $n$'id', b.id,
    'info_ask', case when b.status in ('requested', 'quoted') and b.info_answered_at is null then b.info_ask end,
    'offer', (select jsonb_build_object('old_run_date', f.run_date, 'new_run_date', t.run_date, 'note', o.note, 'until', o.expires_at) from app.change_offer o join app.run f on f.id = o.from_run join app.run t on t.id = o.to_run
      where o.booking_id = b.id and o.status = 'waiting' and o.expires_at > now() and o.from_run = b.run_id and b.status in ('booked', 'artwork_ok'))) || app.booking_money_public(b.id)$n$);
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$'number', b.number, 'status', b.status,$o$, $n$'number', b.number, 'status', b.status, 'info_ask', b.info_ask, 'info_asked_at', b.info_asked_at, 'info_answer', b.info_answer, 'decline_reason', b.decline_reason,
    'offer', (select jsonb_build_object('status', o.status, 'run_date', t.run_date, 'until', o.expires_at, 'answered_at', o.answered_at) from app.change_offer o join app.run t on t.id = o.to_run where o.booking_id = b.id order by o.created_at desc limit 1),$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_do:booking_price' then$o$, $n$when 'staff_do:booking_info_ask' then return app.booking_info_ask(p);
    when 'staff_do:booking_decline' then return app.booking_decline(p);
    when 'staff_do:change_offer' then return app.change_offer_create(p, p_staff);
    when 'staff_do:change_offer_withdraw' then return app.change_offer_withdraw(p);
    when 'ops_do:lead_deliver' then return app.lead_deliver(p, p_staff);
    when 'admin_do:distributor_rate_keep' then return app.distributor_rate_keep(p);
    when 'staff_do:booking_price' then$n$);
select pg_temp.patch_fn('app.account_delete(uuid, jsonb)'::regprocedure, $o$  update app.payment_request set status = 'canceled' where party_id = ad.id and status = 'open';$o$, $n$  update app.slot_booking set info_ask = null, info_answer = null, decline_reason = null where advertiser_id = ad.id;
  update app.payment_request set status = 'canceled' where party_id = ad.id and status = 'open';$n$);

-- helpers are closed to everybody; the site's own calls are the six jobs and the two answers of an advertiser
revoke all on function app.booking_info_ask(jsonb), app.booking_decline(jsonb), app.change_offer_create(jsonb, uuid), app.change_offer_withdraw(jsonb), app.message_junk(text), app.lead_deliver(jsonb, uuid), app.booking_lead_answered(uuid), app.lead_call_team(app.lead), app.lead_not_spam(uuid), app.distributor_tell(app.distributor, text, text),
  app.distributor_rate_on(app.distributor, date), app.distributor_rate_set(app.distributor, integer, text), app.distributor_rate_keep(jsonb), app.contact_error(text, text, text) from public, anon, authenticated, service_role;
revoke all on function app.booking_info_answer(text, jsonb), app.change_offer_answer(text, jsonb), app.job_change_offers(timestamptz), app.job_unfinished_quotes(timestamptz), app.job_run_soon(date), app.lead_alerts(timestamptz),
  app.distributor_news(timestamptz), app.job_distributor_week(date) from public, anon, authenticated;
grant execute on function app.booking_info_answer(text, jsonb), app.change_offer_answer(text, jsonb), app.job_change_offers(timestamptz), app.job_unfinished_quotes(timestamptz), app.job_run_soon(date), app.lead_alerts(timestamptz),
  app.distributor_news(timestamptz), app.job_distributor_week(date) to service_role;

update app.schema_marker set version = 176, applied_at = now();
