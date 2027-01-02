-- 0194 The database part of the staff tools (almash REQ-046, REQ-141). See docs/changes/2027-01-02-0194_staff_tools.md.
-- The hub reads what a person wrote and how hot the lead is; an old hot lead is never cut off the list; the To do of a waiting
-- chat says their last three messages; a salesperson reads their own tips. Test: db/tests/99_zz_staff_tools.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;

-- 1. In their own words, on one line and at most 500 characters; without any, what they asked for.
create function app._booking_words(b app.slot_booking) returns text language sql stable set search_path = app, pg_temp as $$
  select coalesce(nullif(left(btrim(regexp_replace(b.message, '\s+', ' ', 'g')), 500), ''),
    (select 'Asked for: ' || left(concat_ws(', ', t.name, a.name, 'for ' || nullif(btrim(b.service), ''), to_char(b.quantity, 'FM999,999,999') || ' doors', 'run ' || to_char(r.run_date, 'Mon FMDD')), 480)
       from app.slot_type t left join app.area a on a.id = b.area_id left join app.run r on r.id = b.run_id where t.id = b.slot_type_id)) $$;
create function app._lead_words(l app.lead) returns text language sql stable set search_path = app, pg_temp as $$
  select coalesce(nullif(left(btrim(regexp_replace(l.message, '\s+', ' ', 'g')), 500), ''), case when l.wants = 'deliver' then 'Wants to deliver for us' end,
    (select app._booking_words(b) from app.slot_booking b where b.lead_id = l.id order by b.created_at desc limit 1)) $$;
revoke all on function app._booking_words(app.slot_booking), app._lead_words(app.lead) from public, anon, authenticated;

-- The two feeds get the words, and a lead its heat (app.lead_heat, the one rule). A lead opens its own row, not the list.
do $do$
declare v text := pg_get_viewdef('internal_api.leads'::regclass); w text := pg_get_viewdef('internal_api.orders'::regclass);
  v_from text := E'\n   FROM app.lead l;'; w_from text := E'\n   FROM ((app.slot_booking b'; v_url text := $u$'/staff/leads'::text AS url$u$;
begin
  if position(v_from in v) = 0 or position(w_from in w) = 0 or position(v_url in v) = 0 then raise exception 'a hub feed is not the one this was written for'; end if;
  v := replace(v, v_url, $u$('/staff/leads?on='::text || id) AS url$u$);
  execute 'create or replace view internal_api.leads with (security_invoker = true) as' || replace(v, v_from, $n$, app._lead_words(l.*) AS message, (app.lead_heat(l.*) ->> 'score')::integer AS heat$n$ || v_from);
  execute 'create or replace view internal_api.orders with (security_invoker = true) as' || replace(w, w_from, $n$, app._booking_words(b.*) AS message$n$ || w_from);
end $do$;

-- 2. The list stops at 200 rows: of the open leads the hottest are in it, however old they are.
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, 'on s.id = l.owner_id where app.lead_seen(l.owner_id)', 'on s.id = l.owner_id cross join lateral (select app.lead_heat(l) as h offset 0) hh where app.lead_seen(l.owner_id)');
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, 'else 2 end, l.created_at desc limit 200', $n$else 2 end, (hh.h ->> 'score')::integer desc, l.created_at desc limit 200$n$);
select pg_temp.patch_fn('app.staff_leads()'::regprocedure, 'select app.lead_heat(l) as h, jsonb_build_object', 'select hh.h, jsonb_build_object');

-- 4. "hello?" after a question no longer hides the question: the last three messages of one day, oldest first (kit reply-words-all).
-- Each message is cut on its own, to 120 characters, so long older ones never push the newest off the end.
create or replace function app.reply_todo_words() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  with w as (
    select t.id, '/staff/chat?c=' || c.ref as url, 'They wrote: ' || nullif(m.body, '') as detail
      from app.todo t
      cross join lateral (select case when split_part(t.source, ':', 3) ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then split_part(t.source, ':', 3)::uuid end as ref) c
      left join lateral (select string_agg(case when length(y.body) > 120 then left(y.body, 117) || '...' else y.body end, ' / ' order by y.id) as body
                           from (select x.id, x.at as created_at, max(x.at) over () as last, btrim(regexp_replace(x.body, '\s+', ' ', 'g')) as body from app.chat_message x
                                  where x.conversation_id = c.ref and x.sender = 'visitor' order by x.id desc limit 3) y
                          where y.body <> '' and y.created_at > y.last - interval '1 day') m on true
     where t.done_at is null and t.source like 'reply_unanswered:chat:%' and c.ref is not null
       -- a To do that others were joined into keeps its own words
       and coalesce(jsonb_array_length(nullif(to_jsonb(t) -> 'merged', 'null')), 0) = 0)
  update app.todo t set url = w.url, detail = coalesce(w.detail, t.detail) from w
   where t.id = w.id and (t.url is distinct from w.url or (w.detail is not null and t.detail is distinct from w.detail));
  get diagnostics n = row_count;
  return n;
end $$;

-- A salesperson's own tips: what is owed, each tip with their part of it, and what was sent. Own rows only.
create function app.my_tips(p_staff uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('mine', true, 'on', app.setting_bool('tips_on', true), 'sales_share_bp', app.setting_int('tip_sales_share_bp', 5000),
    'owed_cents', (select coalesce(sum(x.amount_cents), 0) from app.tip_share x where x.staff_id = p_staff and x.status = 'owed'),
    'tips', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'booking_id', q.booking_id, 'number', q.number, 'paid_at', q.paid_at, 'cents', q.cents) order by q.paid_at desc) from (
      select t.id, t.booking_id, b.number, t.paid_at, sum(x.amount_cents)::bigint as cents from app.tip_share x join app.tip t on t.id = x.tip_id join app.slot_booking b on b.id = t.booking_id
       where x.staff_id = p_staff group by t.id, b.number having sum(x.amount_cents) <> 0 order by t.paid_at desc limit 100) q), '[]'::jsonb),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'amount_cents', o.amount_cents, 'method', o.method, 'reference', o.reference, 'paid_on', o.paid_on) order by o.paid_on desc, o.created_at desc)
      from (select * from app.tip_payout where staff_id = p_staff order by created_at desc limit 50) o), '[]'::jsonb)) $$;
revoke all on function app.my_tips(uuid) from public, anon, authenticated;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_read:tips', 'staff_do:tip_manual'$o$, $n$    when 'staff_read:my_tips' then
      if v_role not in ('admin', 'sales') and not v_owner then raise exception 'This is for Sales and administrators.' using errcode = '42501'; end if;
      return app.my_tips(p_staff);
    when 'staff_read:tips', 'staff_do:tip_manual'$n$);

update app.schema_marker set version = 194, applied_at = now();
