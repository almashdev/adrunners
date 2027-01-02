-- 0217 What starts and ends today and tomorrow, and who works it (almash REQ-150). See docs/changes/0217_today_schedule.md.
-- Overview of Operations and Admins: the runs and routes that start and end today and tomorrow, and the ones under way, each with its distributor.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql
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


/* One list for each day. A run shows by itself only when it has no route yet: otherwise its routes say who works. */
create function app.day_schedule(p_today date default app.today()) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with item as (
    select r.id, '/staff/routes/' || r.id as url, r.name || ', ' || r.hood as title, a.name || ', ' || r.doors_planned || ' doors' as line, d.name as who, r.status, r.due_from as from_on, r.due_to as to_on
      from app.route r join app.run u on u.id = r.run_id join app.area a on a.id = u.area_id left join app.distributor d on d.id = r.distributor_id
     where r.status <> 'cancelled' and u.status <> 'skipped' and r.due_from <= p_today + 1 and r.due_to >= p_today
    union all
    select u.id, '/staff/runs/' || u.id, a.name || ' run', 'No routes yet', null, u.status, u.run_date, null
      from app.run u join app.area a on a.id = u.area_id
     where u.status not in ('skipped', 'done') and u.run_date between p_today and p_today + 1 and not exists (select 1 from app.route r where r.run_id = u.id and r.status <> 'cancelled')
       and app.run_open_slots(u.id) < u.capacity)
  select jsonb_agg(jsonb_build_object('day', g.day,
      'starts', coalesce((select jsonb_agg(to_jsonb(i) - 'from_on' - 'to_on' order by i.title) from item i where i.from_on = g.day), '[]'),
      'ends', coalesce((select jsonb_agg(to_jsonb(i) - 'from_on' - 'to_on' order by i.title) from item i where i.to_on = g.day), '[]'),
      'going', coalesce((select jsonb_agg(to_jsonb(i) - 'from_on' - 'to_on' order by i.title) from item i where i.from_on < g.day and i.to_on > g.day), '[]')) order by g.day)
    from (values (p_today), (p_today + 1)) g(day) $$;
revoke all on function app.day_schedule(date) from public, anon, authenticated;
select pg_temp.patch_fn('app.staff_desk(uuid,text)'::regprocedure, $o$'next', v_next, 'more',$o$, $n$'days', case when v_ops then app.day_schedule(v_today) end, 'next', v_next, 'more',$n$);

update app.schema_marker set version = 217, applied_at = now();
