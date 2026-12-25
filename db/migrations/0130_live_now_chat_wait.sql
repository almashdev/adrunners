-- 0130 (almash REQ-112, REQ-050): the live map a few seconds behind, and an agent answers a waiting chat after about 2 minutes.
--   See docs/changes/0130_live_now_chat_wait.md
-- Open visits only (the index on last_seen), one per person, with the id of the pin the whole map gives them: the newest lead or
-- order of that visitor, else the visit. It shows nothing the whole map does not. `mark` moves when a lead or an order came in
-- (the newest and how many, each kind by itself, so a date in the future hides nothing): the page then reads the whole map.
create function app.live_map_now() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with
  mine as materialized (select m.id, m.kind, m.visitor, m.at from app.live_map_pins(((now() at time zone 'America/Toronto')::date - 6)::timestamp at time zone 'America/Toronto') m where m.kind in ('lead', 'order')),
  person as (select distinct on (x.visitor) x.* from app.visit_live x where x.ended_at is null and x.last_seen > now() - interval '2 minutes' order by x.visitor, x.last_seen desc),
  who as (select distinct on (m.visitor) m.visitor, m.kind, m.id from mine m where m.visitor in (select visitor from person) order by m.visitor, m.at desc nulls last, m.id),
  here as (
    select coalesce(w.kind || ':' || w.id, 'visit:' || p.id) as id, coalesce(w.kind, 'visitor') as kind, p.lat, p.lng, p.city, p.region, p.country, true as live, p.path, p.device, p.source,
      extract(epoch from now() - p.first_seen)::integer as seconds, p.last_seen as at
      from person p left join who w on w.visitor = p.visitor order by p.last_seen desc limit 600)
  select jsonb_build_object('at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'live_now', (select count(*) from person),
    'mark', coalesce((select string_agg(concat_ws(' ', q.kind, extract(epoch from q.at), q.n), ' ' order by q.kind) from (select kind, max(at) as at, count(distinct id) as n from mine group by kind) q), ''),
    'now', coalesce((select jsonb_agg(to_jsonb(here) order by at desc) from here), '[]'::jsonb))
$$;

-- live-map's staff read, with the small one in it: {by, aal, part?}
create or replace function app.live_map(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if p ->> 'aal' is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if not exists (select 1 from app.staff s where s.id::text = p ->> 'by' and s.active and ((s.owner or s.role = 'admin') or s.role = 'sales')) then
    raise exception 'You do not have access.' using errcode = '42501';
  end if;
  if p ->> 'part' = 'now' then return app.live_map_now(); end if;
  return app.live_map_data();
end $$;

revoke all on function app.live_map_now(), app.live_map(jsonb) from public, anon, authenticated;
grant execute on function app.live_map_now(), app.live_map(jsonb) to service_role;

-- ------------------------------------------------------------------------------------------------ chats and agents
alter table app.agent_setting
  add column chat_wait_minutes       integer not null default 2 check (chat_wait_minutes between 0 and 60),        -- a live chat nobody has
  add column taken_chat_wait_minutes integer not null default 10 check (taken_chat_wait_minutes between 0 and 120); -- a live chat a person has
create function app._agent_chat_wait(p_taken boolean) returns interval
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select make_interval(mins => case when p_taken then taken_chat_wait_minutes else chat_wait_minutes end) from app.agent_setting $$;

-- When the visitor began to wait: their first message after our last answer. Null when we answered.
create function app._agent_chat_since(p_id uuid) returns timestamptz
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select min(m.at) from app.chat_message m where m.conversation_id = p_id and m.sender = 'visitor' and m.id > coalesce(
    (select max(x.id) from app.chat_message x where x.conversation_id = p_id and not coalesce((x.meta ->> 'staff_only')::boolean, false)
       and (x.sender = 'staff' or (x.sender = 'ai' and not coalesce((x.meta ->> 'handoff')::boolean, false)))), 0) $$;

-- Null when an agent may answer this chat, else why not. A person comes first: while they type, and while the chat is theirs.
create function app._agent_chat_turn(p_id uuid) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when c.staff_typing_at > now() - interval '2 minutes' then 'A colleague is writing in this chat. Leave it to them.'
    when c.status = 'human' and not app._agent_is(c.assigned_to) and coalesce(app._agent_chat_since(c.id) > now() - app._agent_chat_wait(true), true) then 'A colleague has this chat. Leave it to them.' end
    from app.chat_conversation c where c.id = p_id $$;
revoke all on function app._agent_chat_wait(boolean), app._agent_chat_since(uuid), app._agent_chat_turn(uuid) from public, anon, authenticated, service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app._agent_sweep(timestamptz)'::regprocedure, $o$interval '5 minutes'$o$, $n$interval '50 seconds'$n$);
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$coalesce((select min(m.at) from app.chat_message m where m.conversation_id = c.id and m.sender = 'visitor' and m.id > coalesce(
        (select max(x.id) from app.chat_message x where x.conversation_id = c.id and not coalesce((x.meta ->> 'staff_only')::boolean, false)
          and (x.sender = 'staff' or (x.sender = 'ai' and not coalesce((x.meta ->> 'handoff')::boolean, false)))), 0)),$o$, $n$coalesce(app._agent_chat_since(c.id),$n$);
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$where c.status = 'waiting' or (c.status = 'human' and app._agent_is(c.assigned_to))$o$, $n$where c.status in ('waiting', 'human')$n$);
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$from chat c where not app._agent_test_contact(c.email, c.name)$o$,
  $n$from chat c where not app._agent_test_contact(c.email, c.name) and app._agent_chat_turn(c.id) is null and c.since < now() - app._agent_chat_wait(c.status = 'human' and not app._agent_is(c.assigned_to))$n$);
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$where w.since < now() - interval '10 minutes'$o$, $n$where (w.kind = 'chat' or w.since < now() - interval '10 minutes')$n$);
select pg_temp.patch_fn('app._agent_own(uuid,text,jsonb)'::regprocedure, $o$      select * into c from app.chat_conversation where id = v_id;
      perform app._agent_alone();$o$, $n$      select * into c from app.chat_conversation where id = v_id for update;
      if app._agent_chat_turn(v_id) is not null then raise exception '%', app._agent_chat_turn(v_id) using errcode = 'P0001'; end if;
      perform app._agent_alone();$n$);
select pg_temp.patch_fn('app._agent_own(uuid,text,jsonb)'::regprocedure, $o$      v := app.chat_staff_do(p_staff, 'reply', jsonb_build_object('id', v_id, 'body', p ->> 'body'));$o$,
  $n$      if c.status = 'human' and not app._agent_is(c.assigned_to) then update app.chat_conversation set assigned_to = p_staff where id = v_id; end if;
      v := app.chat_staff_do(p_staff, 'reply', jsonb_build_object('id', v_id, 'body', p ->> 'body'));$n$);
-- A refused giveaway no longer ends the answer: the agent leaves that sentence out and answers the rest.
select pg_temp.patch_fn('app._agent_figure_error(uuid,text)'::regprocedure, $o$no half price, no discount. Hand back.$o$,
  $n$no half price, no discount, and never the words costs nothing. Leave that sentence out and answer the rest. Hand back when it is all they ask.$n$);

update app.schema_marker set version = 130, applied_at = now();
