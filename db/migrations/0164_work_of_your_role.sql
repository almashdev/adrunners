-- 0164 Everybody sees the work they can do (REQ-136, questions 31, 34 and 35 of December 26).
--   1. To do lists what has no role, what is for the person's own role and what is given to them. An Admin sees all. One put off to a
--      later day waits until then. The list, the Overview and the number in the menu use one rule, so they agree.
--   2. The numbers in the menu count only what the role can act on.
--   3. Finance adds a To do and a note on a booking. Both were on their screens and always refused.
--   4. The To do about a distributor whose email does not arrive went to a role that does not exist (0159). It goes to Operations.
--   5. Emails that are tried again and again for over an hour are told to the Admins: each try moves their time, so no check saw them.
-- Tests: db/tests/99_zz_work_of_your_role.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.todo_seen(text, uuid)'::regprocedure, $o$p_role is distinct from 'admin' or exists$o$, $n$p_role is null or exists$n$);
select pg_temp.patch_fn('app.todo_seen(text, uuid)'::regprocedure, $o$(s.role = 'admin' or s.owner or s.id = p_person)$o$, $n$(s.role in ('admin', p_role) or s.owner or s.id = p_person)$n$);
select pg_temp.patch_fn('app.staff_todos()'::regprocedure, $o$and (t.done_at is null or t.done_at > now() - interval '2 days')$o$,
  $n$and (t.done_at > now() - interval '2 days' or t.done_at is null and (t.snoozed_until is null or t.snoozed_until <= now()))$n$);
select pg_temp.patch_fn('app.staff_overview()'::regprocedure, $o$assignee_staff_id) and done_at is null)$o$, $n$assignee_staff_id) and done_at is null and (snoozed_until is null or snoozed_until <= now()))$n$);

select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$where status = 'requested') as n$o$, $n$where status = 'requested') as n where p_role <> 'finance'$n$);
select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$where status = 'new' and app.lead_seen(owner_id))$o$, $n$where status = 'new' and app.lead_seen(owner_id)) where p_role <> 'finance'$n$);
select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$(snoozed_until is null or snoozed_until < now()) and (role is null or p_role = 'admin' or role = p_role))$o$,
  $n$(snoozed_until is null or snoozed_until <= now()) and app.todo_seen(role, assignee_staff_id))$n$);
select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$(select count(*) from app.refund_ask where status = 'waiting') + (select count(*) from app.change_ask where status = 'waiting')$o$,
  $n$(select count(*) from app.refund_ask where status = 'waiting' and p_role = 'admin') + (select count(*) from app.change_ask where status = 'waiting' and p_role <> 'finance')$n$);
select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$app.chat_unread()::bigint$o$, $n$app.chat_unread()::bigint where p_role <> 'finance'$n$);
select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$from app.phone_thread where unread > 0)$o$, $n$from app.phone_thread where unread > 0) where p_role <> 'finance'$n$);
select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$from app.incident where status = 'open')$o$, $n$from app.incident where status = 'open') where p_role in ('admin', 'ops')$n$);

select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$where status = 'recorded') where p_role in ('admin', 'ops', 'finance')$o$, $n$where status = 'recorded') where p_role in ('admin', 'ops')$n$);
select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$app.print_is_late(o)) where p_role in ('admin', 'ops', 'finance')$o$, $n$app.print_is_late(o)) where p_role in ('admin', 'ops')$n$);
select pg_temp.patch_fn('app.staff_nav_counts(uuid, text)'::regprocedure, $o$where status = 'to_pay') where p_role in ('admin', 'finance')$o$, $n$where status = 'to_pay') where p_role = 'admin'$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$'sourcing_quote_aside', 'todo_close',$o$, $n$'sourcing_quote_aside', 'todo_close', 'todo_add', 'booking_note',$n$);

select pg_temp.patch_fn('app.email_dead_todo(text, text)'::regprocedure, $o$'operations'$o$, $n$'ops'$n$);
update app.todo set role = 'ops' where role = 'operations';

-- a job of ours that writes a role nobody has fails its test
select pg_temp.patch_fn('app.todo_rules()'::regprocedure, $o$  if k.ask then$o$, $n$  if new.role not in ('admin', 'sales', 'ops', 'finance') and current_setting('app.todo_strict', true) = 'on' then
    raise exception 'No role is called %: %', new.role, j;
  end if;
  if k.ask then$n$);

-- a signal of its own: a restart of the website (the known fix of the backlog) does not help an email the sender refuses, a person does
select pg_temp.patch_fn('app.heal_signals(timestamptz)'::regprocedure, $o$o.send_after < p_now - interval '60 minutes' and o.created_at > p_now - interval '2 days'$o$,
  $n$o.send_after < p_now - interval '60 minutes' and o.created_at > p_now - interval '2 days'
           -- marketing rests at night
           and (o.category <> 'marketing' or extract(hour from p_now at time zone 'America/Toronto') between 9 and 20)
        union all
        select 'outbox_retrying', 'Emails tried for over an hour and not out', 'backlog', count(*), min(o.created_at) from app.notification_outbox o
         where o.status = 'queued' and o.attempts > 0 and o.send_after >= p_now - interval '60 minutes' and o.created_at between p_now - interval '2 days' and p_now - interval '60 minutes'$n$);

update app.schema_marker set version = 164, applied_at = now();
