-- 0109 (REQ-1081, REQ-1372, REQ-1312):
--   Opening an alert, or the page it points at, marks it read. Handling a To do reads the alerts of that same
--   event for everyone, never the other alerts of the record; reading a text thread reads its text alerts.
--   The staff list carries every unread alert, so the Unread tab matches the number on the menu.
--   A file sent twice (the first answer was lost on the way) is kept once.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

/* true when the page at p_path is the one the alert points at. A record named in the alert's address (?lead=, ?thread=,
   ?c=) must be open too; a tab of the same page need not be. The Alerts page itself reads nothing. */
create function app.alert_points_at(p_url text, p_path text) returns boolean
language sql immutable set search_path = app, pg_temp as $$
  with v as (select split_part(replace(replace(coalesce(p_path, ''), '%3A', ':'), '%3a', ':'), '#', 1) as path),
  w as (select rtrim(split_part(path, '?', 1), '/') as base, '&' || split_part(path, '?', 2) || '&' as query from v)
  select w.base ~ '^/staff(/|$)' and w.base !~ '^/staff/alerts(/|$)'
     and rtrim(split_part(split_part(p_url, '#', 1), '?', 1), '/') = w.base
     and not exists (select 1 from regexp_split_to_table(split_part(split_part(p_url, '#', 1), '?', 2), '&') kv
           where kv <> '' and split_part(kv, '=', 1) not in ('tab', 'do', 'f') and position('&' || kv || '&' in w.query) = 0)
  from w $$;

/* a staff member's own alerts, read by looking: the ones they opened (ids) or the page they are on (path). Not an audited
   write: it changes only what that person has seen. Returns how many became read. */
create function app.alert_seen(p_staff uuid, p_ids uuid[] default null, p_path text default null) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  if not exists (select 1 from app.staff where id = p_staff and active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  update app.alert set read_at = now()
   where staff_id = p_staff and read_at is null and (id = any(p_ids) or app.alert_points_at(url, p_path));
  get diagnostics n = row_count;
  if n > 0 then perform app.live_bump(array['alerts']); end if;
  return n;
end $$;

/* handled by anyone: the alerts of these codes about that one record are read for every person. A list page is no record. */
create function app.alert_handled(p_url text, p_codes text[]) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p_url is null or p_url !~ '(\?|[0-9a-f]{8}-[0-9a-f]{4}-)' then return; end if;
  update app.alert set read_at = now() where read_at is null and url = p_url and code = any(p_codes);
  if found then perform app.live_bump(array['alerts']); end if;
end $$;

create function app.todo_done_alerts() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  -- the alert that says what this To do is about; every other alert of the record waits for the person it was sent to
  perform app.alert_handled(new.url, case new.kind when 'lead_reply' then array['lead_new', 'game_lead'] when 'game_lead' then array['lead_new', 'game_lead'] when 'slot_request_reply' then array['lead_new']
    when 'call_back' then array['missed_call'] when 'change_ask' then array['change_asked'] when 'dispute' then array['dispute_due'] when 'proof_changes' then array['proof_answered'] when 'referral_payout' then array['referral_fee_due']
    else array[new.kind] end);
  return null;
end $$;
create trigger todo_done_alerts after update of done_at on app.todo for each row
  when (old.done_at is null and new.done_at is not null) execute function app.todo_done_alerts();

create function app.thread_read_alerts() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin perform app.alert_handled('/staff/phone?thread=' || new.id, array['text_in']); return null; end $$;
create trigger thread_read_alerts after update of unread on app.phone_thread for each row
  when (old.unread > 0 and new.unread = 0) execute function app.thread_read_alerts();

revoke all on function app.alert_points_at(text, text), app.alert_seen(uuid, uuid[], text), app.alert_handled(text, text[]), app.todo_done_alerts(), app.thread_read_alerts()
  from public, anon, authenticated, service_role;
grant execute on function app.alert_seen(uuid, uuid[], text) to service_role;

-- "Mark read" may name several alerts at once (one card holds several)
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$(p ->> 'id' is null or id = (p ->> 'id')::uuid);$o$,
  $n$(p ->> 'id' is null or id = (p ->> 'id')::uuid) and (p ->> 'ids' is null or id::text = any(string_to_array(p ->> 'ids', ',')));$n$);

-- the newest 100 as before, and the unread ones however old (to 200)
select pg_temp.patch_fn('app.staff_alerts(uuid)'::regprocedure, $o$from app.alert a where a.staff_id = p_staff order by a.created_at desc limit 100$o$,
  $n$from app.alert a where a.id in (
      (select r.id from app.alert r where r.staff_id = p_staff order by r.created_at desc limit 100)
      union (select r.id from app.alert r where r.staff_id = p_staff and r.read_at is null order by r.created_at desc limit 200))
    order by a.created_at desc$n$);

select pg_temp.patch_fn('app.artwork_add(jsonb,uuid,uuid,text)'::regprocedure, $o$  if (select count(*) from app.artwork_file where booking_id = b.id) >=$o$,
  $n$  select id into v_id from app.artwork_file f where booking_id = b.id and by_staff is not distinct from p_staff and (storage_key = p ->> 'storage_key'
    or (sha256 = p ->> 'sha256' and created_at > now() - interval '10 minutes' and not exists (select 1 from app.artwork_file n where n.booking_id = b.id and n.created_at > f.created_at))) limit 1;
  if v_id is not null then return jsonb_build_object('id', v_id, 'number', b.number, 'again', true); end if;
  if (select count(*) from app.artwork_file where booking_id = b.id) >=$n$);

update app.schema_marker set version = 109, applied_at = now();
