-- 0219 The distributor's page: one next step across all routes, and what is coming with what it pays (almash REQ-150). See docs/changes/0219_distributor_forecast.md.
-- The pay is the rate that counts on the last day of the route, so a planned new rate is already right. It is a forecast: the doors really delivered are paid.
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


create function app.distributor_forecast(d app.distributor) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with f as (select r.id, r.name, r.hood, r.due_from, r.due_to, r.status, coalesce(r.doors_done, r.doors_planned) as doors,
      round(coalesce(r.doors_done, r.doors_planned) * app.distributor_rate_on(d, greatest(r.due_to, app.today())) / 1000.0)::bigint as cents
    from app.route r where r.distributor_id = d.id and r.status in ('offered', 'accepted', 'started', 'sent_back'))
  select jsonb_build_object('rows', coalesce((select jsonb_agg(to_jsonb(f) order by f.due_from, f.name) from f), '[]'),
    'yours_cents', coalesce((select sum(cents) from f where status <> 'offered'), 0), 'offered_cents', coalesce((select sum(cents) from f where status = 'offered'), 0)) $$;
/* The first document that needs the distributor: one that came back, or one that ended and has no new one. */
create function app.distributor_doc_open_need(p_id uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select k.name from app.distributor_doc x join app.distributor_doc_kind k on k.id = x.kind_id
   where x.distributor_id = p_id and k.active and (x.status = 'returned' or x.status = 'approved' and x.ends_on < app.today())
     and not exists (select 1 from app.distributor_doc n where n.distributor_id = p_id and n.kind_id = x.kind_id and n.status = 'waiting')
   order by x.status = 'returned' desc, x.created_at desc limit 1 $$;
revoke all on function app.distributor_forecast(app.distributor), app.distributor_doc_open_need(uuid) from public, anon, authenticated;
select pg_temp.patch_fn('app.distributor_routes(text)'::regprocedure, $o$'name', d.name, 'today',$o$, $n$'forecast', app.distributor_forecast(d), 'document_need', app.distributor_doc_open_need(d.id), 'name', d.name, 'today',$n$);

update app.schema_marker set version = 205, applied_at = now();
