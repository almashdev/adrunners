-- Put at the top of any migration that changes a function in place. Migrations are history (spec section 4): an applied
-- migration is never edited, so a change to a function is a new migration that wraps or patches it. patch_fn stops the
-- migration when the old text is not found, so a change another migration made to the same function is noticed instead
-- of overwritten.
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

-- A new function that must be callable by the same roles as the one it replaces.
create function pg_temp.copy_grants(p_new regprocedure, p_old regprocedure) returns void
language plpgsql as $$
declare g text;
begin
  execute format('revoke all on function %s from public, anon, authenticated', p_new);
  foreach g in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(g, p_old, 'execute') then execute format('grant execute on function %s to %I', p_new, g); end if;
  end loop;
end $$;

-- 0021: what the reference platform's release 44 changed that applies to AdRunners (ported in shape from the reference platform's 2790:
-- Sales reads only their own leads, two restrictive policies; here the door's read models and the hub's list, since staff
-- reach the data only through the door). A Sales person sees the leads they own and the open pool they may take, never a
-- lead someone else owns, and cannot take one from a colleague. Calls go out on the shared line in the hub's browser
-- phone (kit 0.1.4 requestHubCall): call_target reads the number on the server.

create function app.lead_seen(p_owner uuid) returns boolean language sql stable set search_path = app, pg_temp as $$
  select current_setting('app.staff_role', true) is distinct from 'sales' or p_owner is null or p_owner = nullif(current_setting('app.staff_id', true), '')::uuid $$;

select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$from app.lead l left join app.staff s on s.id = l.owner_id order by$o$,
  $n$from app.lead l left join app.staff s on s.id = l.owner_id where app.lead_seen(l.owner_id) order by$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure,
  $o$update app.lead set status = p ->> 'to', owner_id = coalesce(owner_id, p_staff) where id = (p ->> 'id')::uuid;$o$,
  $n$update app.lead set status = p ->> 'to', owner_id = coalesce(owner_id, p_staff) where id = (p ->> 'id')::uuid and app.lead_seen(owner_id);$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure,
  $o$update app.lead set owner_id = p_staff where id = (p ->> 'id')::uuid;$o$,
  $n$update app.lead set owner_id = p_staff where id = (p ->> 'id')::uuid and app.lead_seen(owner_id);
      if not found then raise exception 'That lead is a colleague''s. Ask an Admin to give it to you.' using errcode = '42501'; end if;$n$);
-- the hub reads leads for the person looking: only_owner for a Sales actor (their own and the open pool)
select pg_temp.patch_fn('app.internal_list(text,integer,integer,jsonb)'::regprocedure,
  $o$      where (p ->> 'status' is null or l.status = p ->> 'status') order by l.created_at desc$o$,
  $n$      where (p ->> 'status' is null or l.status = p ->> 'status') and (p ->> 'only_owner' is null or l.assignee_staff_id is null or l.assignee_staff_id = p ->> 'only_owner') order by l.created_at desc$n$);

-- A Call: the number of a lead the person may see (Sales: only one they own) or of a slot booking, read on the server.
create function app.call_target(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  if p ->> 'kind' = 'lead' then
    select jsonb_build_object('phone', l.phone, 'name', coalesce(l.name, l.business_name), 'about', jsonb_build_object('kind', 'lead', 'id', l.id),
             'mine', coalesce(l.owner_id = nullif(current_setting('app.staff_id', true), '')::uuid, false)) into v
      from app.lead l where l.id = (p ->> 'id')::uuid and app.lead_seen(l.owner_id);
    if v is not null and current_setting('app.staff_role', true) = 'sales' and not (v ->> 'mine')::boolean then raise exception 'Take the lead first, then call.' using errcode = 'P0001'; end if;
  elsif p ->> 'kind' = 'booking' then
    select jsonb_build_object('phone', coalesce(ad.phone, l.phone), 'name', coalesce(ad.business_name, l.business_name), 'about', jsonb_build_object('kind', 'booking', 'id', b.id)) into v
      from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id left join app.lead l on l.id = b.lead_id where b.id = (p ->> 'id')::uuid;
  end if;
  if v is null or v ->> 'phone' is null then raise exception 'There is no phone number to call.' using errcode = 'P0001'; end if;
  return v - 'mine';
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_read:leads' then return app.staff_leads();$o$,
  $n$    when 'staff_read:leads' then return app.staff_leads();
    when 'staff_read:call_target' then return app.call_target(p);$n$);

revoke all on function app.lead_seen(uuid), app.call_target(jsonb) from public, anon, authenticated;
update app.schema_marker set version = 21, applied_at = now();
