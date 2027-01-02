-- 0206 The saving steps the site shows are the steps a quote gives (almash REQ-150). A quote never takes off more than discount_cap_bp, but the
-- pages listed every step as typed in Settings. Now one function reads the steps (held at the cap, a step that adds nothing left out) and
-- both the quote and the public site use it. What is charged stays the same.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_saving_steps.sql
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

-- The steps of a setting ([from, saving in hundredths of a percent]), lowest first: each saves more than the one before it and none more than
-- the cap. A step typed wrong is left out, so a typing slip never stops a quote.
create function app.saving_steps(p_key text) returns table (n integer, bp integer)
language sql stable security definer set search_path = app, pg_temp as $$
  with s as (
    select (e ->> 0)::integer as n, max(least((e ->> 1)::integer, case p_key when 'reward_tiers' then 3000 else 10000 end, greatest(app.setting_int('discount_cap_bp', 3000), 0))) as bp
    from app.setting x, jsonb_array_elements(case when jsonb_typeof(x.value) = 'array' then x.value else '[]' end) e
    where x.key = p_key and jsonb_typeof(e) = 'array' and e ->> 0 ~ '^[1-9][0-9]{0,3}$' and e ->> 1 ~ '^[1-9][0-9]{0,4}$' group by 1),
  w as (select s.n, s.bp, max(s.bp) over (order by s.n rows between unbounded preceding and 1 preceding) as before from s)
  select w.n, w.bp from w where w.bp > coalesce(w.before, 0) order by 1 $$;
revoke all on function app.saving_steps(text) from public, anon, authenticated, service_role;

create or replace function app.reward_steps() returns table (runs integer, bp integer)
language sql stable security definer set search_path = app, pg_temp as $$
  select n, s.bp from app.saving_steps('reward_tiers') s where app.setting_bool('reward_on', true) order by 1 $$;

select pg_temp.patch_fn('app.quote_reprice(uuid)'::regprocedure, $o$  for t in select * from jsonb_array_elements(coalesce((select value from app.setting where key = 'bundle_tiers'), '[]')) loop
    if v_n >= (t ->> 0)::integer then v_bp := greatest(v_bp, (t ->> 1)::integer); end if;
  end loop;$o$, $n$  select coalesce(max(s.bp), 0) into v_bp from app.saving_steps('bundle_tiers') s where s.n <= v_n;$n$);

select pg_temp.patch_fn('app.site_data()'::regprocedure, $o$jsonb_build_object('own_address',$o$, $n$jsonb_build_object(
      'bundle_tiers', (select coalesce(jsonb_agg(jsonb_build_array(s.n, s.bp) order by s.n), '[]') from app.saving_steps('bundle_tiers') s),
      'reward_tiers', (select coalesce(jsonb_agg(jsonb_build_array(s.n, s.bp) order by s.n), '[]') from app.saving_steps('reward_tiers') s),
      'own_address',$n$);

update app.schema_marker set version = 206, applied_at = now();
