-- 0217 A problem has a status, dated notes and updates in plain words (almash REQ-150). See docs/changes/0217_incident_steps.md.
--   1. Operations or an Admin move an open incident through: new, looking into it, waiting for an answer, putting it right. Settled stays the last step.
--   2. Each step is one dated line: a note for the team, words for the advertiser, words for the distributor it concerns. Only the words written for a person ever reach that person.
--   3. The advertiser reads the status and the updates on their request page. The distributor gets an email and a phone alert.
-- Nobody is told unless words for them are written. Nothing goes to old rows.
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


alter table app.incident add column stage text not null default 'new' check (stage in ('new', 'looking', 'waiting', 'fixing', 'settled')),
  add column distributor_id uuid references app.distributor(id) on delete set null;
-- locks-ok: a handful of rows
update app.incident set stage = 'settled' where status = 'resolved';
create index incident_distributor on app.incident (distributor_id);
create table app.incident_note (
  id             uuid primary key default gen_random_uuid(),
  incident_id    uuid not null references app.incident(id) on delete cascade,
  created_at     timestamptz not null default now(),
  staff_id       uuid references app.staff(id) on delete set null,
  stage          text not null check (stage in ('new', 'looking', 'waiting', 'fixing')),
  body           text check (length(body) <= 2000),
  to_advertiser  text check (length(to_advertiser) <= 1000),
  to_distributor text check (length(to_distributor) <= 1000)
);
comment on column app.incident_note.body is 'For the team only. It never reaches the advertiser or the distributor.';
create index incident_note_incident on app.incident_note (incident_id, created_at);
create index incident_note_staff on app.incident_note (staff_id);
alter table app.incident_note enable row level security;
revoke all on app.incident_note from public, anon, authenticated;

/* The advertiser reads about this one: they reported it, or staff wrote to them about it. */
create function app.incident_told(i app.incident) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select i.by_advertiser or exists (select 1 from app.incident_note n where n.incident_id = i.id and n.to_advertiser is not null) $$;

/* What the advertiser reads about where it stands. */
create function app.problem_state(p_stage text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case p_stage when 'looking' then 'We are looking into it' when 'waiting' then 'We wait for an answer' when 'fixing' then 'We are putting it right' when 'settled' then 'Answered' else 'With our team' end $$;

create function app.incident_step(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.incident; v_stage text; v_note text := nullif(btrim(left(p ->> 'note', 2000)), ''); v_adv text := nullif(btrim(left(p ->> 'tell_advertiser', 1000)), ''); v_dis text := nullif(btrim(left(p ->> 'tell_distributor', 1000)), '');
  v_who uuid; v_route uuid; v_id uuid; v_mail jsonb := '[]';
begin
  select * into i from app.incident where id = (p ->> 'id')::uuid for update;
  if i.id is null then raise exception 'That incident was not found.' using errcode = 'P0001'; end if;
  if i.status <> 'open' then raise exception 'That incident is settled.' using errcode = 'P0001'; end if;
  v_stage := coalesce(nullif(p ->> 'stage', ''), i.stage);
  if v_stage not in ('new', 'looking', 'waiting', 'fixing') then raise exception 'Pick a status from the list.' using errcode = 'P0001'; end if;
  v_who := case when p ? 'distributor_id' then nullif(p ->> 'distributor_id', '')::uuid else i.distributor_id end;
  -- a route taken away later does not lock the problem: it is asked for a new choice, or for words to them
  if v_who is not null and (v_dis is not null or v_who is distinct from i.distributor_id) then
    select r.id into v_route from app.route r where r.run_id = i.run_id and r.distributor_id = v_who and r.status <> 'cancelled' order by r.due_to desc, r.id limit 1;
    if v_route is null then raise exception 'That distributor has no route on this run.' using errcode = 'P0001'; end if;
  end if;
  if v_stage = i.stage and v_note is null and v_adv is null and v_dis is null and v_who is not distinct from i.distributor_id then raise exception 'Pick a new status or write a note.' using errcode = 'P0001'; end if;
  if v_adv is not null and i.booking_id is null then raise exception 'No request is named on this incident, so there is no advertiser to write to.' using errcode = 'P0001'; end if;
  if v_dis is not null and v_who is null then raise exception 'Choose the distributor it concerns first.' using errcode = 'P0001'; end if;
  update app.incident set stage = v_stage, distributor_id = v_who where id = i.id;
  insert into app.incident_note (incident_id, staff_id, stage, body, to_advertiser, to_distributor) values (i.id, p_staff, v_stage, v_note, v_adv, v_dis) returning id into v_id;
  if v_adv is not null then
    perform app.notify('advertiser_problem_update', i.booking_id, jsonb_build_object('what', app.problem_words(i.kind), 'answer', v_adv), false, 'advertiser', 'problem-step:' || v_id);
  end if;
  if v_dis is not null then v_mail := app.route_tell(v_route, v_who, 'distributor_problem_update', v_dis, 'problem-step:' || v_id); end if;
  perform app.live_bump(array['runs', 'bookings']);
  return jsonb_build_object('ok', true, 'mail', v_mail);
end $$;
revoke all on function app.incident_told(app.incident), app.problem_state(text), app.incident_step(jsonb, uuid) from public, anon, authenticated;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'ops_do:distributor_doc_act' then$o$, $n$when 'ops_do:incident_step' then return app.incident_step(p, p_staff);
    when 'ops_do:distributor_doc_act' then$n$);
select pg_temp.patch_fn('app.incidents_list()'::regprocedure, $o$'answer', i.answer)$o$, $n$'answer', i.answer, 'stage', i.stage, 'told', app.incident_told(i), 'distributor_id', i.distributor_id, 'distributor', (select d.name from app.distributor d where d.id = i.distributor_id),
        'distributors', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) order by d.name), '[]') from app.distributor d where d.id in (select q.distributor_id from app.route q where q.run_id = i.run_id and q.status <> 'cancelled')),
        'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'at', n.created_at, 'by', w.name, 'stage', n.stage, 'body', n.body, 'to_advertiser', n.to_advertiser, 'to_distributor', n.to_distributor) order by n.created_at desc), '[]') from app.incident_note n left join app.staff w on w.id = n.staff_id where n.incident_id = i.id))$n$);
select pg_temp.patch_fn('app.incident_resolve(jsonb,uuid)'::regprocedure, $o$if i.by_advertiser and coalesce(length(v_answer), 0) < 3 then raise exception 'The advertiser reported this one.$o$, $n$if app.incident_told(i) and coalesce(length(v_answer), 0) < 3 then raise exception 'The advertiser reads about this one.$n$);
select pg_temp.patch_fn('app.incident_resolve(jsonb,uuid)'::regprocedure, $o$  if i.by_advertiser then
$o$, $n$  update app.incident set stage = 'settled' where id = i.id;
  if app.incident_told(i) then
$n$);
-- a problem staff recorded shows only what was written for the advertiser, never the words of the record
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$'body', i.body, 'status', i.status, 'answer', i.answer, 'created_at', i.created_at)$o$, $n$'body', case when i.by_advertiser then i.body end, 'status', i.status, 'state', app.problem_state(i.stage), 'answer', i.answer, 'created_at', i.created_at,
      'updates', (select coalesce(jsonb_agg(jsonb_build_object('at', n.created_at, 'text', n.to_advertiser) order by n.created_at), '[]') from app.incident_note n where n.incident_id = i.id and n.to_advertiser is not null))$n$);
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, $o$where i.booking_id = b.id and i.by_advertiser),$o$, $n$where i.booking_id = b.id and app.incident_told(i)),$n$);
select pg_temp.patch_fn('app.advertiser_export(uuid)'::regprocedure, $o$'kind', i.kind, 'body', i.body, 'answer', i.answer, 'created_at', i.created_at) order by i.created_at), '[]'::jsonb) from app.incident i join app.slot_booking b on b.id = i.booking_id where i.by_advertiser and$o$,
  $n$'kind', i.kind, 'body', case when i.by_advertiser then i.body end, 'answer', i.answer, 'created_at', i.created_at, 'updates', (select coalesce(jsonb_agg(n.to_advertiser order by n.created_at), '[]') from app.incident_note n where n.incident_id = i.id and n.to_advertiser is not null)) order by i.created_at), '[]'::jsonb) from app.incident i join app.slot_booking b on b.id = i.booking_id where app.incident_told(i) and$n$);
select pg_temp.patch_fn('app.account_delete(uuid,jsonb)'::regprocedure, $o$  update app.incident set body = 'The account was deleted.', answer = null where by_advertiser and$o$, $n$  update app.incident_note set body = null, to_advertiser = null where incident_id in (select i.id from app.incident i join app.slot_booking k on k.id = i.booking_id where k.advertiser_id = ad.id);
  update app.incident set body = case when by_advertiser then 'The account was deleted.' else body end, answer = null where$n$);
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $o$'advertiser_problem_settled') then 'booking'$o$, $n$'advertiser_problem_settled', 'advertiser_problem_update') then 'booking'$n$);
select pg_temp.patch_fn('app.route_tell(uuid,uuid,text,text,text)'::regprocedure, $o$when 'distributor_route_problem' then$o$, $n$when 'distributor_problem_update' then 'A message about your run' when 'distributor_route_problem' then$n$);

-- a phone alert says what it is about
select pg_temp.patch_fn('app.push_words(text)'::regprocedure, $o$    else 'An update on your slot'$o$, $n$    when 'advertiser_problem_update' then 'News about your report'
    else 'An update on your slot'$n$);

update app.schema_marker set version = 217, applied_at = now();
