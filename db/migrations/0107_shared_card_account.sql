-- 0107: card messages from a shared Airwallex account (almash REQ-057, REQ-064; kit 0.61.1 payments.sql.tmpl).
--   A dispute of a payment this site does not know belongs to another site of the same account: it is ignored.
--   A refund names its ask in the refund's own metadata when it comes from the kit's shared reader.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.dispute_event(jsonb)'::regprocedure, $o$  insert into app.payment_dispute ($o$, $n$  if v_payment is null then return; end if;
  insert into app.payment_dispute ($n$);
select pg_temp.patch_fn('app.refund_ask_follow(uuid, uuid, jsonb, text)'::regprocedure, $o$case when nullif(p ->> 'ask_id', '') is not null then r.id::text = p ->> 'ask_id' and$o$,
  $n$case when coalesce(nullif(p ->> 'ask_id', ''), nullif(p #>> '{metadata,refund_ask_id}', '')) is not null then r.id::text = coalesce(nullif(p ->> 'ask_id', ''), p #>> '{metadata,refund_ask_id}') and$n$);
update app.schema_marker set version = 107, applied_at = now();
