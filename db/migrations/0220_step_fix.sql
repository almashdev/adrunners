-- 0220 The last step of a booking can be undone or given its real date (almash REQ-150). See docs/changes/0220_step_fix.md.
-- Operations and Admins undo Artwork approved, Printed or Delivered, or put the real day on it, with a reason that is kept. Nobody is told unless they ask for it.
-- A step that moved money is never undone here: a quote, a booking, a cancellation, or a delivery whose referral fee is approved or paid.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql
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


-- going back to booked asks for no new place on the run: the slot held it all along, also when the run is out by now
select pg_temp.patch_fn('app.slot_booking_guard()'::regprocedure, $o$if new.status = 'booked' then$o$, $n$if new.status = 'booked' and current_setting('app.step_undo', true) is distinct from new.id::text then$n$);

create table app.step_fix (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  booking_id  uuid not null references app.slot_booking(id) on delete cascade,
  staff_id    uuid references app.staff(id) on delete set null,
  what        text not null check (what in ('undo', 'date')),
  from_status text not null,
  to_status   text not null,
  was_at      timestamptz not null,
  new_at      timestamptz,
  reason      text not null check (length(reason) between 3 and 500),
  told        boolean not null default false
);
comment on table app.step_fix is 'A booking step undone or given its real day. The line leaves app.status_history, so every count stays right, and is kept here.';
create index step_fix_booking on app.step_fix (booking_id, created_at desc);
create index step_fix_staff on app.step_fix (staff_id);
alter table app.step_fix enable row level security;
revoke all on app.step_fix from public, anon, authenticated;

select pg_temp.patch_fn('app.flow_guard()'::regprocedure, $o$  if new.status is distinct from old.status then$o$, $n$  -- put right by app.booking_step_fix, which keeps its own log
  if v_entity = 'slot_booking' and current_setting('app.step_undo', true) = new.id::text then return new; end if;
  if new.status is distinct from old.status then$n$);

/* Why the last step cannot be put right here, or null. */
create function app.step_fix_no(b app.slot_booking) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when b.status = 'cancelled' then 'A cancelled slot stays cancelled. Make a new request from it instead.'
    when b.status not in ('artwork_ok', 'printed', 'delivered') then 'This step is about a quote or money. Put it right under Quote and payment.'
    when b.status = 'delivered' and exists (select 1 from app.referral_earning e where e.booking_id = b.id and e.status in ('approved', 'paid')) then 'A referral fee was approved or paid because this slot was delivered, so the step stays. Ask an Admin to put the fee right first.'
    when not exists (select 1 from app.status_history h where h.entity = 'slot_booking' and h.entity_id = b.id and h.to_status = b.status) then 'There is no record of when this step was taken, so it stays.' end $$;

create function app.booking_step_fix(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.slot_booking; h app.status_history; v_reason text := nullif(btrim(left(p ->> 'reason', 500)), ''); v_no text; v_tell boolean := coalesce(p ->> 'tell', '') = 'true'; v_day date; v_at timestamptz; v_before timestamptz; v_to text; v_undo boolean := p ->> 'what' = 'undo'; v_id uuid;
begin
  select * into b from app.slot_booking where id = (p ->> 'id')::uuid for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  if p ->> 'what' not in ('undo', 'date') or p ->> 'what' is null then raise exception 'Undo the step or give it its real day.' using errcode = 'P0001'; end if;
  if p ->> 'step' is distinct from b.status then raise exception 'This slot moved on meanwhile. Look at it again first.' using errcode = 'P0001'; end if;
  v_no := app.step_fix_no(b);
  if v_no is not null then raise exception '%', v_no using errcode = 'P0001'; end if;
  if length(coalesce(v_reason, '')) < 3 then raise exception 'Say why. The reason is kept in the history.' using errcode = 'P0001'; end if;
  -- taking a step back is refused when something real stands behind it; its day can still be put right
  if v_undo and b.status = 'printed' and exists (select 1 from app.print_order_line l join app.print_order o on o.id = l.order_id where l.booking_id = b.id and o.status = 'received') then
    raise exception 'The prints for this slot came in with a print order, so the step stays.' using errcode = 'P0001';
  end if;
  if v_undo and b.status = 'delivered' and exists (select 1 from app.tip t where t.booking_id = b.id and t.status = 'paid') then
    raise exception 'A tip was paid because this slot was delivered, so the step stays.' using errcode = 'P0001';
  end if;
  select * into h from app.status_history x where x.entity = 'slot_booking' and x.entity_id = b.id and x.to_status = b.status order by x.at desc, x.id desc limit 1;
  if v_undo then
    v_to := h.from_status;
    perform set_config('app.step_undo', b.id::text, true);
    update app.slot_booking set status = v_to, artwork_status = case when b.status <> 'artwork_ok' then artwork_status when app.own_prints(b) then 'missing' else 'received' end where id = b.id;
    perform set_config('app.step_undo', '', true);
    delete from app.status_history where id = h.id;
    -- a "delivered" email still waiting to leave does not leave
    if b.status = 'delivered' then delete from app.notice where dedupe = 'done:' || b.id and state = 'queued'; end if;
  else
    v_to := b.status;
    begin v_day := nullif(p ->> 'on', '')::date; exception when others then v_day := null; end;
    if v_day is null then raise exception 'Pick the real day.' using errcode = 'P0001'; end if;
    if v_day > app.today() then raise exception 'That day is still to come.' using errcode = 'P0001'; end if;
    select max(x.at) into v_before from app.status_history x where x.entity = 'slot_booking' and x.entity_id = b.id and x.id <> h.id and x.at <= h.at;
    v_before := coalesce(v_before, b.created_at);
    if v_day < (v_before at time zone 'America/Toronto')::date then raise exception 'The step before it was on %. Pick that day or a later one.', to_char(v_before at time zone 'America/Toronto', 'FMMonth FMDD') using errcode = 'P0001'; end if;
    v_at := least(greatest((v_day + time '12:00') at time zone 'America/Toronto', v_before + interval '1 second'), now());
    update app.status_history set at = v_at where id = h.id;
  end if;
  insert into app.step_fix (booking_id, staff_id, what, from_status, to_status, was_at, new_at, reason, told) values (b.id, p_staff, p ->> 'what', b.status, v_to, h.at, v_at, v_reason, v_tell) returning id into v_id;
  if v_tell then
    perform app.notify('advertiser_step_corrected', b.id, jsonb_build_object('kind', p ->> 'what', 'what', app.status_word(b.status), 'answer', app.status_word(v_to), 'new_run_date', v_day), false, 'advertiser', 'stepfix:' || v_id);
  end if;
  insert into app.activity (kind, summary, url, actor) values ('slot_booking', case when v_undo then 'Step undone on ' || b.number || ': ' || app.status_word(b.status) else 'Real day set on ' || b.number || ': ' || app.status_word(b.status) || ', ' || to_char(v_day, 'FMMonth FMDD') end, '/staff/bookings/' || b.id, p_staff::text);
  perform app.live_bump(array['bookings', 'activity', 'todos']);
  return jsonb_build_object('ok', true, 'message', case when v_undo then 'Undone. The slot is at ' || app.status_word(v_to) || ' again.' else 'The day is put right.' end || case when v_tell then ' The advertiser gets an email.' else ' Nobody was told.' end);
end $$;
revoke all on function app.step_fix_no(app.slot_booking), app.booking_step_fix(jsonb, uuid) from public, anon, authenticated;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'ops_do:incident_step' then$o$, $n$when 'ops_do:booking_step_fix' then return app.booking_step_fix(p, p_staff);
    when 'ops_do:incident_step' then$n$);
select pg_temp.patch_fn('app.staff_booking(jsonb)'::regprocedure, $o$    'history', (select$o$, $n$    'step_fix_no', app.step_fix_no(b), 'step_fixes', (select coalesce(jsonb_agg(jsonb_build_object('at', f.created_at, 'what', f.what, 'from', f.from_status, 'to', f.to_status, 'was_at', f.was_at, 'new_at', f.new_at, 'reason', f.reason, 'told', f.told, 'by', s.name) order by f.created_at desc), '[]') from app.step_fix f left join app.staff s on s.id = f.staff_id where f.booking_id = b.id),
    'history', (select$n$);
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$'advertiser_problem_update') then 'booking'$o$, $n$'advertiser_problem_update', 'advertiser_step_corrected') then 'booking'$n$);

-- a phone alert says what it is about
select pg_temp.patch_fn('app.push_words(text)'::regprocedure, $o$    else 'An update on your slot'$o$, $n$    when 'advertiser_step_corrected' then 'We corrected a step of your slot'
    else 'An update on your slot'$n$);

update app.schema_marker set version = 220, applied_at = now();
