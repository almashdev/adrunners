-- 0199 What one of the team asks an agent to send goes out, and no agent writes first in the evening or at night (almash REQ-150, REQ-145).
-- See docs/changes/0199_agents_asked_and_evening.md. Small patches of the functions of 0084, 0182 and 0183.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_agents_asked.sql
set local check_function_bodies = off;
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

-- ---- 1. what one of the team asks for
-- may the person who asked work on a record somebody has? An Admin on every record, the others on their own. False when nobody asked.
create function app._agent_asked_for(p_owner uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select i.source = 'staff' and i.asked_by is not null and (i.asked_by = p_owner or app.learn_is_admin(i.asked_by)) from app._agent_item() i), false) $$;
revoke all on function app._agent_asked_for(uuid) from public, anon, authenticated, service_role;

-- a seller who asked about a lead of their own was told "that lead was not found, or it is a colleague's"
select pg_temp.patch_fn('app._agent_own(uuid, text, jsonb)'::regprocedure, $o$where id = v_id and app.lead_seen(owner_id);$o$, $n$where id = v_id and (app.lead_seen(owner_id) or app._agent_asked_for(owner_id));$n$);
select pg_temp.patch_fn('app._agent_own(uuid, text, jsonb)'::regprocedure, $o$from app.lead k where app.lead_seen(k.owner_id) and$o$, $n$from app.lead k where (app.lead_seen(k.owner_id) or app._agent_asked_for(k.owner_id)) and$n$);
select pg_temp.patch_fn('app._agent_own(uuid, text, jsonb)'::regprocedure, $o$b.assignee_staff_id is not null and b.assignee_staff_id <> p_staff then$o$, $n$b.assignee_staff_id is not null and b.assignee_staff_id <> p_staff and not app._agent_asked_for(b.assignee_staff_id) then$n$);
-- their own chat too, unless they type in it right now
select pg_temp.patch_fn('app._agent_own(uuid, text, jsonb)'::regprocedure, $o$      if app._agent_chat_turn(v_id) is not null then raise$o$,
  $n$      if app._agent_chat_turn(v_id) is not null and not (app._agent_asked_for(c.assigned_to) and coalesce(c.staff_typing_at, '-infinity') <= now() - interval '2 minutes') then raise$n$);
-- how often an agent may write is a rule for what it starts by itself. Who wants no email of ours still gets none
select pg_temp.patch_fn('app._agent_own(uuid, text, jsonb)'::regprocedure, $o$if app._agent_follow_sent(l.id) >= 4 then$o$, $n$if v_item.source is distinct from 'staff' and app._agent_follow_sent(l.id) >= 4 then$n$);
select pg_temp.patch_fn('app._agent_mail(uuid, text, uuid, text, text, text, text, text)'::regprocedure, $o$  if exists (select 1 from app.note n where n.subject_kind = p_kind$o$, $n$  if (app._agent_item()).source is distinct from 'staff' and exists (select 1 from app.note n where n.subject_kind = p_kind$n$);
select pg_temp.patch_fn('app._agent_mail(uuid, text, uuid, text, text, text, text, text)'::regprocedure, $o$(app._agent_item()).source is distinct from 'inbox' and (select count(*)$o$, $n$coalesce((app._agent_item()).source, '') not in ('inbox', 'staff') and (select count(*)$n$);
-- a colleague's text after an agent's text is a correction too: the agent wrote to the lead, the colleague in the conversation with the same number
select pg_temp.patch_fn('app._agent_lesson_pairs(text, timestamptz)'::regprocedure, $o$where s.target = p.ref and$o$, $n$where (s.target = p.ref or p.key like 'text:%' and exists (select 1 from app.phone_thread h join app.lead l on right(regexp_replace(h.phone, '\D', '', 'g'), 10) = right(regexp_replace(l.phone, '\D', '', 'g'), 10) where h.id::text = p.ref and l.id::text = s.target and length(regexp_replace(h.phone, '\D', '', 'g')) >= 10)) and$n$);

-- ---- 2. the evening. 0182 and 0183 held the follow-ups to leads. A reminder about a quote, a proof or missing artwork could still leave at any hour
create function app._agent_day(p_now timestamptz default now()) returns boolean
language sql stable set search_path = pg_catalog, pg_temp as $$ select extract(hour from p_now at time zone 'America/Toronto') between 9 and 19 $$;
revoke all on function app._agent_day(timestamptz) from public, anon, authenticated, service_role;
-- work that writes to somebody who did not write to us
create function app._agent_writes_first(p_role text, p_source text, p_ref text, p_kind text) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select p_source = 'routine' and (p_ref like '%@follow-%' or p_role in ('sales', 'ops') and p_ref like 'booking:%') or p_source = 'todo' and p_kind = 'artwork_missing' $$;
revoke all on function app._agent_writes_first(text, text, text, text) from public, anon, authenticated, service_role;

-- it is not listed in the evening
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$where (now() at time zone 'America/Toronto')::time >= time '08:00'$o$,
  $n$where (now() at time zone 'America/Toronto')::time >= time '08:00' and (app._agent_day() or not app._agent_writes_first(p_role, 'routine', d.ref, 'daily'))$n$);
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$(t.kind = 'artwork_missing' and p_role = 'sales' and$o$, $n$(t.kind = 'artwork_missing' and p_role = 'sales' and app._agent_day() and$n$);
-- nor sent, also when the run began before eight
select pg_temp.patch_fn('app._agent_call(app.agent_role, app.agent_item, text, jsonb, boolean)'::regprocedure, $o$        case when t.tool not like '%\_note' and e.source <> 'staff' and$o$,
  $n$        case when t.tool not like '%\_note' and app._agent_writes_first(e.role, e.source, e.source_ref, e.kind) and not app._agent_day() then 'It is evening. Nobody gets a reminder now. Send nothing and finish with done: it comes back in the morning.' end,
        case when t.tool not like '%\_note' and e.source <> 'staff' and$n$);
-- and what waits is made again in the morning
select pg_temp.patch_fn('app._agent_follow_watch(timestamptz)'::regprocedure, $o$i.role = 'sales' and i.source = 'routine' and i.status = 'queued' and i.source_ref like '%@follow-%'$o$, $n$i.status = 'queued' and app._agent_writes_first(i.role, i.source, i.source_ref, i.kind)$n$);
select pg_temp.patch_fn('app._agent_follow_watch(timestamptz)'::regprocedure, $o$extract(hour from p_now at time zone 'America/Toronto') not between 9 and 19 then$o$,
  $n$not app._agent_day(p_now) then
    -- one that was stopped while it ran keeps its record under another name too
    update app.agent_item i set source_ref = i.source_ref || '@evening-' || to_char(p_now, 'YYYYMMDD') where i.status = 'done' and i.finished_at > p_now - interval '14 hours' and i.source_ref not like '%@evening-%'
       and app._agent_writes_first(i.role, i.source, i.source_ref, i.kind) and exists (select 1 from app.agent_call c where c.item_id = i.id and c.state = 'refused' and c.answer like 'It is evening.%')
       and not exists (select 1 from app.agent_call c where c.item_id = i.id and c.sent);$n$);

update app.schema_marker set version = 199, applied_at = now();
