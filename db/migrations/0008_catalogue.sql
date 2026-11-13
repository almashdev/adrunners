-- Areas, slot types, industries, the rate card and runs. The values are the ones the existing site used
-- (docs/handoff/EXISTING.md): they move from TypeScript into rows so staff can change them without a deploy.

create table app.area (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z][a-z0-9-]{1,59}$'),
  name             text not null,
  icon             text,
  headline         text not null,
  intro            text not null,
  meta_title       text not null,
  meta_description text not null,
  dist_mult        numeric(6,3) not null default 1 check (dist_mult > 0),
  households       integer check (households > 0),
  dwellings_houses integer check (dwellings_houses >= 0),
  data_source      text,
  active           boolean not null default true,
  sort             integer not null default 100,
  updated_at       timestamptz not null default now(),
  created_at       timestamptz not null default now()
);
-- Forward sortation areas (first three postal characters) in each area. Loaded by staff; empty at first.
create table app.area_fsa (
  area_id uuid not null references app.area (id) on delete cascade,
  fsa     text not null check (fsa ~ '^[A-Z][0-9][A-Z]$'),
  primary key (area_id, fsa)
);

insert into app.area (slug, name, icon, headline, intro, meta_title, meta_description, dist_mult, sort) values
  ('mississauga', 'Mississauga', '🏙️', 'Door Hanger Campaigns in Mississauga',
   'Reach households across Mississauga with targeted door hanger campaigns. From Port Credit to Meadowvale, we cover the neighbourhoods where your customers live.',
   'Door Hanger Marketing in Mississauga | AdRunners',
   'Targeted door hanger printing and distribution in Mississauga. Reach local households with a done-for-you campaign from AdRunners.', 1.00, 10),
  ('oakville', 'Oakville', '🏡', 'Door Hanger Campaigns in Oakville',
   'Connect with Oakville homeowners through premium door hanger distribution. We target the affluent neighbourhoods that matter most to your business.',
   'Door Hanger Marketing in Oakville | AdRunners',
   'Targeted door hanger printing and distribution in Oakville. Reach local households with a done-for-you campaign from AdRunners.', 1.05, 20),
  ('etobicoke', 'Etobicoke', '🌆', 'Door Hanger Campaigns in Etobicoke',
   'Expand your reach across Etobicoke with strategic door hanger distribution. From the Kingsway to Long Branch, we hit the streets that drive results.',
   'Door Hanger Marketing in Etobicoke | AdRunners',
   'Targeted door hanger printing and distribution in Etobicoke. Reach local households with a done-for-you campaign from AdRunners.', 1.00, 30),
  ('brampton', 'Brampton', '🏘️', 'Door Hanger Campaigns in Brampton',
   'Tap into Brampton''s growing communities with targeted door hanger campaigns. We reach the families and homeowners that keep your business thriving.',
   'Door Hanger Marketing in Brampton | AdRunners',
   'Targeted door hanger printing and distribution in Brampton. Reach local households with a done-for-you campaign from AdRunners.', 0.97, 40),
  ('burlington', 'Burlington', '🏞️', 'Door Hanger Campaigns in Burlington',
   'Reach Burlington residents with high-quality door hanger distribution. From downtown to Aldershot, we put your message directly in hand.',
   'Door Hanger Marketing in Burlington | AdRunners',
   'Targeted door hanger printing and distribution in Burlington. Reach local households with a done-for-you campaign from AdRunners.', 1.08, 50);

create table app.slot_type (
  id     text primary key check (id ~ '^[a-z][a-z_]{1,29}$'),
  name   text not null,
  active boolean not null default true,
  sort   integer not null default 100
);
insert into app.slot_type (id, name, sort) values ('door_hanger', 'Door hanger', 10), ('flyer', 'Flyer', 20);

-- One advertiser per industry per run in an area: the list an advertiser picks from.
create table app.industry (
  id     text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  name   text not null,
  active boolean not null default true
);
insert into app.industry (id, name) values
  ('restaurant', 'Restaurant or takeout'), ('real-estate', 'Real estate'), ('dental', 'Dental'), ('landscaping', 'Landscaping and lawn care'),
  ('roofing', 'Roofing'), ('hvac', 'Heating and cooling'), ('plumbing', 'Plumbing'), ('cleaning', 'Cleaning'), ('fitness', 'Gym or fitness'),
  ('tutoring', 'Tutoring'), ('daycare', 'Daycare'), ('auto', 'Auto service'), ('renovation', 'Renovation and contracting'),
  ('pest-control', 'Pest control'), ('health', 'Health and wellness'), ('retail', 'Retail store'), ('other', 'Other');

-- The rate card. kind + key name one row; value is dollars per piece, a multiplier, or dollars added per piece.
create table app.rate (
  kind  text not null check (kind in ('print_base', 'color_mult', 'sides_mult', 'paper_add', 'qty_break', 'freq_mult')),
  key   text not null,
  value numeric(10,4) not null check (value >= 0),
  sort  integer not null default 100,
  primary key (kind, key)
);
insert into app.rate (kind, key, value, sort) values
  ('print_base', '4x7', 0.06, 10), ('print_base', '4x9', 0.075, 20), ('print_base', '4x11', 0.09, 30), ('print_base', '5.5x8.5', 0.11, 40),
  ('color_mult', 'Full Colour', 1, 10), ('color_mult', 'One Side Colour', 0.82, 20), ('color_mult', 'Black & White', 0.6, 30),
  ('sides_mult', 'Single Sided', 1, 10), ('sides_mult', 'Double Sided', 1.55, 20),
  ('paper_add', 'Standard', 0, 10), ('paper_add', 'Heavy Stock (16pt)', 0.008, 20), ('paper_add', 'Premium (18pt)', 0.014, 30),
  ('qty_break', '500', 1, 10), ('qty_break', '1000', 0.88, 20), ('qty_break', '2500', 0.8, 30), ('qty_break', '5000', 0.74, 40),
  ('qty_break', '10000', 0.68, 50), ('qty_break', '25000', 0.62, 60),
  ('freq_mult', 'One-Time', 1, 10), ('freq_mult', 'Monthly (4 drops)', 3.6, 20), ('freq_mult', 'Bi-Weekly (8 drops)', 6.8, 30);

-- A run: one shared drop in one area on one date.
create table app.run (
  id         uuid primary key default gen_random_uuid(),
  area_id    uuid not null references app.area (id),
  run_date   date not null,
  status     text not null default 'planned' check (status in ('planned', 'printing', 'out', 'done')),
  capacity   integer not null check (capacity between 1 and 500),
  notes      text,
  created_at timestamptz not null default now(),
  unique (area_id, run_date)
);
create index run_date on app.run (run_date);
create trigger run_flow before update of status on app.run for each row execute function app.flow_guard('run');

-- Plans the coming runs: one per active area per month, on the set day, the set number of months ahead. Safe to repeat.
create function app.job_runs_plan(p_today date default (now() at time zone 'America/Toronto')::date) returns integer
language plpgsql security definer set search_path = app as $$
declare
  v_day integer := least(28, greatest(1, app.setting_int('run_day_of_month', 15)));
  v_ahead integer := least(12, greatest(1, app.setting_int('runs_ahead_months', 3)));
  v_cap integer := app.setting_int('run_capacity', 8);
  n integer;
begin
  insert into app.run (area_id, run_date, capacity)
  select a.id, d.run_date, v_cap
  from app.area a
  cross join lateral (select (date_trunc('month', p_today) + make_interval(months => m) + make_interval(days => v_day - 1))::date as run_date
                      from generate_series(0, v_ahead) m) d
  where a.active and d.run_date > p_today + 3
  on conflict (area_id, run_date) do nothing;
  get diagnostics n = row_count;
  if n > 0 then perform app.live_bump(array['runs']); end if;
  return n;
end $$;

do $$
declare t text;
begin
  foreach t in array array['area', 'area_fsa', 'slot_type', 'industry', 'rate', 'run'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on function app.job_runs_plan(date) from public, anon, authenticated;

update app.schema_marker set version = 8, applied_at = now();
