-- AdRunners only. Two things.
-- 1. Phone alerts of a distributor last as long as the private link the phone was set up with. A phone now remembers that link
--    (its hash). When Admin emails a new private link, when the distributor is ended, or when a route key runs out, the phones
--    set up with the closed link stop, and what was waiting for them is dropped. Before, they went on for ever.
--    The payout email no longer closes the distributor's link: it carries a key of its own, as route emails do (0086).
-- 2. The staff emails "site check failed", "site is back" and "scheduled job failed" are gone: nothing sent them. Self-healing
--    (0045) raises an alert to every Admin, a top To do and a bug report at that moment.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.push_device add column link_hash text check (link_hash ~ '^[0-9a-f]{64}$');
comment on column app.push_device.link_hash is 'The private link (its SHA-256) a distributor''s phone turned alerts on with; the alerts end with that link.';

-- Phones of one distributor whose link opens nothing any more. A phone that is also an advertiser's keeps that person's alerts.
create function app.distributor_phones_check(p_id uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_dead text[];
begin
  select array_agg(t.token) into v_dead from app.push_device t join app.distributor d on d.id = t.distributor_id
  where t.distributor_id = p_id and not (d.status in ('active', 'paused') and t.link_hash is not null
    and (t.link_hash is not distinct from d.link_hash or exists (select 1 from app.distributor_key k where k.key_hash = t.link_hash and k.distributor_id = d.id and k.expires_at > now())));
  if v_dead is null then return; end if;
  delete from app.push_outbox where token = any (v_dead) and status = 'queued' and payload ->> 'code' like 'distributor\_%';
  delete from app.push_device where token = any (v_dead) and auth_id is null;
  update app.push_device set distributor_id = null, link_hash = null, updated_at = now() where token = any (v_dead);
end $$;
create function app.distributor_link_closed() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.distributor_phones_check(case when tg_table_name = 'distributor' then (to_jsonb(old) ->> 'id')::uuid else (to_jsonb(old) ->> 'distributor_id')::uuid end);
  return null;
end $$;
create trigger distributor_link_closed after update of link_hash, status on app.distributor for each row
  when (old.link_hash is distinct from new.link_hash or old.status is distinct from new.status) execute function app.distributor_link_closed();
create trigger distributor_key_closed after delete on app.distributor_key for each row execute function app.distributor_link_closed();
revoke all on function app.distributor_phones_check(uuid), app.distributor_link_closed() from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.distributor_device_save(text, text, text, text)'::regprocedure, $o$(token, distributor_id, platform, device) values (p_push, d.id, p_platform, left(coalesce(nullif(btrim(p_device), ''), 'Phone'), 80))
  on conflict (token) do update set distributor_id = excluded.distributor_id,$o$, $n$(token, distributor_id, link_hash, platform, device) values (p_push, d.id, encode(sha256(convert_to(p_token, 'UTF8')), 'hex'), p_platform, left(coalesce(nullif(btrim(p_device), ''), 'Phone'), 80))
  on conflict (token) do update set distributor_id = excluded.distributor_id, link_hash = excluded.link_hash,$n$);
-- a route key that ran out but is not deleted yet gets no alert either
select pg_temp.patch_fn('app.route_tell(uuid, uuid, text, text, text)'::regprocedure, $o$  insert into app.push_outbox (token, urgent, payload)$o$, $n$  perform app.distributor_phones_check(d.id);
  insert into app.push_outbox (token, urgent, payload)$n$);
select pg_temp.patch_fn('app.distributor_payout_paid(jsonb, uuid)'::regprocedure, 'then app.distributor_link_new(d.id) end', 'then case when d.link_hash is null then app.distributor_link_new(d.id) else app.distributor_key_new(d.id) end end');

delete from app.admin_email_rule where template = 'staff_site_alert';
delete from app.notify_topic where audience = 'staff' and topic = 'system';
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$      when p_code in ('staff_site_alert', 'staff_site_recovered', 'staff_job_failed') then 'system'
$o$, '');

update app.schema_marker set version = 101, applied_at = now();
