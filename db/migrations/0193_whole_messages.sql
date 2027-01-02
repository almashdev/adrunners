-- 0193_whole_messages: short whole texts, no date that may change, and late follow-ups without the agents (platform REQ-150)
-- See docs/changes/0193_whole_messages.md.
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

-- the To do "follow-ups to leads are late" comes from the site's own minute tick too: only the round of the agents counted them, so
-- with the agents' server down nobody heard that leads wait. Nothing changes while that round runs. One To do, never two.
create function app._agent_follow_tick(p_now timestamptz default now()) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if extract(minute from p_now)::int % 10 <> 0 or (select swept_at from app.agent_setting) > p_now - interval '15 minutes' then return false; end if;
  if not pg_try_advisory_xact_lock(hashtext('app.agent_sweep')) then return false; end if;
  perform app._agent_follow_watch(p_now);
  return true;
end $$;
revoke all on function app._agent_follow_tick(timestamptz) from public, anon, authenticated;
select pg_temp.patch_fn('app.reply_watch(timestamptz)'::regprocedure, 'begin perform app._agent_handbacks_tick(p_now);',
  $n$begin perform app._agent_follow_tick(p_now); exception when others then raise warning 'late follow-ups: %', sqlerrm; end;
    begin perform app._agent_handbacks_tick(p_now);$n$);

-- a text nobody typed: at most 300 letters, whole sentences, with its link. Null: nothing that fits, so no text goes (the email still does)
create function app.text_fit(p_text text, p_max integer default 300) returns text
language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare t text := btrim(p_text, E' \t\r\n'); parts text[]; keep boolean[]; l text; n integer := 0; v_lines text[] := '{}'; v text; i integer;
begin
  if t is null or t = '' then return null; end if;
  if length(t) <= p_max then return t; end if;
  foreach l in array string_to_array(t, E'\n') loop
    if l ~ '^\s*([-*•]|\d{1,2}[.)])\s+' then n := n + 1; if n > 1 then continue; end if; end if;
    v_lines := v_lines || l;
  end loop;
  t := regexp_replace(array_to_string(v_lines, E'\n'), '([.!?])(?<!\m(?:St|Mr|Mrs|Ms|Dr|No|Ave|Rd|Blvd|vs|approx)\.)[ \t]+(?=[[:upper:]\d]|https?:)', E'\\1 \x01', 'g');
  select array_agg(x order by o) into parts from unnest(string_to_array(regexp_replace(t, '\n+', E'\n\x01', 'g'), E'\x01')) with ordinality u(x, o) where btrim(x, E' \t\r\n') <> '';
  select array_agg(o = 1 or x ~* 'https?://|\mwww\.' or x ~* '\mreply stop\M' order by o) into keep from unnest(parts) with ordinality u(x, o);
  for i in 1 .. cardinality(parts) loop
    if i > 1 and keep[i] then continue; end if;
    keep[i] := true;
    select btrim(string_agg(x, '' order by o), E' \t\r\n') into v from unnest(parts) with ordinality u(x, o) where keep[o];
    if length(v) > p_max then if i = 1 then return null; end if; keep[i] := false; end if;
  end loop;
  select btrim(string_agg(x, '' order by o), E' \t\r\n') into v from unnest(parts) with ordinality u(x, o) where keep[o];
  return v;
end $$;
revoke all on function app.text_fit(text, integer) from public, anon, authenticated;

select pg_temp.patch_fn('app.notices_sent(jsonb)'::regprocedure, $o$if nullif(r ->> 'text', '') is not null and$o$, $n$if app.text_fit(r ->> 'text') is not null and$n$);
select pg_temp.patch_fn('app.notices_sent(jsonb)'::regprocedure, $o$left(r ->> 'text', 600)$o$, $n$app.text_fit(r ->> 'text')$n$);
select pg_temp.patch_fn('app.lead_text()'::regprocedure, $o$v_phone, left('Hi ' ||$o$, $n$v_phone, app.text_fit('Hi ' ||$n$);
select pg_temp.patch_fn('app.lead_text()'::regprocedure, $o$Reply STOP to opt out.', 600)$o$, $n$Reply STOP to opt out.', 300)$n$);

-- while the advertiser is asked to move to another run, the reminder for the artwork names no run date and no due date: both may change
create function app._run_date_open(p_booking uuid, p_code text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select p_code = 'advertiser_artwork_reminder' and exists (select 1 from app.change_offer where booking_id = p_booking and status = 'waiting') $$;
revoke all on function app._run_date_open(uuid, text) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.notices_due(integer)'::regprocedure, $o$'run_date', r.run_date,$o$, $n$'run_date', case when not app._run_date_open(b.id, n.code) then r.run_date end,$n$);
select pg_temp.patch_fn('app.notices_due(integer)'::regprocedure, $o$'artwork_due', case when r.run_date is not null then$o$, $n$'artwork_due', case when r.run_date is not null and not app._run_date_open(b.id, n.code) then$n$);

update app.schema_marker set version = 193, applied_at = now();
