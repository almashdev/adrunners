-- AdRunners 0100: who may close a To do and who may take the contact list out (security check, December 2026).
--
-- Written for AdRunners. The role check of every staff action found the first three gaps, the tip journey tried by hand the fourth:
--   1. any role could mark any To do done, also the ones that ask Finance or an Admin to send money;
--   2. the export of every advertiser's name, email and phone was open to every role (leads were already Sales and Admin);
--   3. Finance could not close the "what is new" panel, because the action was not on its list;
--   4. nothing recorded who sold a slot, so the salesperson's half of a tip had nobody to go to. Now the salesperson who sends
--      the first quote is it, and an Admin can change it on the slot request;
--   5. the To do to send a cancelled slot's money back closed at the first refund, also when the slot was paid in two parts
--      and the second part still had to go back. It now stays until the refunds asked for cover it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$not in ('todo_close', 'alert_read',$o$, $n$not in ('todo_close', 'release_seen_mark', 'alert_read',$n$);
-- a To do that names a role is closed by that role or an administrator; one with no role by anyone
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$      update app.todo set done_at = now() where id = (p ->> 'id')::uuid and done_at is null;$o$,
$n$      if exists (select 1 from app.todo t where t.id = (p ->> 'id')::uuid and t.done_at is null and t.role is not null and t.role <> v_role and t.assignee_staff_id is distinct from p_staff) and v_role <> 'admin' and not v_owner then
        raise exception 'This To do is for another role. They or an administrator close it.' using errcode = '42501';
      end if;
      update app.todo set done_at = now() where id = (p ->> 'id')::uuid and done_at is null;$n$);
select pg_temp.patch_fn('app.export_rows(text)'::regprocedure, $o$  elsif p_kind = 'advertisers' then$o$, $n$  elsif p_kind = 'advertisers' then
    if v_role not in ('admin', 'sales') then raise exception 'Advertisers are exported by Sales and Admin.' using errcode = '42501'; end if;$n$);

select pg_temp.patch_fn('app.quote_send(jsonb)'::regprocedure, $o$now() + make_interval(days => app.setting_int('quote_valid_days', 14)), status = 'quoted'$o$,
$n$now() + make_interval(days => app.setting_int('quote_valid_days', 14)), status = 'quoted',
    assignee_staff_id = coalesce(assignee_staff_id, (select s.id from app.staff s where s.id::text = current_setting('app.staff_id', true) and s.role = 'sales'))$n$);
select pg_temp.patch_fn('app.booking_set(jsonb)'::regprocedure, $o$  update app.slot_booking set$o$, $n$  if p ? 'assignee_staff_id' then
    if current_setting('app.staff_role', true) is distinct from 'admin' then raise exception 'Only an administrator changes the salesperson.' using errcode = '42501'; end if;
    if nullif(p ->> 'assignee_staff_id', '') is not null and not exists (select 1 from app.staff where id::text = p ->> 'assignee_staff_id' and active and role in ('sales', 'admin')) then
      raise exception 'Pick a salesperson from the list.' using errcode = 'P0001';
    end if;
  end if;
  update app.slot_booking set$n$);
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$'assignee_staff_id', b.assignee_staff_id,$o$, $n$'assignee_staff_id', b.assignee_staff_id, 'salesperson', (select s.name from app.staff s where s.id = b.assignee_staff_id),
    'sellers', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name), '[]') from app.staff s where (s.active and s.role in ('sales', 'admin')) or s.id = b.assignee_staff_id),$n$);
select pg_temp.patch_fn('app.change_ask_decide(jsonb)'::regprocedure, $o$estimate_cents = v_price, reward_bp$o$, $n$estimate_cents = v_price, assignee_staff_id = b.assignee_staff_id, reward_bp$n$);
select pg_temp.patch_fn('app.refund_ask(jsonb)'::regprocedure, $o$  if nullif(p ->> 'tip_id', '') is null then perform app.todo_close('cancel_refund', b.id); end if;
  perform app.todo_close('cancel_refund', c.id) from app.change_ask c where c.booking_id = b.id and c.kind = 'cancel' and c.status = 'approved';$o$,
$n$  if nullif(p ->> 'tip_id', '') is null then
    if app.booking_held_cents(b.number) <= (select coalesce(sum(r.amount_cents), 0) from app.refund_ask r join app.payment y2 on y2.id = r.payment_id where y2.reference = b.number and r.status in ('waiting', 'approved')) then
      perform app.todo_close('cancel_refund', b.id);
    end if;
    perform app.todo_close('cancel_refund', c.id) from app.change_ask c where c.booking_id = b.id and c.kind = 'cancel' and c.status = 'approved'
      and c.refund_cents <= (select coalesce(sum(r.amount_cents), 0) from app.refund_ask r join app.payment y2 on y2.id = r.payment_id where y2.reference = b.number and r.status in ('waiting', 'approved', 'done') and r.created_at >= c.decided_at);
  end if;$n$);
-- slots quoted before this: the first salesperson who sent the quote, from the audit log
update app.slot_booking b set assignee_staff_id = q.id from (
  select distinct on (l.detail ->> 'id') l.detail ->> 'id' booking, s.id from app.audit_log l join app.staff s on s.id::text = l.actor and s.role = 'sales'
  where l.action = 'staff_do' and l.subject = 'booking_quote' order by l.detail ->> 'id', l.id) q
where b.id::text = q.booking and b.assignee_staff_id is null;
-- cards no longer run on Stripe, so the account of money at the card processor says what it is
update app.ledger_account set name = 'Card processor balance' where code = '1000' and name = 'Stripe balance';
update app.schema_marker set version = 100, applied_at = now();
