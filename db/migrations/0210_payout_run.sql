-- 0210 One payout run (almash REQ-150): what is due to distributors, referral partners and the team's share of tips on one page, live, and approved
-- once by an Admin. See docs/changes/0210_payout_run.md. Approving prepares each payout with the functions that exist (0055, 0056, 0098); it sends no
-- money. Each one is then paid by hand or through the bank payout, by its own rules.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_payout_run.sql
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

create sequence app.payout_run_no start 1001;
create table app.payout_run (
  id           uuid primary key default gen_random_uuid(),
  number       text not null unique default 'PR-' || nextval('app.payout_run_no'),
  approved_at  timestamptz not null default now(),
  approved_by  uuid references app.staff (id) on delete set null,
  amount_cents bigint not null check (amount_cents > 0)
);
create index payout_run_approved_by on app.payout_run (approved_by);
create table app.payout_run_item (
  id                    uuid primary key default gen_random_uuid(),
  run_id                uuid not null references app.payout_run (id) on delete cascade,
  amount_cents          bigint not null check (amount_cents > 0),
  distributor_payout_id uuid unique references app.distributor_payout (id),
  referral_payout_id    uuid unique references app.referral_payout (id),
  staff_id              uuid references app.staff (id) on delete set null,
  tip_payout_id         uuid references app.tip_payout (id),
  replaced              boolean not null default false,
  check (num_nonnulls(distributor_payout_id, referral_payout_id) <= 1)
);
create index payout_run_item_run on app.payout_run_item (run_id);
create index payout_run_item_staff on app.payout_run_item (staff_id);
create index payout_run_item_tip on app.payout_run_item (tip_payout_id);
create table app.payout_run_left (
  kind     text not null check (kind in ('distributor', 'partner', 'staff')),
  party_id uuid not null,
  left_by  uuid references app.staff (id) on delete set null,
  left_at  timestamptz not null default now(),
  primary key (kind, party_id)
);
create index payout_run_left_by on app.payout_run_left (left_by);
comment on table app.payout_run is 'A run of payouts an Admin approved (0210). It sends nothing: each payout of it is paid by its own rules';
comment on table app.payout_run_left is 'People kept out of the next payout run (0210). The marks go when the run is approved';
do $$ declare t text; begin
  foreach t in array array['payout_run', 'payout_run_item', 'payout_run_left'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Who is due money now: one row a person. A payout that is prepared and in no run yet counts as it is; what came after it waits for the next run.
create function app._payout_due() returns table (kind text, party_id uuid, name text, method text, send_to text, amount_cents bigint, tips_cents bigint, payout_id uuid, later_cents bigint, left_out boolean)
language sql stable set search_path = app, pg_temp as $$
  select q.kind, q.party_id, q.name, q.method, q.send_to, q.amount_cents, q.tips_cents, q.payout_id, q.later_cents, exists (select 1 from app.payout_run_left l where l.kind = q.kind and l.party_id = q.party_id) from (
    select 'distributor'::text as kind, d.id as party_id, d.name, d.payout_method as method, coalesce(d.payout_email, d.email) as send_to, coalesce(o.amount_cents, n.cents) as amount_cents,
        case when o.id is null then n.tips else (select coalesce(sum(x.amount_cents), 0) from app.tip_share x where x.payout_id = o.id) end as tips_cents, o.id as payout_id, case when o.id is null then 0 else n.cents end as later_cents
      from app.distributor d left join app.distributor_payout o on o.distributor_id = d.id and o.status = 'prepared'
      cross join lateral (select coalesce(sum(z.c), 0)::bigint as cents, coalesce(sum(z.c) filter (where z.tip), 0)::bigint as tips from (select x.amount_cents as c, false as tip from app.distributor_drop x where x.distributor_id = d.id and x.status = 'confirmed' and x.payout_id is null
        union all select x.amount_cents, true from app.tip_share x where x.distributor_id = d.id and x.status = 'owed' and x.payout_id is null) z) n
      where not exists (select 1 from app.payout_run_item i where i.distributor_payout_id = o.id)
    union all select 'partner', r.id, r.business_name, r.payout_method, coalesce(r.payout_email, r.email), coalesce(o.amount_cents, n.cents), 0, o.id, case when o.id is null then 0 else n.cents end
      from app.referral_partner r left join app.referral_payout o on o.partner_id = r.id and o.status = 'prepared'
      cross join lateral (select coalesce(sum(x.amount_cents), 0)::bigint as cents from app.referral_earning x where x.partner_id = r.id and x.status = 'approved' and x.payout_id is null) n
      where not exists (select 1 from app.payout_run_item i where i.referral_payout_id = o.id)
    union all select 'staff', s.id, s.name, 'payroll', null, n.cents, n.cents, null, 0
      from app.staff s cross join lateral (select coalesce(sum(x.amount_cents), 0)::bigint as cents from app.tip_share x where x.staff_id = s.id and x.status = 'owed') n
      where not exists (select 1 from app.payout_run_item i where i.staff_id = s.id and i.tip_payout_id is null and not i.replaced and i.amount_cents = n.cents)) q
  where q.amount_cents > 0 $$;

-- One item of a run as it stands now: the payout's own state, never a copy of it.
create function app._payout_item(i app.payout_run_item) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('id', i.id, 'amount_cents', coalesce(tp.amount_cents, i.amount_cents), 'kind', case when dp.id is not null then 'distributor' when rp.id is not null then 'partner' else 'staff' end,
    'name', coalesce(d.name, r.business_name, s.name, 'A person who left'), 'status', case when dp.id is not null then dp.status when rp.id is not null then rp.status when tp.id is not null then 'paid' when i.replaced or i.amount_cents <> (select coalesce(sum(x.amount_cents), 0) from app.tip_share x where x.staff_id = i.staff_id and x.status = 'owed') then 'changed' else 'prepared' end,
    'bank', (select y.status from app.payout y where y.id = dp.payout_id and dp.status = 'prepared' and y.approved_at is not null), 'paid_on', coalesce(dp.paid_on, rp.paid_on, tp.paid_on), 'method', coalesce(dp.method, rp.method, tp.method, d.payout_method, r.payout_method, 'payroll'),
    'reference', coalesce(dp.reference, rp.reference, tp.reference), 'url', case when d.id is not null then '/staff/distributors/' || d.id when r.id is not null then '/staff/referral-partners/' || r.id else '/staff/tips?on=' || s.id end)
  from (select 1) one left join app.distributor_payout dp on dp.id = i.distributor_payout_id left join app.distributor d on d.id = dp.distributor_id
    left join app.referral_payout rp on rp.id = i.referral_payout_id left join app.referral_partner r on r.id = rp.partner_id
    left join app.staff s on s.id = i.staff_id left join app.tip_payout tp on tp.id = i.tip_payout_id $$;

create function app.payout_run_view() returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'due', (select coalesce(jsonb_agg(to_jsonb(q) order by q.left_out, q.kind, q.name), '[]') from app._payout_due() q),
    'total_cents', (select coalesce(sum(q.amount_cents), 0) from app._payout_due() q where not q.left_out),
    'bank_on', (select on_ from app.payout_switch),
    'asked', exists (select 1 from app.todo where kind = 'payout_run' and done_at is null),
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'number', r.number, 'approved_at', r.approved_at, 'approved_by', (select name from app.staff where id = r.approved_by), 'amount_cents', r.amount_cents,
        'items', (select jsonb_agg(z order by z ->> 'name') from (select app._payout_item(i) as z from app.payout_run_item i where i.run_id = r.id) k)) order by r.approved_at desc), '[]')
      from (select * from app.payout_run order by approved_at desc limit 24) r)) $$;

-- Finance asks an Admin; anybody of Finance and Admin keeps a person out of the next run or puts them back.
create function app.payout_run_act(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare v_total bigint;
begin
  -- one at a time with an approval
  perform pg_advisory_xact_lock(hashtext('app.payout_run'));
  if p ->> 'what' = 'ask' then
    select coalesce(sum(amount_cents), 0) into v_total from app._payout_due() where not left_out;
    if v_total <= 0 then raise exception 'There is nothing to pay now.' using errcode = '22023'; end if;
    perform app.todo_open('payout_run', md5('payout_run')::uuid, 'Approve the payout run of ' || app.money_text(v_total), 'admin', '/staff/payout-run', app.today() + 2, 1);
  elsif p ->> 'what' in ('leave', 'put_back') then
    if not exists (select 1 from app._payout_due() q where q.kind = p ->> 'kind' and q.party_id::text = p ->> 'id') then raise exception 'There is nothing to pay to this person now.' using errcode = 'P0002'; end if;
    if p ->> 'what' = 'leave' then insert into app.payout_run_left (kind, party_id, left_by) values (p ->> 'kind', (p ->> 'id')::uuid, p_staff) on conflict do nothing;
    else delete from app.payout_run_left where kind = p ->> 'kind' and party_id = (p ->> 'id')::uuid; end if;
  else raise exception 'That choice is not available.' using errcode = '22023';
  end if;
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;

create function app.payout_run_approve(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare q record; v_run uuid; v_total bigint := 0; v_pay uuid; v_number text;
begin
  perform pg_advisory_xact_lock(hashtext('app.payout_run'));
  -- the people are locked first, as the prepare functions do, so nobody prepares or confirms in between
  perform 1 from app.distributor order by id for update;
  perform 1 from app.referral_partner order by id for update;
  perform 1 from app.tip_share where status = 'owed' order by id for update;
  select coalesce(sum(amount_cents), 0) into v_total from app._payout_due() where not left_out;
  if v_total <= 0 then raise exception 'There is nothing to pay now.' using errcode = '22023'; end if;
  if v_total::text is distinct from p ->> 'amount_cents' then raise exception 'The amounts changed while you looked: it is % now. Look again, then approve it.', app.money_text(v_total) using errcode = '22023'; end if;
  insert into app.payout_run (approved_by, amount_cents) values (p_staff, v_total) returning id, number into v_run, v_number;
  for q in select * from app._payout_due() where not left_out loop
    v_pay := case when q.payout_id is not null or q.kind = 'staff' then q.payout_id when q.kind = 'distributor' then (app.distributor_payout_prepare(jsonb_build_object('id', q.party_id, 'note', 'In payout run ' || v_number), p_staff) ->> 'id')::uuid
      else (app.referral_payout_prepare(jsonb_build_object('id', q.party_id, 'note', 'In payout run ' || v_number), p_staff) ->> 'id')::uuid end;
    -- the tips of a person changed after an earlier run: this run has the whole amount
    if q.kind = 'staff' then update app.payout_run_item set replaced = true where staff_id = q.party_id and tip_payout_id is null and not replaced; end if;
    insert into app.payout_run_item (run_id, amount_cents, distributor_payout_id, referral_payout_id, staff_id)
    values (v_run, q.amount_cents, case when q.kind = 'distributor' then v_pay end, case when q.kind = 'partner' then v_pay end, case when q.kind = 'staff' then q.party_id end);
  end loop;
  if exists (select 1 from app.payout_run_item i left join app.distributor_payout d on d.id = i.distributor_payout_id left join app.referral_payout r on r.id = i.referral_payout_id where i.run_id = v_run and i.amount_cents <> coalesce(d.amount_cents, r.amount_cents, i.amount_cents))
    or v_total is distinct from (select sum(amount_cents) from app.payout_run_item where run_id = v_run) then
    raise exception 'The amounts changed while you looked. Look again, then approve it.' using errcode = '22023';
  end if;
  delete from app.payout_run_left where true;
  perform app.todo_close('payout_run', md5('payout_run')::uuid);
  insert into app.activity (kind, summary, url, actor) values ('payout', 'Payout run ' || v_number || ' approved: ' || app.money_text(v_total), '/staff/payout-run?on=' || v_run, p_staff::text);
  perform app.live_bump(array['money', 'activity']);
  return jsonb_build_object('ok', true, 'id', v_run, 'number', v_number);
end $$;
insert into app.todo_rule (src, role, admin_only) values ('payout_run', 'admin', 'Only an Admin approves money that goes out.');

-- a tip payout of a person in a run is that run's item
select pg_temp.patch_fn('app.tip_staff_paid(jsonb,uuid)'::regprocedure, $o$  perform app.todo_close('tip_staff', v_who);$o$, $n$  update app.payout_run_item set tip_payout_id = v_id where staff_id = v_who and tip_payout_id is null and not replaced;
  perform app.todo_close('tip_staff', v_who);$n$);

revoke all on function app._payout_due(), app._payout_item(app.payout_run_item), app.payout_run_view(), app.payout_run_act(jsonb, uuid), app.payout_run_approve(jsonb, uuid) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'statement_approve', $o$, $n$'statement_approve', 'payout_run_act', $n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'admin_do:distributor_payout_paid'$o$, $n$    when 'staff_read:payout_run', 'staff_do:payout_run_act', 'admin_do:payout_run_approve' then
      if v_role not in ('admin', 'finance') and not v_owner or app._agent_is(p_staff) then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'payout_run' then app.payout_run_view() when 'payout_run_act' then app.payout_run_act(p, p_staff) else app.payout_run_approve(p, p_staff) end;
    when 'admin_do:distributor_payout_paid'$n$);

update app.schema_marker set version = 210, applied_at = now();
