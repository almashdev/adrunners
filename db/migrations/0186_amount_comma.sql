-- 0186 An amount typed "12,50" is 12.50, not 1,250 (almash REQ-120). A phone set to French types a comma for the cents, and three functions took
-- every comma out of what a person typed. One function reads it now: a comma before one or two last digits is the point; any other comma goes.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzz_amount_comma.sql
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

-- the same rule as amountText in the kit (native-app/typing); the caller checks that a number is left
create function app._amount_text(p text) returns text language sql immutable set search_path = pg_catalog as $$
  select replace(regexp_replace(regexp_replace(coalesce(p, ''), '[$[:space:]]', '', 'g'), '^(-?\d+),(\d{1,2})$', '\1.\2'), ',', '') $$;
revoke all on function app._amount_text(text) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.outcome_set(text, jsonb)'::regprocedure, $old$regexp_replace(coalesce(p ->> 'value', ''), '[$, ]', '', 'g')$old$, $new$app._amount_text(p ->> 'value')$new$);
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, $old$regexp_replace(coalesce(p ->> 'amount', ''), '[$,[:space:]]', '', 'g')$old$, $new$app._amount_text(p ->> 'amount')$new$);
select pg_temp.patch_fn('app.payment_fix(jsonb, uuid)'::regprocedure, $old$regexp_replace(coalesce(p ->> 'amount', ''), '[$,[:space:]]', '', 'g')$old$, $new$app._amount_text(p ->> 'amount')$new$);

update app.schema_marker set version = 186, applied_at = now();
