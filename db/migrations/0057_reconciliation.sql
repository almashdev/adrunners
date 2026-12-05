-- from CarmaCars 0020 (job_reconcile).
-- 0057 Payment reconciliation (REQ-068 parity). From the source's reconciliation (job_reconcile and
-- match_processor_payout, /staff/reconciliation): Finance pastes the bank statement lines, each line is matched to what
-- the platform recorded (a payment taken by hand, a refund of one, a distributor or referral payout), and the desk lists
-- every money exception in one place: slots that still owe, slots paid more than their price, cancelled slots that kept
-- money, payments no slot claims, payments the books have not posted, money recorded but not seen on the bank and the
-- distributor balance against the books. Changed for AdRunners: no processor payout matching (card deposits are marked
-- as card deposits by hand), bank lines are pasted instead of read from a bank feed.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.bank_line (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  line_on      date not null,
  amount_cents bigint not null check (amount_cents <> 0),
  description  text not null default '' check (length(description) <= 300),
  fingerprint  text not null unique,
  status       text not null default 'open' check (status in ('open', 'matched', 'ignored')),
  match_kind   text check (match_kind in ('payment', 'refund', 'distributor_payout', 'referral_payout', 'card_deposit', 'other')),
  match_id     uuid,
  note         text check (note is null or length(note) <= 500),
  added_by     uuid references app.staff (id) on delete set null,
  matched_by   uuid references app.staff (id) on delete set null,
  matched_at   timestamptz,
  check ((status = 'open') = (match_kind is null)),
  check (match_kind not in ('payment', 'refund', 'distributor_payout', 'referral_payout') or match_id is not null),
  check (status <> 'ignored' or note is not null)
);
create index bank_line_open on app.bank_line (line_on desc) where status = 'open';
create index bank_line_on on app.bank_line (line_on desc);
create unique index bank_line_one_match on app.bank_line (match_kind, match_id) where match_id is not null;
create index bank_line_added_by on app.bank_line (added_by);
create index bank_line_matched_by on app.bank_line (matched_by);
alter table app.bank_line enable row level security;
revoke all on app.bank_line from public, anon, authenticated;
comment on table app.bank_line is 'A line of the bank statement pasted by Finance (0057), matched to what the platform recorded or marked as a card deposit or other with a note';

-- What a bank line may be: money in is a payment taken by hand; money out is a refund of one or a payout. Same amount,
-- within 10 days, not matched to another line yet.
create function app.recon_candidates(p_line uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(c order by abs((c ->> 'days')::integer)), '[]'::jsonb) from (
    select jsonb_build_object('kind', 'payment', 'id', p.id, 'label', 'Payment on ' || p.reference || coalesce(' (' || p.method || ')', ''), 'on', (p.created_at at time zone 'America/Toronto')::date,
      'days', (p.created_at at time zone 'America/Toronto')::date - l.line_on) c
    from app.bank_line l join app.payment p on p.kind = 'manual' and p.status = 'succeeded' and p.captured_cents = l.amount_cents
    where l.id = p_line and l.amount_cents > 0 and abs((p.created_at at time zone 'America/Toronto')::date - l.line_on) <= 10
      and not exists (select 1 from app.bank_line x where x.match_kind = 'payment' and x.match_id = p.id)
    union all
    select jsonb_build_object('kind', 'refund', 'id', p.id, 'label', 'Refund on ' || p.reference, 'on', (p.created_at at time zone 'America/Toronto')::date, 'days', (p.created_at at time zone 'America/Toronto')::date - l.line_on)
    from app.bank_line l join app.payment p on p.kind = 'refund' and p.status = 'succeeded' and p.amount_cents = -l.amount_cents
      and exists (select 1 from app.payment m where m.id = p.parent_id and m.kind = 'manual')
    where l.id = p_line and l.amount_cents < 0 and abs((p.created_at at time zone 'America/Toronto')::date - l.line_on) <= 10
      and not exists (select 1 from app.bank_line x where x.match_kind = 'refund' and x.match_id = p.id)
    union all
    select jsonb_build_object('kind', 'distributor_payout', 'id', o.id, 'label', 'Distributor payout to ' || d.name, 'on', o.paid_on, 'days', o.paid_on - l.line_on)
    from app.bank_line l join app.distributor_payout o on o.status = 'paid' and o.amount_cents = -l.amount_cents join app.distributor d on d.id = o.distributor_id
    where l.id = p_line and l.amount_cents < 0 and abs(o.paid_on - l.line_on) <= 10 and not exists (select 1 from app.bank_line x where x.match_kind = 'distributor_payout' and x.match_id = o.id)
    union all
    select jsonb_build_object('kind', 'referral_payout', 'id', o.id, 'label', 'Referral payout to ' || r.business_name, 'on', o.paid_on, 'days', o.paid_on - l.line_on)
    from app.bank_line l join app.referral_payout o on o.status = 'paid' and o.amount_cents = -l.amount_cents join app.referral_partner r on r.id = o.partner_id
    where l.id = p_line and l.amount_cents < 0 and abs(o.paid_on - l.line_on) <= 10 and not exists (select 1 from app.bank_line x where x.match_kind = 'referral_payout' and x.match_id = o.id)) q $$;

-- Paste: one line per bank line, already parsed by the web server into date, cents and description. A line already
-- pasted (same date, amount, description and place among equal lines) is skipped. A line with exactly one candidate is
-- matched at once.
create function app.bank_lines_add(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare x jsonb; v_on date; v_cents bigint; v_desc text; v_fp text; v_seen jsonb := '{}'; v_n integer; v_id uuid; v_added integer := 0; v_skipped integer := 0; v_matched integer := 0; v_c jsonb;
begin
  if jsonb_typeof(p -> 'lines') <> 'array' or jsonb_array_length(p -> 'lines') = 0 then raise exception 'Paste at least one bank line.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'lines') > 500 then raise exception 'Paste at most 500 lines at a time.' using errcode = 'P0001'; end if;
  for x in select * from jsonb_array_elements(p -> 'lines') loop
    begin v_on := (x ->> 'on')::date; v_cents := (x ->> 'cents')::bigint; exception when others then raise exception 'A line could not be read. Use date, description, amount.' using errcode = 'P0001'; end;
    if v_cents = 0 or v_on > current_date + 1 then raise exception 'A line has no amount or a date in the future.' using errcode = 'P0001'; end if;
    v_desc := left(btrim(coalesce(x ->> 'text', '')), 300);
    v_fp := v_on || '|' || v_cents || '|' || lower(v_desc);
    v_n := coalesce((v_seen ->> v_fp)::integer, 0) + 1;
    v_seen := v_seen || jsonb_build_object(v_fp, v_n);
    insert into app.bank_line (line_on, amount_cents, description, fingerprint, added_by)
    values (v_on, v_cents, v_desc, encode(sha256(convert_to(v_fp || '|' || v_n, 'UTF8')), 'hex'), p_staff)
    on conflict (fingerprint) do nothing returning id into v_id;
    if v_id is null then v_skipped := v_skipped + 1; continue; end if;
    v_added := v_added + 1;
    v_c := app.recon_candidates(v_id);
    -- matched at once only when one candidate is within 3 days; otherwise a person picks
    if jsonb_array_length(v_c) = 1 and abs((v_c -> 0 ->> 'days')::integer) <= 3 then
      update app.bank_line set status = 'matched', match_kind = v_c -> 0 ->> 'kind', match_id = (v_c -> 0 ->> 'id')::uuid, note = 'Matched on paste', matched_at = now(), matched_by = p_staff where id = v_id;
      v_matched := v_matched + 1;
    end if;
  end loop;
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true, 'added', v_added, 'skipped', v_skipped, 'matched', v_matched);
end $$;

create function app.bank_line_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.bank_line; v_kind text := p ->> 'kind'; v_id uuid;
begin
  select * into l from app.bank_line where id = (p ->> 'id')::uuid for update;
  if l.id is null then raise exception 'That bank line was not found.' using errcode = 'P0001'; end if;
  if p ->> 'what' = 'reopen' then
    update app.bank_line set status = 'open', match_kind = null, match_id = null, note = null, matched_at = null, matched_by = null where id = l.id;
  elsif l.status <> 'open' then raise exception 'That line is already settled. Reopen it first.' using errcode = 'P0001';
  elsif p ->> 'what' = 'match' then
    -- the pick is one of the line's candidates ('kind:id'), checked again here
    v_kind := split_part(coalesce(p ->> 'pick', ''), ':', 1);
    begin v_id := split_part(p ->> 'pick', ':', 2)::uuid; exception when others then v_id := null; end;
    if v_id is null or not exists (select 1 from jsonb_array_elements(app.recon_candidates(l.id)) c where c ->> 'kind' = v_kind and (c ->> 'id')::uuid = v_id) then
      raise exception 'Pick one of the matches listed for this line.' using errcode = 'P0001';
    end if;
    update app.bank_line set status = 'matched', match_kind = v_kind, match_id = v_id, note = nullif(left(btrim(p ->> 'note'), 500), ''), matched_at = now(), matched_by = p_staff where id = l.id;
  elsif p ->> 'what' in ('card_deposit', 'other') then
    if coalesce(length(btrim(p ->> 'note')), 0) < 3 then raise exception 'Write a note that says what this money is.' using errcode = 'P0001'; end if;
    update app.bank_line set status = case when p ->> 'what' = 'other' then 'ignored' else 'matched' end, match_kind = p ->> 'what', note = left(btrim(p ->> 'note'), 500), matched_at = now(), matched_by = p_staff where id = l.id;
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;

create function app.recon_view() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with net as (
    select reference, sum(captured_cents - refunded_cents) cents from app.payment where kind in ('charge', 'manual') and status = 'succeeded' group by reference),
  bank_to as (select max(line_on) d from app.bank_line)
  select jsonb_build_object(
    'open_lines', (select count(*) from app.bank_line where status = 'open'),
    'bank_to', (select d from bank_to),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'line_on', l.line_on, 'amount_cents', l.amount_cents, 'description', l.description, 'status', l.status,
        'match_kind', l.match_kind, 'note', l.note, 'candidates', case when l.status = 'open' then app.recon_candidates(l.id) else '[]'::jsonb end,
        'matched', case l.match_kind when 'payment' then (select 'Payment on ' || reference from app.payment where id = l.match_id) when 'refund' then (select 'Refund on ' || reference from app.payment where id = l.match_id)
          when 'distributor_payout' then (select 'Payout to ' || d.name from app.distributor_payout o join app.distributor d on d.id = o.distributor_id where o.id = l.match_id)
          when 'referral_payout' then (select 'Payout to ' || r.business_name from app.referral_payout o join app.referral_partner r on r.id = o.partner_id where o.id = l.match_id)
          when 'card_deposit' then 'Card deposit' when 'other' then 'Not platform money' end) order by l.status = 'open' desc, l.line_on desc, l.created_at desc)
      from (select * from app.bank_line order by status = 'open' desc, line_on desc limit 300) l), '[]'::jsonb),
    'owing', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status, 'total_cents', b.quote_cents + coalesce(b.tax_cents, 0), 'paid_cents', coalesce(n.cents, 0),
        'owed_cents', b.quote_cents + coalesce(b.tax_cents, 0) - coalesce(n.cents, 0), 'run_date', r.run_date) order by r.run_date nulls last)
      from app.slot_booking b left join net n on n.reference = b.number left join app.run r on r.id = b.run_id
      where b.status in ('booked', 'artwork_ok', 'printed', 'delivered') and b.quote_cents > 0 and b.quote_cents + coalesce(b.tax_cents, 0) > coalesce(n.cents, 0)), '[]'::jsonb),
    'overpaid', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'number', b.number, 'status', b.status, 'total_cents', b.quote_cents + coalesce(b.tax_cents, 0), 'paid_cents', n.cents,
        'extra_cents', n.cents - b.quote_cents - coalesce(b.tax_cents, 0)) order by b.number)
      from app.slot_booking b join net n on n.reference = b.number where b.status <> 'cancelled' and n.cents > coalesce(b.quote_cents, 0) + coalesce(b.tax_cents, 0)), '[]'::jsonb),
    'cancelled_kept', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'number', b.number, 'kept_cents', n.cents) order by b.updated_at desc)
      from app.slot_booking b join net n on n.reference = b.number where b.status = 'cancelled' and n.cents > 0), '[]'::jsonb),
    'unclaimed', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'reference', p.reference, 'kind', p.kind, 'cents', p.captured_cents, 'on', p.created_at) order by p.created_at desc)
      from app.payment p where p.kind in ('charge', 'manual') and p.status = 'succeeded' and not exists (select 1 from app.slot_booking b where b.number = p.reference)), '[]'::jsonb),
    'unlinked', (select count(*) from app.payment_unlinked where resolved_at is null),
    'ledger_on', app.setting_bool('ledger_on'),
    'not_posted', case when app.setting_bool('ledger_on') then (select count(*) from app.payment x where x.kind in ('charge', 'manual') and x.status = 'succeeded' and x.captured_cents > 0
      and x.updated_at < now() - interval '1 hour' and not exists (select 1 from app.journal j where j.source_key = 'pay:' || x.id)) else 0 end,
    'ledger_failed', (select count(*) from app.todo where kind = 'ledger_failed' and done_at is null),
    'not_on_bank', case when (select d from bank_to) is null then '[]'::jsonb else coalesce((select jsonb_agg(m order by m ->> 'on') from (
      select jsonb_build_object('kind', 'payment', 'label', 'Payment taken by hand on ' || p.reference, 'cents', p.captured_cents, 'on', (p.created_at at time zone 'America/Toronto')::date) m
      from app.payment p where p.kind = 'manual' and p.status = 'succeeded' and (p.created_at at time zone 'America/Toronto')::date <= (select d from bank_to) - 5
        and not exists (select 1 from app.bank_line x where x.match_kind = 'payment' and x.match_id = p.id)
      union all select jsonb_build_object('kind', 'distributor_payout', 'label', 'Payout to ' || d.name, 'cents', -o.amount_cents, 'on', o.paid_on)
      from app.distributor_payout o join app.distributor d on d.id = o.distributor_id where o.status = 'paid' and o.paid_on <= (select d from bank_to) - 5
        and not exists (select 1 from app.bank_line x where x.match_kind = 'distributor_payout' and x.match_id = o.id)
      union all select jsonb_build_object('kind', 'referral_payout', 'label', 'Payout to ' || r.business_name, 'cents', -o.amount_cents, 'on', o.paid_on)
      from app.referral_payout o join app.referral_partner r on r.id = o.partner_id where o.status = 'paid' and o.paid_on <= (select d from bank_to) - 5
        and not exists (select 1 from app.bank_line x where x.match_kind = 'referral_payout' and x.match_id = o.id)) q), '[]'::jsonb) end,
    'distributors_owed', jsonb_build_object(
      'drops_cents', (select coalesce(sum(amount_cents), 0) from app.distributor_drop where status = 'confirmed'),
      'books_cents', (select coalesce(sum(credit_cents - debit_cents), 0) from app.journal_line where account_code = '2000' and party_id in (select id from app.distributor)))) $$;

revoke all on function app.recon_candidates(uuid), app.bank_lines_add(jsonb, uuid), app.bank_line_act(jsonb, uuid), app.recon_view() from public, anon, authenticated;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$'distributor_payout_prepare', 'distributor_payout_cancel')$o$,
  $n$'distributor_payout_prepare', 'distributor_payout_cancel', 'bank_lines_add', 'bank_line_act')$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$when 'staff_read:todos' then return app.staff_todos();$o$,
  $n$when 'staff_read:todos' then return app.staff_todos();
    when 'staff_read:reconciliation', 'staff_do:bank_lines_add', 'staff_do:bank_line_act' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
      return case p_name when 'reconciliation' then app.recon_view() when 'bank_lines_add' then app.bank_lines_add(p, p_staff) else app.bank_line_act(p, p_staff) end;$n$);

update app.schema_marker set version = 57, applied_at = now();
