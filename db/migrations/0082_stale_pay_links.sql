-- A card link opened before the amount changed is closed: a part payment recorded by hand, or a price that moved (a code, a
-- run, a campaign that grew), left the old link payable at the old amount. The advertiser presses Pay again for a new one.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.pay_links_follow(p_booking uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.payment_request r set status = 'canceled' from app.slot_booking b
  where b.id = p_booking and r.reference = b.number and r.status = 'open' and r.kind = 'charge' and r.amount_cents <> app.booking_balance(b.id) $$;
revoke all on function app.pay_links_follow(uuid) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.quote_reprice(uuid)'::regprocedure, $o$app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer
  where id = b.id;$o$, $n$app.setting_int('tax_rate_bp', 1300) / 10000.0)::integer
  where id = b.id;
  perform app.pay_links_follow(b.id);$n$);
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $o$  if app.booking_balance(b.id) = 0 then$o$, $n$  perform app.pay_links_follow(b.id);
  if app.booking_balance(b.id) = 0 then$n$);

-- Money taken on a link that had already closed (the card form was open at that moment) is recorded and books the slot, never
-- left out. The booking is locked before the link, the order every other money path uses.
select pg_temp.patch_fn('app.payreq_settle(uuid, jsonb)'::regprocedure, $o$  select * into r from app.payment_request where id = p_id for update;$o$,
  $n$  perform 1 from app.slot_booking where number = (select reference from app.payment_request where id = p_id) for update;
  select * into r from app.payment_request where id = p_id for update;$n$);
select pg_temp.patch_fn('app.payreq_settle(uuid, jsonb)'::regprocedure, $o$  if r.status <> 'open' then return$o$,
  $n$  if r.status in ('canceled', 'expired') and r.kind = 'charge' and p_intent ->> 'status' = 'succeeded' then
    r.intent_id := coalesce(r.intent_id, p_intent ->> 'id');
  elsif r.status <> 'open' then return$n$);
-- What the webhook asks before it takes the money: a closed link is let go, not captured.
create function app.payreq_status(p_id uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when status = 'open' and expires_at <= now() then 'expired' else status end from app.payment_request where id = p_id $$;
revoke all on function app.payreq_status(uuid) from public, anon, authenticated;
grant execute on function app.payreq_status(uuid) to service_role;
update app.schema_marker set version = 82, applied_at = now();
