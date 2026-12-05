-- from CarmaCars 0196 and 0238 (the payouts desk).
-- 0056 Distributor payouts (REQ-068 parity). From the source's payouts desk (/admin/payouts, emails
-- owner_payout_sent and staff_payouts_due) and its owner statements: here a distributor is a contractor paid per door
-- delivered (OPEN_QUESTIONS 5). Operations records each drop (the distributor, the run, the doors delivered and where
-- the proof is). Another person in Operations or an Admin confirms it against the proof; a confirmed drop is owed to
-- the distributor and posts to the books (5110 against 2000, by party). Finance or an Admin prepares a payout of every
-- confirmed drop, which opens an Admin To-do; the Admin sends the money by hand and records it (2000 against the bank).
-- The platform never sends money. A statement equals the confirmed drops times their rate to the cent, as each drop
-- keeps its rate and its amount is computed by the database. Each distributor gets a private statement link by email.
-- Also here: the ledger hooks for this migration and 0055 (referral fees post to 5120 against the bank when paid) and
-- the Payouts owed view names distributors and partners.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('distributor_rate_per_1000_cents', '7000', 'Distributor pay per 1,000 doors delivered, in cents (new distributors start with it)', 'runs', false)
on conflict (key) do nothing;

insert into app.ledger_account (code, name, type, cra_line, note) values
  ('5120', 'Referral fees', 'expense', null, 'Fees paid to referral partners, posted when a payout is recorded')
on conflict (code) do nothing;
update app.ledger_account set note = 'Distributor pay owed for confirmed drops, by distributor' where code = '2000';
update app.ledger_account set note = 'Posted from each confirmed distributor drop' where code = '5110';

-- ------------------------------------------------------------------ tables
create table app.distributor (
  id                  uuid primary key default gen_random_uuid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  name                text not null check (length(btrim(name)) between 2 and 120),
  email               text check (email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone               text check (phone is null or length(phone) <= 40),
  status              text not null default 'active' check (status in ('active', 'paused', 'ended')),
  rate_per_1000_cents integer not null check (rate_per_1000_cents between 0 and 100000),
  payout_method       text not null default 'etransfer' check (payout_method in ('etransfer', 'cheque', 'bank', 'other')),
  payout_email        text check (payout_email is null or payout_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  note                text check (note is null or length(note) <= 2000),
  link_hash           text unique,
  created_by          uuid references app.staff (id) on delete set null
);
create index distributor_created_by on app.distributor (created_by);
comment on table app.distributor is 'A contractor paid per door delivered (0056). Only the hash of the private statement link is kept';

create table app.distributor_payout (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  distributor_id uuid not null references app.distributor (id),
  status         text not null default 'prepared' check (status in ('prepared', 'paid', 'cancelled')),
  amount_cents   bigint not null check (amount_cents > 0),
  first_drop_on  date not null,
  last_drop_on   date not null,
  method         text check (method is null or method in ('etransfer', 'cheque', 'bank', 'other')),
  reference      text check (reference is null or length(reference) <= 120),
  paid_on        date,
  note           text check (note is null or length(note) <= 1000),
  prepared_by    uuid references app.staff (id) on delete set null,
  paid_by        uuid references app.staff (id) on delete set null,
  paid_at        timestamptz,
  cancelled_at   timestamptz,
  check ((status = 'paid') = (paid_on is not null and method is not null))
);
create index distributor_payout_distributor on app.distributor_payout (distributor_id, created_at desc);
create unique index distributor_payout_one_open on app.distributor_payout (distributor_id) where status = 'prepared';
create index distributor_payout_prepared_by on app.distributor_payout (prepared_by);
create index distributor_payout_paid_by on app.distributor_payout (paid_by);
comment on table app.distributor_payout is 'A payment of confirmed drops (0056): prepared as an Admin To-do, sent by hand by an Admin and recorded here. Never sent by the platform';

create table app.distributor_drop (
  id                  uuid primary key default gen_random_uuid(),
  created_at          timestamptz not null default now(),
  distributor_id      uuid not null references app.distributor (id),
  run_id              uuid references app.run (id) on delete set null,
  drop_on             date not null,
  doors               integer not null check (doors between 1 and 100000),
  rate_per_1000_cents integer not null check (rate_per_1000_cents between 0 and 100000),
  amount_cents        bigint generated always as (round(doors::numeric * rate_per_1000_cents / 1000)::bigint) stored,
  proof               text not null check (length(btrim(proof)) between 3 and 1000),
  status              text not null default 'recorded' check (status in ('recorded', 'confirmed', 'paid', 'void')),
  recorded_by         uuid references app.staff (id) on delete set null,
  confirmed_by        uuid references app.staff (id) on delete set null,
  confirmed_at        timestamptz,
  payout_id           uuid references app.distributor_payout (id),
  void_reason         text check (void_reason is null or length(void_reason) <= 500),
  voided_at           timestamptz,
  check (status <> 'paid' or payout_id is not null),
  check (status in ('confirmed', 'paid') or payout_id is null)
);
create index distributor_drop_distributor on app.distributor_drop (distributor_id, drop_on desc);
create index distributor_drop_run on app.distributor_drop (run_id);
create index distributor_drop_payout on app.distributor_drop (payout_id);
create index distributor_drop_recorded_by on app.distributor_drop (recorded_by);
create index distributor_drop_confirmed_by on app.distributor_drop (confirmed_by);
comment on table app.distributor_drop is 'Doors a distributor delivered on a day (0056): recorded by Operations with where the proof is, confirmed by another person, then owed and paid. The amount is the doors times the rate kept on the drop, computed by the database';

do $$
declare t text;
begin
  foreach t in array array['distributor', 'distributor_payout', 'distributor_drop'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- A drop is never changed after it is confirmed, except to be paid or (before any payout) voided.
create function app.distributor_drop_guard() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if old.status in ('confirmed', 'paid', 'void') and (new.doors, new.rate_per_1000_cents, new.distributor_id, new.drop_on) is distinct from (old.doors, old.rate_per_1000_cents, old.distributor_id, old.drop_on) then
    raise exception 'A confirmed drop cannot be changed. Void it and record it again.' using errcode = 'P0001';
  end if;
  if old.status = 'paid' and new.status <> 'paid' then raise exception 'A paid drop cannot change.' using errcode = 'P0001'; end if;
  if old.status = 'void' and new.status <> 'void' then raise exception 'A void drop cannot change.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger distributor_drop_guard before update on app.distributor_drop for each row execute function app.distributor_drop_guard();

-- ------------------------------------------------------------------ reads
create function app.distributor_link_new(p_id uuid) returns text
language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update app.distributor set link_hash = encode(sha256(convert_to(v, 'UTF8')), 'hex'), updated_at = now() where id = p_id;
  return v;
end $$;

create function app.distributor_drops_json(p_where_distributor uuid, p_payout uuid default null) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'drop_on', d.drop_on, 'doors', d.doors, 'rate_per_1000_cents', d.rate_per_1000_cents, 'amount_cents', d.amount_cents,
      'proof', d.proof, 'status', d.status, 'payout_id', d.payout_id, 'void_reason', d.void_reason, 'run_date', r.run_date, 'area', a.name,
      'recorded_by', d.recorded_by, 'recorded_by_name', (select name from app.staff where id = d.recorded_by), 'confirmed_by_name', (select name from app.staff where id = d.confirmed_by))
    order by d.drop_on desc, d.created_at desc), '[]'::jsonb)
  from app.distributor_drop d left join app.run r on r.id = d.run_id left join app.area a on a.id = r.area_id
  where d.distributor_id = p_where_distributor and (p_payout is null or d.payout_id = p_payout) $$;

create function app.distributors_list() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'to_confirm', (select count(*) from app.distributor_drop where status = 'recorded'),
    'owed_cents', (select coalesce(sum(amount_cents), 0) from app.distributor_drop where status = 'confirmed'),
    'prepared_cents', (select coalesce(sum(amount_cents), 0) from app.distributor_payout where status = 'prepared'),
    'default_rate', app.setting_int('distributor_rate_per_1000_cents', 7000),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'run_date', r.run_date, 'area', a.name) order by r.run_date desc)
      from app.run r join app.area a on a.id = r.area_id where r.run_date between current_date - 60 and current_date + 7), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(x order by x ->> 'name') from (
      select jsonb_build_object('id', d.id, 'name', d.name, 'status', d.status, 'rate_per_1000_cents', d.rate_per_1000_cents, 'payout_method', d.payout_method,
        'to_confirm', (select count(*) from app.distributor_drop x where x.distributor_id = d.id and x.status = 'recorded'),
        'owed_cents', (select coalesce(sum(amount_cents), 0) from app.distributor_drop x where x.distributor_id = d.id and x.status = 'confirmed'),
        'prepared', (select jsonb_build_object('id', o.id, 'amount_cents', o.amount_cents) from app.distributor_payout o where o.distributor_id = d.id and o.status = 'prepared'),
        'paid_cents', (select coalesce(sum(amount_cents), 0) from app.distributor_payout o where o.distributor_id = d.id and o.status = 'paid')) x
      from app.distributor d) q), '[]'::jsonb)) $$;

create function app.distributor_view(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.distributor;
begin
  select * into d from app.distributor where id = (p ->> 'id')::uuid;
  if d.id is null then raise exception 'That distributor was not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object('distributor', to_jsonb(d) - 'link_hash' || jsonb_build_object('has_link', d.link_hash is not null),
    'drops', app.distributor_drops_json(d.id),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'status', o.status, 'amount_cents', o.amount_cents, 'first_drop_on', o.first_drop_on, 'last_drop_on', o.last_drop_on,
        'method', o.method, 'reference', o.reference, 'paid_on', o.paid_on, 'note', o.note, 'created_at', o.created_at,
        'drops', (select count(*) from app.distributor_drop x where x.payout_id = o.id), 'doors', (select coalesce(sum(doors), 0) from app.distributor_drop x where x.payout_id = o.id)) order by o.created_at desc)
      from app.distributor_payout o where o.distributor_id = d.id), '[]'::jsonb),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'run_date', r.run_date, 'area', a.name) order by r.run_date desc)
      from app.run r join app.area a on a.id = r.area_id where r.run_date between current_date - 60 and current_date + 7), '[]'::jsonb));
end $$;

-- The distributor's statement (by the token in their link): every drop, its rate and amount, and what was paid.
create function app.distributor_portal(p_token text) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.distributor;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into d from app.distributor where link_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and status in ('active', 'paused');
  if d.id is null then return null; end if;
  return jsonb_build_object('name', d.name, 'rate_per_1000_cents', d.rate_per_1000_cents,
    'waiting_cents', (select coalesce(sum(amount_cents), 0) from app.distributor_drop where distributor_id = d.id and status = 'recorded'),
    'owed_cents', (select coalesce(sum(amount_cents), 0) from app.distributor_drop where distributor_id = d.id and status = 'confirmed'),
    'paid_cents', (select coalesce(sum(amount_cents), 0) from app.distributor_payout where distributor_id = d.id and status = 'paid'),
    'drops', (select coalesce(jsonb_agg(x - 'proof' - 'recorded_by' - 'recorded_by_name' - 'confirmed_by_name' - 'payout_id') filter (where x ->> 'status' <> 'void'), '[]'::jsonb)
              from jsonb_array_elements(app.distributor_drops_json(d.id)) x),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('paid_on', o.paid_on, 'amount_cents', o.amount_cents, 'method', o.method, 'first_drop_on', o.first_drop_on, 'last_drop_on', o.last_drop_on) order by o.paid_on desc)
      from app.distributor_payout o where o.distributor_id = d.id and o.status = 'paid'), '[]'::jsonb));
end $$;

-- ------------------------------------------------------------------ writes
create function app.distributor_mail(d app.distributor, p_code text, p_vars jsonb, p_dedupe text) returns jsonb
language sql stable set search_path = app, pg_temp as $$
  select case when coalesce(d.payout_email, d.email) is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('code', p_code, 'to', coalesce(d.email, d.payout_email), 'dedupe', p_dedupe,
    'vars', jsonb_build_object('name', d.name) || coalesce(p_vars, '{}'::jsonb))) end $$;

create function app.distributor_save(p jsonb, p_staff uuid, p_admin boolean) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v app.distributor; v_rate integer;
begin
  if p ? 'rate' and nullif(p ->> 'rate', '') is not null then
    if not p_admin then raise exception 'Only an administrator sets a distributor''s rate.' using errcode = '42501'; end if;
    if (p ->> 'rate') !~ '^[0-9]{1,4}(\.[0-9]{1,2})?$' then raise exception 'Write the rate per 1,000 doors in dollars, for example 70 or 72.50.' using errcode = 'P0001'; end if;
    v_rate := round((p ->> 'rate')::numeric * 100);
  end if;
  if nullif(p ->> 'id', '') is null then
    if coalesce(length(btrim(p ->> 'name')), 0) < 2 then raise exception 'Add the distributor''s name.' using errcode = 'P0001'; end if;
    insert into app.distributor (name, email, phone, rate_per_1000_cents, payout_method, payout_email, note, created_by)
    values (left(btrim(p ->> 'name'), 120), lower(nullif(btrim(p ->> 'email'), '')), nullif(left(btrim(p ->> 'phone'), 40), ''), coalesce(v_rate, app.setting_int('distributor_rate_per_1000_cents', 7000)),
      coalesce(nullif(p ->> 'payout_method', ''), 'etransfer'), lower(coalesce(nullif(btrim(p ->> 'payout_email'), ''), nullif(btrim(p ->> 'email'), ''))), nullif(left(btrim(p ->> 'note'), 2000), ''), p_staff)
    returning * into v;
    perform app.live_bump(array['runs']);
    return jsonb_build_object('ok', true, 'id', v.id);
  end if;
  -- where the money goes changes only by an Admin
  if not p_admin and exists (select 1 from app.distributor x where x.id = (p ->> 'id')::uuid
      and ((nullif(p ->> 'payout_method', '') is not null and p ->> 'payout_method' <> x.payout_method)
        or (p ? 'payout_email' and lower(nullif(btrim(p ->> 'payout_email'), '')) is distinct from x.payout_email))) then
    raise exception 'Only an administrator changes where a distributor is paid.' using errcode = '42501';
  end if;
  update app.distributor set name = coalesce(nullif(left(btrim(p ->> 'name'), 120), ''), name),
    email = case when p ? 'email' then lower(nullif(btrim(p ->> 'email'), '')) else email end,
    phone = case when p ? 'phone' then nullif(left(btrim(p ->> 'phone'), 40), '') else phone end,
    status = coalesce(nullif(p ->> 'status', ''), status), rate_per_1000_cents = coalesce(v_rate, rate_per_1000_cents),
    payout_method = coalesce(nullif(p ->> 'payout_method', ''), payout_method),
    payout_email = case when p ? 'payout_email' then lower(nullif(btrim(p ->> 'payout_email'), '')) else payout_email end,
    note = case when p ? 'note' then nullif(left(btrim(p ->> 'note'), 2000), '') else note end, updated_at = now()
  where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That distributor was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'id', p ->> 'id');
end $$;

create function app.distributor_link(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor;
begin
  select * into d from app.distributor where id = (p ->> 'id')::uuid and status in ('active', 'paused');
  if d.id is null then raise exception 'Only an active or paused distributor has a statement page.' using errcode = 'P0001'; end if;
  if coalesce(d.email, d.payout_email) is null then raise exception 'Add the distributor''s email first.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'mail', app.distributor_mail(d, 'distributor_statement_link', jsonb_build_object('token', app.distributor_link_new(d.id)), 'dlink:' || d.id || ':' || extract(epoch from now())::bigint));
end $$;

create function app.distributor_drop_add(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor; v_on date; v_run uuid; v uuid;
begin
  select * into d from app.distributor where id = (p ->> 'distributor_id')::uuid;
  if d.id is null then raise exception 'Pick the distributor.' using errcode = 'P0001'; end if;
  if d.status = 'ended' then raise exception 'This distributor has ended. Resume them first.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'doors', '') !~ '^[0-9]{1,6}$' or (p ->> 'doors')::integer < 1 then raise exception 'Write how many doors were delivered.' using errcode = 'P0001'; end if;
  if coalesce(length(btrim(p ->> 'proof')), 0) < 3 then raise exception 'Say where the proof is (the photos, the map or the tracker).' using errcode = 'P0001'; end if;
  begin v_on := (p ->> 'drop_on')::date; exception when others then v_on := null; end;
  if v_on is null then raise exception 'Enter the delivery date as YYYY-MM-DD.' using errcode = 'P0001'; end if;
  if v_on > (now() at time zone 'America/Toronto')::date then raise exception 'A drop cannot be in the future.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'run_id', '') is not null then
    select id into v_run from app.run where id = (p ->> 'run_id')::uuid;
    if v_run is null then raise exception 'That run was not found.' using errcode = 'P0001'; end if;
  end if;
  if exists (select 1 from app.distributor_drop where distributor_id = d.id and drop_on = v_on and run_id is not distinct from v_run and status <> 'void') then
    raise exception 'A drop for this distributor, day and run is already recorded. Change that one or void it first.' using errcode = 'P0001';
  end if;
  insert into app.distributor_drop (distributor_id, run_id, drop_on, doors, rate_per_1000_cents, proof, recorded_by)
  values (d.id, v_run, v_on, (p ->> 'doors')::integer, d.rate_per_1000_cents, left(btrim(p ->> 'proof'), 1000), p_staff) returning id into v;
  perform app.todo_open('distributor_drop', v, 'Confirm the drop of ' || (p ->> 'doors') || ' doors by ' || d.name, 'ops', '/staff/distributors/' || d.id, null, 2);
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true, 'id', v);
end $$;

-- Confirm (by someone other than the person who recorded it, unless an Admin) or void a drop.
create function app.distributor_drop_act(p jsonb, p_staff uuid, p_admin boolean) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare x app.distributor_drop;
begin
  select * into x from app.distributor_drop where id = (p ->> 'id')::uuid for update;
  if x.id is null then raise exception 'That drop was not found.' using errcode = 'P0001'; end if;
  if p ->> 'what' = 'confirm' then
    if x.status <> 'recorded' then raise exception 'Only a recorded drop can be confirmed.' using errcode = 'P0001'; end if;
    if x.recorded_by = p_staff and not p_admin then raise exception 'Someone other than the person who recorded the drop confirms it.' using errcode = '42501'; end if;
    update app.distributor_drop set status = 'confirmed', confirmed_by = p_staff, confirmed_at = now() where id = x.id;
  elsif p ->> 'what' = 'void' then
    if coalesce(length(btrim(p ->> 'reason')), 0) < 3 then raise exception 'Say why the drop is void.' using errcode = 'P0001'; end if;
    if x.status = 'paid' then raise exception 'A paid drop cannot be voided.' using errcode = 'P0001'; end if;
    if x.status = 'void' then raise exception 'The drop is already void.' using errcode = 'P0001'; end if;
    if x.payout_id is not null then perform app.distributor_payout_cancel_(x.payout_id, 'A drop in it was voided'); end if;
    update app.distributor_drop set status = 'void', void_reason = left(btrim(p ->> 'reason'), 500), voided_at = now(), payout_id = null where id = x.id;
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  perform app.todo_close('distributor_drop', x.id);
  perform app.live_bump(array['runs', 'money']);
  return jsonb_build_object('ok', true);
end $$;

create function app.distributor_payout_cancel_(p_payout uuid, p_reason text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.distributor_payout set status = 'cancelled', cancelled_at = now(), note = left(coalesce(note || ' ', '') || p_reason, 1000) where id = p_payout and status = 'prepared';
  if not found then return; end if;
  update app.distributor_drop set payout_id = null where payout_id = p_payout and status = 'confirmed';
  perform app.todo_close('distributor_payout', p_payout);
end $$;

create function app.distributor_payout_prepare(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor; v_sum bigint; v_first date; v_last date; v uuid; v_ids uuid[];
begin
  select * into d from app.distributor where id = (p ->> 'id')::uuid for update;
  if d.id is null then raise exception 'That distributor was not found.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.distributor_payout where distributor_id = d.id and status = 'prepared') then raise exception 'A payout is already prepared. Record it as paid or cancel it first.' using errcode = 'P0001'; end if;
  -- the drops are locked and listed once; the payout holds exactly those
  select coalesce(array_agg(id), '{}'), coalesce(sum(amount_cents), 0), min(drop_on), max(drop_on) into v_ids, v_sum, v_first, v_last
    from (select id, amount_cents, drop_on from app.distributor_drop where distributor_id = d.id and status = 'confirmed' and payout_id is null for update) q;
  if v_sum <= 0 then raise exception 'There is no confirmed drop to pay.' using errcode = 'P0001'; end if;
  insert into app.distributor_payout (distributor_id, amount_cents, first_drop_on, last_drop_on, prepared_by, note) values (d.id, v_sum, v_first, v_last, p_staff, nullif(left(btrim(p ->> 'note'), 1000), '')) returning id into v;
  update app.distributor_drop set payout_id = v where id = any(v_ids);
  perform app.todo_open('distributor_payout', v, 'Send ' || to_char(v_sum / 100.0, 'FM$999,990.00') || ' to distributor ' || d.name || ' by ' ||
    case d.payout_method when 'etransfer' then 'e-Transfer to ' || coalesce(d.payout_email, d.email, 'the email on file') when 'cheque' then 'cheque' when 'bank' then 'bank transfer' else 'the agreed way' end, 'admin', '/staff/distributors/' || d.id, current_date + 3, 1);
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'id', v);
end $$;

create function app.distributor_payout_paid(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.distributor_payout; d app.distributor; v_on date;
begin
  if coalesce(p ->> 'method', '') not in ('etransfer', 'cheque', 'bank', 'other') then raise exception 'Pick how the money was sent.' using errcode = 'P0001'; end if;
  if p ->> 'method' = 'other' and coalesce(length(btrim(p ->> 'reference')), 0) < 3 then raise exception 'Say how it was paid in the reference.' using errcode = 'P0001'; end if;
  begin v_on := coalesce(nullif(p ->> 'paid_on', '')::date, (now() at time zone 'America/Toronto')::date);
  exception when others then raise exception 'Enter the date as YYYY-MM-DD.' using errcode = 'P0001'; end;
  if v_on > (now() at time zone 'America/Toronto')::date then raise exception 'The date paid cannot be in the future.' using errcode = 'P0001'; end if;
  update app.distributor_payout set status = 'paid', method = p ->> 'method', reference = nullif(left(btrim(p ->> 'reference'), 120), ''), paid_on = v_on, paid_by = p_staff, paid_at = now()
   where id = (p ->> 'id')::uuid and status = 'prepared' returning * into o;
  if o.id is null then raise exception 'Only a prepared payout can be recorded as paid.' using errcode = 'P0001'; end if;
  if o.amount_cents <> (select coalesce(sum(amount_cents), 0) from app.distributor_drop where payout_id = o.id and status = 'confirmed') then raise exception 'The drops in this payout changed. Cancel it and prepare it again.' using errcode = 'P0001'; end if;
  update app.distributor_drop set status = 'paid' where payout_id = o.id;
  perform app.todo_close('distributor_payout', o.id);
  select * into d from app.distributor where id = o.distributor_id;
  insert into app.activity (kind, summary, url) values ('payout', 'Distributor payout recorded for ' || d.name, '/staff/distributors/' || d.id);
  perform app.live_bump(array['money', 'activity']);
  return jsonb_build_object('ok', true, 'mail', app.distributor_mail(d, 'distributor_payout_sent', jsonb_build_object('amount_cents', o.amount_cents, 'paid_on', o.paid_on, 'method', o.method,
    'first_drop_on', o.first_drop_on, 'last_drop_on', o.last_drop_on, 'drops', (select count(*) from app.distributor_drop where payout_id = o.id),
    'doors', (select sum(doors) from app.distributor_drop where payout_id = o.id), 'token', case when coalesce(d.email, d.payout_email) is not null then app.distributor_link_new(d.id) end), 'dpay:' || o.id));
end $$;

create function app.distributor_payout_cancel(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.distributor_payout where id = (p ->> 'id')::uuid and status = 'prepared') then raise exception 'Only a prepared payout can be cancelled.' using errcode = 'P0001'; end if;
  perform app.distributor_payout_cancel_((p ->> 'id')::uuid, coalesce(nullif(left(btrim(p ->> 'note'), 300), ''), 'Cancelled by staff'));
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the books (the ledger's two hooks)
-- drops 40 (owed when confirmed), voided drops 41 (taken back when one was posted), distributor payouts 65, referral payouts 66.
create or replace function app.ledger_extra_due(p_limit integer) returns table (k text, o integer, i text)
language sql stable security definer set search_path = app, pg_temp as $$
  select * from (
    select 'drop:' || d.id, 40, d.id::text from app.distributor_drop d where d.status in ('confirmed', 'paid') and d.amount_cents > 0 and not exists (select 1 from app.journal j where j.source_key = 'drop:' || d.id)
    union all select 'drop_void:' || d.id, 41, d.id::text from app.distributor_drop d where d.status = 'void' and exists (select 1 from app.journal j where j.source_key = 'drop:' || d.id) and not exists (select 1 from app.journal j where j.source_key = 'drop_void:' || d.id)
    union all select 'dpay:' || o.id, 65, o.id::text from app.distributor_payout o where o.status = 'paid' and not exists (select 1 from app.journal j where j.source_key = 'dpay:' || o.id)
    union all select 'refpay:' || o.id, 66, o.id::text from app.referral_payout o where o.status = 'paid' and not exists (select 1 from app.journal j where j.source_key = 'refpay:' || o.id)) q
  limit greatest(p_limit, 1) $$;

create or replace function app.ledger_extra_post(p_key text, p_o integer, p_i text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor_drop; o app.distributor_payout; r app.referral_payout; v_name text;
begin
  if p_o in (40, 41) then
    select * into d from app.distributor_drop where id = p_i::uuid;
    select name into v_name from app.distributor where id = d.distributor_id;
    if p_o = 40 then
      perform app.ledger_post(p_key, 'distributor_drop', d.drop_on, 'Drop', 'Distribution by ' || v_name || ', ' || d.doors || ' doors',
        jsonb_build_array(jsonb_build_object('a', '5110', 'cents', d.amount_cents), jsonb_build_object('a', '2000', 'cents', -d.amount_cents, 'party', d.distributor_id)));
    else
      perform app.ledger_post(p_key, 'distributor_drop_void', (coalesce(d.voided_at, now()) at time zone 'America/Toronto')::date, 'Drop', 'Void drop by ' || v_name || ': ' || coalesce(d.void_reason, ''),
        jsonb_build_array(jsonb_build_object('a', '5110', 'cents', -d.amount_cents), jsonb_build_object('a', '2000', 'cents', d.amount_cents, 'party', d.distributor_id)));
    end if;
  elsif p_o = 65 then
    select * into o from app.distributor_payout where id = p_i::uuid;
    select name into v_name from app.distributor where id = o.distributor_id;
    perform app.ledger_post(p_key, 'distributor_payout', o.paid_on, coalesce(o.reference, 'Payout'), 'Distributor payout to ' || v_name,
      jsonb_build_array(jsonb_build_object('a', '2000', 'cents', o.amount_cents, 'party', o.distributor_id), jsonb_build_object('a', '1010', 'cents', -o.amount_cents)));
  elsif p_o = 66 then
    select * into r from app.referral_payout where id = p_i::uuid;
    select business_name into v_name from app.referral_partner where id = r.partner_id;
    perform app.ledger_post(p_key, 'referral_payout', r.paid_on, coalesce(r.reference, 'Payout'), 'Referral fees paid to ' || v_name,
      jsonb_build_array(jsonb_build_object('a', '5120', 'cents', r.amount_cents), jsonb_build_object('a', '1010', 'cents', -r.amount_cents)));
  else
    raise exception 'No posting rule for %.', p_key using errcode = 'P0001';
  end if;
end $$;

-- Payouts owed (Accounting): the party's name comes from the distributor (it used to look only at advertisers).
select pg_temp.patch_fn('app.ledger_report(jsonb)'::regprocedure,
  $o$jsonb_build_object('party_id', party_id, 'name', coalesce(a.name, 'Closed account')$o$,
  $n$jsonb_build_object('party_id', party_id, 'name', coalesce((select d.name from app.distributor d where d.id = o.party_id), a.name, 'Closed account')$n$);

revoke all on function app.distributor_drop_guard(), app.distributor_link_new(uuid), app.distributor_drops_json(uuid, uuid), app.distributors_list(), app.distributor_view(jsonb), app.distributor_portal(text),
  app.distributor_mail(app.distributor, text, jsonb, text), app.distributor_save(jsonb, uuid, boolean), app.distributor_link(jsonb), app.distributor_drop_add(jsonb, uuid),
  app.distributor_drop_act(jsonb, uuid, boolean), app.distributor_payout_cancel_(uuid, text), app.distributor_payout_prepare(jsonb, uuid), app.distributor_payout_paid(jsonb, uuid),
  app.distributor_payout_cancel(jsonb), app.ledger_extra_due(integer), app.ledger_extra_post(text, integer, text) from public, anon, authenticated;
grant execute on function app.distributor_portal(text) to service_role;

-- the door: Admin, Operations and Finance read; Operations records and confirms drops; Finance prepares payouts;
-- an Admin sets rates, sends statement links and records payouts as paid
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$'referral_payout_prepare', 'referral_payout_cancel')$o$,
  $n$'referral_payout_prepare', 'referral_payout_cancel', 'distributor_payout_prepare', 'distributor_payout_cancel')$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$when 'staff_read:todos' then return app.staff_todos();$o$,
  $n$when 'staff_read:todos' then return app.staff_todos();
    when 'staff_read:distributors', 'staff_read:distributor' then
      if v_role not in ('admin', 'ops', 'finance') and not v_owner then raise exception 'This is for Operations, Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'distributors' then app.distributors_list() else app.distributor_view(p) end;
    when 'ops_do:distributor_save' then return app.distributor_save(p, p_staff, v_owner or v_role = 'admin');
    when 'ops_do:distributor_drop_add' then return app.distributor_drop_add(p, p_staff);
    when 'ops_do:distributor_drop_act' then return app.distributor_drop_act(p, p_staff, v_owner or v_role = 'admin');
    when 'admin_do:distributor_link' then return app.distributor_link(p);
    when 'staff_do:distributor_payout_prepare', 'staff_do:distributor_payout_cancel' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'distributor_payout_prepare' then app.distributor_payout_prepare(p, p_staff) else app.distributor_payout_cancel(p) end;
    when 'admin_do:distributor_payout_paid' then return app.distributor_payout_paid(p, p_staff);$n$);

update app.schema_marker set version = 56, applied_at = now();
