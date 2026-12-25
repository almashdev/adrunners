-- The staff desk: what to do next for each role, this week's runs and the numbers of the last 30 days beside the 30 before,
-- and the counts the menu shows. Everything is worked out when it is read; each row carries the page that answers it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.staff_desk(p_staff uuid, p_role text) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_today date := (now() at time zone 'America/Toronto')::date;
  v_sales boolean := p_role in ('admin', 'sales'); v_ops boolean := p_role in ('admin', 'ops'); v_fin boolean := p_role in ('admin', 'finance'); v_admin boolean := p_role = 'admin';
  v_next jsonb; v_more integer; v_runs jsonb; v_n jsonb;
begin
  with k(rank, kind, title, detail, url, at, due) as (
    select 1, 'refund', 'Decide a refund of ' || to_char(a.amount_cents / 100.0, 'FM$999,990.00'), b.number || coalesce(', ' || a.reason, ''), '/staff/approvals', a.created_at, null::date from app.refund_ask a join app.slot_booking b on b.id = a.booking_id where v_admin and a.status = 'waiting'
    union all select 1, 'dispute', 'Answer a card dispute of ' || to_char(d.amount_cents / 100.0, 'FM$999,990.00'), null, '/staff/disputes/' || d.dispute_id, d.updated_at, (d.evidence_due_at at time zone 'America/Toronto')::date from app.payment_dispute d where v_fin and d.status in ('needs_response', 'warning_needs_response')
    union all select 2, 'request', 'Answer ' || b.number || ' from ' || coalesce(ad.business_name, ad.contact_name, 'a new business'), concat_ws(', ', a.name, to_char(r.run_date, 'Mon FMDD') || ' run', to_char(b.quantity, 'FM999,999') || ' doors'), '/staff/bookings/' || b.id, b.created_at, null
      from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id where v_sales and b.status = 'requested'
    union all select 2, 'change', app.change_words(c.kind) || ' asked on ' || b.number, c.note, '/staff/bookings/' || b.id, c.created_at, null from app.change_ask c join app.slot_booking b on b.id = c.booking_id where (v_sales or v_ops) and c.status = 'waiting'
    union all select 3, 'lead', 'Call ' || coalesce(l.business_name, l.name, l.email, 'a new lead'), (select string_agg(w, ', ') from jsonb_array_elements_text(h.h -> 'why') w), '/staff/leads#lead-' || l.id, l.created_at, null
      from app.lead l cross join lateral (select app.lead_heat(l) h) h where v_sales and l.status = 'new' and app.lead_seen(l.owner_id) and l.created_at > now() - interval '30 days' and l.kind <> 'slot_request' and (h.h ->> 'score')::integer >= 35
    union all select 3, 'message', 'Reply to ' || (x ->> 'name'), x ->> 'preview', x ->> 'url', (x ->> 'waiting_since')::timestamptz, null from jsonb_array_elements(app.unanswered_list() -> 'rows') x where (v_sales or v_ops) and x ->> 'kind' <> 'lead'
    union all select 3, 'quote', 'Quote about to expire: ' || b.number, coalesce(ad.business_name, ad.contact_name), '/staff/bookings/' || b.id || '?tab=money', b.quote_sent_at, (b.quote_expires_at at time zone 'America/Toronto')::date
      from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id where v_sales and b.status = 'quoted' and b.quote_expires_at between now() and now() + interval '3 days'
    union all select 4, case when b.artwork_status = 'missing' then 'artwork' else 'proof' end, case when b.artwork_status = 'missing' then 'Get the artwork for ' when b.proof_status = 'changes' then 'Fix the proof for ' else 'Send the proof for ' end || b.number,
        concat_ws(', ', ad.business_name, a.name || ' run ' || to_char(r.run_date, 'Mon FMDD')), '/staff/bookings/' || b.id || '?tab=artwork', b.created_at, r.run_date - app.setting_int('artwork_deadline_days', 10)
      from app.slot_booking b join app.advertiser ad on ad.id = b.advertiser_id join app.run r on r.id = b.run_id join app.area a on a.id = r.area_id
      where (v_ops or v_sales) and b.status = 'booked' and r.status = 'planned' and r.run_date <= v_today + app.setting_int('artwork_deadline_days', 10) + 14 and not app.booking_ready(b) and b.proof_status <> 'sent'
    union all select 2, 'print_late', o.number || ' is late', s.name, '/staff/print/' || o.id, o.sent_at, o.due_on from app.print_order o join app.supplier s on s.id = o.supplier_id where v_ops and app.print_is_late(o)
    union all select 3, 'print_cost', 'Agree the print cost of ' || o.number, s.name || ', ' || to_char(o.cost_cents / 100.0, 'FM$999,990.00') || ' before tax', '/staff/print/' || o.id, o.accepted_at, null from app.print_order o join app.supplier s on s.id = o.supplier_id where v_ops and o.status = 'accepted' and o.agreed_at is null
    union all select 4, 'print', 'Send the ' || a.name || ' run to the printer', c.n || ' booked, run ' || to_char(r.run_date, 'Mon FMDD'), '/staff/runs/' || r.id, r.created_at, r.run_date - app.setting_int('print_due_days', 3)
      from app.run r join app.area a on a.id = r.area_id cross join lateral (select count(*) n from app.slot_booking b where b.run_id = r.id and b.status in ('booked', 'artwork_ok')) c
      where v_ops and r.status = 'planned' and c.n > 0 and r.run_date between v_today and v_today + app.setting_int('artwork_deadline_days', 10)
    union all select 4, 'drop', 'Check the doors delivered by ' || d.name, x.doors || ' doors on ' || to_char(x.drop_on, 'Mon FMDD'), '/staff/distributors/' || d.id, x.created_at, null from app.distributor_drop x join app.distributor d on d.id = x.distributor_id where v_ops and x.status = 'recorded'
    union all select 2, 'incident', 'Resolve an incident: ' || replace(i.kind, '_', ' '), left(i.body, 120), '/staff/incidents', i.created_at, null from app.incident i where v_ops and i.status = 'open'
    union all select 4, 'bill', 'Pay ' || s.name || ' for ' || o.number, to_char((b.amount_cents + b.tax_cents) / 100.0, 'FM$999,990.00'), '/staff/bills', b.created_at, b.due_on from app.supplier_bill b join app.supplier s on s.id = b.supplier_id join app.print_order o on o.id = b.order_id where v_admin and b.status = 'to_pay' and b.due_on <= v_today + 7
    union all select 3, 'payout', 'Send the payout to ' || d.name, to_char(o.amount_cents / 100.0, 'FM$999,990.00'), '/staff/distributors/' || d.id, o.created_at, null from app.distributor_payout o join app.distributor d on d.id = o.distributor_id where v_admin and o.status = 'prepared'
    union all select 3, 'payout', 'Send the referral payout to ' || q.business_name, to_char(o.amount_cents / 100.0, 'FM$999,990.00'), '/staff/referral-partners/' || q.id, o.created_at, null from app.referral_payout o join app.referral_partner q on q.id = o.partner_id where v_admin and o.status = 'prepared'
    union all select 4, 'pay_drops', 'Prepare the payout for ' || d.name, to_char(sum(x.amount_cents) / 100.0, 'FM$999,990.00') || ' confirmed', '/staff/distributors/' || d.id, min(x.confirmed_at), null from app.distributor_drop x join app.distributor d on d.id = x.distributor_id
      where v_fin and x.status = 'confirmed' and x.payout_id is null and x.amount_cents > 0 group by d.id
    union all select 4, 'referral', 'Approve a referral fee for ' || q.business_name, to_char(e.amount_cents / 100.0, 'FM$999,990.00'), '/staff/referral-partners/' || q.id, e.created_at, null from app.referral_earning e join app.referral_partner q on q.id = e.partner_id where v_fin and e.status = 'pending_approval'
    union all select 5, 'alert', a.title, a.body, coalesce(a.url, '/staff/alerts'), a.created_at, null from app.alert a where a.staff_id = p_staff and a.read_at is null and a.tier = 'urgent' and a.created_at > now() - interval '7 days'
  ), u as (select distinct on (url, title) * from k order by url, title, rank),
  n as (select u.*, row_number() over (partition by kind order by due nulls last, at) as rn, count(*) over (partition by kind) as many, count(*) over () as total from u),
  -- a page is listed once: an alert about a booking already on the list adds nothing
  s as (select * from n where rn <= 3 and not (kind = 'alert' and exists (select 1 from n x where x.kind <> 'alert' and split_part(x.url, '?', 1) = split_part(n.url, '?', 1))) order by (due is not null and due < v_today) desc, rank, due nulls last, at limit 12)
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'detail', detail, 'url', url, 'at', at, 'due', due, 'late', coalesce(due < v_today, false), 'more', case when rn = 3 then greatest(many - 3, 0) else 0 end)
      order by (due is not null and due < v_today) desc, rank, due nulls last, at), '[]'), coalesce(max(total), 0) - count(*) into v_next, v_more from s;

  -- this week's runs; when there are none, the next four
  with w as (select r.*, r.run_date <= v_today + 6 as this_week from app.run r where r.status not in ('done', 'skipped') and r.run_date >= v_today - case when r.status = 'planned' then 0 else 14 end order by r.run_date limit 40),
  c as (select w.*, exists (select 1 from w x where x.this_week) as any_week from w), t as (select * from c where this_week or not any_week order by run_date, id limit 8)
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'area', a.name, 'run_date', t.run_date, 'status', t.status, 'capacity', t.capacity, 'booked', t.capacity - app.run_open_slots(t.id), 'this_week', t.this_week, 'unready', cardinality(app.run_unready(t.id))) order by t.run_date, a.name), '[]')
    into v_runs from t join app.area a on a.id = t.area_id;

  with d as (select now() - interval '30 days' a, now() - interval '60 days' b), m(o, key, label, unit, url, cur, prev) as (
    select 1, 'money', 'Money received', 'cents', '/staff/accounting', (select coalesce(sum(y.captured_cents), 0) from app.payment y, d where y.kind in ('charge', 'manual') and y.status = 'succeeded' and y.created_at > d.a),
      (select coalesce(sum(y.captured_cents), 0) from app.payment y, d where y.kind in ('charge', 'manual') and y.status = 'succeeded' and y.created_at > d.b and y.created_at <= d.a) where v_fin
    union all select 2, 'refunds', 'Refunded', 'cents', '/staff/accounting', (select coalesce(sum(y.amount_cents), 0) from app.payment y, d where y.kind = 'refund' and y.status = 'succeeded' and y.created_at > d.a),
      (select coalesce(sum(y.amount_cents), 0) from app.payment y, d where y.kind = 'refund' and y.status = 'succeeded' and y.created_at > d.b and y.created_at <= d.a) where p_role = 'finance'
    union all select 3, 'booked', 'Slots booked', 'count', '/staff/bookings?status=booked', (select count(*) from app.status_history h, d where h.entity = 'slot_booking' and h.to_status = 'booked' and h.at > d.a),
      (select count(*) from app.status_history h, d where h.entity = 'slot_booking' and h.to_status = 'booked' and h.at > d.b and h.at <= d.a)
    union all select 4, 'requests', 'Slot requests', 'count', '/staff/bookings', (select count(*) from app.slot_booking x, d where x.created_at > d.a), (select count(*) from app.slot_booking x, d where x.created_at > d.b and x.created_at <= d.a) where v_sales or p_role = 'ops'
    union all select 5, 'leads', 'New leads', 'count', '/staff/leads', (select count(*) from app.lead x, d where x.created_at > d.a and x.status <> 'spam'), (select count(*) from app.lead x, d where x.created_at > d.b and x.created_at <= d.a and x.status <> 'spam') where v_sales
    union all select 6, 'doors', 'Doors delivered', 'count', '/staff/distributors', (select coalesce(sum(x.doors), 0) from app.distributor_drop x where x.status in ('confirmed', 'paid') and x.drop_on > v_today - 30),
      (select coalesce(sum(x.doors), 0) from app.distributor_drop x where x.status in ('confirmed', 'paid') and x.drop_on > v_today - 60 and x.drop_on <= v_today - 30) where v_ops
    union all select 7, 'visitors', 'Website visitors', 'count', '/staff/visitors', (select count(distinct x.visitor) from app.visitor_signal x, d where x.at > d.a), (select count(distinct x.visitor) from app.visitor_signal x, d where x.at > d.b and x.at <= d.a) where v_sales)
  select coalesce(jsonb_agg(jsonb_build_object('key', key, 'label', label, 'unit', unit, 'url', url, 'now', cur, 'before', prev) order by o), '[]') into v_n from m;
  return jsonb_build_object('next', v_next, 'more', greatest(v_more, 0), 'runs', v_runs, 'numbers', v_n);
end $$;

/* what waits behind each menu page, as {page: count}; a page with nothing waiting is left out */
create function app.staff_nav_counts(p_staff uuid, p_role text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_object_agg(href, n), '{}') from (
    select '/staff/bookings' as href, (select count(*) from app.slot_booking where status = 'requested') as n
    union all select '/staff/leads', (select count(*) from app.lead where status = 'new' and app.lead_seen(owner_id))
    union all select '/staff/todos', (select count(*) from app.todo where done_at is null and (snoozed_until is null or snoozed_until < now()) and (role is null or p_role = 'admin' or role = p_role))
    union all select '/staff/unanswered', (select jsonb_array_length(app.unanswered_list() -> 'rows')) where p_role in ('admin', 'sales', 'ops')
    union all select '/staff/alerts', (select count(*) from app.alert where staff_id = p_staff and read_at is null)
    union all select '/staff/approvals', (select count(*) from app.refund_ask where status = 'waiting') + (select count(*) from app.change_ask where status = 'waiting')
    union all select '/staff/chat', (select count(*) from app.chat_conversation where status = 'waiting')
    union all select '/staff/phone', (select count(*) from app.phone_thread where unread > 0)
    union all select '/staff/incidents', (select count(*) from app.incident where status = 'open')
    union all select '/staff/distributors', (select count(*) from app.distributor_drop where status = 'recorded') where p_role in ('admin', 'ops', 'finance')
    union all select '/staff/print', (select count(*) from app.print_order o where (o.status = 'accepted' and o.agreed_at is null) or app.print_is_late(o)) where p_role in ('admin', 'ops', 'finance')
    union all select '/staff/bills', (select count(*) from app.supplier_bill where status = 'to_pay') where p_role in ('admin', 'finance')
    union all select '/staff/disputes', (select count(*) from app.payment_dispute where status in ('needs_response', 'warning_needs_response')) where p_role in ('admin', 'finance')
    union all select '/staff/bug-reports', (select count(*) from app.bug_report where status = 'new') where p_role = 'admin'
  ) q where n > 0 $$;

revoke all on function app.staff_desk(uuid, text), app.staff_nav_counts(uuid, text) from public, anon, authenticated;
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$'run_date', r.run_date,$o$, $n$'run_date', r.run_date, 'run_status', r.status, 'artwork_due', r.run_date - app.setting_int('artwork_deadline_days', 10),$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_read:overview' then$o$,
  $n$when 'staff_read:desk' then return app.staff_desk(p_staff, case when v_owner then 'admin' else v_role end);
    when 'staff_read:nav_counts' then return app.staff_nav_counts(p_staff, case when v_owner then 'admin' else v_role end);
    when 'staff_read:overview' then$n$);

update app.schema_marker set version = 96, applied_at = now();
