-- 0192 The documents of a distributor (almash REQ-150). See docs/changes/0192_distributor_documents.md.
--   1. A distributor sends a document from their private page or the app: insurance, a work permit form or a signed form. Operations keep the list of kinds.
--   2. Operations or an Admin approve it or send it back with the reason, and the distributor is told.
--   3. A document close to its end date reminds the distributor, then opens a To do for Operations.
--   4. Files are private: each one is served through a check of who asks, and every opening is logged.
-- No number of any document is asked for or kept. Nothing goes to old rows.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzz_distributor_documents.sql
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

create table app.distributor_doc_kind (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(btrim(name)) between 2 and 60),
  hint       text check (length(hint) <= 300),
  needs_end  boolean not null default false,
  active     boolean not null default true,
  sort       integer not null default 100,
  created_at timestamptz not null default now()
);
comment on column app.distributor_doc_kind.needs_end is 'The document ends on a day, so the day is asked for and we remind before it.';
insert into app.distributor_doc_kind (name, hint, needs_end, sort) values
  ('Insurance', 'The page with your name, the insurer and the end date.', true, 10),
  ('Work permit form', 'The page with your name and the end date. Cover every ID number before you take the picture.', true, 20),
  ('Signed form', 'A form from us that you filled in and signed.', false, 30);

create table app.distributor_doc (
  id             uuid primary key default gen_random_uuid(),
  distributor_id uuid not null references app.distributor(id) on delete cascade,
  kind_id        uuid not null references app.distributor_doc_kind(id),
  status         text not null default 'waiting' check (status in ('waiting', 'approved', 'returned', 'replaced')),
  storage_key    text not null unique,
  content_type   text not null check (content_type in ('application/pdf', 'image/jpeg', 'image/png')),
  bytes          integer not null check (bytes > 0),
  sha256         text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  ends_on        date,
  reason         text check (length(reason) <= 500),
  created_at     timestamptz not null default now(),
  decided_by     uuid references app.staff(id) on delete set null,
  decided_at     timestamptz,
  reminded_at    timestamptz,
  ops_told_at    timestamptz
);
create index distributor_doc_distributor on app.distributor_doc (distributor_id, kind_id, created_at desc);
create index distributor_doc_kind_id on app.distributor_doc (kind_id);
create index distributor_doc_decided_by on app.distributor_doc (decided_by);
create index distributor_doc_ends on app.distributor_doc (ends_on) where status = 'approved' and ends_on is not null;

create table app.distributor_doc_open (
  id       bigint generated always as identity primary key,
  doc_id   uuid not null references app.distributor_doc(id) on delete cascade,
  staff_id uuid references app.staff(id) on delete set null,
  at       timestamptz not null default now()
);
comment on table app.distributor_doc_open is 'Every time the file of a document is opened. No staff id: the distributor opened it.';
create index distributor_doc_open_doc on app.distributor_doc_open (doc_id, at desc);
create index distributor_doc_open_staff on app.distributor_doc_open (staff_id);
alter table app.distributor_doc_kind enable row level security;
alter table app.distributor_doc enable row level security;
alter table app.distributor_doc_open enable row level security;

insert into app.setting (key, value, label, section) values
  ('document_remind_days', '30', 'Days before a distributor''s document ends that we remind them', 'runs'),
  ('document_ops_days', '7', 'Days before a distributor''s document ends that Operations get a To do, when no new one came', 'runs') on conflict (key) do nothing;
insert into app.alert_rule (rule, label, grp, who, tier, topic, hint) values
  ('distributor_document', 'A distributor sent a document', 'runs', array['admin', 'ops'], 'normal', 'runs', 'Open it, then approve it or send it back with the reason.') on conflict (rule) do nothing;

/* The documents of one distributor, newest first. What was replaced is left out of their own page. */
create function app.distributor_docs(p_id uuid, p_staff boolean) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'kinds', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'hint', k.hint, 'needs_end', k.needs_end) || case when p_staff then jsonb_build_object('active', k.active) else '{}' end order by k.sort, k.name), '[]') from app.distributor_doc_kind k where k.active or p_staff),
    'docs', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', k.name, 'needs_end', k.needs_end, 'status', x.status, 'ends_on', x.ends_on, 'ended', coalesce(x.ends_on < app.today(), false), 'reason', x.reason, 'created_at', x.created_at, 'pdf', x.content_type = 'application/pdf')
        || case when p_staff then jsonb_build_object('decided_at', x.decided_at, 'decided_by', s.name, 'opened', (select count(*) from app.distributor_doc_open o where o.doc_id = x.id and o.staff_id is not null)) else '{}' end
        order by x.status = 'replaced', x.created_at desc), '[]')
      from app.distributor_doc x join app.distributor_doc_kind k on k.id = x.kind_id left join app.staff s on s.id = x.decided_by where x.distributor_id = p_id and (p_staff or x.status <> 'replaced'))) $$;

/* May this link send a document now? Asked before a byte is read. */
create function app.distributor_doc_ask(p_token text, p jsonb) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare k app.distributor_doc_kind; v_end date; d app.distributor := app.distributor_by_token(p_token);
begin
  if d.id is null then return 'gone'; end if;
  begin v_end := nullif(p ->> 'ends_on', '')::date; select * into k from app.distributor_doc_kind where id = (p ->> 'kind')::uuid and active; exception when others then return 'kind'; end;
  if k.id is null then return 'kind'; end if;
  if k.needs_end and (v_end is null or v_end > app.today() + 3660) then return 'end'; end if;
  if v_end < app.today() then return 'ended'; end if;
  if (select count(*) from app.distributor_doc where distributor_id = d.id and created_at > now() - interval '1 day') >= 20 then return 'many'; end if;
  return 'ok';
end $$;

create function app.distributor_doc_add(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor := app.distributor_by_token(p_token); k app.distributor_doc_kind; v uuid; v_ask text; r record;
begin
  perform 1 from app.distributor where id = d.id for update;
  v_ask := app.distributor_doc_ask(p_token, p);
  if v_ask <> 'ok' then return jsonb_build_object('state', v_ask); end if;
  select * into k from app.distributor_doc_kind where id = (p ->> 'kind')::uuid;
  if exists (select 1 from app.distributor_doc where distributor_id = d.id and sha256 = p ->> 'sha256' and status in ('waiting', 'approved')) then return jsonb_build_object('state', 'same'); end if;
  -- a new one takes the place of what waits or came back. An approved one stays until the new one is approved.
  for r in update app.distributor_doc set status = 'replaced' where distributor_id = d.id and kind_id = k.id and status in ('waiting', 'returned') returning id loop perform app.todo_close('distributor_document', r.id); end loop;
  insert into app.distributor_doc (distributor_id, kind_id, storage_key, content_type, bytes, sha256, ends_on)
  values (d.id, k.id, p ->> 'storage_key', p ->> 'content_type', (p ->> 'bytes')::integer, p ->> 'sha256', case when k.needs_end then (p ->> 'ends_on')::date end) returning id into v;
  perform app.todo_open('distributor_document', v, 'Check a document: ' || k.name || ' from ' || d.name, 'ops', '/staff/distributors/' || d.id || '?doc=' || v || '#doc-' || v, null, 2);
  perform app.alert_raise('distributor_document', k.name || ' from ' || d.name, null, '/staff/distributors/' || d.id || '?doc=' || v || '#doc-' || v);
  insert into app.activity (kind, summary, url) values ('distributor_document', d.name || ' sent a document: ' || k.name, '/staff/distributors/' || d.id || '#documents');
  perform app.live_bump(array['runs', 'activity']);
  return jsonb_build_object('state', 'ok', 'id', v);
end $$;

/* The file, when this person may open it. Each answer is one line in the log. */
create function app.distributor_doc_file(p_id uuid, p_token text default null, p_staff uuid default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare x app.distributor_doc;
begin
  select q.* into x from app.distributor_doc q where q.id = p_id
    and case when p_staff is not null then exists (select 1 from app.staff s where s.id = p_staff and s.active and (s.owner or s.role in ('admin', 'ops'))) else q.distributor_id = (app.distributor_by_token(p_token)).id end;
  if x.id is null then return null; end if;
  insert into app.distributor_doc_open (doc_id, staff_id) values (x.id, p_staff);
  return jsonb_build_object('storage_key', x.storage_key, 'content_type', x.content_type);
end $$;

/* Tells the distributor: the phone and one email with their own private link. */
create function app.distributor_doc_tell(x app.distributor_doc, p_code text, p_dedupe text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor; v_kind text;
begin
  select * into d from app.distributor where id = x.distributor_id and status in ('active', 'paused');
  if d.id is null then return '[]'; end if;
  select name into v_kind from app.distributor_doc_kind where id = x.kind_id;
  perform app.distributor_phones_check(d.id);
  insert into app.push_outbox (token, urgent, payload)
  select t.token, false, jsonb_build_object('title', case p_code when 'distributor_document_approved' then 'Your document is approved' when 'distributor_document_returned' then 'Your document needs one more thing' else 'A document ends soon' end,
    'body', v_kind, 'url', '/my-statement#documents', 'tag', 'document:' || x.id, 'code', p_code) from app.push_device t where t.distributor_id = d.id and t.active;
  if coalesce(d.email, d.payout_email) is null then return '[]'; end if;
  return app.distributor_mail(d, p_code, jsonb_build_object('token', app.distributor_key_new(d.id), 'title', v_kind, 'reason', x.reason, 'due_on', x.ends_on, 'what', case when x.ends_on < app.today() then 'ended' end), p_dedupe);
end $$;

create function app.distributor_doc_act(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare x app.distributor_doc; k app.distributor_doc_kind; v_end date; v_reason text := nullif(btrim(left(p ->> 'reason', 500)), '');
begin
  select * into x from app.distributor_doc where id = (p ->> 'id')::uuid for update;
  if x.id is null then raise exception 'That document was not found.' using errcode = 'P0001'; end if;
  if x.status <> 'waiting' then raise exception 'This document was answered already.' using errcode = 'P0001'; end if;
  select * into k from app.distributor_doc_kind where id = x.kind_id;
  if p ->> 'what' = 'approve' then
    begin v_end := coalesce(nullif(p ->> 'ends_on', '')::date, x.ends_on); exception when others then raise exception 'That date does not look right.' using errcode = 'P0001'; end;
    if k.needs_end and v_end is null then raise exception 'Add the day it ends, as the document says.' using errcode = 'P0001'; end if;
    if v_end < app.today() then raise exception 'This document has ended. Send it back and ask for a new one.' using errcode = 'P0001'; end if;
    update app.distributor_doc set status = 'replaced' where distributor_id = x.distributor_id and kind_id = x.kind_id and status = 'approved' and id <> x.id;
    update app.todo t set done_at = now() where t.kind = 'distributor_document_ending' and t.done_at is null and t.subject_id in (select q.id from app.distributor_doc q where q.distributor_id = x.distributor_id and q.kind_id = x.kind_id);
    update app.distributor_doc set status = 'approved', ends_on = v_end, reason = null, decided_by = p_staff, decided_at = now() where id = x.id returning * into x;
  elsif p ->> 'what' = 'return' then
    if v_reason is null or length(v_reason) < 3 then raise exception 'Say what is missing. The distributor reads it.' using errcode = 'P0001'; end if;
    update app.distributor_doc set status = 'returned', reason = v_reason, decided_by = p_staff, decided_at = now() where id = x.id returning * into x;
  else raise exception 'Approve it or send it back.' using errcode = 'P0001';
  end if;
  perform app.todo_close('distributor_document', x.id);
  insert into app.activity (kind, summary, url, actor) values ('distributor_document', case x.status when 'approved' then 'Approved a document: ' else 'Sent a document back: ' end || k.name, '/staff/distributors/' || x.distributor_id || '#documents', p_staff::text);
  perform app.live_bump(array['runs', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'mail', app.distributor_doc_tell(x, case x.status when 'approved' then 'distributor_document_approved' else 'distributor_document_returned' end, 'document:' || x.id || ':' || x.status));
end $$;

/* The list of kinds, kept by Operations. A kind with documents is switched off, never removed. */
create function app.distributor_doc_kind_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_name text := nullif(btrim(regexp_replace(left(p ->> 'name', 60), '\s+', ' ', 'g')), ''); v_id uuid := nullif(p ->> 'id', '')::uuid;
begin
  if length(coalesce(v_name, '')) < 2 then raise exception 'Name the document, for example Insurance.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.distributor_doc_kind where lower(name) = lower(v_name) and id is distinct from v_id) then raise exception 'This document is on the list already.' using errcode = 'P0001'; end if;
  if v_id is null then
    if (select count(*) from app.distributor_doc_kind) >= 30 then raise exception 'The list holds 30 documents. Change one of them.' using errcode = 'P0001'; end if;
    insert into app.distributor_doc_kind (name, hint, needs_end) values (v_name, nullif(btrim(left(p ->> 'hint', 300)), ''), coalesce((p ->> 'needs_end')::boolean, false));
  else
    update app.distributor_doc_kind set name = v_name, hint = nullif(btrim(left(p ->> 'hint', 300)), ''), needs_end = coalesce((p ->> 'needs_end')::boolean, false), active = coalesce((p ->> 'active')::boolean, active) where id = v_id;
    if not found then raise exception 'That document was not found.' using errcode = 'P0001'; end if;
  end if;
  perform app.live_bump(array['runs']);
  return jsonb_build_object('ok', true);
end $$;

/* Once a day: the distributor hears it first, Operations when the end is near and no new one came. Each once for a document. */
create function app.job_distributor_docs(p_today date default app.today()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare x app.distributor_doc; v_mail jsonb := '[]'; v_say text; d record;
begin
  for x in select q.* from app.distributor_doc q join app.distributor w on w.id = q.distributor_id and w.status in ('active', 'paused')
      where q.status = 'approved' and q.ends_on is not null and q.ends_on <= p_today + greatest(app.setting_int('document_remind_days', 30), app.setting_int('document_ops_days', 7)) and (q.reminded_at is null or q.ops_told_at is null)
        and exists (select 1 from app.distributor_doc_kind k where k.id = q.kind_id and k.active)
        and not exists (select 1 from app.distributor_doc n where n.distributor_id = q.distributor_id and n.kind_id = q.kind_id and n.status = 'waiting')
      order by q.ends_on limit 200 for update of q loop
    if x.reminded_at is null and x.ends_on <= p_today + app.setting_int('document_remind_days', 30) then
      v_mail := v_mail || app.distributor_doc_tell(x, 'distributor_document_ending', 'document:' || x.id || ':ending');
      update app.distributor_doc set reminded_at = now() where id = x.id;
    elsif x.ops_told_at is null and x.ends_on <= p_today + app.setting_int('document_ops_days', 7) then
      select w.name, k.name as kind into d from app.distributor w, app.distributor_doc_kind k where w.id = x.distributor_id and k.id = x.kind_id;
      perform app.todo_open('distributor_document_ending', x.id, d.kind || ' of ' || d.name || ' ends on ' || to_char(x.ends_on, 'FMMonth FMDD') || ': ask for a new one', 'ops', '/staff/distributors/' || x.distributor_id || '?doc=' || x.id || '#doc-' || x.id, x.ends_on, 2);
      update app.distributor_doc set ops_told_at = now() where id = x.id;
    end if;
  end loop;
  return jsonb_build_object('mail', v_mail);
end $$;

revoke all on function app.distributor_docs(uuid, boolean), app.distributor_doc_ask(text, jsonb), app.distributor_doc_add(text, jsonb), app.distributor_doc_file(uuid, text, uuid), app.distributor_doc_tell(app.distributor_doc, text, text),
  app.distributor_doc_act(jsonb, uuid), app.distributor_doc_kind_save(jsonb), app.job_distributor_docs(date) from public, anon, authenticated;
grant execute on function app.distributor_doc_ask(text, jsonb), app.distributor_doc_add(text, jsonb), app.distributor_doc_file(uuid, text, uuid), app.job_distributor_docs(date) to service_role;

select pg_temp.patch_fn('app.distributor_portal(text)'::regprocedure, $o$'tips', app.distributor_tips(v_id));$o$, $n$'tips', app.distributor_tips(v_id), 'documents', app.distributor_docs(v_id, false));$n$);
-- Finance pays distributors and does not read their documents
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$where s = (p ->> 'id')::uuid)) end;
    when 'admin_do:distributor_first'$o$, $n$where s = (p ->> 'id')::uuid)) || case when v_owner or v_role in ('admin', 'ops') then jsonb_build_object('documents', app.distributor_docs((p ->> 'id')::uuid, true)) else '{}' end end;
    when 'ops_do:distributor_doc_act' then return app.distributor_doc_act(p, p_staff);
    when 'ops_do:distributor_doc_kind_save' then return app.distributor_doc_kind_save(p);
    when 'admin_do:distributor_first'$n$);

update app.schema_marker set version = 192, applied_at = now();
