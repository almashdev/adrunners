-- 0149 Pages people found in search stay in search (almash REQ-112)
-- Pages people found in search stay in search (REQ-112). Copy into the business's next migration after search_console
-- (gsc.sql.tmpl). Replace app.gsc_page_totals with the table the daily Search Console read fills (app.gsc_page_totals).
-- A business keeps weak pages out of search with a gate (seo/quality.ts). A page search already showed people is not kept
-- out by it: a click, or 5 showings at average place 20 or better, puts the page here for good (seo/earned.ts EARNED_RULE).
-- The page and the sitemap ask app.seo_earned_paths() through seo/earned.ts. Not readable by browsers.
create table if not exists app.seo_earned (
  path        text primary key check (path ~ '^/[^ ?#]*$' and length(path) <= 500),
  clicks      integer not null default 0,
  impressions integer not null default 0,
  position    numeric,
  first_at    timestamptz not null default now(),
  last_at     timestamptz not null default now()
);
alter table app.seo_earned enable row level security;
revoke all on app.seo_earned from public, anon, authenticated, service_role; -- the trigger below runs inside app.gsc_sync_finish

-- A trigger, so a business's own daily job needs no change. The best numbers of any window are kept.
create or replace function app._seo_earned_keep() returns trigger
language plpgsql set search_path = public, app, pg_temp as $$
begin
  insert into app.seo_earned as e (path, clicks, impressions, position)
  select t.path, t.clicks, t.impressions, t.position from app.gsc_page_totals t
   where t.path !~ '[?#]' and (t.clicks >= 1 or (t.impressions >= 5 and t.position <= 20))
  on conflict (path) do update set clicks = greatest(e.clicks, excluded.clicks), impressions = greatest(e.impressions, excluded.impressions),
    position = least(e.position, excluded.position), last_at = now();
  return null;
end $$;
-- the pages of the last read count from today
insert into app.seo_earned (path, clicks, impressions, position)
select t.path, t.clicks, t.impressions, t.position from app.gsc_page_totals t
 where t.path !~ '[?#]' and (t.clicks >= 1 or (t.impressions >= 5 and t.position <= 20)) on conflict do nothing;

-- The most found first, at most 5,000: what the site keeps in memory.
create or replace function app.seo_earned_paths() returns text[]
language sql stable security definer set search_path = public, app, pg_temp as $$
  select coalesce(array_agg(x.path), '{}') from (select path from app.seo_earned order by clicks desc, impressions desc, path limit 5000) x;
$$;
revoke all on function app._seo_earned_keep(), app.seo_earned_paths() from public, anon, authenticated;
grant execute on function app.seo_earned_paths() to service_role;

-- Every service page is offered to search (almash REQ-134): in the index and in the sitemap, with a run or without one, whatever figures its
-- place has. The page itself says "no run here yet". The Admin's switch seo_index_ar1 stays; the quality gate setting goes.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.seo_page_area(text, text, text)'::regprocedure, $o$app.setting_bool('seo_index_ar1', true) and (not v_gate or (jsonb_array_length(v_facts) >= v_min and v_has_run))$o$, $n$app.setting_bool('seo_index_ar1', true)$n$);
select pg_temp.patch_fn('app.seo_page_area(text, text, text)'::regprocedure, $o$
  v_gate boolean := app.setting_bool('place_quality_gate', true);$o$, '');
select pg_temp.patch_fn('app.seo_page(text, text, text)'::regprocedure, $o$'indexable', (v ->> 'indexable')::boolean and v_facts,$o$, '');
select pg_temp.patch_fn('app.seo_page(text, text, text)'::regprocedure, $o$'indexable', false, 'served', false$o$, $n$'indexable', app.setting_bool('seo_index_ar1', true), 'served', false$n$);
delete from app.setting where key = 'place_quality_gate';
-- the list is made from the tables, not page by page
drop function app.seo_indexable();
create function app.seo_indexable() returns table (path text, lastmod timestamptz, place text) language sql stable security definer set search_path = app, pg_temp as $$
  select '/distribution/' || t.slug || '/' || a.slug, a.updated_at, a.name
  from app.seo_term t cross join (
      select ar.slug, ar.updated_at, ar.name from app.area ar where ar.active and not exists (select 1 from app.place p where p.slug = ar.slug)
      union all
      select p.slug, greatest(p.updated_at, ar.updated_at), p.name from app.place p left join app.place_area pa on pa.place_slug = p.slug left join app.area ar on ar.id = pa.area_id and ar.active
       where app.place_in_scope(p)) a
  where t.active and app.setting_bool('seo_index_ar1', true) order by a.name, t.sort $$;
revoke all on function app.seo_indexable() from public, anon, authenticated;
create or replace function app.seo_indexable_json() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'lastmod', lastmod, 'place', place)), '[]') from app.seo_indexable() $$;

-- last, because it locks the table until the end of the file
drop trigger if exists seo_earned_keep on app.gsc_page_totals;
create trigger seo_earned_keep after insert or update on app.gsc_page_totals for each statement execute function app._seo_earned_keep();
update app.schema_marker set version = 149, applied_at = now();
