-- 0193 The inbox repairs of kit 0.122.0 to 0.126.1, and slow staff pages (almash REQ-150). See docs/changes/0193_inbox_repairs.md.
--   1. An answer comes back to the conversation we wrote in, a lead an email became stays with the lead it answers, and that keeps its seller.
--      A typed number or address joins no lead to another: only a lead a person merged belongs to the other one.
--      Take it, Give back and No answer needed do on the lead and in the chat what Leads and Live chat do. Who can only read does none of them.
--   2. Mail we set aside is read by Admins only.
--      An inbox of more than 2,000 conversations is kept in app.inbox_row, so the list opens as fast as a small one.
--   3. Once a day one To do for the Admin names the staff pages that open slowly.
-- Functions are written again from the kit where their joins changed; small changes are patches. No row of a customer changes.
-- locks-ok: new tables, functions and two indexes on small tables only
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


-- ---- 1. who reads mail we set aside: sign-in codes and mail of a bank stand there
create function app._inbox_sees_aside(p_staff uuid) returns boolean language sql stable set search_path = app, pg_temp as $$
  select coalesce(coalesce(nullif(current_setting('app.staff_role', true), ''), (select role from app.staff where id = p_staff)) = 'admin', false) $$;
revoke all on function app._inbox_sees_aside(uuid) from public, anon, authenticated, service_role;

-- ---- 2. the inbox, written again from the kit (packages/kit/src/sql/inbox.sql.tmpl): whose conversation an email is, what Take it, Give back
-- and No answer needed do, and a large inbox that is not built for every look
-- a large inbox (over app._inbox_big() conversations) is read from these, not built for every look. app.inbox_minute keeps them and a look at the
-- list adds what came in since. A small inbox leaves them empty. Nobody writes here but the functions below
create table app.inbox_row (like app.inbox_at);
alter table app.inbox_row add column guess text;
create index inbox_row_key on app.inbox_row (key);
create index inbox_row_conv on app.inbox_row (conv);
create index inbox_row_newest on app.inbox_row (last_at desc nulls last);
create index inbox_row_aside on app.inbox_row (last_at desc nulls last) where aside;
create index inbox_row_guess on app.inbox_row (last_at desc nulls last) where guess is not null;
create index inbox_row_assigned on app.inbox_row (assigned_to) where assigned_to is not null;
create index inbox_row_sees on app.inbox_row (sees) where sees is not null;
create table app.inbox_sig (conv text primary key, sig bigint not null);
create table app.inbox_sync (one boolean primary key default true check (one), full_at timestamptz, ticked_at timestamptz);
insert into app.inbox_sync default values;
-- how many suggestions a person may see: counted once a minute, and again when one changes
create table app.inbox_links (staff uuid primary key references app.staff (id) on delete cascade, n integer not null, at timestamptz not null);
alter table app.inbox_links enable row level security;
alter table app.inbox_row enable row level security;
alter table app.inbox_sig enable row level security;
alter table app.inbox_sync enable row level security;
revoke all on app.inbox_row, app.inbox_sig, app.inbox_sync, app.inbox_links from public, anon, authenticated;
grant select on app.inbox_row, app.inbox_sig, app.inbox_sync, app.inbox_links to service_role;

create index if not exists chat_conversation_lead_ref on app.chat_conversation (lead_ref) where lead_ref is not null;
create index if not exists inbox_lead_email on app.lead (lower(btrim(email)));
-- it has one more argument now
drop function app._inbox_list(uuid, text, text, integer, app.inbox_at[]);

create or replace function app._inbox_chats_near(p_convs text[]) returns setof text language sql stable set search_path = app, pg_temp as $$ select 'chat:' || c.id from app.chat_conversation c where c.lead_ref = any ((select array_agg(substr(x, 6)) from unnest(p_convs) x where x like 'lead:%')::text[]) $$;

-- chats with a message since then
create or replace function app._inbox_chats_since(p_since timestamptz) returns setof text language sql stable set search_path = app, pg_temp as $$ select 'chat:' || c.id from app.chat_conversation c where c.last_message_at >= p_since $$;

create or replace function app._inbox_chats(p_convs text[] default null) returns setof app.inbox_conv language sql stable set search_path = app, pg_temp as $$
  select 'chat:' || c.id, 'chat', nullif(btrim(c.name), ''), nullif(lower(btrim(c.email)), ''), nullif(btrim(c.phone), ''), null::text,
      case when c.lead_ref ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then 'lead:' || c.lead_ref end, m.asked, m.answered, m.newest, l.body, l.sender <> 'visitor', m.seen, false
    from app.chat_conversation c
    cross join lateral (select bool_or(x.sender = 'visitor') as wrote, max(x.at) as newest, max(x.at) filter (where x.sender = 'staff') as answered, max(x.at) filter (where x.id <= c.staff_read_id) as seen, max(x.id) as last,
        max(case when x.sender = 'visitor' and c.status in ('waiting', 'human') then case when not app.message_is_closing(x.body) then x.at end end) as asked
      from app.chat_message x where x.conversation_id = c.id and coalesce(x.meta ->> 'staff_only', '') <> 'true') m
    cross join lateral (select x.body, x.sender from app.chat_message x where x.id = m.last) l
   where m.wrote and (p_convs is null or c.id = any ((select app._inbox_ids(p_convs, 'chat'))::uuid[])) $$;

-- p_do: reply, take, release, done or undone. An answer opens a closed chat again. Take also takes it from a colleague, as the button says.
-- done: p_body is the time they read up to. A chat that waits is closed as by the button Close, so no agent, number or reminder has it. What
-- the visitor writes later makes it wait again (app.chat_visitor_message, below)
create or replace function app._inbox_chat_do(p_staff uuid, p_chat text, p_do text, p_body text) returns void language plpgsql set search_path = app, pg_temp as $$
declare v_asked timestamptz;
begin
  if p_do in ('done', 'undone') then
    select max(m.at) into v_asked from app.chat_message m where m.conversation_id = p_chat::uuid and m.sender = 'visitor' and not app.message_is_closing(m.body)
      and m.at > coalesce((select max(x.at) from app.chat_message x where x.conversation_id = m.conversation_id and x.sender = 'staff'), '-infinity');
    if p_do = 'done' and v_asked <= p_body::timestamptz and exists (select 1 from app.chat_conversation where id = p_chat::uuid and status in ('waiting', 'human')) then perform app.chat_staff_do(p_staff, 'close', jsonb_build_object('id', p_chat)); end if;
    if p_do = 'undone' and v_asked is not null and exists (select 1 from app.chat_conversation where id = p_chat::uuid and status = 'closed' and closed_reason = 'staff') then perform app.chat_staff_do(p_staff, 'reopen', jsonb_build_object('id', p_chat)); end if;
    return;
  end if;
  if p_do = 'take' then update app.chat_conversation set assigned_to = p_staff where id = p_chat::uuid and status = 'human' and assigned_to is distinct from p_staff; end if;
  if p_do in ('take', 'release') and not exists (select 1 from app.chat_conversation where id = p_chat::uuid and (p_do = 'take' and status = 'waiting' or p_do = 'release' and status = 'human' and assigned_to = p_staff)) then return; end if;
  if exists (select 1 from app.chat_conversation where id = p_chat::uuid and status = 'closed') then perform app.chat_staff_do(p_staff, 'reopen', jsonb_build_object('id', p_chat)); end if;
  perform app.chat_staff_do(p_staff, p_do, jsonb_build_object('id', p_chat, 'body', p_body));
end $$;

-- what lead_email_sent calls these conversations
create or replace function app._inbox_sent_ids(p_convs text[]) returns text[] language sql immutable set search_path = pg_catalog as $$ select array_agg(case when c like 'lead:%' then substr(c, 6) else 'inbox:' || c end) from unnest(p_convs) c $$;

-- the emails that carried an answer in one of these chats. An outbox without dedupe_key has none
create or replace function app._inbox_chat_sent(p_convs text[]) returns setof uuid language plpgsql stable set search_path = app, pg_temp as $$
declare v_ids text[] := (select array_agg(substr(c, 6)) from unnest(p_convs) c where c like 'chat:%');
begin
  if v_ids is null or not exists (select 1 from pg_attribute where attrelid = 'app.notification_outbox'::regclass and attname = 'dedupe_key' and not attisdropped) then return; end if;
  return query execute 'select o.id from app.notification_outbox o where o.dedupe_key like ''chat\_reply:%'' and split_part(o.dedupe_key, '':'', 2) = any ($1)' using v_ids;
end $$;

-- jit = off: these read a few rows many ways, and compiling the plan costs more than running it
-- where an email is. An answer from the address we wrote to is in the conversation we wrote in (the lead, the chat, the customer), so what
-- belongs to one lead is never shown with another lead of the same address. Every other email is under its address.
-- parent: an email to an unproven address was answered from it
-- sent: the conversation our email was in, whoever answers it. p_convs: those that are in one of these or answer it
-- A business that makes a lead of every email (mail-answer): an email is in its own lead, but an answer to us is where our email was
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
            union select y.id from app.inbound_mail y where y.lead_id = any ((select app._inbox_ids(p_convs, 'lead'))::uuid[])
            union select y.id from app.lead_email_sent s join app.inbound_mail y on y.answers = s.outbox_id where s.lead_id = any ((select app._inbox_sent_ids(p_convs))::text[])
            union select y.id from app._inbox_chat_sent(p_convs) z(id) join app.inbound_mail y on y.answers = z.id)) m
      left join app.notification_outbox o on o.id = m.answers
      offset 0) h $$;

create or replace function app._inbox_raw(p_convs text[] default null) returns setof app.inbox_conv language sql stable set search_path = app, pg_temp set jit = off as $$
  with own as materialized (select * from app._inbox_own(p_convs))
  select * from app._inbox_chats(p_convs) union all select * from own
  -- emails to us. An unproven address is proven by an answer that came from it to an email we sent there
  union all
  select x.home, 'email', max(m.from_name), (array_agg(m.from_address order by m.received_at desc))[1], null, coalesce((array_agg(m.person order by m.filed_at desc) filter (where m.person is not null and m.how = 'by a person'))[1],
        (array_agg(m.person order by m.received_at desc) filter (where m.person is not null and m.how in ('address', 'number') and (m.proven or p.ok)))[1]),
      max(x.parent), max(case when m.status in ('waiting', 'filed') and m.lead_id is null and not m.automated then case when not app.message_is_closing(coalesce(m.words, m.body)) then m.received_at end end),
      null, max(m.received_at), (array_agg(coalesce(nullif(btrim(m.words), ''), nullif(btrim(m.body), ''), m.subject) order by m.received_at desc))[1], false, null, bool_and(m.status in ('system', 'set aside'))
    from app._inbox_mails(p_convs) x cross join lateral (select y.* from app.inbound_mail y where y.id = x.id offset 0) m
    left join lateral (select true as ok from app.inbound_mail x join app.lead_email_sent s on s.outbox_id = x.answers where not m.proven and m.person is not null and m.how in ('address', 'number') and x.conv = 'mail:' || substr(m.conv, 7) and s.lead_id = 'inbox:' || m.conv limit 1) p on true
   where p_convs is null or x.home = any (p_convs) group by x.home
  -- emails staff sent. A lead that is gone is not a conversation
  union all
  select app._inbox_sent_conv(s.lead_id), 'email', null, null, null, null, null, null, max(s.sent_at), max(s.sent_at), (array_agg(coalesce(s.body, s.subject) order by s.sent_at desc))[1], true, null, false
    from (select x.* from app.lead_email_sent x where p_convs is null union all select x.* from app.lead_email_sent x where p_convs is not null and x.lead_id = any ((select app._inbox_sent_ids(p_convs))::text[])) s
   where s.lead_id like 'inbox:%' or 'lead:' || s.lead_id in (select o.conv from own o) group by s.lead_id $$;

-- every conversation with the key of its thread: the person, or the conversation it belongs to, or itself. p_convs: as above, with what they belong to
create or replace function app._inbox_all(p_convs text[] default null) returns setof app.inbox_at language sql stable set search_path = app, pg_temp set jit = off as $$
  with recursive raw as materialized (select * from app._inbox_raw(p_convs)),
  mails as materialized (select x.home, x.sent, m.from_address, 'lead:' || m.lead_id as made from app._inbox_mails(p_convs) x cross join lateral (select y.from_address, y.lead_id from app.inbound_mail y where y.id = x.id offset 0) m where p_convs is null or x.home = any (p_convs)),
  -- the lead an email became belongs to the conversation the email is in
  made as materialized (select m.made as conv, min(m.home) filter (where m.home <> m.made) as home from mails m where m.made is not null group by 1),
  one as materialized (
    select c.conv, coalesce(s.apart, false) as apart, s.link_to, s.assigned_to, s.done_at, s.read_at, d.conv is not null as made,
        coalesce(case when app._inbox_is_person(s.link_to) then s.link_to end, case when split_part(c.conv, ':', 1) not in ('chat', 'mail', 'mailx', 'lead', 'text') and app._inbox_is_person(c.conv) then c.conv end, case when s.apart is not true and s.link_to is null then c.person end) as person,
        coalesce(case when s.link_to like 'lead:%' then s.link_to end, case when s.apart is not true then coalesce(c.parent, d.home, j.parent) end) as parent
      from (select r.conv, max(r.person) as person, max(r.parent) as parent from raw r group by r.conv) c
      left join app.inbox_state s on s.conv = c.conv left join made d on d.conv = c.conv left join (select x.conv, max(x.parent) as parent from app._inbox_joined() x group by 1) j on j.conv = c.conv),
  -- from each conversation up to the person, or to the one that belongs to nobody
  up as (
    select o.conv as start, o.conv, o.person, o.parent, o.made, array[o.conv] as way from one o where o.person is null and o.parent is not null
    union all select u.start, o.conv, o.person, o.parent, o.made, u.way || o.conv from up u join one o on o.conv = u.parent where u.person is null and o.conv <> all (u.way) and cardinality(u.way) < 50),
  -- lead: whose it is. A lead an email became and that belongs to an older one has the seller of the older one
  k as materialized (
    select o.*, coalesce(o.person, o.conv) as key, case when o.conv like 'lead:%' then substr(o.conv, 6) end as lead, o.person is not null as known from one o where o.person is not null or o.parent is null
    union all select o.*, t.key, t.lead, t.known from one o join (select u.start, (array_agg(coalesce(u.person, u.conv) order by cardinality(u.way) desc))[1] as key, bool_or(u.person is not null) as known,
        substr(coalesce((array_agg(u.conv order by cardinality(u.way)) filter (where u.conv like 'lead:%' and not (u.made and u.parent is not null)))[1], (array_agg(u.conv order by cardinality(u.way)) filter (where u.conv like 'lead:%'))[1]), 6) as lead
      from up u group by u.start) t on t.start = o.conv),
  answers as (select m.home, min(k.lead) as lead from mails m join k on k.conv = m.sent where m.sent <> m.home and k.lead is not null group by 1 having min(k.lead) = max(k.lead)),
  -- a form that repeats another is the same lead
  addresses as (select m.home, min(w.lead) as lead from (select distinct home, from_address from mails where home ~ '^mailx?:') m join app.lead l on lower(btrim(l.email)) = m.from_address join k on k.conv = 'lead:' || l.id
      cross join lateral (select case when k.parent like 'lead:%' then substr(k.parent, 6) else k.lead end as lead) w
    group by 1 having min(w.lead) = max(w.lead))
  select k.key, k.lead, case when k.link_to is not null then 'person' when k.key <> k.conv then 'sure' end, k.apart, k.assigned_to, k.done_at, r.conv, r.channel, r.name, r.email, r.phone, r.in_at, r.out_at, r.last_at, r.words, r.ours_last,
      greatest(r.seen_at, k.read_at), coalesce(r.aside, false),
      coalesce(case when k.made and 'lead:' || k.lead = k.conv then n.lead end, k.lead, n.lead, case when not k.known then d.lead end)
    from raw r join k on k.conv = r.conv left join answers n on n.home = r.conv left join addresses d on d.home = r.conv $$;

-- one thread, read without the others: from a conversation to all it may belong to and all that may belong to it, until nothing is added
create or replace function app._inbox_near(p_convs text[]) returns setof text language sql stable set search_path = app, pg_temp set jit = off as $$
  select unnest(array[r.person, r.parent]) from app._inbox_raw(p_convs) r
  union select unnest(array[s.conv, s.link_to]) from app.inbox_state s where s.conv = any (p_convs) or s.link_to = any (p_convs)
  union select unnest(array[j.conv, j.parent]) from app._inbox_joined() j where j.conv = any (p_convs) or j.parent = any (p_convs)
  union select * from app._inbox_chats_near(p_convs) union select * from app._inbox_own_near(p_convs)
  union select unnest(array[x.home, x.sent, 'lead:' || m.lead_id]) from app._inbox_mails(p_convs) x cross join lateral (select y.person, y.lead_id from app.inbound_mail y where y.id = x.id offset 0) m where x.home = any (p_convs) or x.sent = any (p_convs) or m.person = any (p_convs) or 'lead:' || m.lead_id = any (p_convs)
  union select 'lead:' || l.id from app.inbound_mail m join app.lead l on lower(btrim(l.email)) = m.from_address where m.conv = any (p_convs) $$;

-- one row a thread, of what this person may read. p_rows: of these conversations
create or replace function app._inbox_threads(p_staff uuid, p_rows app.inbox_at[]) returns table (key text, lead text, channels text[], name text, email text, phone text, last_at timestamptz, words text, ours_last boolean,
  waits boolean, since timestamptz, unread boolean, assigned_to uuid, apart boolean, aside boolean)
language sql stable set search_path = app, pg_temp set jit = off set enable_nestloop = off as $$
  -- who may read it is asked once for each customer and lead, not for each row
  with r as materialized (select a.*, k.person from unnest(p_rows) a join (select q.key, case when app._inbox_is_person(q.key) then q.key end as person from (select distinct x.key from unnest(p_rows) x) q) k on k.key = a.key),
  v as materialized (select coalesce(q.person, '') as person, coalesce(q.sees, '') as sees from (select distinct x.person, x.sees from r x) q where app._inbox_sees(p_staff, q.person, q.sees))
  select t.key, t.lead, t.channels, t.name, t.email, t.phone, t.last_at, t.words, t.ours_last, w.waits, case when w.waits then t.in_at end, w.waits and t.in_at > coalesce(t.seen_at, '-infinity'), t.assigned_to, t.apart, t.aside
    from (select a.key, max(a.lead) as lead, array_agg(distinct a.channel) as channels, (array_agg(a.name order by a.last_at desc) filter (where a.name is not null))[1] as name,
              (array_agg(a.email order by a.last_at desc) filter (where a.email is not null))[1] as email, (array_agg(a.phone order by a.last_at desc) filter (where a.phone is not null))[1] as phone,
              max(a.last_at) as last_at, (array_agg(a.words order by a.last_at desc))[1] as words, (array_agg(a.ours_last order by a.last_at desc))[1] as ours_last, max(a.in_at) as in_at, max(a.out_at) as out_at, max(a.done_at) as done_at,
              max(a.seen_at) as seen_at, (array_agg(a.assigned_to) filter (where a.assigned_to is not null))[1] as assigned_to, bool_or(a.apart) as apart, bool_and(a.aside) as aside
            from r a join v on v.person = coalesce(a.person, '') and v.sees = coalesce(a.sees, '')
             where not a.aside or a.sees is not null or a.person is not null or (select app._inbox_sees_aside(p_staff)) group by a.key) t
    cross join lateral (select t.in_at is not null and t.in_at > coalesce(greatest(t.out_at, t.done_at), '-infinity') as waits) w $$;

create or replace function app._inbox_guesses(p_rows app.inbox_at[]) returns table (key text, person text) language sql stable set search_path = app, pg_temp set jit = off set enable_nestloop = off as $$
  with a as materialized (select x.key, x.email, app._inbox_digits(x.phone) as phone, x.apart from unnest(p_rows) x where not x.aside and x.last_at > now() - interval '60 days' and not app._inbox_is_person(x.key)),
  o as materialized (select a.key from a group by a.key having not bool_or(a.apart)),
  p as materialized (select * from app._inbox_people() where exists (select 1 from a where a.email is not null or a.phone is not null)),
  e as (select p.email, min(p.person) as person from p where p.email is not null group by 1 having min(p.person) = max(p.person)),
  n as (select app._inbox_digits(p.phone) as phone, min(p.person) as person from p where p.phone is not null and exists (select 1 from a where a.phone is not null) group by 1 having min(p.person) = max(p.person)),
  -- of a few threads only their emails are read
  w as materialized (select distinct x.home as conv, x.sent from app._inbox_mails((select case when count(*) <= 100 then coalesce(array_agg(o.key), '{}') end from o)) x where x.parent is null and x.sent <> x.home and x.home in (select o.key from o)),
  f as materialized (select y.conv, min(y.key) as key from unnest(p_rows) y where y.conv in (select w.sent from w) group by 1),
  -- what we answered is not among these rows: looked up, once each, when it is a conversation of the inbox at all
  m as materialized (select coalesce(array_agg(distinct w.sent), '{}') as convs from w where w.sent not in (select f.conv from f)),
  z as materialized (select q.conv, (select min(y.key) from app._inbox_thread(q.conv) y) as key from (select distinct x.conv from m cross join lateral app._inbox_raw(m.convs) x where m.convs <> '{}' and x.conv = any (m.convs)) q),
  r as (select k.conv, min(k.key) as key from (select w.conv, coalesce(f.key, z.key) as key from w left join f on f.conv = w.sent left join z on z.conv = w.sent) k where app._inbox_is_person(k.key) or k.key like 'lead:%' group by 1)
  select o.key, coalesce(min(r.key), min(e.person), min(n.person)) from o join a using (key) left join r on r.conv = o.key left join e on e.email = a.email left join n on n.phone = a.phone group by o.key
  having coalesce(min(r.key), min(e.person), min(n.person)) is not null $$;

create or replace function app._inbox_lines(p_convs text[]) returns setof app.inbox_line language sql stable set search_path = app, pg_temp as $$
  select * from app._inbox_chat_lines(p_convs) union all select * from app._inbox_own_lines(p_convs)
  union all select x.home, m.received_at, 'email', false, m.from_name, m.subject, coalesce(nullif(btrim(m.words), ''), m.body), false, case when m.status in ('system', 'set aside') then 'Set aside' end from app._inbox_mails(p_convs) x cross join lateral (select y.* from app.inbound_mail y where y.id = x.id offset 0) m where x.home = any (p_convs)
  union all select app._inbox_sent_conv(s.lead_id), s.sent_at, 'email', true, split_part(t.name, ' ', 1), s.subject, coalesce(s.body, ''), false, case o.status when 'failed' then 'Did not arrive' when 'suppressed' then 'Not sent' when 'queued' then 'On its way' end
    from app.lead_email_sent s left join app.staff t on t.id = s.staff_id left join app.notification_outbox o on o.id = s.outbox_id
   where s.lead_id = any ((select app._inbox_sent_ids(p_convs))::text[]) $$;

-- may they take it, give it back or say it needs no answer (p_do: take, release, done or undone): who may answer it. Where there is no way to
-- answer, because we have no address, who could write to them if there were one. To read it, or to link it, is not enough
create or replace function app._inbox_may(p_staff uuid, p_do text, p_key text, p_rows app.inbox_at[]) returns boolean language sql stable set search_path = app, pg_temp as $$
  select app._inbox_ways(p_staff, p_key, p_rows) <> '[]' or coalesce((select bool_and(a.channel <> 'chat' and a.email is null) and bool_or(app._inbox_can(p_staff, 'email', case when app._inbox_is_person(a.key) then a.key end, a.lead))
    from unnest(p_rows) a where a.key = p_key), false) $$;

-- the rows come from arrays, whose size the planner does not know: without this it compares every row with every other
-- p_link: how many have a suggestion, of a large inbox, where p_rows are only the threads this look may show and the suggestions are kept
create or replace function app._inbox_list(p_staff uuid, p_tab text, p_q text, p_from int, p_rows app.inbox_at[], p_link int default null) returns jsonb language plpgsql stable set search_path = app, pg_temp set jit = off set enable_nestloop = off as $$
begin
  return (
    with h as materialized (select x.*, x.assigned_to is not distinct from p_staff and x.assigned_to is not null as mine from app._inbox_threads(p_staff, p_rows) x),
    g as materialized (select x.key, x.person from app._inbox_guesses(case when p_link is null then p_rows end) x join h on h.key = x.key
      union all select h.key, min(x.guess) from h join app.inbox_row x on x.key = h.key where p_link is not null and x.guess is not null and (x.guess like 'lead:%' or x.guess in (select q.person from app._inbox_people() q)) group by 1),
    f as materialized (select f.key from app._inbox_find(p_q) f where p_q is not null),
    s as (select h.*, g.person as guess from h left join g on g.key = h.key
      where case when p_q is not null then h.key in (select f.key from f) or lower(concat_ws(' ', h.name, h.email, h.phone, h.words)) like '%' || replace(replace(p_q, '\', '\\'), '%', '\%') || '%'
        else case p_tab when 'waiting' then h.waits when 'mine' then h.mine when 'link' then g.person is not null when 'aside' then h.aside else not h.aside end end
      order by h.waits desc, h.last_at desc nulls last, h.key offset p_from limit 51)
    select jsonb_build_object('rows', (select coalesce(jsonb_agg(app._inbox_row(x) || jsonb_build_object('guess', coalesce(app._inbox_card(x.guess) ->> 'label', case when x.guess is not null then 'a lead' end)) order by x.waits desc, x.last_at desc nulls last, x.key), '[]') from (select * from s limit 50) x), 'more', (select count(*) > 50 from s),
      'counts', jsonb_build_object('waiting', (select count(*) from h where h.waits), 'mine', (select count(*) from h where h.mine and h.waits), 'link', coalesce(p_link, (select count(*) from g)))));
end $$;

-- ---- a large inbox. app.inbox_row holds it; a small one, or one whose minute job stopped, is built for each look as before
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 2000 $$;

create or replace function app._inbox_ready() returns boolean language sql stable set search_path = app, pg_temp as $$ select exists (select 1 from app.inbox_sync where full_at is not null and ticked_at > now() - interval '5 minutes') $$;

create or replace function app._inbox_sigs(p_convs text[] default null) returns table (conv text, sig bigint) language sql stable set search_path = app, pg_temp set jit = off as $$ select r.conv, bit_xor(hash_record_extended(r, 0)) # count(*) from app._inbox_raw(p_convs) r group by r.conv $$;

-- these conversations changed: their threads, and all that depends on them, are read again
create or replace function app._inbox_refresh(p_convs text[]) returns void language plpgsql set search_path = app, pg_temp as $$
declare v_all text[]; v_new text[]; v_rows app.inbox_at[]; v_keys text[]; v_guess boolean;
begin
  perform pg_advisory_xact_lock(hashtext('app.inbox_wait'));
  select array_agg(distinct c) into v_all from (select unnest(p_convs) union select x.conv from app.inbox_row x where x.key in (select y.key from app.inbox_row y where y.conv = any (p_convs))) q(c) where c is not null;
  -- an email is for the seller of the lead with its address: also when that lead has another address now, or is gone
  select v_all || coalesce(array_agg(distinct x.conv), '{}') into v_all from app.inbox_row x where x.sees = any (select substr(c, 6) from unnest(v_all) c where c like 'lead:%') and x.conv <> all (v_all);
  v_new := v_all;
  while cardinality(v_all) <= 2000 loop
    select array_agg(distinct n) into v_new from (select * from app._inbox_near(v_new)
      -- an email from the address of one lead is for the seller of that lead
      union select m.conv from app.lead l join app.inbound_mail m on m.from_address = lower(btrim(l.email)) where l.id = any ((select app._inbox_ids(v_new, 'lead'))::uuid[])) x(n) where n <> all (v_all);
    exit when v_new is null;
    v_all := v_all || v_new;
  end loop;
  -- too many hang together: all of it again, by the next minute
  if v_new is not null then update app.inbox_sync set full_at = null where full_at is not null; return; end if;
  select array_agg(a) into v_rows from app._inbox_all(v_all) a;
  with d as (delete from app.inbox_row x where x.conv = any (v_all) returning x.key, x.guess) select array_agg(distinct d.key), count(d.guess) > 0 into v_keys, v_guess from d;
  insert into app.inbox_row select a.*, null from unnest(v_rows) a;
  update app.inbox_row x set guess = g.person from app._inbox_guesses(v_rows) g where x.key = g.key;
  if v_guess or found then delete from app.inbox_links where true; end if;
  delete from app.inbox_sig x where x.conv = any (v_all);
  insert into app.inbox_sig select g.conv, g.sig from app._inbox_sigs(v_all) g where g.conv = any (v_all);
  perform app._inbox_wait_fill(v_rows, (select array_agg(distinct k) from (select unnest(v_keys) union select a.key from unnest(v_rows) a) q(k)));
end $$;

-- all of it. Null: the inbox is small, nothing is kept
create or replace function app._inbox_fill(p_rows app.inbox_at[]) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('app.inbox_wait'));
  delete from app.inbox_row where true;
  delete from app.inbox_sig where true;
  delete from app.inbox_links where true;
  if p_rows is not null then
    insert into app.inbox_row select a.*, g.person from unnest(p_rows) a left join app._inbox_guesses(p_rows) g on g.key = a.key;
    insert into app.inbox_sig select * from app._inbox_sigs();
  end if;
  update app.inbox_sync set full_at = case when p_rows is not null then now() end, ticked_at = now() where one;
end $$;

-- what came in since the last minute, and is not in yet
create or replace function app._inbox_fresh() returns void language plpgsql set search_path = app, pg_temp as $$
declare v_since timestamptz := (select least(ticked_at, now()) - interval '1 minute' from app.inbox_sync); v_mails text[]; v_new text[];
begin
  select array_agg(distinct m.conv) into v_mails from app.inbound_mail m where m.received_at >= v_since or m.created_at >= v_since or m.filed_at >= v_since;
  select array_agg(distinct c) into v_new from (select app._inbox_chats_since(v_since) union select o.conv from app._inbox_own() o where greatest(o.in_at, o.out_at, o.last_at) >= v_since
    union select x.home from app._inbox_mails(v_mails) x where v_mails is not null union select unnest(v_mails) union select app._inbox_sent_conv(s.lead_id) from app.lead_email_sent s where s.sent_at >= v_since) q(c);
  -- a flood is for the minute job
  if v_new is null or cardinality(v_new) > 500 then return; end if;
  select array_agg(n.conv) into v_new from app._inbox_sigs(v_new) n left join app.inbox_sig g on g.conv = n.conv where n.conv = any (v_new) and g.sig is distinct from n.sig;
  -- somebody else is at it: this look goes without
  if v_new is not null and pg_try_advisory_xact_lock(hashtext('app.inbox_wait')) then perform app._inbox_refresh(v_new); end if;
end $$;

-- one look at the list: who waits (app.inbox_wait) and the newest, as many as this page needs, and only those are put together
create or replace function app._inbox_look(p_staff uuid, p_tab text, p_q text, p_from int) returns jsonb language plpgsql set search_path = app, pg_temp set jit = off as $$
declare v_rows app.inbox_at[]; v_keys text[]; v_cut timestamptz; v_seen int; v_need int := p_from + 51; v_limit int := greatest(200, (p_from + 51) * 3); v_link int;
begin
  select x.n into v_link from app.inbox_links x where x.staff = p_staff and x.at > now() - interval '1 minute';
  if v_link is null then
    with r as materialized (select distinct x.key, x.sees, x.aside from app.inbox_row x where x.guess is not null and (x.guess like 'lead:%' or x.guess in (select q.person from app._inbox_people() q))),
    v as materialized (select coalesce(q.sees, '') as sees from (select distinct r.sees from r) q where app._inbox_sees(p_staff, null, q.sees))
    select count(distinct r.key) into v_link from r join v on v.sees = coalesce(r.sees, '') where not r.aside or r.sees is not null or (select app._inbox_sees_aside(p_staff));
    insert into app.inbox_links values (p_staff, v_link, now()) on conflict (staff) do update set n = excluded.n, at = excluded.at;
  end if;
  if p_q is not null then select array_agg(row(x.key, x.lead, x.link, x.apart, x.assigned_to, x.done_at, x.conv, x.channel, x.name, x.email, x.phone, x.in_at, x.out_at, x.last_at, x.words, x.ours_last, x.seen_at, x.aside, x.sees)::app.inbox_at) into v_rows from app.inbox_row x;
    return app._inbox_list(p_staff, p_tab, p_q, p_from, v_rows, v_link);
  end if;
  loop
    select array_agg(distinct q.key), min(q.last_at), count(*) into v_keys, v_cut, v_seen from (
      (select x.key, x.last_at from app.inbox_row x where p_tab not in ('waiting', 'mine', 'link', 'aside') order by x.last_at desc nulls last limit v_limit)
      union all (select x.key, x.last_at from app.inbox_row x where p_tab = 'link' and x.guess is not null order by x.last_at desc nulls last limit v_limit)
      union all (select x.key, x.last_at from app.inbox_row x where p_tab = 'aside' and x.aside order by x.last_at desc nulls last limit v_limit)) q;
    select array_agg(row(x.key, x.lead, x.link, x.apart, x.assigned_to, x.done_at, x.conv, x.channel, x.name, x.email, x.phone, x.in_at, x.out_at, x.last_at, x.words, x.ours_last, x.seen_at, x.aside, x.sees)::app.inbox_at) into v_rows
      from app.inbox_row x where x.key in (select unnest(v_keys) union select w.key from app.inbox_wait w union select y.key from app.inbox_row y where p_tab = 'mine' and y.assigned_to = p_staff);
    exit when v_seen < v_limit or (select count(*) from app._inbox_threads(p_staff, v_rows) t where t.last_at > v_cut and t.key = any (v_keys) and t.aside = (p_tab = 'aside')) >= v_need;
    v_limit := v_limit * 4;
  end loop;
  return app._inbox_list(p_staff, p_tab, null, p_from, v_rows, v_link);
end $$;

-- ---- what a door calls. p.what:
--   list     tab waiting, mine, link, all or aside; q; from. Who waits first, then newest first
--   thread   c (a thread or a conversation in it). Opening it marks it read for those who may answer
--   history  person (or c), only: message, site, update or work; before
--   find     q: a customer or a lead to link to
create or replace function app.inbox_read(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_what text := coalesce(p ->> 'what', 'list'); v_tab text := coalesce(p ->> 'tab', 'waiting'); v_q text := nullif(lower(btrim(left(p ->> 'q', 80))), ''); v_from int := greatest(coalesce((p ->> 'from')::int, 0), 0);
  v_key text; v_person text; v_lead text; v_before timestamptz := coalesce((p ->> 'before')::timestamptz, 'infinity'); v_convs text[]; v_all app.inbox_at[]; v_guess text; v_ways jsonb; r record; t record;
begin
  if p_staff is null or app._inbox_agent(p_staff) then raise exception 'The inbox is for people.' using errcode = '42501'; end if;
  if v_what = 'find' then
    if length(coalesce(v_q, '')) < 2 then return '[]'; end if;
    return (select coalesce(jsonb_agg(jsonb_build_object('key', f.key, 'label', f.label, 'detail', f.detail)), '[]') from (select x.* from app._inbox_find(v_q) x
      where app._inbox_sees(p_staff, case when x.key not like 'lead:%' then x.key end, case when x.key like 'lead:%' then substr(x.key, 6) end) limit 12) f);
  end if;
  if v_what = 'list' and app._inbox_ready() then
    perform app._inbox_fresh();
    if app._inbox_ready() then return app._inbox_look(p_staff, v_tab, v_q, v_from); end if;
  end if;
  if v_what = 'list' then
    select array_agg(a) into v_all from app._inbox_all() a;
    return app._inbox_list(p_staff, v_tab, v_q, v_from, v_all);
  end if;

  select array_agg(a), min(a.key) into v_all, v_key from app._inbox_thread(coalesce(p ->> 'c', p ->> 'person')) a;
  if v_key is null and v_what = 'history' and app._inbox_is_person(p ->> 'person') then v_key := p ->> 'person'; end if;
  v_person := case when app._inbox_is_person(v_key) then v_key end;
  select coalesce(array_agg(distinct a.conv), '{}'), max(a.lead) into v_convs, v_lead from unnest(v_all) a where app._inbox_sees(p_staff, v_person, a.sees) and (not a.aside or a.sees is not null or v_person is not null or app._inbox_sees_aside(p_staff));
  if v_key is null or (v_convs = '{}' and not (v_what = 'history' and app._inbox_sees(p_staff, v_person, null))) then raise exception 'That conversation was not found.' using errcode = 'P0001'; end if;

  if v_what = 'history' then
    return (with e as (
        select l.at, 'message' as kind, l.channel, l.sent, l.who, l.subject as title, l.body as detail, null::text as url, l.note, l.state, l.conv from app._inbox_lines(v_convs) l where l.at < v_before and coalesce(p ->> 'only', 'message') = 'message'
        union all select x.at, x.kind, null, null, null, x.title, x.detail, x.url, false, null, null from app._inbox_events(v_person, v_before) x where x.at < v_before and x.kind = coalesce(p ->> 'only', x.kind)),
      s as (select * from e order by e.at desc limit 41)
      select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(x)) order by x.at desc), '[]') from (select * from s limit 40) x), 'more', (select count(*) > 40 from s)));
  elsif v_what <> 'thread' then raise exception 'There is no such list.' using errcode = '22023';
  end if;

  select x.* into t from app._inbox_threads(p_staff, v_all) x;
  v_ways := app._inbox_ways(p_staff, v_key, v_all);
  -- a person who only reads leaves it unread for those who answer
  if v_ways <> '[]' then
    insert into app.inbox_state as s (conv, read_at) select c, now() from unnest(v_convs) c on conflict (conv) do update set read_at = now();
    update app.inbox_row set seen_at = now() where conv = any (v_convs);
    for r in select substr(c, 6) as id from unnest(v_convs) c where c like 'chat:%' loop perform app._inbox_chat_read(p_staff, r.id); end loop;
    perform app._inbox_opened(p_staff, v_convs);
  end if;
  select g.person into v_guess from app._inbox_guesses(v_all) g;
  return app._inbox_row(t) || jsonb_build_object('person', v_person, 'card', app._inbox_card(v_person), 'email', t.email, 'phone', t.phone, 'lead', v_lead, 'ways', v_ways, 'can_link', app._inbox_can(p_staff, 'link', v_person, v_lead),
    'can_take', app._inbox_may(p_staff, 'take', v_key, v_all), 'can_done', app._inbox_may(p_staff, 'done', v_key, v_all), 'mine', coalesce(t.assigned_to = p_staff, false),
    'guess', case when v_guess is not null then jsonb_build_object('key', v_guess, 'label', coalesce(app._inbox_card(v_guess) ->> 'label', 'this lead')) end,
    'parts', (select coalesce(jsonb_agg(jsonb_build_object('conv', q.conv, 'channel', q.channel, 'at', q.at, 'link', q.link) order by q.at desc), '[]') from (select a.conv, min(a.channel) as channel, max(a.last_at) as at, max(a.link) as link from unnest(v_all) a where a.conv = any (v_convs) group by a.conv) q),
    'lines', (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(l)) order by l.at), '[]') from (select * from app._inbox_lines(v_convs) x order by x.at desc limit 200) l),
    'more', (select count(*) > 200 from app._inbox_lines(v_convs)));
end $$;

-- after something was done: the threads these conversations are in now
create or replace function app._inbox_wait_of(p_convs text[]) returns void language plpgsql set search_path = app, pg_temp as $$
declare v_rows app.inbox_at[];
begin
  if app._inbox_ready() then
    perform app._inbox_refresh(p_convs);
    if app._inbox_ready() then return; end if;
  end if;
  select array_agg(distinct a) into v_rows from unnest(p_convs) c cross join lateral app._inbox_thread(c) a where c is not null;
  perform app._inbox_wait_fill(v_rows, (select array_agg(x) from (select unnest(p_convs) union select a.key from unnest(v_rows) a) k(x)));
end $$;

-- the first day: what waits for more than a week (old leads still new, old texts, old chats) is done. A newer message waits as always. Call
-- this once, after the hooks are written
create or replace function app.inbox_start() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  insert into app.inbox_state as s (conv, done_at) select a.conv, max(a.in_at) from app._inbox_all() a where a.in_at < now() - interval '7 days' group by a.conv
    on conflict (conv) do update set done_at = greatest(s.done_at, excluded.done_at);
  get diagnostics n = row_count;
  perform app.inbox_wait_fill();
  update app.inbox_sync set full_at = null where one;
  return n;
end $$;

-- somebody answered: the watch stops, leads in the thread were reached, and it is theirs when nobody had it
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
  if app._inbox_ready() then perform app._inbox_refresh(v_convs); end if;
  perform app.live_bump(array['messages', 'todos']);
end $$;

-- what the reply watch counts for a conversation: an email under its key, all else under its id
create or replace function app._inbox_event_of(p_channel text, p_ref text, p_conv text) returns boolean language sql immutable set search_path = pg_catalog as $$ select p_ref = case when p_channel = 'email' then p_conv else split_part(p_conv, ':', 2) end $$;

-- a visitor whose chat was closed as needing no answer writes again: it waits for a person, as before. A bare "thanks" does not
do $do$ begin
  if to_regprocedure('app.chat_visitor_message(text, text)') is not null then
    perform pg_temp.patch_fn('app.chat_visitor_message(text, text)'::regprocedure, $old$set status = 'ai', closed_at = null, closed_reason = null where id = c.id returning * into c;$old$,
      $new$set status = case when w.again then 'waiting' else 'ai' end, human_requested_at = case when w.again then now() else human_requested_at end, closed_at = null, closed_reason = null
      from (select c.closed_reason = 'staff' and not app.message_is_closing(v_body) and exists (select 1 from app.inbox_state s where s.conv = 'chat:' || c.id and s.done_at is not null) as again) w where id = c.id returning app.chat_conversation.* into c;$new$);
  end if;
end $do$;

-- p.do: link (c, to), unlink (conv), take, release, done (no answer needed; at: the newest message the person saw), undone, reply (channel chat or text, id, body)
-- An email goes through app.lead_email_send with the id of app._inbox_ways.
create or replace function app.inbox_do(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_do text := p ->> 'do'; v_key text; v_person text; v_lead text; v_convs text[]; v_to text := p ->> 'to'; v_was text; v_chat text; v_conv text; v_seen timestamptz; v_rows app.inbox_at[];
begin
  if p_staff is null or app._inbox_agent(p_staff) then raise exception 'The inbox is for people.' using errcode = '42501'; end if;
  select array_agg(a), min(a.key) into v_rows, v_key from app._inbox_thread(coalesce(p ->> 'conv', p ->> 'c')) a;
  v_person := case when app._inbox_is_person(v_key) then v_key end;
  select array_agg(distinct a.conv), max(a.lead) into v_convs, v_lead from unnest(v_rows) a where (p ->> 'conv' is null or a.conv = p ->> 'conv') and app._inbox_sees(p_staff, v_person, a.sees)
    and (not a.aside or a.sees is not null or v_person is not null or app._inbox_sees_aside(p_staff));
  if v_convs is null then raise exception 'That conversation was not found.' using errcode = 'P0001'; end if;
  if v_do in ('link', 'unlink') then
    if not app._inbox_can(p_staff, 'link', v_person, v_lead) then raise exception 'You can read this conversation, not change it.' using errcode = '42501'; end if;
  elsif not app._inbox_may(p_staff, v_do, v_key, v_rows) then raise exception 'You can read this conversation, not answer it.' using errcode = '42501';
  end if;
  insert into app.inbox_state (conv) select unnest(v_convs) on conflict do nothing;
  case v_do
    when 'link' then
      if v_person is not null then raise exception 'This conversation already belongs to somebody. Take it off them first.' using errcode = 'P0001'; end if;
      if v_to like 'lead:%' then
        if v_lead is not null or not exists (select 1 from app._inbox_thread(v_to) a where a.conv = v_to and app._inbox_sees(p_staff, null, substr(v_to, 6))) then raise exception 'Choose a customer or a lead from the list.' using errcode = 'P0001'; end if;
      elsif v_to is null or not app._inbox_is_person(v_to) or app._inbox_card(v_to) is null or not app._inbox_sees(p_staff, v_to, null) then raise exception 'Choose a customer or a lead from the list.' using errcode = 'P0001';
      end if;
      -- the others of the thread follow the one they belong to
      v_convs := array[coalesce(p ->> 'conv', v_key)];
      update app.inbox_state set link_to = v_to, linked_by = p_staff, linked_at = now(), apart = false where conv = any (v_convs);
    when 'unlink' then
      -- without conv: "Not them" on a suggestion
      if p ->> 'conv' is null and v_person is not null or p ->> 'conv' = v_person then raise exception 'Choose the conversation that is not theirs.' using errcode = 'P0001'; end if;
      v_convs := array[coalesce(p ->> 'conv', v_key)];
      select coalesce(s.link_to, nullif(v_key, s.conv)) into v_was from app.inbox_state s where s.conv = v_convs[1];
      -- what a person linked can be suggested again. What was joined by itself stays apart
      update app.inbox_state set apart = link_to is null, link_to = null, linked_by = null, linked_at = null where conv = v_convs[1];
    when 'take' then
      update app.inbox_state set assigned_to = p_staff where conv = any (v_convs);
      for v_chat in select substr(c, 6) from unnest(v_convs) c where c like 'chat:%' loop perform app._inbox_chat_do(p_staff, v_chat, 'take', null); end loop;
      for v_conv in select c from unnest(v_convs) c where c like 'lead:%' loop perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); end loop;
    when 'release' then
      update app.inbox_state set assigned_to = null where conv = any (v_convs);
      for v_chat in select substr(c, 6) from unnest(v_convs) c where c like 'chat:%' loop perform app._inbox_chat_do(p_staff, v_chat, 'release', null); end loop;
      for v_conv in select c from unnest(v_convs) c where c like 'lead:%' loop perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); end loop;
    when 'done' then
      -- a message that came in while they read still waits
      v_seen := least(coalesce((p ->> 'at')::timestamptz, now()), now());
      update app.inbox_state set done_at = v_seen where conv = any (v_convs);
      for v_conv in select a.conv from unnest(v_rows) a where a.conv = any (v_convs) group by a.conv having coalesce(max(a.in_at), '-infinity') <= v_seen loop
        -- the reminder of the email, and that of a chat or a text, which is under the id alone
        perform app.reply_out(jsonb_build_object('channel', e.channel, 'ref', e.ref, 'by', 'person', 'at', v_seen)) from app.reply_event e where e.replied_at is null and app._inbox_event_of(e.channel, e.ref, v_conv);
        if v_conv like 'lead:%' then perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); elsif v_conv like 'chat:%' then perform app._inbox_chat_do(p_staff, substr(v_conv, 6), v_do, v_seen::text); end if;
      end loop;
    when 'undone' then
      for v_conv, v_seen in select s.conv, s.done_at from app.inbox_state s where s.conv = any (v_convs) and s.done_at is not null loop
        update app.reply_event e set replied_at = null, replied_by = null, alerted = false where e.replied_at = v_seen and e.replied_by = 'person' and app._inbox_event_of(e.channel, e.ref, v_conv);
        if v_conv like 'lead:%' then perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); elsif v_conv like 'chat:%' then perform app._inbox_chat_do(p_staff, substr(v_conv, 6), v_do, null); end if;
      end loop;
      update app.inbox_state set done_at = null where conv = any (v_convs);
    when 'reply' then
      if not exists (select 1 from jsonb_array_elements(app._inbox_ways(p_staff, v_key, v_rows)) w where w ->> 'channel' = p ->> 'channel' and w ->> 'id' = p ->> 'id') or p ->> 'channel' = 'email' then raise exception 'This conversation cannot be answered that way.' using errcode = 'P0001'; end if;
      if length(btrim(coalesce(p ->> 'body', ''))) not between 1 and 2000 then raise exception 'Write a message of up to 2,000 characters.' using errcode = 'P0001'; end if;
      if p ->> 'channel' = 'chat' then perform app._inbox_chat_do(p_staff, p ->> 'id', 'reply', btrim(p ->> 'body')); else perform app._inbox_text(p_staff, p ->> 'id', btrim(p ->> 'body')); end if;
      perform app._inbox_after(p_staff, v_convs[1]);
    else raise exception 'Choose what to do.' using errcode = '22023';
  end case;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'inbox.' || v_do, coalesce(p ->> 'conv', v_key), jsonb_strip_nulls(jsonb_build_object('to', v_to, 'was', v_was, 'convs', to_jsonb(v_convs), 'channel', p ->> 'channel')));
  perform app.live_bump(array['messages', 'todos']);
  perform app._inbox_wait_of(array[v_key, v_convs[1], v_to]);
  return jsonb_build_object('ok', true, 'c', (select max(a.key) from app._inbox_thread(v_convs[1]) a where a.conv = v_convs[1]));
end $$;

create or replace function app._inbox_todo_words(p_rows app.inbox_at[]) returns integer
language plpgsql set search_path = app, pg_temp as $$
declare n integer; r record;
begin
  if not exists (select 1 from app.reply_event where channel = 'email' and replied_at is null) then return 0; end if;
  for r in select e.ref from app.reply_event e join (select a.key, max(a.in_at) as in_at, greatest(max(a.out_at), max(a.done_at)) as out_at, array_agg(a.conv) as convs from unnest(p_rows) a group by a.key) t on e.ref = any (t.convs)
      where e.channel = 'email' and e.replied_at is null and t.in_at <= t.out_at loop
    perform app.reply_out(jsonb_build_object('channel', 'email', 'ref', r.ref, 'by', 'person'));
  end loop;
  -- a To do is read by everybody of a role, a lead perhaps not: then the words stay in the conversation
  with l as materialized (select a.conv, max(a.sees) as lead from unnest(p_rows) a group by a.conv),
  w as (select t.id, '/staff/inbox?c=' || c.conv as url, case when exists (select 1 from l where l.conv = c.conv and l.lead is not null) then 'About a lead. Open it to read it.' else 'They wrote: ' || case when length(m.body) > 300 then left(m.body, 297) || '...' else m.body end end as detail
      from app.todo t cross join lateral (select substr(t.source, 24) as conv) c
      left join lateral (select nullif(btrim(regexp_replace(coalesce(nullif(x.words, ''), x.body), '\s+', ' ', 'g')), '') as body from app._inbox_mails(array[c.conv]) h join app.inbound_mail x on x.id = h.id where h.home = c.conv and x.status in ('waiting', 'filed') order by x.received_at desc limit 1) m on true
     where t.done_at is null and t.source like 'reply_unanswered:email:%' and coalesce(jsonb_array_length(nullif(to_jsonb(t) -> 'merged', 'null')), 0) = 0)
  update app.todo t set url = w.url, detail = coalesce(w.detail, t.detail) from w where t.id = w.id and (t.url is distinct from w.url or (w.detail is not null and t.detail is distinct from w.detail));
  get diagnostics n = row_count;
  return n;
end $$;

-- every minute: the inbox is read once for both. A large one is read whole once an hour; in between only what each conversation is made of is
-- compared with the last time, and what changed is read again
create or replace function app.inbox_minute() returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_all app.inbox_at[]; v_changed text[]; v_large boolean := (select full_at > now() - interval '1 hour' from app.inbox_sync);
begin
  if v_large then
    select array_agg(coalesce(n.conv, g.conv)) into v_changed from app._inbox_sigs() n full join app.inbox_sig g on g.conv = n.conv where n.sig is distinct from g.sig;
    if v_changed is not null and cardinality(v_changed) <= 1000 then perform app._inbox_refresh(v_changed); end if;
    v_large := coalesce(cardinality(v_changed), 0) <= 1000 and (select full_at is not null from app.inbox_sync);
  end if;
  if v_large then
    select array_agg(row(x.key, x.lead, x.link, x.apart, x.assigned_to, x.done_at, x.conv, x.channel, x.name, x.email, x.phone, x.in_at, x.out_at, x.last_at, x.words, x.ours_last, x.seen_at, x.aside, x.sees)::app.inbox_at) into v_all
      from app.inbox_row x where x.key in (select y.key from app.inbox_row y where y.conv in (select e.ref from app.reply_event e where e.channel = 'email' and e.replied_at is null union select substr(t.source, 24) from app.todo t where t.done_at is null and t.source like 'reply_unanswered:email:%'));
    begin perform app._inbox_todo_words(v_all); exception when others then raise warning 'words of a waiting email: %', sqlerrm; end;
    update app.inbox_sync set ticked_at = now() where one;
    return;
  end if;
  select array_agg(a) into v_all from app._inbox_all() a;
  begin perform app._inbox_todo_words(v_all); exception when others then raise warning 'words of a waiting email: %', sqlerrm; end;
  begin perform app._inbox_wait_fill(v_all); exception when others then raise warning 'who waits in the inbox: %', sqlerrm; end;
  begin
    if cardinality(v_all) > app._inbox_big() then perform app._inbox_fill(v_all); elsif (select full_at is not null or ticked_at is not null from app.inbox_sync) then perform app._inbox_fill(null); update app.inbox_sync set ticked_at = null where one; end if;
  exception when others then raise warning 'the large inbox: %', sqlerrm; end;
end $$;

-- ---- two customers became one; a customer asked to be forgotten. Call these where the business does that
create or replace function app.inbox_moved(p_from text, p_into text) returns void language sql security definer set search_path = app, pg_temp as $$
  -- what was theirs stays theirs, also what was joined by itself. Call this before the records move
  insert into app.inbox_state (conv, link_to, linked_at) select distinct a.conv, p_into, now() from app._inbox_all() a where a.key in (p_from, p_into) and not app._inbox_is_person(a.conv)
    on conflict (conv) do update set link_to = excluded.link_to, linked_at = now(), apart = false where app.inbox_state.link_to is distinct from excluded.link_to
      -- linked to a lead: it stays with that lead, and who may see the lead sees it
      and coalesce(app.inbox_state.link_to, '') not like 'lead:%';
  update app.inbox_state set link_to = p_into where link_to = p_from;
  update app.inbound_mail set person = p_into where person = p_from;
  update app.lead_email_sent set lead_id = 'inbox:' || p_into where lead_id = 'inbox:' || p_from;
  update app.inbox_sync set full_at = null where one $$;

-- p_leads: the ids of their leads. Everything in their conversations goes, also what staff linked to them from another address. A lead an
-- email of theirs became loses who and what, its row stays for the numbers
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
  -- nothing of theirs is kept, and a large inbox is read whole again
  delete from app.inbox_row where key = p_person or key = any (v_convs) or conv = any (v_convs);
  update app.inbox_sync set full_at = null where one;
end $$;

-- nobody calls these from outside
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_inbox_chats_since', '_inbox_sent_ids', '_inbox_chat_sent', '_inbox_may', '_inbox_big', '_inbox_ready', '_inbox_sigs', '_inbox_refresh', '_inbox_fill', '_inbox_fresh', '_inbox_look', '_inbox_event_of', '_inbox_list') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

-- only a merged lead belongs to another lead. repeat_of alone comes from a typed address or number, and anybody can type the number of somebody
-- else: their words would stand with that person, and the next answer would go to them. It stays a question on Leads ("Repeat of")
select pg_temp.patch_fn('app._inbox_own(text[])'::regprocedure, $o$'lead:' || l.repeat_of, case$o$, $n$case when l.status = 'merged' then 'lead:' || l.repeat_of end, case$n$);
select pg_temp.patch_fn('app._inbox_own_near(text[])'::regprocedure, $o$or l.repeat_of = any$o$, $n$or l.status = 'merged' and l.repeat_of = any$n$);
-- an answer goes to the address that wrote last
select pg_temp.patch_fn('app._inbox_ways(uuid, text, app.inbox_at[])'::regprocedure, $o$order by e.n, e.wrote_at desc limit 1$o$,
  $n$order by e.wrote_at desc nulls last, e.n limit 1$n$);
-- what these do on the lead: what Leads does, by its rules and in its words. No answer needed: contacted, with no day of contact, so nobody
-- follows it up. That is how undone knows it, too
create function app._inbox_lead_do(p_staff uuid, p_lead text, p_do text) returns void language plpgsql set search_path = app, pg_temp as $$
declare l app.lead;
begin
  select * into l from app.lead where id = p_lead::uuid and status in ('new', 'contacted') and source <> 'unfinished_form';
  if l.id is null then return; end if;
  if p_do = 'take' then
    if coalesce(nullif(current_setting('app.staff_role', true), ''), (select role from app.staff where id = p_staff)) not in ('admin', 'sales') then return; end if;   -- leads stay with Sales
    update app.lead set owner_id = p_staff where id = l.id and app.lead_seen(owner_id);
    if not found then raise exception 'That lead is a colleague''s. Ask an Admin to give it to you.' using errcode = 'P0001'; end if;
  elsif p_do = 'release' then update app.lead set owner_id = null where id = l.id and owner_id = p_staff;
  elsif p_do = 'done' and l.status = 'new' and l.last_contact_at is null then
    update app.lead set status = 'contacted' where id = l.id;
    update app.lead set last_contact_at = null where id = l.id;   -- a trigger wrote it
  elsif p_do = 'undone' and l.status = 'contacted' and l.last_contact_at is null then
    perform set_config('app.inbox_undone', l.id::text, true);
    update app.lead set status = 'new' where id = l.id;
    perform set_config('app.inbox_undone', '', true);
    update app.todo set done_at = null where id = (select t.id from app.todo t where t.kind = 'lead_reply' and t.subject_id = l.id order by t.created_at desc limit 1);
  end if;
  perform app.live_bump(array['leads', 'todos']);
end $$;
-- back to new: only this one step, for a lead nobody reached. Everywhere else a lead still cannot jump back
select pg_temp.patch_fn('app.flow_guard()'::regprocedure, $o$if not app._agent_undoing($o$, $n$if (v_entity <> 'lead' or new.status <> 'new' or current_setting('app.inbox_undone', true) is distinct from new.id::text) and not app._agent_undoing($n$);
revoke all on function app._inbox_lead_do(uuid, text, text) from public, anon, authenticated, service_role;
-- reads the conversations once, not once for every email
select pg_temp.patch_fn('app.inbound_mail_clean()'::regprocedure, $o$and not exists (select 1 from app._inbox_mails() x where x.id = m.id and (x.home <> m.conv or x.parent is not null))$o$,
  $n$and m.id not in (select x.id from app._inbox_mails() x join app.inbound_mail y on y.id = x.id where x.home <> y.conv or x.parent is not null)$n$);

-- a text or a missed call that needs no answer leaves Unanswered too
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, $o$where t.unread > 0 and w.at is not null$o$,
  $n$where t.unread > 0 and w.at is not null and not exists (select 1 from app.inbox_state i where i.conv = 'text:' || t.id and i.done_at >= w.at)$n$);
select pg_temp.patch_fn('app.unanswered_list()'::regprocedure, $o$where c.direction = 'in' and c.missed and$o$,
  $n$where not exists (select 1 from app.inbox_state i where i.conv = 'text:' || t.id and i.done_at >= c.started_at) and c.direction = 'in' and c.missed and$n$);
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
update app.schema_marker set version = 193, applied_at = now();
