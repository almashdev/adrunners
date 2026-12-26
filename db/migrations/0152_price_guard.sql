-- 0152 A typed slot price is checked before the advertiser sees it (REQ-112).
-- Fault: Sales could type 50 for 500 on a quote or a booked slot, and the advertiser got it at once.
--   More than price_drop_max_pct below the website's own estimate, or below the price the slot has, needs an Admin.
--   Bundle, code and repeat savings are not counted: discount_cap_bp limits them.
-- Test: db/tests/99_zzzz_price_guard.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('price_drop_max_pct', '30', 'Largest price cut staff give alone, in percent. More than this below the estimate or the price of a slot needs an Admin', 'pricing', false);

-- p_from: what the price is compared with (null: nothing to compare)
create function app.price_drop_check(p_new bigint, p_from bigint) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_pct integer := app.setting_int('price_drop_max_pct', 30);
begin
  if p_from > 0 and (p_from - p_new) * 100 > p_from * v_pct and coalesce(current_setting('app.staff_role', true), '') <> 'admin' then
    raise exception 'That is % below %. A price more than % percent lower needs an Admin. Check the amount or ask one.', app.money_text(p_from - p_new), app.money_text(p_from), v_pct using errcode = 'P0001';
  end if;
end $$;
revoke execute on function app.price_drop_check(bigint, bigint) from public, anon, authenticated, service_role;

-- the highest of: the present price, the website's estimate and the price before each change since an Admin last set it
-- (without its tax): several small cuts count as one
create function app.slot_price_from(b app.slot_booking) returns bigint language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(b.base_cents::bigint, b.estimate_cents::bigint, case when jsonb_typeof(b.config -> 'total') = 'number' then round((b.config ->> 'total')::numeric * 100)::bigint end,
    (select max(c.from_cents) * 10000 / (10000 + app.setting_int('tax_rate_bp', 1300)) - coalesce(b.late_cents, 0) from app.price_change c where c.booking_id = b.id
      and c.created_at > coalesce((select max(a.created_at) from app.price_change a join app.staff s on s.id = a.by_staff and (s.role = 'admin' or s.owner) where a.booking_id = b.id), '-infinity'))) $$;
revoke execute on function app.slot_price_from(app.slot_booking) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $o$  if b.run_id is null then raise exception 'Pick a run$o$,
  $n$  if v_cents < coalesce(b.base_cents, b.estimate_cents) then perform app.price_drop_check(v_cents, app.slot_price_from(b)); end if;
  if b.run_id is null then raise exception 'Pick a run$n$);

select pg_temp.patch_fn('app.price_change_save(jsonb)'::regprocedure, $o$  if length(coalesce(v_reason, '')) < 3 then$o$,
  $n$  if v_base < b.base_cents then perform app.price_drop_check(v_base, app.slot_price_from(b)); end if;
  if length(coalesce(v_reason, '')) < 3 then$n$);

select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, $o$      v_cmp := b.campaign_id;$o$,
  $n$      if v_price < coalesce(b.base_cents, b.quote_cents) then perform app.price_drop_check(v_price, app.slot_price_from(b)); end if;
      v_cmp := b.campaign_id;$n$);

update app.schema_marker set version = 152, applied_at = now();
