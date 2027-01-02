-- 0227_partners_and_signers: distributors, referral partners and suppliers are greeted on a holiday, and a document to sign is
-- chased until it is signed (platform REQ-132, REQ-112, REQ-150). Kit 0.135.0, greeting-partners and sign-docs-chase. See docs/changes/0227_partners_and_signers.md.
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

/* Who works with us now. Not the team and no test address. An advertiser who turned these emails off stays off. */
create function app.greeting_partners() returns table (email text, name text) language sql stable security definer set search_path = app, pg_temp as $$
  select p.email, p.name from (
    select d.email, d.name from app.distributor d where d.status in ('active', 'paused')
    union all select r.email, coalesce(nullif(btrim(r.contact_name), ''), r.business_name) from app.referral_partner r where r.status = 'active'
    union all select s.email, coalesce(nullif(btrim(s.contact_name), ''), s.name) from app.supplier s where s.status = 'active') p(email, name)
   where coalesce(btrim(p.email), '') <> '' and lower(btrim(p.email)) !~ '(@|\.)(example\.(com|net|org)|example|test|invalid|localhost)$'
     and not exists (select 1 from app.staff s where s.email = lower(btrim(p.email)))
     and not exists (select 1 from app.advertiser a where a.email = lower(btrim(p.email)) and a.person_only)
     and not exists (select 1 from app.notify_pref n where n.who = app.nwho('advertiser', lower(btrim(p.email))) and n.topic = 'rewards' and n.channel = 'email' and not n.enabled) $$;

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
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$    if not app.greeting_may(w.email) then$o$, $n$    if not (w.partner and app.greeting_partner_may(w.email) or not w.partner and app.greeting_may(w.email)) then$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$case when w.is_solemn or s.points = 0$o$, $n$case when w.partner or w.is_solemn or s.points = 0$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$'points', w.points, 'offer', w.offer)$o$, $n$'points', w.points, 'partner', w.partner, 'offer', case when w.partner then '{}'::jsonb else w.offer end)$n$);

revoke all on function app.greeting_partner_may(text), app.greeting_partners() from public, anon, authenticated, service_role;

-- the log and the outbox name the email by what it is
select pg_temp.patch_fn('app.greeting_queue(uuid,text,text,text,text,text,timestamptz)'::regprocedure, $o$template, unsubscribe_url, created_at)$o$, $n$template, code, unsubscribe_url, created_at)$n$);
select pg_temp.patch_fn('app.greeting_queue(uuid,text,text,text,text,text,timestamptz)'::regprocedure, $o$'holiday_greeting', p_unsubscribe$o$, $n$'holiday_greeting', (select 'partner_holiday_greeting' from app.greeting_send w where w.run_id = p_run and w.email = p_email and w.partner), p_unsubscribe$n$);
insert into app.email_life (code, hours) values ('partner_holiday_greeting', 24);

-- ---- documents to sign: reminders 2, 5 and 10 days after the first email, then one To do to call
create function app.sign_doc_todo_over(p_id uuid, p_title text) returns void language sql security definer set search_path = app, pg_temp as $$
  select app.todo_close('sign_doc', md5(p_id::text || p_title)::uuid) $$;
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
  for r in select s.id, s.name, s.told_at, s.told_count, s.call_on, s.chase_tries as tries, app.person_only(s.email) is not null as quiet, x.id as doc, x.sent_at, x.number, x.desk,
             v_today - (s.told_at at time zone 'America/Toronto')::date as days
             from app.sign_doc_signer s join app.sign_doc x on x.id = s.doc_id
            where x.status = 'sent' and s.signed_at is null and s.email <> 'deleted@example.test' and x.sent_at > p_now - interval '45 days'
              and not exists (select 1 from app.program_terms_doc q where q.doc_id = x.id)   -- these have their own reminders (0222)
            order by x.sent_at, s.place for update of x, s skip locked loop
    if not r.quiet and ((r.told_at is null and r.tries < 3) or (r.told_at is not null and r.told_count < 4 and r.days >= case r.told_count when 1 then 2 when 2 then 3 else 5 end)) then
      select * into d from app.sign_doc where id = r.doc;
      update app.sign_doc_signer set chase_tries = case when r.told_at is null then r.tries + 1 else 0 end where id = r.id;
      v := v || app.sign_doc_tell(d, array[r.id], case when r.told_count = 0 then 'document_to_sign' else 'document_reminder' end, null, 'admin');
      if r.told_count > 0 then perform app.sign_doc_said(d.id, d.number, 'reminder sent by itself', null); end if;
    elsif (r.told_at is null or (r.told_count >= 4 and r.days >= 4) or (r.quiet and r.days >= 2)) and r.call_on is null then
      update app.sign_doc_signer set call_on = p_now where id = r.id;
      perform app.sign_doc_todo(r.doc, app.sign_doc_call_title(r.name, r.number), r.desk);
    end if;
  end loop;
  return v;
end $$;
revoke all on function app.sign_docs_chase(timestamptz), app.sign_doc_call_title(text, text), app.sign_doc_call_over(), app.sign_doc_todo_over(uuid, text) from public, anon, authenticated;
revoke all on function app.sign_doc_call_over() from service_role;
revoke all on function app.sign_doc_call_title(text, text), app.sign_doc_todo_over(uuid, text) from service_role;
grant execute on function app.sign_docs_chase(timestamptz) to service_role;

update app.schema_marker set version = 227, applied_at = now();
