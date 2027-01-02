-- 0209 A statement for each distributor and month (almash REQ-150): a job drafts it, Finance or an Admin approves it, and then it goes out with the
-- private page and a PDF. See docs/changes/0209_distributor_statements.md. Each drop, tip share and payout stands on one statement, once: the key
-- of app.distributor_statement_line sees to it. What was still open before is carried forward and shown.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_distributor_statements.sql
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

create table app.distributor_statement (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  distributor_id uuid not null references app.distributor (id),
  month          date not null check (month = date_trunc('month', month)::date),
  status         text not null default 'draft' check (status in ('draft', 'approved', 'sent')),
  opening_cents  bigint not null default 0,
  closing_cents  bigint not null default 0,
  approved_by    uuid references app.staff (id) on delete set null,
  approved_at    timestamptz,
  sent_at        timestamptz,
  unique (distributor_id, month),
  check ((status = 'draft') = (approved_at is null)),
  check ((status = 'sent') = (sent_at is not null))
);
create unique index distributor_statement_one_draft on app.distributor_statement (distributor_id) where status = 'draft';
create index distributor_statement_approved_by on app.distributor_statement (approved_by);
comment on table app.distributor_statement is 'What a distributor earned and was paid in a month (0209). A draft is worked out again until it is approved; then it never changes, and a correction stands on the next one';

create table app.distributor_statement_line (
  kind         text not null check (kind in ('drop', 'drop_void', 'tip', 'payout', 'payout_back')),
  source_id    uuid not null,
  statement_id uuid not null references app.distributor_statement (id) on delete cascade,
  on_day       date not null,
  amount_cents bigint not null,
  doors        integer,
  rate_cents   integer,
  area         text,
  method       text,
  carried      boolean not null default false,
  primary key (kind, source_id)
);
create index distributor_statement_line_statement on app.distributor_statement_line (statement_id, on_day);
comment on table app.distributor_statement_line is 'One drop, tip share or payout of a statement (0209). The key is the source itself, so nothing can stand on two statements. carried: from before the first month, counted in the opening amount';

alter table app.distributor_statement enable row level security;
alter table app.distributor_statement_line enable row level security;
revoke all on app.distributor_statement, app.distributor_statement_line from public, anon, authenticated;

-- Everything of a distributor before a day that stands on no statement yet. Payouts are minus; a void of a drop that was on a statement takes it back.
create function app._statement_open(p_distributor uuid, p_before date) returns table (kind text, source_id uuid, on_day date, amount_cents bigint, doors integer, rate_cents integer, area text, method text)
language sql stable set search_path = app, pg_temp as $$
  select q.* from (
    select 'drop'::text, d.id, d.drop_on, d.amount_cents, d.doors, d.rate_per_1000_cents, a.name, null::text
      from app.distributor_drop d left join app.run r on r.id = d.run_id left join app.area a on a.id = r.area_id where d.distributor_id = p_distributor and d.status in ('confirmed', 'paid')
    union all select 'drop_void', d.id, (d.voided_at at time zone 'America/Toronto')::date, -l.amount_cents, d.doors, d.rate_per_1000_cents, l.area, null
      from app.distributor_drop d join app.distributor_statement_line l on l.kind = 'drop' and l.source_id = d.id where d.distributor_id = p_distributor and d.status = 'void'
    union all select 'tip', x.id, (x.created_at at time zone 'America/Toronto')::date, x.amount_cents, null, null, a.name, null
      from app.tip_share x join app.tip t on t.id = x.tip_id join app.slot_booking b on b.id = t.booking_id left join app.area a on a.id = b.area_id where x.distributor_id = p_distributor
    union all select 'payout', o.id, o.paid_on, -o.amount_cents, null, null, null, o.method from app.distributor_payout o
      where o.distributor_id = p_distributor and o.status = 'paid' and not exists (select 1 from app.payout y where y.id = o.payout_id and y.status = 'reversed')
    union all select 'payout_back', o.id, (y.updated_at at time zone 'America/Toronto')::date, o.amount_cents, null, null, null, o.method
      from app.distributor_payout o join app.payout y on y.id = o.payout_id and y.status = 'reversed' join app.distributor_statement_line l on l.kind = 'payout' and l.source_id = o.id where o.distributor_id = p_distributor
  ) q (kind, source_id, on_day, amount_cents, doors, rate_cents, area, method)
  where q.on_day < p_before and not exists (select 1 from app.distributor_statement_line l where l.kind = q.kind and l.source_id = q.source_id) $$;

-- Writes a draft's lines and amounts as things stand now.
create function app._statement_fill(p_id uuid) returns app.distributor_statement language plpgsql set search_path = app, pg_temp as $$
declare s app.distributor_statement; v_last bigint;
begin
  select * into s from app.distributor_statement where id = p_id and status = 'draft' for update;
  if s.id is null then return s; end if;
  select x.closing_cents into v_last from app.distributor_statement x where x.distributor_id = s.distributor_id and x.month < s.month order by x.month desc limit 1;
  delete from app.distributor_statement_line where statement_id = s.id;
  insert into app.distributor_statement_line (kind, source_id, statement_id, on_day, amount_cents, doors, rate_cents, area, method, carried)
  select q.kind, q.source_id, s.id, q.on_day, q.amount_cents, q.doors, q.rate_cents, q.area, q.method, v_last is null and q.on_day < s.month
    from app._statement_open(s.distributor_id, (s.month + interval '1 month')::date) q;
  update app.distributor_statement set opening_cents = coalesce(v_last, (select coalesce(sum(l.amount_cents) filter (where l.carried), 0) from app.distributor_statement_line l where l.statement_id = s.id)),
    closing_cents = coalesce(v_last, 0) + (select coalesce(sum(l.amount_cents), 0) from app.distributor_statement_line l where l.statement_id = s.id) where id = s.id returning * into s;
  return s;
end $$;

-- Every day: the draft of each month that is over, one after the other for each distributor. A month in which nothing happened has no statement.
create function app.job_distributor_statements(p_today date default app.today()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor; v_month date; v_end date := date_trunc('month', p_today)::date; v_id uuid; n integer := 0; x record;
begin
  for d in select w.* from app.distributor w where not exists (select 1 from app.distributor_statement s where s.distributor_id = w.id and s.status = 'draft') order by w.name for update of w loop
    select (max(s.month) + interval '1 month')::date into v_month from app.distributor_statement s where s.distributor_id = d.id;
    v_month := coalesce(v_month, (v_end - interval '1 month')::date);
    while v_month < v_end loop
      if exists (select 1 from app._statement_open(d.id, (v_month + interval '1 month')::date) q where q.on_day >= v_month or exists (select 1 from app.distributor_statement s where s.distributor_id = d.id)) then
        insert into app.distributor_statement (distributor_id, month) values (d.id, v_month) returning id into v_id;
        perform app._statement_fill(v_id);
        perform app.todo_open('distributor_statement', v_id, 'Approve the ' || to_char(v_month, 'FMMonth') || ' statement of ' || d.name, 'finance', '/staff/statements?on=' || v_id, p_today + 3, 2);
        n := n + 1;
        exit;
      end if;
      v_month := (v_month + interval '1 month')::date;
    end loop;
  end loop;
  for x in select s.id from app.distributor_statement s where s.status = 'draft' order by s.id loop perform app._statement_fill(x.id); end loop;
  if n > 0 then perform app.live_bump(array['money']); end if;
  return jsonb_build_object('drafted', n);
end $$;
insert into app.todo_rule (src, role) values ('distributor_statement', 'finance');

create function app.statement_json(s app.distributor_statement) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('month', s.month, 'status', s.status, 'sent_at', s.sent_at, 'approved_at', s.approved_at, 'opening_cents', s.opening_cents, 'closing_cents', s.closing_cents,
    'earned_cents', coalesce(sum(l.amount_cents) filter (where l.kind in ('drop', 'drop_void')), 0), 'tips_cents', coalesce(sum(l.amount_cents) filter (where l.kind = 'tip'), 0),
    'paid_cents', coalesce(-sum(l.amount_cents) filter (where l.kind in ('payout', 'payout_back')), 0), 'doors', coalesce(sum(case l.kind when 'drop' then l.doors when 'drop_void' then -l.doors end), 0),
    'lines', coalesce(jsonb_agg(jsonb_build_object('kind', l.kind, 'on', l.on_day, 'amount_cents', l.amount_cents, 'doors', l.doors, 'rate_cents', l.rate_cents, 'area', l.area, 'method', l.method) order by l.on_day, l.kind, l.source_id) filter (where l.kind is not null), '[]'))
  from (select 1) o left join app.distributor_statement_line l on l.statement_id = s.id and not l.carried $$;

-- The drafts are worked out again first, so the amount a person approves is the one they see.
create function app.statements_view(p jsonb) returns jsonb language plpgsql set search_path = app, pg_temp as $$
begin
  perform app._statement_fill(x.id) from (select s.id from app.distributor_statement s where s.status = 'draft' order by s.id) x;
  return (select jsonb_build_object('drafts', (select count(*) from app.distributor_statement where status = 'draft'),
    'rows', (select coalesce(jsonb_agg(app.statement_json(s) || jsonb_build_object('id', s.id, 'distributor_id', d.id, 'name', d.name, 'has_email', coalesce(d.email, d.payout_email) is not null and d.status <> 'ended', 'approved_by_name', (select name from app.staff where id = s.approved_by)) order by s.status = 'draft' desc, s.month desc, d.name), '[]')
      from (select * from app.distributor_statement x where nullif(p ->> 'id', '') is null or x.id = (p ->> 'id')::uuid order by x.status = 'draft' desc, x.month desc limit 200) s join app.distributor d on d.id = s.distributor_id)));
end $$;

-- Approve a draft: it is worked out once more, and refused when the amount is not the one the person saw. With an email address it goes out now.
create function app.statement_approve(p jsonb, p_staff uuid) returns jsonb language plpgsql set search_path = app, pg_temp as $$
declare s app.distributor_statement; d app.distributor; v_mail jsonb := '[]';
begin
  select w.* into d from app.distributor w where w.id = (select distributor_id from app.distributor_statement where id = (p ->> 'id')::uuid) for update;
  select * into s from app.distributor_statement where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That statement was not found.' using errcode = 'P0002'; end if;
  if s.status <> 'draft' then raise exception 'This statement is approved already.' using errcode = '22023'; end if;
  s := app._statement_fill(s.id);
  if s.closing_cents::text is distinct from p ->> 'closing_cents' then raise exception 'The amounts changed while you looked: % is still to pay now. Look again, then approve it.', app.money_text(s.closing_cents) using errcode = '22023'; end if;
  if coalesce(d.email, d.payout_email) is not null and d.status <> 'ended' then
    v_mail := app.distributor_mail(d, 'distributor_statement_ready', jsonb_build_object('month', s.month, 'closing_cents', s.closing_cents, 'earned_cents', (app.statement_json(s) ->> 'earned_cents')::bigint, 'tips_cents', (app.statement_json(s) ->> 'tips_cents')::bigint,
      'paid_cents', (app.statement_json(s) ->> 'paid_cents')::bigint, 'token', case when d.link_hash is null then app.distributor_link_new(d.id) else app.distributor_key_new(d.id) end), 'dstatement:' || s.id);
  end if;
  update app.distributor_statement set status = case when v_mail = '[]' then 'approved' else 'sent' end, approved_by = p_staff, approved_at = now(), sent_at = case when v_mail <> '[]' then now() end where id = s.id;
  perform app.todo_close('distributor_statement', s.id);
  insert into app.activity (kind, summary, url, actor) values ('payout', 'Statement of ' || to_char(s.month, 'FMMonth YYYY') || ' approved for ' || d.name, '/staff/statements?on=' || s.id, p_staff::text);
  perform app.live_bump(array['money', 'activity']);
  return jsonb_build_object('ok', true, 'sent', v_mail <> '[]', 'mail', v_mail, 'message', case when v_mail = '[]' then 'Approved. There is no email address for this distributor: open the PDF and give it to them.' else 'Approved, and on its way to the distributor by email.' end);
end $$;

-- The distributor's own statements, by the private link; and one of them for the PDF
create function app.distributor_statements(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(app.statement_json(s) - 'status' - 'approved_at' order by s.month desc), '[]')
    from (select * from app.distributor_statement x where x.distributor_id = (app.distributor_by_token(p_token)).id and x.status <> 'draft' order by x.month desc limit 24) s $$;
create function app.statement_file(p_token text, p_month date, p_staff uuid default null, p_id uuid default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.statement_json(s) || jsonb_build_object('name', d.name) from app.distributor_statement s join app.distributor d on d.id = s.distributor_id
   where p_token is not null and s.distributor_id = (app.distributor_by_token(p_token)).id and s.month = p_month and s.status <> 'draft'
      or p_token is null and s.id = p_id and exists (select 1 from app.staff where id = p_staff and active and (owner or role in ('admin', 'finance'))) $$;
select pg_temp.patch_fn('app.distributor_portal(text)'::regprocedure, $o$'documents', app.distributor_docs(v_id, false)$o$, $n$'documents', app.distributor_docs(v_id, false), 'statements', app.distributor_statements(p_token)$n$);

revoke all on function app._statement_open(uuid, date), app._statement_fill(uuid), app.job_distributor_statements(date), app.statement_json(app.distributor_statement), app.statements_view(jsonb), app.statement_approve(jsonb, uuid),
  app.distributor_statements(text), app.statement_file(text, date, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function app.job_distributor_statements(date), app.statement_file(text, date, uuid, uuid) to service_role;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'distributor_payout_prepare', 'distributor_payout_cancel'$o$, $n$'distributor_payout_prepare', 'statement_approve', 'distributor_payout_cancel'$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'admin_do:distributor_payout_paid'$o$, $n$    when 'staff_read:statements', 'staff_do:statement_approve' then
      if v_role not in ('admin', 'finance') and not v_owner or app._agent_is(p_staff) then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'statements' then app.statements_view(p) else app.statement_approve(p, p_staff) end;
    when 'admin_do:distributor_payout_paid'$n$);

update app.schema_marker set version = 209, applied_at = now();
