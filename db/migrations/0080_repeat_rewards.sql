-- Repeat advertisers save (REQ-056): paid slots in the last 12 months set a saving on every new quote, by itself. The
-- larger of this saving and a promo code counts, after the bundle saving and inside the same cap. New here, in the
-- shape of the client rewards other builds have; one step list in the settings, no points.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values
  ('reward_on',    'true',                   'Repeat advertisers save on every new quote',                                                                   'pricing', true),
  ('reward_tiers', '[[3, 500], [6, 800]]',   'Repeat advertiser saving: [paid slots in the last 12 months, saving in hundredths of a percent (3000 at most)]', 'pricing', true)
on conflict (key) do nothing;

alter table app.slot_booking add column reward_cents integer not null default 0 check (reward_cents >= 0),
  add column reward_bp integer not null default 0 check (reward_bp between 0 and 3000);

-- The steps from the settings, lowest first. A step typed wrong is left out, so a typing slip never stops a quote.
create function app.reward_steps() returns table (runs integer, bp integer) language sql stable security definer set search_path = app, pg_temp as $$
  select (e ->> 0)::integer, least((e ->> 1)::integer, 3000) from app.setting s, jsonb_array_elements(case when jsonb_typeof(s.value) = 'array' then s.value else '[]' end) e
  where s.key = 'reward_tiers' and app.setting_bool('reward_on', true) and jsonb_typeof(e) = 'array' and e ->> 0 ~ '^[1-9][0-9]{0,3}$' and e ->> 1 ~ '^[1-9][0-9]{0,4}$'
  order by 1 $$;
create function app.reward_runs(p_advertiser uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select count(*)::integer from app.slot_booking where advertiser_id = p_advertiser and paid_at > now() - interval '12 months' and status <> 'cancelled' $$;
-- Where an advertiser stands, for their account and for staff. Null when the saving is off.
create function app.reward_status(p_advertiser uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select 1 from app.reward_steps()) then (
    select jsonb_build_object('runs', n.runs, 'bp', coalesce((select max(bp) from app.reward_steps() where runs <= n.runs), 0),
      'next_runs', x.runs, 'next_bp', x.bp)
    from (select app.reward_runs(p_advertiser) as runs) n
    left join lateral (select s.runs, s.bp from app.reward_steps() s
      where s.runs > n.runs and s.bp > coalesce((select max(bp) from app.reward_steps() where runs <= n.runs), 0) order by s.runs limit 1) x on true) end $$;

-- The saving is fixed when staff send a quote (or approve an extra run) and stays for the life of that quote: paying
-- another slot, a run growing old or a changed setting never moves a price the advertiser has already been sent.
create function app.reward_bp(p_advertiser uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app.reward_status(p_advertiser) ->> 'bp')::integer, 0) $$;
select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $o$estimate_cents = v_cents,$o$, $n$estimate_cents = v_cents, reward_bp = app.reward_bp(b.advertiser_id),$n$);
select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, $o$estimate_cents = v_price,$o$, $n$estimate_cents = v_price, reward_bp = app.reward_bp(b.advertiser_id),$n$);
select pg_temp.patch_fn('app.quote_reprice(uuid)'::regprocedure, $o$v_promo integer := 0; v_cap integer;$o$, $n$v_promo integer := 0; v_reward integer := 0; v_cap integer;$n$);
select pg_temp.patch_fn('app.quote_reprice(uuid)'::regprocedure, $o$  v_promo := greatest(0, least(v_promo, v_cap - v_bundle));
  v_quote := greatest(1, b.base_cents - v_bundle - v_promo + v_late);$o$, $n$  v_promo := greatest(0, least(v_promo, v_cap - v_bundle));
  v_reward := greatest(0, least(round((b.base_cents - v_bundle) * b.reward_bp / 10000.0)::integer, v_cap - v_bundle));
  if v_reward > 0 and v_reward >= v_promo then v_promo := 0; else v_reward := 0; end if;
  v_quote := greatest(1, b.base_cents - v_bundle - v_promo - v_reward + v_late);$n$);
select pg_temp.patch_fn('app.quote_reprice(uuid)'::regprocedure, $o$promo_cents = v_promo, quote_cents = v_quote,$o$, $n$promo_cents = v_promo, reward_cents = v_reward, quote_cents = v_quote,$n$);

-- A code the saving beats is not taken: it stays free for another slot, is never counted as used and never blocks paying.
select pg_temp.patch_fn('app.promo_apply(text, jsonb)'::regprocedure, $o$  return jsonb_build_object('ok', true, 'code', v_code);$o$,
  $n$  if exists (select 1 from app.slot_booking where id = b.id and reward_cents > 0 and promo_cents = 0) then
    raise exception 'Your repeat advertiser saving already takes off as much or more, so it stays. Keep the code for another slot.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true, 'code', v_code);$n$);
select pg_temp.patch_fn('app.promo_redeem()'::regprocedure, $o$and new.promo_id is not null then$o$, $n$and new.promo_id is not null and not (new.reward_cents > 0 and new.promo_cents = 0) then$n$);
select pg_temp.patch_fn('app.pay_begin(jsonb)'::regprocedure, $o$  if b.promo_id is not null and app.promo_problem$o$, $n$  if b.promo_id is not null and not (b.reward_cents > 0 and b.promo_cents = 0) and app.promo_problem$n$);

-- ------------------------------------------------------------------ reads
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$'promo_cents', b.promo_cents,$o$, $n$'promo_cents', b.promo_cents, 'reward_cents', b.reward_cents,$n$);
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $o$case when b.promo_id is not null and b.paid_at is null then$o$, $n$case when b.promo_id is not null and b.paid_at is null and not (b.reward_cents > 0 and b.promo_cents = 0) then$n$);
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $o$'promo_cents', b.promo_cents,$o$, $n$'promo_cents', b.promo_cents, 'reward_cents', b.reward_cents, 'rewards', app.reward_status(b.advertiser_id),$n$);
select pg_temp.patch_fn('app.dispute_kit(text)'::regprocedure, $o$'promo_cents', b.promo_cents,$o$, $n$'promo_cents', b.promo_cents, 'reward_cents', b.reward_cents,$n$);
select pg_temp.patch_fn('app.receipt_for(uuid, text, text)'::regprocedure, $o$'promo_cents', b.promo_cents,$o$, $n$'promo_cents', b.promo_cents, 'reward_cents', b.reward_cents,$n$);
select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $o$'phone', ad.phone,$o$, $n$'phone', ad.phone, 'rewards', app.reward_status(ad.id),$n$);
select pg_temp.patch_fn('app.staff_advertiser(jsonb)'::regprocedure, $o$'promos', ($o$, $n$'rewards', app.reward_status(a.id), 'promos', ($n$);

revoke all on function app.reward_steps(), app.reward_runs(uuid), app.reward_status(uuid), app.reward_bp(uuid) from public, anon, authenticated, service_role;
update app.schema_marker set version = 80, applied_at = now();
