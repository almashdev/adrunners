-- 0191 The inbox repairs of kit 0.122.0, and slow staff pages (almash REQ-150). See docs/changes/0191_inbox_repairs.md.
--   1. An answer comes back to the conversation we wrote in, a lead an email became stays with the lead it answers, and that keeps its seller.
--   2. Mail we set aside is read by Admins and Operations only.
--   3. Once a day one To do for the Admin names the staff pages that open slowly.
-- Functions are written again from the kit where their joins changed; small changes are patches. No row of a customer changes.
-- locks-ok: two new tables and functions only
-- Test: db/tests/99_zzzz_inbox.sql, db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_slow_pages.sql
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


-- ---- 1. whose conversation an email is
create or replace function app._inbox_mails(p_convs text[] default null) returns table (id uuid, home text, parent text, sent text) language sql stable set search_path = app, pg_temp set jit = off as $$
  select h.id, case when h.ours and h.sent !~ '^mailx?:' then h.sent when h.lead_id is not null and not (h.ours and h.sent is not null) then 'lead:' || h.lead_id else h.conv end,
      case when h.ours and h.sent ~ '^mailx?:' and h.sent <> h.conv then h.sent end, coalesce(h.sent, 'lead:' || h.lead_id)
    from (select m.id, m.conv, m.lead_id, m.proven and lower(btrim(o.to_address)) = m.from_address as ours,
        -- an answer to a chat goes by email when the visitor left: kit chat names the chat in dedupe_key (chat_reply:<id>:...)
        case when o.id is not null then coalesce(
          (select app._inbox_sent_conv(s.lead_id) from app.lead_email_sent s where s.outbox_id = o.id and (s.lead_id like 'inbox:%' or exists (select 1 from app.lead l where l.id = case when s.lead_id ~ '^[0-9a-f-]{36}$' then s.lead_id::uuid end)) limit 1),
          case when to_jsonb(o) ->> 'dedupe_key' like 'chat\_reply:%' then 'chat:' || split_part(to_jsonb(o) ->> 'dedupe_key', ':', 2) end) end as sent
      from (select x.* from app.inbound_mail x where p_convs is null
          union all select x.* from app.inbound_mail x where p_convs is not null and x.id in (
            select y.id from app.inbound_mail y where y.conv = any (p_convs) union select y.id from app.inbound_mail y where y.person = any (p_convs)
            union select y.id from app.inbound_mail y where y.lead_id::text = any (select substr(c, 6) from unnest(p_convs) c where c like 'lead:%')
            union select y.id from app.lead_email_sent s join app.inbound_mail y on y.answers = s.outbox_id where s.lead_id = any (select case when c like 'lead:%' then substr(c, 6) else 'inbox:' || c end from unnest(p_convs) c)
            union select y.id from app.inbound_mail y join app.notification_outbox z on z.id = y.answers where exists (select 1 from unnest(p_convs) c where c like 'chat:%') and to_jsonb(z) ->> 'dedupe_key' like 'chat\_reply:%')) m
      left join app.notification_outbox o on o.id = m.answers
      offset 0) h $$;
create or replace function app._inbox_all(p_convs text[] default null) returns setof app.inbox_at language sql stable set search_path = app, pg_temp set jit = off as $$
  with recursive raw as materialized (select * from app._inbox_raw(p_convs)),
  mails as materialized (select x.home, x.sent, m.from_address, 'lead:' || m.lead_id as made from app.inbound_mail m join app._inbox_mails(p_convs) x on x.id = m.id where p_convs is null or x.home = any (p_convs)),
  -- the lead an email became belongs to the conversation the email is in
  made as materialized (select m.made as conv, min(m.home) filter (where m.home <> m.made) as home from mails m where m.made is not null group by 1),
  one as materialized (
    select c.conv, coalesce(s.apart, false) as apart, s.link_to, s.assigned_to, s.done_at, s.read_at, d.conv is not null as made,
        coalesce(case when app._inbox_is_person(s.link_to) then s.link_to end, case when app._inbox_is_person(c.conv) then c.conv end, case when s.apart is not true and s.link_to is null then c.person end) as person,
        coalesce(case when s.link_to like 'lead:%' then s.link_to end, case when s.apart is not true then coalesce(c.parent, d.home, j.parent) end) as parent
      from (select r.conv, max(r.person) as person, max(r.parent) as parent from raw r group by r.conv) c
      left join app.inbox_state s on s.conv = c.conv left join made d on d.conv = c.conv left join (select x.conv, max(x.parent) as parent from app._inbox_joined() x group by 1) j on j.conv = c.conv),
  -- from each conversation up to the person, or to the one that belongs to nobody
  up as (
    select o.conv as start, o.conv, o.person, o.parent, o.made, array[o.conv] as way from one o
    union all select u.start, o.conv, o.person, o.parent, o.made, u.way || o.conv from up u join one o on o.conv = u.parent where u.person is null and o.conv <> all (u.way) and cardinality(u.way) < 50),
  -- lead: whose it is. A lead an email became and that belongs to an older one has the seller of the older one
  k as materialized (
    select o.*, t.key, t.lead from one o join (select u.start, (array_agg(coalesce(u.person, u.conv) order by cardinality(u.way) desc))[1] as key,
        substr(coalesce((array_agg(u.conv order by cardinality(u.way)) filter (where u.conv like 'lead:%' and not (u.made and u.parent is not null)))[1], (array_agg(u.conv order by cardinality(u.way)) filter (where u.conv like 'lead:%'))[1]), 6) as lead
      from up u group by u.start) t on t.start = o.conv),
  answers as (select m.home, min(k.lead) as lead from mails m join k on k.conv = m.sent where m.sent <> m.home and k.lead is not null group by 1 having count(distinct k.lead) = 1),
  -- a form that repeats another is the same lead
  addresses as (select m.home, min(w.lead) as lead from (select distinct home, from_address from mails where home ~ '^mailx?:') m join app.lead l on lower(btrim(l.email)) = m.from_address join k on k.conv = 'lead:' || l.id
      cross join lateral (select case when k.parent like 'lead:%' then substr(k.parent, 6) else k.lead end as lead) w
    group by 1 having count(distinct w.lead) = 1)
  select k.key, k.lead, case when k.link_to is not null then 'person' when k.key <> k.conv then 'sure' end, k.apart, k.assigned_to, k.done_at, r.conv, r.channel, r.name, r.email, r.phone, r.in_at, r.out_at, r.last_at, r.words, r.ours_last,
      greatest(r.seen_at, k.read_at), coalesce(r.aside, false),
      coalesce(case when k.made and 'lead:' || k.lead = k.conv then n.lead end, k.lead, n.lead, case when not app._inbox_is_person(k.key) then d.lead end)
    from raw r join k on k.conv = r.conv left join answers n on n.home = r.conv left join addresses d on d.home = r.conv $$;
create or replace function app._inbox_near(p_convs text[]) returns setof text language sql stable set search_path = app, pg_temp set jit = off as $$
  select unnest(array[r.person, r.parent]) from app._inbox_raw(p_convs) r
  union select unnest(array[s.conv, s.link_to]) from app.inbox_state s where s.conv = any (p_convs) or s.link_to = any (p_convs)
  union select unnest(array[j.conv, j.parent]) from app._inbox_joined() j where j.conv = any (p_convs) or j.parent = any (p_convs)
  union select * from app._inbox_chats_near(p_convs) union select * from app._inbox_own_near(p_convs)
  union select unnest(array[x.home, x.sent, 'lead:' || m.lead_id]) from app.inbound_mail m join app._inbox_mails(p_convs) x on x.id = m.id where x.home = any (p_convs) or x.sent = any (p_convs) or m.person = any (p_convs) or 'lead:' || m.lead_id = any (p_convs)
  union select 'lead:' || l.id from app.inbound_mail m join app.lead l on lower(btrim(l.email)) = m.from_address where m.conv = any (p_convs) $$;
create or replace function app._inbox_after(p_staff uuid, p_conv text, p_skip text default null) returns void
language plpgsql set search_path = app, pg_temp as $$
declare v_key text; v_convs text[]; r record;
begin
  select min(a.key), array_agg(distinct a.conv) into v_key, v_convs from app._inbox_thread(p_conv) a;
  if v_key is null then return; end if;
  delete from app.inbox_wait where key = v_key;
  insert into app.inbox_state (conv) select unnest(v_convs) on conflict do nothing;
  if not app._inbox_agent(p_staff) and not exists (select 1 from app.inbox_state s where s.conv = any (v_convs) and s.assigned_to is not null) then update app.inbox_state set assigned_to = p_staff where conv = any (v_convs); end if;
  -- sees, not the lead itself: a lead an email became has the seller of the lead it answers, and nobody else would answer it
  for r in select distinct a.conv as c, a.sees from app._inbox_thread(p_conv) a loop
    perform app.reply_out(jsonb_build_object('channel', 'email', 'ref', r.c, 'by', case when app._inbox_agent(p_staff) then 'assistant' else 'person' end));
    if r.c like 'lead:%' and r.c is distinct from p_skip and app._inbox_sees(p_staff, case when app._inbox_is_person(v_key) then v_key end, r.sees) then perform app._inbox_lead_answered(p_staff, substr(r.c, 6)); end if;
  end loop;
  perform app.live_bump(array['messages', 'todos']);
end $$;
-- a lead an email made is emptied with the account, its words too
create or replace function app.inbox_forget(p_address text, p_person text, p_leads text[] default '{}') returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_mail text := lower(btrim(p_address)); v_convs text[]; v_mails uuid[]; v_made uuid[];
begin
  select array_agg(distinct c) into v_convs from (select a.conv from app._inbox_all() a where a.key = p_person union select p_person union select 'lead:' || x from unnest(p_leads) x
    union select 'lead:' || l.id from app.lead l where lower(btrim(to_jsonb(l) ->> 'email')) = v_mail union select 'mail:' || md5(v_mail) union select 'mailx:' || md5(v_mail)) q(c) where c is not null;
  select array_agg(m.id), array_remove(v_convs || array_agg(distinct x.home) || array_agg('lead:' || m.lead_id), null), array_agg(m.lead_id) into v_mails, v_convs, v_made from app.inbound_mail m join app._inbox_mails() x on x.id = m.id
    where m.from_address = v_mail or m.person = p_person or x.home = any (v_convs) or 'lead:' || m.lead_id = any (v_convs);
  update app.lead set name = 'Deleted account', email = null, phone = null, business_name = null, message = null where id = any (v_made);
  delete from app.lead_email_sent s where app._inbox_sent_conv(s.lead_id) = any (v_convs) or s.outbox_id in (select o.id from app.notification_outbox o where lower(btrim(o.to_address)) = v_mail);
  delete from app.inbound_mail where id = any (v_mails);
  delete from app.todo where source = any (select 'reply_unanswered:email:' || c from unnest(v_convs) c);
  delete from app.reply_event where channel = 'email' and ref = any (v_convs);
  delete from app.inbox_state where link_to = p_person or conv = any (v_convs);
  delete from app.inbox_wait where key = p_person or key = any (v_convs);
end $$;
-- an answer goes to the address that wrote last
select pg_temp.patch_fn('app._inbox_ways(uuid, text, app.inbox_at[])'::regprocedure, $o$order by e.n, e.wrote_at desc limit 1$o$,
  $n$order by e.wrote_at desc nulls last, e.n limit 1$n$);
-- taking a chat somebody answers moves it to you; letting go of a conversation lets go of its chat too
select pg_temp.patch_fn('app._inbox_chat_do(uuid, text, text, text)'::regprocedure, $o$  if p_do = 'take' and not exists (select 1 from app.chat_conversation where id = p_chat::uuid and status = 'waiting') then return; end if;$o$,
  $n$  if p_do = 'take' then update app.chat_conversation set assigned_to = p_staff where id = p_chat::uuid and status = 'human' and assigned_to is distinct from p_staff; end if;
  if p_do in ('take', 'release') and not exists (select 1 from app.chat_conversation where id = p_chat::uuid and (p_do = 'take' and status = 'waiting' or p_do = 'release' and status = 'human' and assigned_to = p_staff)) then return; end if;$n$);
-- reads the conversations once, not once for every email
select pg_temp.patch_fn('app.inbound_mail_clean()'::regprocedure, $o$and not exists (select 1 from app._inbox_mails() x where x.id = m.id and (x.home <> m.conv or x.parent is not null))$o$,
  $n$and m.id not in (select x.id from app._inbox_mails() x join app.inbound_mail y on y.id = x.id where x.home <> y.conv or x.parent is not null)$n$);

-- ---- 2. who reads mail we set aside: sign-in codes and mail of a bank stand there
create function app._inbox_sees_aside(p_staff uuid) returns boolean language sql stable set search_path = app, pg_temp as $$
  select coalesce(coalesce(nullif(current_setting('app.staff_role', true), ''), (select role from app.staff where id = p_staff)) in ('admin', 'ops'), false) $$;
revoke all on function app._inbox_sees_aside(uuid) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app._inbox_threads(uuid, app.inbox_at[])'::regprocedure, $o$a.sees) group by a.key) t$o$,
  $n$a.sees)
              and (not a.aside or a.sees is not null or app._inbox_is_person(a.key) or app._inbox_sees_aside(p_staff)) group by a.key) t$n$);
select pg_temp.patch_fn('app.inbox_read(uuid, jsonb)'::regprocedure, $o$unnest(v_all) a where app._inbox_sees(p_staff, v_person, a.sees);$o$,
  $n$unnest(v_all) a where app._inbox_sees(p_staff, v_person, a.sees) and (not a.aside or a.sees is not null or v_person is not null or app._inbox_sees_aside(p_staff));$n$);
select pg_temp.patch_fn('app.inbox_do(uuid, jsonb)'::regprocedure, $o$and app._inbox_sees(p_staff, v_person, a.sees);$o$,
  $n$and app._inbox_sees(p_staff, v_person, a.sees)
    and (not a.aside or a.sees is not null or v_person is not null or app._inbox_sees_aside(p_staff));$n$);
select pg_temp.patch_fn('app.inbox_do(uuid, jsonb)'::regprocedure, $o$    when 'release' then update app.inbox_state set assigned_to = null where conv = any (v_convs);$o$,
  $n$    when 'release' then
      update app.inbox_state set assigned_to = null where conv = any (v_convs);
      for v_chat in select substr(c, 6) from unnest(v_convs) c where c like 'chat:%' loop perform app._inbox_chat_do(p_staff, v_chat, 'release', null); end loop;$n$);

-- a row of Unanswered opens what it is about, on the site and in the app, not the top of a list
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, $o$app.setting_int('lead_unassigned_minutes', 10)), 'url', '/staff/leads')$o$,
  $n$app.setting_int('lead_unassigned_minutes', 10)), 'url', '/staff/leads?lead=' || l.id)$n$);
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, $o$'url', '/staff/phone')
        from app.phone_thread t$o$,
  $n$'url', '/staff/phone?thread=' || t.id)
        from app.phone_thread t$n$);
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, $o$'url', '/staff/phone')
        from app.phone_call c$o$,
  $n$'url', '/staff/phone?thread=' || t.id)
        from app.phone_call c$n$);
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, $o$'url', '/staff/chat')$o$,
  $n$'url', '/staff/chat?c=' || c.id)$n$);

-- ---- 3. slow staff pages (kit slow-pages): the pattern of a page and the time, no person, no number of a record and no search. Kept seven days
create table app.page_time (
  id    bigint generated always as identity primary key,
  at    timestamptz not null default now(),
  route text not null check (route ~ '^/[A-Za-z0-9/_.\[\]-]{1,119}$'),
  ms    integer not null check (ms between 0 and 600000)
);
create index page_time_at on app.page_time (at);
-- the days that were looked at, with the pages that were slow: a day is never told twice
create table app.page_time_day (
  day   date primary key,
  pages jsonb not null,
  at    timestamptz not null default now()
);
alter table app.page_time enable row level security;
alter table app.page_time_day enable row level security;
revoke all on app.page_time, app.page_time_day from public, anon, authenticated;

-- from how many milliseconds a page is slow, and how many openings it needs: both are settings
create function app._slow_pages_rule() returns table (limit_ms integer, openings integer)
language sql stable set search_path = app, pg_temp as $$ select greatest(app.setting_int('slow_page_seconds', 4), 1) * 1000, greatest(app.setting_int('slow_page_openings', 5), 1) $$;
-- a new To do for an Admin
create function app._slow_pages_todo(p_title text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$ begin
  insert into app.todo (kind, title, due, priority, source, role, url) values ('slow_pages', p_title, (now() at time zone 'America/Toronto')::date, 2, 'slow_pages', 'admin', '/staff/self-healing');
  perform app.live_bump(array['todos']);
end $$;
insert into app.setting (key, value, label, section) values
  ('slow_page_seconds', '4', 'Seconds from which a staff page is slow: once a day a To do names the slowest pages', 'general'),
  ('slow_page_openings', '5', 'How many times a day a staff page must be opened before it counts as slow', 'general');
insert into app.todo_rule (src, role, admin_only) values ('slow_pages', 'admin', 'Only an Admin looks at how the site runs.');

-- p: [{route, ms}], at most 1000 in one call. What is no route or no time is left out.
create function app.page_time_add(p jsonb) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  insert into app.page_time (route, ms)
  select x ->> 'route', least((x ->> 'ms')::numeric, 600000)::integer
    from (select x from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) x limit 1000) q
   where x ->> 'route' ~ '^/[A-Za-z0-9/_.\[\]-]{1,119}$' and case when jsonb_typeof(x -> 'ms') = 'number' then (x ->> 'ms')::numeric >= 0 else false end;
  get diagnostics n = row_count;
  return n;
end $$;

-- The job, every hour: looks once at the day before. A page is slow when a quarter of its openings took longer than the limit, so one cold
-- start does not count. While the last To do is open it gets the new words: there is never a second one. Answers how many pages were slow.
create function app.slow_pages_tick(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_day date := (p_now at time zone 'America/Toronto')::date - 1; v_pages jsonb; v_title text; r record;
begin
  select * into r from app._slow_pages_rule();
  select coalesce(jsonb_agg(jsonb_build_object('route', q.route, 'ms', q.ms, 'openings', q.n) order by q.ms desc, q.route), '[]') into v_pages
    from (select t.route, count(*) as n, round(percentile_cont(0.75) within group (order by t.ms))::integer as ms from app.page_time t
           where t.at >= v_day::timestamp at time zone 'America/Toronto' and t.at < (v_day + 1)::timestamp at time zone 'America/Toronto'
           group by t.route having count(*) >= r.openings) q where q.ms > r.limit_ms;
  insert into app.page_time_day (day, pages) values (v_day, v_pages) on conflict (day) do nothing;
  if not found then return 0; end if;
  delete from app.page_time where at < p_now - interval '7 days';
  delete from app.page_time_day where day < v_day - 30;
  if v_pages = '[]' then return 0; end if;
  select left(format('Slow staff pages on %s: %s', to_char(v_day, 'Mon FMDD'), string_agg(format('%s %s s (opened %s times)', x ->> 'route', round((x ->> 'ms')::numeric / 1000, 1), x ->> 'openings'), ', ' order by n)), 200)
    into v_title from jsonb_array_elements(v_pages) with ordinality y(x, n) where n <= 3;
  update app.todo set title = v_title where source = 'slow_pages' and done_at is null;
  if not found then perform app._slow_pages_todo(v_title); end if;
  return jsonb_array_length(v_pages);
end $$;

revoke all on function app._slow_pages_rule(), app._slow_pages_todo(text), app.page_time_add(jsonb), app.slow_pages_tick(timestamptz) from public, anon, authenticated, service_role;
grant execute on function app.page_time_add(jsonb), app.slow_pages_tick(timestamptz) to service_role;
update app.schema_marker set version = 191, applied_at = now();
