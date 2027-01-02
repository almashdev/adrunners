-- 0223: how long order files are kept (REQ-150). Three settings in months, each 0 (off) until an Admin sets one: artwork of a finished or
-- cancelled slot request, photos of a finished route, and a distributor's document that a newer one replaced. The job only counts what is
-- past its date and opens one To do. The list is in Settings. Nothing is deleted until an Admin confirms the files on that list.
-- New: app.file_removed (the log of what was deleted, by whom, and whether the storage let go of it).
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


insert into app.setting (key, value, label, section) values
  ('keep_artwork_months', '0', 'Months to keep artwork after the run, or after a request is cancelled (0 keeps it for ever, 6 is the least)', 'files'),
  ('keep_route_photo_months', '0', 'Months to keep the photos of a route after it ends (0 keeps them for ever, 6 is the least)', 'files'),
  ('keep_document_months', '0', 'Months to keep a distributor''s insurance page or permit after a newer one took its place (0 keeps it for ever, 6 is the least). Signed forms stay', 'files') on conflict (key) do nothing;

insert into app.todo_rule (src, role, admin_only) values ('files_past', 'admin', 'Deleting files cannot be taken back: the owner asks for an Admin''s yes') on conflict (src) do update set admin_only = excluded.admin_only;

create table app.file_removed (
  id uuid primary key, kind text not null check (kind in ('artwork', 'photo', 'document')), subject_id uuid not null, storage_key text not null, sha256 text not null, bytes integer not null,
  kept_until date not null, removed_at timestamptz not null default now(), removed_by uuid references app.staff (id) on delete set null, gone_at timestamptz);
create index file_removed_by on app.file_removed (removed_by);
create index file_removed_open on app.file_removed (removed_at) where gone_at is null;
alter table app.file_removed enable row level security;
revoke all on app.file_removed from public, anon, authenticated;

/* What is past its date today. A request with an open problem or a dispute with the bank keeps its files. */
create function app.files_past(p_today date) returns table (kind text, id uuid, subject_id uuid, name text, url text, storage_key text, sha256 text, bytes integer, until date) language sql stable security definer set search_path = app, pg_temp as $$
  with keep as (select nullif(app.setting_int('keep_artwork_months', 0), 0) as art, nullif(app.setting_int('keep_route_photo_months', 0), 0) as photo, nullif(app.setting_int('keep_document_months', 0), 0) as doc),
  f as (
    select 'artwork' as kind, a.id, b.id as subject_id, 'Artwork of ' || b.number as name, '/staff/bookings/' || b.id as url, a.storage_key, a.sha256, a.bytes,
        (greatest(a.created_at::date, case b.status when 'delivered' then r.run_date else b.updated_at::date end) + make_interval(months => greatest(k.art, 6)))::date as until
      from keep k, app.artwork_file a join app.slot_booking b on b.id = a.booking_id left join app.run r on r.id = b.run_id
      where k.art > 0 and b.status in ('delivered', 'cancelled') and not exists (select 1 from app.incident i where i.status = 'open' and (i.booking_id = b.id or i.booking_id is null and i.run_id = b.run_id))
        and not exists (select 1 from app.payment_dispute q where app.dispute_booking(q) = b.id and q.status not in ('won', 'lost', 'warning_closed'))
    union all
    select 'photo', h.id, t.id, 'Photo of the route ' || t.name, '/staff/routes/' || t.id, h.storage_key, h.sha256, h.bytes, (coalesce(t.finished_at, t.updated_at)::date + make_interval(months => greatest(k.photo, 6)))::date
      from keep k, app.route_photo h join app.route t on t.id = h.route_id
      where k.photo > 0 and t.status in ('approved', 'cancelled') and not exists (select 1 from app.incident i where i.run_id = t.run_id and i.status = 'open')
        and not exists (select 1 from app.payment_dispute q join app.slot_booking b on b.id = app.dispute_booking(q) where b.run_id = t.run_id and q.status not in ('won', 'lost', 'warning_closed'))
    union all
    select 'document', d.id, w.id, n.name || ' of ' || w.name, '/staff/distributors/' || w.id, d.storage_key, d.sha256, d.bytes, (newer.at::date + make_interval(months => greatest(k.doc, 6)))::date
      from keep k, app.distributor_doc d join app.distributor w on w.id = d.distributor_id join app.distributor_doc_kind n on n.id = d.kind_id
      cross join lateral (select min(x.created_at) as at from app.distributor_doc x where x.distributor_id = d.distributor_id and x.kind_id = d.kind_id and x.created_at > d.created_at) newer
      where k.doc > 0 and d.status = 'replaced' and n.needs_end)   -- a kind with no end date is a signed form: it stays
  select * from f where f.until < p_today
$$;

create function app.files_past_list() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('count', (select count(*) from app.files_past(app.today())),
    'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.until, x.id) from (select f.kind, f.id, f.name, f.url, f.bytes, f.until from app.files_past(app.today()) f order by f.until, f.id limit 200) x), '[]'),
    'removed', (select count(*) from app.file_removed), 'last_at', (select max(removed_at) from app.file_removed))
$$;

/* The daily job counts and asks. It deletes nothing. */
create function app.job_files_past(p_today date default (now() at time zone 'America/Toronto')::date) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer; v_one constant uuid := '00000000-0000-4000-8000-000000000207';
begin
  select count(*) into n from app.files_past(p_today);
  if n = 0 then perform app.todo_close('files_past', v_one);
  else perform app.todo_open('files_past', v_one, 'Order files are past their keep-until date: look at the list and confirm', 'admin', '/staff/settings#old-files', p_today + 14, 3); end if;
  return n;
end $$;

/* An Admin confirms: only the files on the list they saw, and only those still past their date. */
create function app.files_past_remove(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_ids uuid[]; n integer; v_left integer;
begin
  begin v_ids := string_to_array(regexp_replace(coalesce(p ->> 'lines', ''), '\s', '', 'g'), ',')::uuid[];
  exception when others then v_ids := null; end;
  if coalesce(cardinality(v_ids), 0) = 0 then raise exception 'There is nothing on the list to delete.' using errcode = 'P0001'; end if;
  if p ->> 'sure' is distinct from 'yes' then raise exception 'Tick the box first: a deleted file cannot come back.' using errcode = 'P0001'; end if;
  insert into app.file_removed (id, kind, subject_id, storage_key, sha256, bytes, kept_until, removed_by)
    select f.id, f.kind, f.subject_id, f.storage_key, f.sha256, f.bytes, f.until, p_staff from app.files_past(app.today()) f where f.id = any (v_ids);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Those files are not past their date any more. Load the page again.' using errcode = 'P0001'; end if;
  delete from app.artwork_file a using app.file_removed q where q.id = a.id and q.kind = 'artwork' and a.id = any (v_ids);
  delete from app.route_photo h using app.file_removed q where q.id = h.id and q.kind = 'photo' and h.id = any (v_ids);
  delete from app.distributor_doc d using app.file_removed q where q.id = d.id and q.kind = 'document' and d.id = any (v_ids);
  v_left := app.job_files_past(app.today());
  perform app.live_bump(array['settings', 'runs', 'bookings']);
  return jsonb_build_object('ok', true, 'message', n || case when n = 1 then ' file' else ' files' end || ' deleted.' || case when v_left > 0 then ' ' || v_left || ' more on the list.' else '' end);
end $$;

/* The storage side: what an Admin confirmed and the storage still holds. Without ids it lists, with ids it marks them gone. */
create function app.files_removed_open(p_gone uuid[] default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.file_removed set gone_at = now() where id = any (p_gone) and gone_at is null;
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'key', x.storage_key)) from (select * from app.file_removed where gone_at is null order by removed_at, id limit 200) x), '[]');
end $$;
revoke all on function app.files_past(date), app.files_past_list(), app.job_files_past(date), app.files_past_remove(jsonb, uuid), app.files_removed_open(uuid[]) from public, anon, authenticated;
grant execute on function app.job_files_past(date), app.files_removed_open(uuid[]) to service_role;

-- a photo used for two routes is still seen when the first one is deleted
select pg_temp.patch_fn('app.route_view(jsonb)'::regprocedure, $o$'seen_before', exists ($o$, $n$'seen_before', exists (select 1 from app.file_removed g where g.kind = 'photo' and g.sha256 = f.sha256 and g.subject_id <> f.route_id) or exists ($n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'admin_read:program_terms' then$o$, $n$when 'admin_read:files_past' then return app.files_past_list();
    when 'admin_do:files_past_remove' then return app.files_past_remove(p, p_staff);
    when 'admin_read:program_terms' then$n$);

update app.schema_marker set version = 223, applied_at = now();
