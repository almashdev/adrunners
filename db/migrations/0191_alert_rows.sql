-- 0191_alert_rows: every alert, To do and notice opens the exact row it is about (platform REQ-156). See docs/changes.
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

select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$'/staff/approvals'$o$, $n$'/staff/approvals?on=' || a.id$n$);
select pg_temp.patch_fn('app.game_claim(jsonb)'::regprocedure, $o$'/staff/leads');
  insert $o$, $n$'/staff/leads?on=' || v_lead);
  insert $n$);
select pg_temp.patch_fn('app.api_ledger_sweep(jsonb)'::regprocedure, $o$'/staff/accounting'$o$, $n$'/staff/accounting?on=' || v_key$n$);
select pg_temp.patch_fn('app.fee_evidence_refresh(uuid)'::regprocedure, $o$'/staff/evidence'$o$, $n$'/staff/evidence?on=' || f.id$n$);
select pg_temp.patch_fn('app.disputes_tick()'::regprocedure, $o$'/staff/disputes'$o$, $n$'/staff/disputes?on=' || d.dispute_id$n$);
select pg_temp.patch_fn('app.review_submit(text,jsonb)'::regprocedure, $o$'/staff/reviews'$o$, $n$'/staff/reviews' || coalesce('?on=' || (select w.id from app.review w where w.booking_id = b.id limit 1), '')$n$);
select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, $o$'/staff/leads'$o$, $n$'/staff/leads?on=' || split_part(split_part(p_item.source_ref, '@', 1), ':', 2)$n$);
select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, $o$'/staff/chat'$o$, $n$'/staff/chat?c=' || split_part(split_part(p_item.source_ref, '@', 1), ':', 2)$n$);
select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, $o$'/staff/agents'$o$, $n$'/staff/agents?on=' || p_item.id$n$);
select pg_temp.patch_fn('app.route_tell(uuid,uuid,text,text,text)'::regprocedure, $o$'/my-routes'$o$, $n$'/my-routes?on=' || p_route$n$);
select pg_temp.patch_fn('app.plan_tell(jsonb)'::regprocedure, $o$'/staff/reconciliation'$o$, $n$'/staff/reconciliation' || coalesce('?on=' || (p ->> 'payment_id'), '')$n$);
select pg_temp.patch_fn('app.print_order_act(jsonb,uuid)'::regprocedure, $o$'/staff/bills'$o$, $n$'/staff/bills?on=' || b.id$n$);
select pg_temp.patch_fn('app.refund_ask_follow(uuid,uuid,jsonb,text)'::regprocedure, $o$'/staff/approvals'$o$, $n$'/staff/approvals?on=' || a.id$n$);
select pg_temp.patch_fn('app.tip_sync(uuid)'::regprocedure, $o$'/staff/tips'$o$, $n$'/staff/tips?on=' || r.staff_id$n$);
select pg_temp.patch_fn('app.tip_sync(uuid)'::regprocedure, $o$'/staff/distributors'$o$, $n$coalesce('/staff/runs/' || b.run_id, '/staff/distributors')$n$);
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, $o$'/staff/reconciliation'$o$, $n$'/staff/reconciliation?on=' || r.id$n$);
select pg_temp.patch_fn('app.push_on_alert()'::regprocedure, $o$'/staff/alerts'$o$, $n$'/staff/alerts?on=' || new.id$n$);
select pg_temp.patch_fn('app.price_credit_sync(uuid,uuid)'::regprocedure, $o$'/staff/approvals'$o$, $n$'/staff/approvals?on=' || a.id$n$);
select pg_temp.patch_fn('app._bank_todo(text,text,text)'::regprocedure, $o$'/staff/reconciliation#bank'$o$, $n$'/staff/reconciliation' || case when p_ref = 'unproven' then '' else '?on=' || p_ref end || '#bank'$n$);

-- what is still open from before: the same rule, where the To do says which row it was made for
update app.todo t set url = split_part(t.url, '#', 1) || case when t.url like '%?%' then '&' else '?' end || 'on=' || split_part(t.subject, ':', 2) || coalesce('#' || nullif(split_part(t.url, '#', 2), ''), '')
  from (values ('ledger', '/staff/accounting')) v(made_for, page)
 where t.done_at is null and t.url = v.page and split_part(t.subject, ':', 1) = v.made_for and split_part(t.subject, ':', 2) not in ('', 'unproven');
update app.todo t set url = t.url || '?on=' || t.subject_id
  from (values ('fee_evidence', '/staff/evidence'), ('supplier_bill', '/staff/bills'), ('tip_staff', '/staff/tips'), ('etransfer_check', '/staff/reconciliation')) v(kind, page)
 where t.done_at is null and t.url = v.page and t.kind = v.kind and t.subject_id is not null;

update app.schema_marker set version = 191, applied_at = now();
