-- 0207 an Admin marks a lead or a slot request as a test (REQ-150): it stays in its list with a label and leaves every count, alert, To do and report.
-- Money is never a test: one with a payment or a place on a run cannot be marked, and the mark goes when either comes.
-- locks-ok: two columns with a constant default (no rewrite); a new trigger on payment touches one row by its unique number.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_people_round.sql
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


alter table app.lead add column is_test boolean not null default false;
alter table app.slot_booking add column is_test boolean not null default false;

create function app._is_test_url(p_url text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.lead l where l.is_test and l.id = substring(p_url from '^/staff/leads[?#](?:lead=|on=|id=|lead-)([0-9a-f]{8}-[0-9a-f-]{27})')::uuid)
      or exists (select 1 from app.slot_booking b where b.is_test and b.id = substring(p_url from '^/staff/bookings/([0-9a-f]{8}-[0-9a-f-]{27})')::uuid) $$;
-- one place for every alert and every To do, whoever writes it
create function app.test_keep_out() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if app._is_test_url(new.url) then return null; end if;
  return new;
end $$;
create trigger alert_test before insert on app.alert for each row when (new.url like '/staff/leads%' or new.url like '/staff/bookings/%') execute function app.test_keep_out();
create trigger todo_a_test before insert on app.todo for each row when (new.url like '/staff/leads%' or new.url like '/staff/bookings/%') execute function app.test_keep_out();

create function app.test_mark(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_on boolean := coalesce((p ->> 'on')::boolean, true); v_lead uuid; v_ids uuid[];
begin
  if p ->> 'kind' = 'lead' then select id into v_lead from app.lead where id = (p ->> 'id')::uuid;
    if v_lead is null then raise exception 'That lead was not found.' using errcode = 'P0002'; end if;
    select array_agg(id) into v_ids from app.slot_booking where lead_id = v_lead;
  elsif p ->> 'kind' = 'booking' then select lead_id, array[id] into v_lead, v_ids from app.slot_booking where id = (p ->> 'id')::uuid;
    if v_ids is null then raise exception 'That request was not found.' using errcode = 'P0002'; end if;
  else raise exception 'Choose a lead or a request.' using errcode = '22023';
  end if;
  perform 1 from app.slot_booking where id = any (v_ids) order by id for update;
  if v_on and exists (select 1 from app.slot_booking b where b.id = any (v_ids) and (b.status in ('booked', 'artwork_ok', 'printed', 'delivered') or b.paid_at is not null or app.etransfer_waiting(b.number)
       or exists (select 1 from app.payment y where y.reference = b.number and y.status in ('pending', 'authorized', 'succeeded')))) then
    raise exception 'This one has a payment or a place on a run, so it counts.' using errcode = 'P0001';
  end if;
  update app.slot_booking set is_test = v_on where id = any (v_ids) and is_test <> v_on;
  update app.lead set is_test = v_on where id = v_lead and is_test <> v_on;
  if v_on then
    update app.todo set done_at = now() where done_at is null and (subject_id = v_lead or subject_id = any (v_ids) or app._is_test_url(url));
    update app.alert set read_at = now() where read_at is null and app._is_test_url(url);
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, case when v_on then 'test.mark' else 'test.clear' end, coalesce(v_lead, v_ids[1])::text, jsonb_build_object('requests', to_jsonb(coalesce(v_ids, '{}'))));
  perform app.live_bump(array['leads', 'bookings', 'todos', 'alerts']);
  return jsonb_build_object('ok', true);
end $$;
-- a place on a run or a payment makes it real
create function app.test_over() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if tg_table_name = 'payment' then
    update app.slot_booking set is_test = false where number = new.reference and is_test;
    update app.lead set is_test = false where is_test and id = (select lead_id from app.slot_booking where number = new.reference);
    return null;
  end if;
  new.is_test := false;
  update app.lead set is_test = false where is_test and id = new.lead_id;
  return new;
end $$;
create trigger slot_booking_a_test before update of status, paid_at on app.slot_booking for each row when (new.is_test and (new.paid_at is not null or new.status in ('booked', 'artwork_ok', 'printed', 'delivered'))) execute function app.test_over();
create trigger payment_test_over after insert or update of status on app.payment for each row when (new.status in ('pending', 'authorized', 'succeeded')) execute function app.test_over();

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_is_test_url', 'test_keep_out', 'test_mark', 'test_over') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'admin_do:setting_set' then$o$, $n$    when 'admin_do:test_mark' then return app.test_mark(p, p_staff);
    when 'admin_do:setting_set' then$n$);

-- every read that counts leads or requests leaves them out
create function pg_temp.no_tests(p_sig regprocedure) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig); n text := d;
begin
  n := regexp_replace(n, 'app\.(slot_booking|lead)((?:, [dw])?) where ', 'app.\1\2 where not is_test and ', 'g');
  n := regexp_replace(n, 'app\.(slot_booking|lead) ([a-z])((?:, [dw])?) where ', 'app.\1 \2\3 where not \2.is_test and ', 'g');
  if n = d then raise exception 'nothing to change in %', p_sig; end if;
  execute n;
end $$;
select pg_temp.no_tests(f::regprocedure) from unnest(array['app.day_summary()', 'app.digest_lines(text)', 'app.digest_week(text, timestamptz)', 'app.staff_overview()', 'app.staff_nav_counts(uuid, text)', 'app.internal_counts()', 'app.requests_waiting(integer)', 'app.staff_desk(uuid, text)',
  'app.dash_leads(timestamptz)', 'app.dash_wins(timestamptz)', 'app.export_rows(text)', 'app.unanswered_list()', 'app.lead_waves(timestamptz)']) f;
select pg_temp.patch_fn(f::regprocedure, $o$h.entity = 'slot_booking' and$o$, $n$h.entity = 'slot_booking' and not exists (select 1 from app.slot_booking z where z.id = h.entity_id and z.is_test) and$n$) from unnest(array['app.day_summary()', 'app.digest_week(text, timestamptz)', 'app.staff_desk(uuid, text)']) f;
select pg_temp.patch_fn('app.staff_desk(uuid, text)'::regprocedure, $o$where v_sales and b.status = $o$, $n$where v_sales and not b.is_test and b.status = $n$);
select pg_temp.patch_fn('app.staff_desk(uuid, text)'::regprocedure, $o$where v_sales and l.status = 'new'$o$, $n$where v_sales and not l.is_test and l.status = 'new'$n$);
select pg_temp.patch_fn('app.staff_desk(uuid, text)'::regprocedure, $o$from app.slot_booking b union all$o$, $n$from app.slot_booking b where not b.is_test union all$n$);
select pg_temp.patch_fn('app.export_rows(text)'::regprocedure, $o$left join app.area ar on ar.id = b.area_id left join app.run r on r.id = b.run_id));$o$, $n$left join app.area ar on ar.id = b.area_id left join app.run r on r.id = b.run_id where not b.is_test));$n$);
select pg_temp.patch_fn('app.lead_waves(timestamptz)'::regprocedure, $o$where x.status = 'new' and x.claimed_at$o$, $n$where not x.is_test and x.status = 'new' and x.claimed_at$n$);
select pg_temp.patch_fn('app.leads_waiting()'::regprocedure, $o$where x.source <> 'unfinished_form'$o$, $n$where not x.is_test and x.source <> 'unfinished_form'$n$);
select pg_temp.patch_fn('app.lead_alerts(timestamptz)'::regprocedure, $o$where x.status = 'new' and x.owner_id is null$o$, $n$where not x.is_test and x.status = 'new' and x.owner_id is null$n$);
select pg_temp.patch_fn('app.lead_alerts(timestamptz)'::regprocedure, $o$where r.rule is not null and$o$, $n$where r.rule is not null and not x.is_test and$n$);
-- nor does an agent work on one
select pg_temp.patch_fn('app._agent_follow_ok_lead(app.lead)'::regprocedure, $o$select not app._agent_test_contact($o$, $n$select not l.is_test and not app._agent_test_contact($n$);
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$     where l.source <> 'unfinished_form' and$o$, $n$     where not l.is_test and l.source <> 'unfinished_form' and$n$);
select pg_temp.patch_fn('app._agent_daily(text)'::regprocedure, $o$where b.status = 'requested' and b.info_asked_at$o$, $n$where not b.is_test and b.status = 'requested' and b.info_asked_at$n$);
-- the numbers and the lists the hub reads
do $$
declare v text; d text;
begin
  foreach v in array array['leads', 'orders'] loop
    d := rtrim(pg_get_viewdef(('internal_api.' || v)::regclass), '; ');
    execute format('create or replace view internal_api.%I with (security_invoker = true) as %s where not %s.is_test', v, d, case v when 'leads' then 'l' else 'b' end);
  end loop;
  d := pg_get_viewdef('internal_api.customers'::regclass);
  if position('(b.advertiser_id = ad.id)' in d) = 0 then raise exception 'the customers view reads otherwise'; end if;
  execute 'create or replace view internal_api.customers with (security_invoker = true) as ' || replace(d, '(b.advertiser_id = ad.id)', '(b.advertiser_id = ad.id and not b.is_test)');
end $$;
-- the lists say which ones they are
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, $o$'no_call', l.no_call,$o$, $n$'no_call', l.no_call, 'is_test', l.is_test,$n$);
select pg_temp.patch_fn('app.staff_bookings(jsonb)'::regprocedure, $o$'number', b.number,$o$, $n$'number', b.number, 'is_test', b.is_test,$n$);
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$'number', b.number,$o$, $n$'number', b.number, 'is_test', b.is_test,$n$);

update app.schema_marker set version = 205, applied_at = now();
