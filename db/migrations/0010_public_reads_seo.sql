-- What the public site reads in one call, and the programmatic search pages with their quality gate.
-- Pattern from CarmaCars 0027 (site facts), 0095 (place_hub), 0533 (one read per page); AdRunners data.
-- Honesty rule: every fact comes from a row. A missing fact is left out, never filled in.

create function app.site_data() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'settings', (select coalesce(jsonb_object_agg(key, value), '{}') from app.setting where is_public),
    'areas', (select coalesce(jsonb_agg(jsonb_build_object(
        'slug', a.slug, 'name', a.name, 'icon', a.icon, 'headline', a.headline, 'intro', a.intro,
        'meta_title', a.meta_title, 'meta_description', a.meta_description, 'dist_mult', a.dist_mult, 'households', a.households,
        'updated_at', a.updated_at,
        'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'run_date', r.run_date, 'capacity', r.capacity,
                   'open_slots', app.run_open_slots(r.id),
                   'taken', (select coalesce(jsonb_agg(distinct b.industry_id), '[]') from app.slot_booking b
                             where b.run_id = r.id and b.industry_id is not null and b.industry_id <> 'other' and b.status in ('booked', 'artwork_ok', 'printed', 'delivered')))
                   order by r.run_date), '[]')
                 from app.run r where r.area_id = a.id and r.status = 'planned' and r.run_date > (now() at time zone 'America/Toronto')::date)
      ) order by a.sort, a.name), '[]') from app.area a where a.active),
    'slot_types', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by sort), '[]') from app.slot_type where active),
    'industries', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by (id = 'other'), name), '[]') from app.industry where active),
    'rates', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'key', key, 'value', value) order by kind, sort), '[]') from app.rate)
  ) $$;

-- The request page an advertiser opens from the confirmation email: by its token only.
create function app.my_request(p_token text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('number', b.number, 'status', b.status, 'created_at', b.created_at, 'area', a.name, 'run_date', r.run_date,
    'slot_type', st.name, 'quantity', b.quantity, 'estimate_cents', b.estimate_cents, 'artwork_status', b.artwork_status, 'service', b.service)
  from app.slot_booking b left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id join app.slot_type st on st.id = b.slot_type_id
  where b.public_token = p_token and length(p_token) = 64 $$;

-- Search terms (service groups). A term that is off answers 404. Synonyms redirect to their term.
create table app.seo_term (
  slug         text primary key check (slug ~ '^[a-z][a-z0-9-]{1,59}$'),
  family       text not null default 'AR1' check (family in ('AR1')),
  name         text not null,
  noun         text not null,
  slot_type_id text references app.slot_type (id),
  synonyms     text[] not null default '{}',
  active       boolean not null default false,
  sort         integer not null default 100
);
create index seo_term_slot_type on app.seo_term (slot_type_id);
-- The three services the site sells today are on. The rest of the planned list waits for the owner to confirm it.
insert into app.seo_term (slug, name, noun, slot_type_id, synonyms, active, sort) values
  ('door-hangers',         'Door hanger distribution', 'door hangers', 'door_hanger', array['door-hanger-distribution', 'door-hanger-delivery', 'door-hanger-marketing'], true, 10),
  ('flyer-distribution',   'Flyer distribution',       'flyers',       'flyer',       array['flyer-delivery', 'leaflet-drop', 'letterbox-drop', 'flyer-drop'], true, 20),
  ('print-and-deliver',    'Print and deliver',        'printed pieces', 'door_hanger', array['print-and-distribute', 'printing-and-distribution'], true, 30),
  ('postcard-drops',       'Postcard drops',           'postcards',    'flyer', '{}', false, 40),
  ('menu-drops',           'Menu drops',               'menus',        'flyer', '{}', false, 50),
  ('just-listed-cards',    'Just listed cards',        'cards',        'flyer', '{}', false, 60),
  ('campaign-literature',  'Campaign literature',      'campaign pieces', 'flyer', '{}', false, 70),
  ('product-sampling',     'Product sampling',         'samples',      null, '{}', false, 80),
  ('shared-coupon-pack',   'Shared coupon pack',       'coupon packs', null, '{}', false, 90),
  ('bag-drops',            'Bag drops',                'bags',         null, '{}', false, 100),
  ('gps-verified-drops',   'GPS verified drops',       'pieces',       null, '{}', false, 110);

-- One row of JSON for one programmatic page. Null when the term or the area is unknown or off (the page is 404).
-- 'redirect' is set when the term is a synonym. 'indexable' is the quality gate: enough page-specific facts
-- and a real run with free slots; below it the page is served noindex and stays out of the sitemap.
create function app.seo_page(p_family text, p_term text, p_place text) returns jsonb
language plpgsql stable security definer set search_path = app as $$
declare
  t app.seo_term; a app.area; r record;
  v_facts jsonb := '[]'::jsonb;
  v_dist_per_1000 integer; v_open integer; v_campaigns integer; v_fsas text; v_taken integer;
  v_min integer := app.setting_int('seo_min_facts', 8);
  v_gate boolean := app.setting_bool('place_quality_gate', true);
  v_has_run boolean := false;
begin
  if p_family <> 'AR1' then return null; end if;
  select * into t from app.seo_term where slug = p_term and family = p_family;
  if t.slug is null then
    select * into t from app.seo_term where p_term = any (synonyms) and family = p_family and active;
    if t.slug is null then return null; end if;
    if not exists (select 1 from app.area where slug = p_place and active) then return null; end if;
    return jsonb_build_object('redirect', '/distribution/' || t.slug || '/' || p_place);
  end if;
  if not t.active then return null; end if;
  select * into a from app.area where slug = p_place and active;
  if a.id is null then return null; end if;

  select run.id, run.run_date, run.capacity into r from app.run where run.area_id = a.id and run.status = 'planned'
    and run.run_date > (now() at time zone 'America/Toronto')::date and run.run_date <= (now() at time zone 'America/Toronto')::date + 60
    and app.run_open_slots(run.id) >= app.setting_int('seo_min_open_slots', 1) order by run.run_date limit 1;
  if r.id is not null then
    v_has_run := true;
    v_open := app.run_open_slots(r.id);
    select count(distinct b.industry_id)::integer into v_taken from app.slot_booking b where b.run_id = r.id and b.industry_id is not null and b.industry_id <> 'other'
      and b.status in ('booked', 'artwork_ok', 'printed', 'delivered');
    v_facts := v_facts || jsonb_build_object('key', 'next_run', 'label', 'Next run', 'value', to_char(r.run_date, 'FMMonth FMDD, YYYY'))
                       || jsonb_build_object('key', 'open_slots', 'label', 'Advertiser slots left on that run', 'value', v_open::text || ' of ' || r.capacity::text);
    if v_taken > 0 then v_facts := v_facts || jsonb_build_object('key', 'industries_taken', 'label', 'Industries already taken on that run', 'value', v_taken::text); end if;
  end if;
  v_dist_per_1000 := round(1000 * app.setting_int('dist_base_cents_per_door', 8) * a.dist_mult)::integer;
  v_facts := v_facts || jsonb_build_object('key', 'price_per_1000', 'label', 'Delivery price per 1,000 doors', 'value', '$' || to_char(v_dist_per_1000 / 100.0, 'FM999,990.00'));
  if a.households is not null then v_facts := v_facts || jsonb_build_object('key', 'households', 'label', 'Households', 'value', to_char(a.households, 'FM999,999,999')); end if;
  if a.dwellings_houses is not null then v_facts := v_facts || jsonb_build_object('key', 'houses', 'label', 'Houses (apartments left out)', 'value', to_char(a.dwellings_houses, 'FM999,999,999')); end if;
  select string_agg(fsa, ', ' order by fsa) into v_fsas from app.area_fsa where area_id = a.id;
  if v_fsas is not null then v_facts := v_facts || jsonb_build_object('key', 'fsas', 'label', 'Postal areas covered', 'value', v_fsas); end if;
  select count(*)::integer into v_campaigns from app.slot_booking b where b.area_id = a.id and b.status = 'delivered' and b.updated_at > now() - interval '12 months';
  if v_campaigns >= app.setting_int('seo_campaign_min', 3) then v_facts := v_facts || jsonb_build_object('key', 'campaigns', 'label', 'Campaigns delivered here in 12 months', 'value', v_campaigns::text); end if;

  return jsonb_build_object(
    'term', jsonb_build_object('slug', t.slug, 'name', t.name, 'noun', t.noun, 'slot_type', t.slot_type_id, 'synonyms', to_jsonb(t.synonyms)),
    'area', jsonb_build_object('slug', a.slug, 'name', a.name, 'intro', a.intro, 'updated_at', a.updated_at),
    'facts', v_facts,
    'run', case when r.id is not null then jsonb_build_object('id', r.id, 'run_date', r.run_date, 'open_slots', v_open, 'capacity', r.capacity) end,
    'price_per_1000_cents', v_dist_per_1000,
    'data_source', a.data_source,
    'score', jsonb_build_object('facts', jsonb_array_length(v_facts), 'needed', v_min, 'has_run', v_has_run),
    'indexable', app.setting_bool('seo_index_ar1', true) and (not v_gate or (jsonb_array_length(v_facts) >= v_min and v_has_run)),
    'siblings', (select coalesce(jsonb_agg(jsonb_build_object('slug', s.slug, 'name', s.name) order by s.sort), '[]') from app.seo_term s where s.active and s.slug <> t.slug),
    'nearby', (select coalesce(jsonb_agg(jsonb_build_object('slug', o.slug, 'name', o.name) order by o.sort), '[]') from app.area o where o.active and o.id <> a.id)
  );
end $$;

-- The gated pages only: what the sitemap and IndexNow may list.
create function app.seo_indexable() returns table (path text, lastmod timestamptz) language sql stable security definer set search_path = app as $$
  select '/distribution/' || t.slug || '/' || a.slug, a.updated_at
  from app.seo_term t cross join app.area a
  where t.active and a.active and coalesce((app.seo_page('AR1', t.slug, a.slug) ->> 'indexable')::boolean, false) $$;

create function app.seo_indexable_json() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'lastmod', lastmod)), '[]') from app.seo_indexable() $$;
create function app.seo_terms_json() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name, 'noun', noun) order by sort), '[]') from app.seo_term where active $$;

-- Visitor beacon: one row per signal, the visitor key is a salted daily hash made by the server.
create function app.track(p_visitor text, p_kind text, p_path text, p_referrer text, p_utm jsonb, p_detail jsonb) returns void
language sql security definer set search_path = app as $$
  insert into app.visitor_signal (visitor, kind, path, referrer, utm, detail, brand_id)
  select left(p_visitor, 80), left(p_kind, 40), left(p_path, 500), left(p_referrer, 300), coalesce(p_utm, '{}'), coalesce(p_detail, '{}'), 'adrunners'
  where p_path ~ '^/[^ ]*$' $$;
create function app.job_visitor_purge() returns integer language sql security definer set search_path = app as $$
  with d as (delete from app.visitor_signal where at < now() - interval '90 days' returning 1) select count(*)::integer from d $$;

alter table app.seo_term enable row level security;
revoke all on app.seo_term from public, anon, authenticated;
revoke all on function app.site_data(), app.my_request(text), app.seo_page(text, text, text), app.seo_indexable(), app.seo_indexable_json(), app.seo_terms_json(),
  app.track(text, text, text, text, jsonb, jsonb), app.job_visitor_purge() from public, anon, authenticated;

update app.schema_marker set version = 10, applied_at = now();
