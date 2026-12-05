-- 0047 Unanswered desk (REQ-068 parity): every lead with no contact yet, every text
-- waiting for a reply and every missed call not called back, longest wait first, late ones marked. Read through the door
-- by Admin, Sales and Operations. A lead is late after the setting lead_unassigned_minutes; a text or call after
-- unanswered_late_minutes (default 30).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('unanswered_late_minutes', '30'::jsonb, 'Minutes before a text or missed call counts as late', 'leads', false) on conflict (key) do nothing;

create function app.unanswered_list() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'late_after_minutes', app.setting_int('unanswered_late_minutes', 30),
    'rows', coalesce((select jsonb_agg(r order by r ->> 'waiting_since') from (
      select jsonb_build_object('kind', 'lead', 'id', l.id, 'name', coalesce(nullif(l.business_name, ''), nullif(l.name, ''), 'Visitor'), 'preview', left(l.message, 140),
        'waiting_since', l.created_at, 'minutes', greatest(0, floor(extract(epoch from now() - l.created_at) / 60))::integer,
        'late', l.created_at < now() - make_interval(mins => app.setting_int('lead_unassigned_minutes', 10)), 'url', '/staff/leads') as r
        from app.lead l where l.status = 'new' and l.last_contact_at is null
      union all
      select jsonb_build_object('kind', 'text', 'id', t.id, 'name', t.phone, 'preview', (select left(m.body, 140) from app.phone_message m where m.thread_id = t.id and m.direction = 'in' order by m.at desc limit 1),
        'waiting_since', w.at, 'minutes', greatest(0, floor(extract(epoch from now() - w.at) / 60))::integer,
        'late', w.at < now() - make_interval(mins => app.setting_int('unanswered_late_minutes', 30)), 'url', '/staff/phone')
        from app.phone_thread t cross join lateral (select max(m.at) as at from app.phone_message m where m.thread_id = t.id and m.direction = 'in') w
        where t.unread > 0 and w.at is not null and not exists (select 1 from app.phone_message o where o.thread_id = t.id and o.direction = 'out' and o.at > w.at)
      union all
      select jsonb_build_object('kind', 'missed_call', 'id', c.id, 'name', t.phone, 'preview', null,
        'waiting_since', c.started_at, 'minutes', greatest(0, floor(extract(epoch from now() - c.started_at) / 60))::integer,
        'late', c.started_at < now() - make_interval(mins => app.setting_int('unanswered_late_minutes', 30)), 'url', '/staff/phone')
        from app.phone_call c join app.phone_thread t on t.id = c.thread_id
        where c.direction = 'in' and c.missed and c.started_at > now() - interval '3 days'
          and not exists (select 1 from app.phone_call o where o.thread_id = c.thread_id and o.direction = 'out' and o.started_at > c.started_at)
          and not exists (select 1 from app.phone_message o where o.thread_id = c.thread_id and o.direction = 'out' and o.at > c.started_at)
    ) x limit 300), '[]'::jsonb)) $$;
revoke all on function app.unanswered_list() from public, anon, authenticated;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$when 'staff_read:todos' then return app.staff_todos();$o$,
  $n$when 'staff_read:todos' then return app.staff_todos();
    when 'staff_read:unanswered' then
      if v_role not in ('admin', 'sales', 'ops') and not v_owner then raise exception 'This is for Sales, Operations and administrators.' using errcode = '42501'; end if;
      return app.unanswered_list();$n$);
update app.schema_marker set version = 47, applied_at = now();
