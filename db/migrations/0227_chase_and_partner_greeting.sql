-- 0227 Documents to sign are chased, distributors get the holiday greeting, and the chat says "available" (platform REQ-150).
-- From @almash/kit sql/sign-docs-chase.sql.tmpl and sql/greeting-partners.sql.tmpl. Change record: docs/changes/. Test: db/tests.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ================================================================ 1. documents to sign are chased
/* the other half of app.sign_doc_todo (0147): the subject is the reason */
create function app.sign_doc_todo_over(p_id uuid, p_title text) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.todo_close('sign_doc', md5(p_id::text || p_title)::uuid) $$;

-- ---------------------------------------------------------------- from the kit: sign-docs-chase.sql.tmpl
-- A document to sign is chased until it is signed, without a person (reference platform REQ-1565). After sign-docs.sql.tmpl.
-- The tick calls signDocs.chase() once a day, in the morning.
--   * Each signer who has not signed gets a reminder 2, 5 and 10 days after the first email. A reminder a person sent counts as
--     one of them. A link that ended starts again with the reminder.
--   * An email that did not go out (told_at is empty on a sent document) is tried again on the next three runs.
--   * Four days after the last reminder, or when no email gets through, the desk gets one To do to call them. It closes when
--     they sign or delete their account, and when the document is withdrawn or opened again.
--   * A document sent more than 45 days ago is left alone: a person decides about it.
-- THE BUSINESS WRITES ONE FUNCTION FIRST, above this text:
--   app.sign_doc_todo_over(p_id uuid, p_title text) returns void     closes the open To do of this document with this title, the
--                                                                   other half of app.sign_doc_todo
alter table app.sign_doc_signer add column call_on timestamptz, add column chase_tries smallint not null default 0;
create function app.sign_doc_call_title(p_name text, p_number text) returns text language sql immutable set search_path = app, pg_temp as $$
  select left('Call ' || p_name, 150) || ': ' || p_number || ' is not signed yet' $$;
create function app.sign_doc_call_over() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if tg_table_name = 'sign_doc_signer' then
    if new.call_on is not null and (new.signed_at is not null and old.signed_at is null or new.name <> old.name) then perform app.sign_doc_todo_over(d.id, app.sign_doc_call_title(old.name, d.number)) from app.sign_doc d where d.id = new.doc_id; end if;
  elsif old.status = 'sent' and new.status in ('withdrawn', 'draft') then
    perform app.sign_doc_todo_over(new.id, app.sign_doc_call_title(s.name, new.number)) from app.sign_doc_signer s where s.doc_id = new.id and s.call_on is not null;
    update app.sign_doc_signer set call_on = null, chase_tries = 0 where doc_id = new.id and signed_at is null and (call_on is not null or chase_tries > 0);
  end if;
  return null;
end $$;
create trigger sign_doc_call_over after update of signed_at, name on app.sign_doc_signer for each row execute function app.sign_doc_call_over();
create trigger sign_doc_call_over after update of status on app.sign_doc for each row execute function app.sign_doc_call_over();

create function app.sign_docs_chase(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; d app.sign_doc; v jsonb := '[]'; v_today date := (p_now at time zone 'America/Toronto')::date;
begin
  for r in select s.id, s.name, s.told_at, s.told_count, s.call_on, s.chase_tries as tries, x.id as doc, x.sent_at, x.number, x.desk,
             v_today - (s.told_at at time zone 'America/Toronto')::date as days
             from app.sign_doc_signer s join app.sign_doc x on x.id = s.doc_id
            where x.status = 'sent' and s.signed_at is null and s.email <> 'deleted@example.test' and x.sent_at > p_now - interval '45 days'
            order by x.sent_at, s.place for update of x, s skip locked loop
    if (r.told_at is null and r.tries < 3) or (r.told_at is not null and r.told_count < 4 and r.days >= case r.told_count when 1 then 2 when 2 then 3 else 5 end) then
      select * into d from app.sign_doc where id = r.doc;
      update app.sign_doc_signer set chase_tries = case when r.told_at is null then r.tries + 1 else 0 end where id = r.id;
      v := v || app.sign_doc_tell(d, array[r.id], case when r.told_count = 0 then 'document_to_sign' else 'document_reminder' end, null, 'admin');
      if r.told_count > 0 then perform app.sign_doc_said(d.id, d.number, 'reminder sent by itself', null); end if;
    elsif (r.told_at is null or (r.told_count >= 4 and r.days >= 4)) and r.call_on is null then
      update app.sign_doc_signer set call_on = p_now where id = r.id;
      perform app.sign_doc_todo(r.doc, app.sign_doc_call_title(r.name, r.number), r.desk);
    end if;
  end loop;
  return v;
end $$;
revoke all on function app.sign_docs_chase(timestamptz), app.sign_doc_call_title(text, text), app.sign_doc_call_over(), app.sign_doc_todo_over(uuid, text) from public, anon, authenticated;
revoke all on function app.sign_doc_call_over() from service_role;
grant execute on function app.sign_docs_chase(timestamptz), app.sign_doc_call_title(text, text), app.sign_doc_todo_over(uuid, text) to service_role;
-- the program terms of distributors have their own reminders (0222), so nobody hears twice
select pg_temp.patch_fn('app.sign_docs_chase(timestamptz)'::regprocedure, $o$and x.sent_at > p_now - interval '45 days'$o$,
  $n$and x.sent_at > p_now - interval '45 days' and not exists (select 1 from app.program_terms_doc pt where pt.doc_id = x.id)$n$);

-- ================================================================ 2. distributors are greeted on a holiday
/* the distributors we work with now. Leaves out test addresses, the team and a person who turned offers off. */
create function app.greeting_partners() returns table (email text, name text) language sql stable security definer set search_path = app, pg_temp as $$
  select d.email, d.name from app.distributor d
   where d.status in ('active', 'paused') and coalesce(btrim(d.email), '') <> ''
     and lower(d.email) !~ '(@|\.)(example\.(com|net|org)|example|test|invalid|localhost)$'
     and not exists (select 1 from app.staff s where lower(s.email) = lower(d.email))
     and not exists (select 1 from app.notify_pref n where n.who = app.nwho('advertiser', lower(d.email)) and n.topic = 'rewards' and n.channel = 'email' and not n.enabled) $$;

-- ---------------------------------------------------------------- from the kit: greeting-partners.sql.tmpl
-- Suppliers are greeted too, and nobody gets two marketing emails within two days (REQ-132; reference platform REQ-1534,
-- REQ-1542 to 1544). After holiday-greetings.sql.tmpl, and after text-stop.sql.tmpl where the business has it. Needs
-- pg_temp.patch_fn (patch-fn.sql.tmpl). No placeholders.
--   * On a holiday each supplier gets the words of the day by itself: no discount, no points and nothing to buy. One who
--     unsubscribed, bounced or texted STOP gets nothing. Somebody who is a customer as well gets the customer's email only.
--   * app.marketing_rested(email): true when no marketing email went, or waits to go, to this address in the last two days. The
--     greeting asks it. EVERY OTHER MARKETING SENDER OF THE BUSINESS ASKS IT TOO, in the same migration: new products, order
--     again, a win-back. An email without a day of its own waits for its turn; it is not dropped.
-- THE BUSINESS WRITES ONE FUNCTION FIRST, above this text (language plpgsql, or sql after its tables):
--   app.greeting_partners() returns table (email text, name text)
--       the suppliers, partner companies or sellers it works with now. Leave out test rows, people on the team, and who left.
-- A business with its own page of email choices patches app.greeting_partner_may to ask it.
-- A business whose emails wait in a table of their own before the outbox patches app.marketing_rested to count those too.
create index if not exists notification_outbox_marketing_to on app.notification_outbox (lower(to_address), created_at desc) where category = 'marketing';
create function app.marketing_rested(p_email text, p_now timestamptz default now()) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select not exists (select 1 from app.notification_outbox o where o.category = 'marketing' and lower(o.to_address) = lower(btrim(p_email))
    and o.status not in ('suppressed', 'failed') and coalesce(o.sent_at, o.created_at) > p_now - interval '2 days') $$;

-- a supplier is greeted because we work together, so no consent to offers is asked; a no of any kind still counts
create function app.greeting_partner_may(p_email text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select p_email is not null and not exists (select 1 from app.email_suppression s where s.address = lower(btrim(p_email)))
     and coalesce((select c.status = 'granted' from app.contact_consent c where lower(btrim(c.email)) = lower(btrim(p_email)) and c.channel = 'email' order by c.at desc, c.id desc limit 1), true) $$;
do $$
begin
  if to_regprocedure('app.email_texted_stop(text)') is not null then
    perform pg_temp.patch_fn('app.greeting_partner_may(text)'::regprocedure, $o$select p_email is not null and$o$, $n$select p_email is not null and not app.email_texted_stop(p_email) and$n$);
  end if;
end $$;

alter table app.greeting_send add column partner boolean not null default false;
select pg_temp.patch_fn('app.greeting_open(timestamptz)'::regprocedure, $o$  return h.code || ': ' || n;$o$, $n$  insert into app.greeting_send (run_id, email, name, partner)
  select distinct on (lower(btrim(p.email))) v_run, lower(btrim(p.email)), left(split_part(btrim(coalesce(p.name, '')), ' ', 1), 60), true
    from app.greeting_partners() p where app.greeting_partner_may(p.email) order by lower(btrim(p.email)), p.name on conflict do nothing;
  return h.code || ': ' || n;$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$select q.run_id, q.email, q.name, q.points,$o$, $n$select q.run_id, q.email, q.name, q.points, q.partner,$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$    if not app.greeting_may(w.email) then$o$, $n$    if not w.partner and not app.marketing_rested(w.email, p_now) then
      update app.greeting_send set status = 'skipped', reason = 'another offer went to them in the last two days', at = p_now where run_id = w.run_id and email = w.email;
      continue;
    end if;
    if not (w.partner and app.greeting_partner_may(w.email) or not w.partner and app.greeting_may(w.email)) then$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$case when w.is_solemn or s.points = 0$o$, $n$case when w.partner or w.is_solemn or s.points = 0$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$'points', w.points, 'offer', w.offer)$o$, $n$'points', w.points, 'partner', w.partner, 'offer', case when w.partner then '{}'::jsonb else w.offer end)$n$);

revoke all on function app.marketing_rested(text, timestamptz), app.greeting_partner_may(text), app.greeting_partners() from public, anon, authenticated;
grant execute on function app.marketing_rested(text, timestamptz), app.greeting_partner_may(text), app.greeting_partners() to service_role;
-- the two days between emails with offers are already the rule of 0226: one rule under both names, asked once
create or replace function app.marketing_rested(p_email text, p_now timestamptz default now()) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select not app.offer_mail_recent(p_email, p_now) $$;
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$    if not w.partner and not app.marketing_rested(w.email, p_now) then
      update app.greeting_send set status = 'skipped', reason = 'another offer went to them in the last two days', at = p_now where run_id = w.run_id and email = w.email;
      continue;
    end if;
$o$, '');

-- ================================================================ 3. the chat: a person is "available"
select pg_temp.patch_fn('app.chat_waits(timestamptz)'::regprocedure, 'on the team is ' || 'free', 'on the team is available');

update app.schema_marker set version = 227, applied_at = now();
