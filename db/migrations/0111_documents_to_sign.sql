-- 0111: Documents to sign (REQ-008, almash REQ-046). Ported from the reference platform's company documents: staff upload a
-- PDF, place the fields, fill what is known and send it; the signer opens a private link, fills, consents and signs.
-- Signing, its evidence chain and the certificate are the kit's e-signature engine (0028): each document sent is one sign
-- request whose text holds the SHA-256 of the exact PDF. Only the hashes of the links are kept.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, section, is_public) values ('sign_doc_days', '14', 'Days a link to sign a document works', 'general', false) on conflict (key) do nothing;
insert into app.agreement_version (kind, version, title, body, body_sha256)
select 'document_to_sign', 1, 'Document to sign', b, app.sha256_hex(b) from (select
  E'# {{title}}\n\nThis is document {{number}}, a PDF file sent by AdRunners. The SHA-256 of that file is {{file_sha256}}.\n\nThe person who signs has read that file. They sign it together with what they filled in on it.' as b) x;

create sequence app.sign_doc_number start 1001;
create table app.sign_doc (
  id              uuid primary key default gen_random_uuid(),
  number          text not null unique default 'DOC-' || nextval('app.sign_doc_number'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  created_by      uuid references app.staff (id) on delete set null,
  title           text not null check (length(btrim(title)) between 2 and 100),
  status          text not null default 'draft' check (status in ('draft', 'sent', 'signed', 'withdrawn')),
  -- who works on it: Sales for advertisers, Operations for distributors and print partners, an Admin sees all
  desk            text not null check (desk in ('admin', 'sales', 'ops')),
  party_kind      text not null check (party_kind in ('advertiser', 'distributor', 'printer', 'other')),
  party_id        uuid,
  signer_name     text not null check (length(btrim(signer_name)) between 2 and 120),
  signer_email    text not null check (signer_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  file_key        text not null check (file_key ~ '^sign/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.pdf$'),
  file_sha256     text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  bytes           bigint not null check (bytes between 1 and 15728640),
  pages           integer not null check (pages between 1 and 60),
  fields          jsonb not null default '[]'::jsonb,
  -- the PDF the signer reads: the upload with our values printed on it
  files_gone_at   timestamptz,
  sent_key        text check (sent_key ~ '^sign/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.pdf$'),
  sent_sha256     text check (sent_sha256 ~ '^[0-9a-f]{64}$'),
  sign_request_id uuid unique references app.sign_request (id),
  link_hashes     text[] not null default '{}',
  answers         jsonb,
  after_note      text check (length(after_note) <= 200),
  sent_at         timestamptz, opened_at timestamptz, told_on date, signed_at timestamptz, filed_at timestamptz, withdrawn_at timestamptz,
  withdrawn_why   text check (length(withdrawn_why) <= 300),
  check ((party_kind = 'other') = (party_id is null)),
  check (status not in ('sent', 'signed') or (sent_key is not null and sent_sha256 is not null and sign_request_id is not null))
);
create index sign_doc_created_by on app.sign_doc (created_by);
create index sign_doc_created_at on app.sign_doc (created_at desc);
create index sign_doc_party on app.sign_doc (party_id) where party_id is not null;
create index sign_doc_links on app.sign_doc using gin (link_hashes);
comment on table app.sign_doc is 'A PDF sent to one person to fill in and sign (0111). Only hashes of the private links are kept';
alter table app.sign_doc enable row level security;
revoke all on app.sign_doc from public, anon, authenticated, service_role;
revoke all on sequence app.sign_doc_number from public, anon, authenticated;

-- a signed document stays as it was signed: only its links, the day its copy was filed and a merged account may change
create function app.sign_doc_guard() returns trigger language plpgsql set search_path = '' as $$
declare v_free constant text[] := array['link_hashes', 'filed_at', 'party_id', 'updated_at', 'created_by'];
begin
  if tg_op = 'TRUNCATE' then raise exception 'A signed document cannot be changed or deleted.' using errcode = 'P0001'; end if;
  if old.status = 'signed' and (tg_op = 'DELETE' or (to_jsonb(new) - v_free) is distinct from (to_jsonb(old) - v_free)) then
    raise exception 'A signed document cannot be changed or deleted.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger sign_doc_guard before update or delete on app.sign_doc for each row execute function app.sign_doc_guard();
create trigger sign_doc_guard_all before truncate on app.sign_doc for each statement execute function app.sign_doc_guard();
create function app.signed_file_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'TRUNCATE' then raise exception 'A signed file cannot be changed or deleted.' using errcode = 'P0001'; end if;
  if old.kind like 'signed\_%' and (tg_op = 'DELETE' or (to_jsonb(new) - 'party_id') is distinct from (to_jsonb(old) - 'party_id')) then
    raise exception 'A signed file cannot be changed or deleted.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger signed_file_guard before update or delete on app.document for each row execute function app.signed_file_guard();
create trigger signed_file_guard_all before truncate on app.document for each statement execute function app.signed_file_guard();

-- ------------------------------------------------------------------ who may see what
create function app.sign_doc_may(p_desk text, p_role text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select p_role = 'admin' or (p_role in ('sales', 'ops') and p_desk = p_role) $$;
create function app.sign_doc_get(p_id text, p_role text, p_lock boolean default true) returns app.sign_doc language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.sign_doc;
begin
  if coalesce(p_id, '') !~ '^[0-9a-f-]{36}$' then raise exception 'That document was not found.' using errcode = 'P0001'; end if;
  if p_lock then select * into d from app.sign_doc where id = p_id::uuid for update; else select * into d from app.sign_doc where id = p_id::uuid; end if;
  if d.id is null or not app.sign_doc_may(d.desk, p_role) then raise exception 'That document was not found.' using errcode = 'P0001'; end if;
  return d;
end $$;
/* the signed copy in the shared document store: closed to a role that may not see the document */
create function app.sign_doc_shown(p_doc uuid, p_staff uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select not exists (select 1 from app.sign_doc d join app.sign_request q on q.id = d.sign_request_id where q.document_id = p_doc
    and not app.sign_doc_may(d.desk, coalesce((select case when s.owner then 'admin' else s.role end from app.staff s where s.id = p_staff and s.active), ''))) $$;
select pg_temp.patch_fn('app.document_for(uuid,uuid,uuid)'::regprocedure, 'where s.id = p_staff and s.active)', 'where s.id = p_staff and s.active) and app.sign_doc_shown(d.id, p_staff)');
select pg_temp.patch_fn('app.staff_advertiser(jsonb)'::regprocedure, 'from app.document d where d.party_id = a.id)', $n$from app.document d where d.party_id = a.id and app.sign_doc_shown(d.id, nullif(current_setting('app.staff_id', true), '')::uuid))$n$);

create function app.sign_doc_state(d app.sign_doc) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when d.status = 'sent' and (select q.expires_at <= now() from app.sign_request q where q.id = d.sign_request_id) then 'expired' when d.status = 'sent' and d.opened_at is not null then 'opened' else d.status end $$;

/* an advertiser, distributor or print partner this role works with */
create function app.sign_people(p_role text) returns table (kind text, id uuid, name text, email text, phone text, business text, at timestamptz) language sql stable security definer set search_path = app, pg_temp as $$
  select 'advertiser', a.id, coalesce(a.contact_name, a.business_name), a.email, a.phone, a.business_name, a.created_at from app.advertiser a where p_role in ('admin', 'sales') and not a.blocked and a.deleted_at is null
  union all select 'distributor', x.id, x.name, x.email, x.phone, null, x.created_at from app.distributor x where p_role in ('admin', 'ops') and x.status <> 'ended'
  union all select 'printer', s.id, coalesce(s.contact_name, s.name), s.email, s.phone, s.name, s.created_at from app.supplier s where p_role in ('admin', 'ops') and s.status = 'active' $$;
create function app.sign_people_find(p jsonb, p_role text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := lower(btrim(left(coalesce(p ->> 'q', ''), 60)));
begin
  if length(v) < 2 then return '[]'::jsonb; end if;
  v := '%' || replace(replace(replace(v, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return (select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'id', x.id, 'name', x.name, 'email', x.email, 'business', x.business)), '[]') from (
    select * from app.sign_people(p_role) q where lower(concat_ws(' ', q.name, q.business, q.email)) like v order by q.at desc limit 8) x);
end $$;

create function app.sign_docs_list(p jsonb, p_role text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', d.id, 'number', d.number, 'title', d.title, 'state', app.sign_doc_state(d), 'party_kind', d.party_kind, 'signer_name', d.signer_name, 'signer_email', d.signer_email,
      'created_at', d.created_at, 'sent_at', d.sent_at, 'opened_at', d.opened_at, 'signed_at', d.signed_at, 'withdrawn_at', d.withdrawn_at, 'expires_at', q.expires_at,
      'can_remind', d.status = 'sent' and q.expires_at > now() and d.told_on < (now() at time zone 'America/Toronto')::date, 'signed_file', q.document_id) x
    from app.sign_doc d left join app.sign_request q on q.id = d.sign_request_id
    where app.sign_doc_may(d.desk, p_role) and (nullif(p ->> 'id', '') is null or d.id::text = p ->> 'id') order by d.created_at desc limit 300) s $$;

create function app.sign_doc_view(p jsonb, p_role text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.sign_doc; q app.sign_request;
begin
  d := app.sign_doc_get(p ->> 'id', p_role, false);
  select * into q from app.sign_request where id = d.sign_request_id;
  return jsonb_build_object('id', d.id, 'number', d.number, 'title', d.title, 'state', app.sign_doc_state(d), 'party_kind', d.party_kind, 'party_id', d.party_id, 'signer_name', d.signer_name, 'signer_email', d.signer_email,
    'pages', d.pages, 'fields', d.fields, 'after_note', d.after_note, 'created_at', d.created_at, 'updated_at', d.updated_at, 'sent_at', d.sent_at, 'opened_at', d.opened_at, 'signed_at', d.signed_at, 'withdrawn_at', d.withdrawn_at,
    'withdrawn_why', d.withdrawn_why, 'expires_at', q.expires_at, 'signed_file', q.document_id, 'told_on', d.told_on, 'can_remind', d.status = 'sent' and q.expires_at > now() and d.told_on < (now() at time zone 'America/Toronto')::date,
    'by', (select s.name from app.staff s where s.id = d.created_by),
    'known', (select jsonb_build_object('phone', x.phone, 'business', x.business) from app.sign_people('admin') x where x.kind = d.party_kind and x.id = d.party_id));
end $$;

/* the stored file staff may open: the PDF as the signer reads it, or the upload while it is a draft */
create function app.sign_doc_files(p jsonb, p_role text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.sign_doc;
begin
  d := app.sign_doc_get(p ->> 'id', p_role, false);
  return jsonb_build_object('number', d.number, 'file_key', d.file_key, 'file_sha256', d.file_sha256, 'storage_key', case when d.status = 'draft' then d.file_key else coalesce(d.sent_key, d.file_key) end);
end $$;

-- ------------------------------------------------------------------ staff side
create function app.sign_party(p jsonb, p_role text, p_desk text) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_kind text := coalesce(nullif(p ->> 'party_kind', ''), 'other');
begin
  if v_kind not in ('advertiser', 'distributor', 'printer', 'other') then raise exception 'Pick who signs.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'signer_name', ''))) < 2 then raise exception 'Enter the full name of the person who signs.' using errcode = 'P0001'; end if;
  if lower(btrim(coalesce(p ->> 'signer_email', ''))) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Enter the email of the person who signs.' using errcode = 'P0001'; end if;
  if v_kind = 'other' then return coalesce(p_desk, p_role); end if;
  if not exists (select 1 from app.sign_people(p_role) x where x.kind = v_kind and x.id::text = p ->> 'party_id') then
    raise exception 'You can send documents to %.', case p_role when 'sales' then 'advertisers, or to a name and email' when 'ops' then 'distributors and print partners, or to a name and email' else 'someone on this list, or to a name and email' end using errcode = 'P0001';
  end if;
  return case v_kind when 'advertiser' then 'sales' else 'ops' end;
end $$;

/* places on the pages: a box in parts of its page from the top left, what goes in it and who fills it */
create function app.sign_fields_check(p jsonb, p_pages integer) returns void language plpgsql immutable set search_path = app, pg_temp as $$
declare f jsonb; k text;
begin
  if jsonb_typeof(p) is distinct from 'array' then raise exception 'The places on the page could not be read. Reload the page and try again.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p) > 120 then raise exception 'A document takes up to 120 places. Remove some.' using errcode = 'P0001'; end if;
  for f in select value from jsonb_array_elements(p) loop
    if coalesce(f ->> 'id', '') !~ '^[a-z0-9]{1,12}$' or coalesce(f ->> 'kind', '') not in ('signature', 'initials', 'name', 'date', 'text', 'check') or coalesce(f ->> 'who', '') not in ('us', 'signer')
      or (f ->> 'who' = 'us' and f ->> 'kind' not in ('text', 'check')) or length(coalesce(f ->> 'label', '')) > 80 or length(coalesce(f ->> 'value', '')) > 500 then
      raise exception 'One of the places on the page is not complete. Remove it and add it again.' using errcode = 'P0001';
    end if;
    foreach k in array array['page', 'x', 'y', 'w', 'h'] loop
      if jsonb_typeof(f -> k) is distinct from 'number' then raise exception 'One of the places on the page is not complete. Remove it and add it again.' using errcode = 'P0001'; end if;
    end loop;
    if (f ->> 'page')::numeric not between 1 and p_pages or (f ->> 'page')::numeric % 1 <> 0 or (f ->> 'x')::numeric < 0 or (f ->> 'y')::numeric < 0 or (f ->> 'w')::numeric < 0.005 or (f ->> 'h')::numeric < 0.004
      or (f ->> 'x')::numeric + (f ->> 'w')::numeric > 1.001 or (f ->> 'y')::numeric + (f ->> 'h')::numeric > 1.001 then
      raise exception 'One of the places is outside its page. Move it back.' using errcode = 'P0001';
    end if;
  end loop;
  if (select count(distinct x ->> 'id') <> count(*) from jsonb_array_elements(p) x) then raise exception 'Two places have the same name. Reload the page and try again.' using errcode = 'P0001'; end if;
end $$;

create function app.sign_doc_said(d app.sign_doc, p_what text, p_actor text) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.activity (kind, summary, url, actor) values ('document', d.number || ': ' || p_what, '/staff/documents/' || d.id, p_actor);
  select app.live_bump(array['sign_docs', 'activity']) $$;

create function app.sign_doc_new(p jsonb, p_staff uuid, p_role text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.sign_doc; v_desk text;
begin
  if length(btrim(coalesce(p ->> 'title', ''))) < 2 then raise exception 'Give the document a title.' using errcode = 'P0001'; end if;
  v_desk := app.sign_party(p, p_role, null);
  insert into app.sign_doc (created_by, title, desk, party_kind, party_id, signer_name, signer_email, file_key, file_sha256, bytes, pages)
  values (p_staff, left(btrim(p ->> 'title'), 100), v_desk, coalesce(nullif(p ->> 'party_kind', ''), 'other'), case when coalesce(nullif(p ->> 'party_kind', ''), 'other') <> 'other' then (p ->> 'party_id')::uuid end,
    left(btrim(p ->> 'signer_name'), 120), lower(btrim(p ->> 'signer_email')), p ->> 'file_key', p ->> 'file_sha256', (p ->> 'bytes')::bigint, (p ->> 'pages')::integer) returning * into d;
  perform app.sign_doc_said(d, 'uploaded', p_staff::text);
  return jsonb_build_object('ok', true, 'id', d.id);
end $$;

create function app.sign_doc_save(p jsonb, p_role text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.sign_doc; v_desk text; v_kind text;
begin
  d := app.sign_doc_get(p ->> 'id', p_role);
  if d.status <> 'draft' then raise exception 'This document is sent. Withdraw it to change it.' using errcode = 'P0001'; end if;
  if p ? 'fields' then perform app.sign_fields_check(p -> 'fields', d.pages); end if;
  if p ? 'signer_name' then
    if length(btrim(coalesce(p ->> 'title', ''))) < 2 then raise exception 'Give the document a title.' using errcode = 'P0001'; end if;
    v_desk := app.sign_party(p, p_role, d.desk); v_kind := coalesce(nullif(p ->> 'party_kind', ''), 'other');
    update app.sign_doc set title = left(btrim(p ->> 'title'), 100), desk = v_desk, party_kind = v_kind, party_id = case when v_kind <> 'other' then (p ->> 'party_id')::uuid end, signer_name = left(btrim(p ->> 'signer_name'), 120),
      signer_email = lower(btrim(p ->> 'signer_email')), after_note = nullif(left(btrim(p ->> 'after_note'), 200), '') where id = d.id;
  end if;
  update app.sign_doc set fields = coalesce(p -> 'fields', fields), updated_at = clock_timestamp() where id = d.id returning * into d;
  perform app.live_bump(array['sign_docs']);
  return jsonb_build_object('ok', true, 'updated_at', d.updated_at);
end $$;

/* a fresh private link: every link works until the document is withdrawn or expires; only the hash stays here */
create function app.sign_doc_link(p_id uuid) returns text language plpgsql security definer set search_path = app, pg_temp as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update app.sign_doc set link_hashes = (link_hashes || encode(sha256(convert_to(v, 'UTF8')), 'hex'))[greatest(1, cardinality(link_hashes) - 18):] where id = p_id;
  return v;
end $$;
create function app.sign_doc_mail(d app.sign_doc, p_code text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v text := app.sign_doc_link(d.id);
begin
  return jsonb_build_array(jsonb_build_object('code', p_code, 'to', d.signer_email, 'dedupe', p_code || ':' || d.id || ':' || left(v, 12), 'vars', jsonb_build_object('name', d.signer_name, 'number', d.number, 'title', d.title, 'token', v,
    'due_on', (select to_char(q.expires_at at time zone 'America/Toronto', 'YYYY-MM-DD') from app.sign_request q where q.id = d.sign_request_id))));
end $$;

/* p: id, updated_at (the draft the PDF was made from), sent_key, sent_sha256, content_sha256 (the text that is signed) */
create function app.sign_doc_send(p jsonb, p_staff uuid, p_role text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.sign_doc; v_req uuid; v_token text := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex');
begin
  d := app.sign_doc_get(p ->> 'id', p_role);
  if d.status <> 'draft' then raise exception 'This document is sent already.' using errcode = 'P0001'; end if;
  if d.updated_at <> (p ->> 'updated_at')::timestamptz then raise exception 'Someone changed this document just now. Look at it again, then send it.' using errcode = 'P0001'; end if;
  perform app.sign_fields_check(d.fields, d.pages);
  if not exists (select 1 from jsonb_array_elements(d.fields) f where f ->> 'kind' = 'signature' and f ->> 'who' = 'signer') then raise exception 'Add a place for the signature first.' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(d.fields) f where f ->> 'who' = 'us' and f ->> 'kind' = 'text' and btrim(coalesce(f ->> 'value', '')) = '') then raise exception 'Fill in the places that are ours, or give them to the signer.' using errcode = 'P0001'; end if;
  v_req := app.sign_request_create(p_staff, jsonb_build_object('token_sha256', v_token, 'kind', 'document_to_sign', 'subject', d.number || ', ' || d.title, 'party_id', case when d.party_kind = 'advertiser' then d.party_id end,
    'signer_name', d.signer_name, 'signer_email', d.signer_email, 'fields', jsonb_build_object('title', d.title, 'number', d.number, 'file_sha256', p ->> 'sent_sha256'), 'content_sha256', p ->> 'content_sha256',
    'expires_in', greatest(1, least(app.setting_int('sign_doc_days', 14), 90)) || ' days'));
  update app.sign_doc set status = 'sent', sent_at = now(), opened_at = null, told_on = (now() at time zone 'America/Toronto')::date, sent_key = p ->> 'sent_key', sent_sha256 = p ->> 'sent_sha256', sign_request_id = v_req,
    withdrawn_at = null, withdrawn_why = null, updated_at = now() where id = d.id returning * into d;
  perform app.sign_doc_said(d, 'sent to be signed', p_staff::text);
  return jsonb_build_object('ok', true, 'mail', app.sign_doc_mail(d, 'document_to_sign'));
end $$;

create function app.sign_doc_act(p jsonb, p_staff uuid, p_role text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.sign_doc; v_what text := p ->> 'what'; v_state text; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  d := app.sign_doc_get(p ->> 'id', p_role);
  v_state := app.sign_doc_state(d);
  if v_what in ('remind', 'link') then
    if v_state not in ('sent', 'opened') then raise exception 'This document is not waiting for a signature.' using errcode = 'P0001'; end if;
    if v_what = 'link' then
      perform app.sign_doc_said(d, 'a link was copied', p_staff::text);
      return jsonb_build_object('ok', true, 'token', app.sign_doc_link(d.id));
    end if;
    if d.told_on >= v_today then raise exception 'They got an email about this today. You can remind them again tomorrow.' using errcode = 'P0001'; end if;
    update app.sign_doc set told_on = v_today, updated_at = now() where id = d.id;
    perform app.sign_doc_said(d, 'reminder sent', p_staff::text);
    return jsonb_build_object('ok', true, 'mail', app.sign_doc_mail(d, 'document_reminder'));
  elsif v_what = 'withdraw' then
    if d.status = 'signed' then raise exception 'It is signed, so it cannot be withdrawn.' using errcode = 'P0001'; end if;
    if d.status = 'withdrawn' then raise exception 'It is withdrawn already.' using errcode = 'P0001'; end if;
    if v_state in ('sent', 'opened') then perform app.sign_request_close(p_staff, d.sign_request_id, coalesce(nullif(btrim(p ->> 'note'), ''), 'withdrawn')) where exists (select 1 from app.sign_request where id = d.sign_request_id and status = 'open'); end if;
    update app.sign_doc set status = 'withdrawn', withdrawn_at = now(), withdrawn_why = nullif(left(btrim(p ->> 'note'), 300), ''), link_hashes = '{}', updated_at = now() where id = d.id;
    perform app.sign_doc_said(d, 'withdrawn', p_staff::text);
  elsif v_what = 'reopen' then
    if v_state not in ('expired', 'withdrawn') then raise exception 'Withdraw it first, then change it.' using errcode = 'P0001'; end if;
    update app.sign_request set status = 'expired', closed_at = now() where id = d.sign_request_id and status = 'open';
    update app.sign_doc set status = 'draft', sign_request_id = null, link_hashes = '{}', sent_key = null, sent_sha256 = null, opened_at = null, updated_at = clock_timestamp() where id = d.id;
    perform app.sign_doc_said(d, 'open again to change', p_staff::text);
  else raise exception 'That choice is not available.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the signer's page
create function app.sign_doc_by_token(p_token text) returns app.sign_doc language sql stable security definer set search_path = app, pg_temp as $$
  select d.* from app.sign_doc d where p_token ~ '^[0-9a-f]{64}$' and d.link_hashes @> array[encode(sha256(convert_to(p_token, 'UTF8')), 'hex')]
    and (d.status = 'sent' or (d.status = 'signed' and d.signed_at > now() - interval '60 days')) $$;

create function app.sign_doc_page(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.sign_doc := app.sign_doc_by_token(p_token); q app.sign_request;
begin
  if d.id is null then return null; end if;
  select * into q from app.sign_request where id = d.sign_request_id;
  if d.status = 'sent' and (q.status <> 'open' or q.expires_at <= now()) then return jsonb_build_object('status', 'expired'); end if;
  if d.status = 'sent' and d.opened_at is null then
    perform app.sign_request_facts(q.token_sha256);
    update app.sign_doc set opened_at = now() where id = d.id;
    perform app.sign_doc_said(d, 'opened by the signer', null);
  end if;
  return jsonb_build_object('status', d.status, 'number', d.number, 'title', d.title, 'signer_name', d.signer_name, 'pages', d.pages, 'expires_at', q.expires_at, 'signed_at', d.signed_at, 'filed', q.document_id is not null,
    'content_sha256', q.content_sha256, 'fields', case when d.status = 'sent' then (select coalesce(jsonb_agg(f - 'value' order by o), '[]') from jsonb_array_elements(d.fields) with ordinality z(f, o) where f ->> 'who' = 'signer') else '[]'::jsonb end);
end $$;
/* the PDF to read while it waits, the signed copy after */
create function app.sign_doc_file(p_token text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.sign_doc := app.sign_doc_by_token(p_token); q app.sign_request;
begin
  if d.id is null then return null; end if;
  select * into q from app.sign_request where id = d.sign_request_id;
  if d.status = 'sent' then
    if q.status <> 'open' or q.expires_at <= now() then return null; end if;
    return jsonb_build_object('storage_key', d.sent_key, 'number', d.number);
  end if;
  return (select jsonb_build_object('storage_key', x.storage_key, 'number', d.number || '-signed') from app.document x where x.id = q.document_id);
end $$;

/* p: method, signed_name, drawn_key, consent, consent_text, content_sha256, values, ip, user_agent */
create function app.sign_doc_sign(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.sign_doc := app.sign_doc_by_token(p_token); q app.sign_request; f jsonb; v jsonb := '{}'; t text; c constant text := '[^a-z0-9]+';
begin
  if d.id is null then raise exception 'This link does not work any more. Ask us for a new one.' using errcode = 'P0001'; end if;
  select * into d from app.sign_doc where id = d.id for update;
  if d.status = 'signed' then return jsonb_build_object('ok', true, 'repeat', true); end if;
  select * into q from app.sign_request where id = d.sign_request_id for update;
  if d.status <> 'sent' or q.status <> 'open' or q.expires_at <= now() then raise exception 'This link does not work any more. Ask us for a new one.' using errcode = 'P0001'; end if;
  if p ->> 'content_sha256' is distinct from q.content_sha256 then raise exception 'This document has changed. Reload the page and read it again before you sign.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p -> 'consent') is distinct from 'boolean' or (p ->> 'consent')::boolean is not true then raise exception 'Tick the box to agree to sign electronically.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'method', '') not in ('typed', 'drawn') or (p ->> 'method' = 'drawn' and coalesce(p ->> 'drawn_key', '') = '') then raise exception 'Type your name or draw your signature.' using errcode = 'P0001'; end if;
  if regexp_replace(lower(coalesce(p ->> 'signed_name', '')), c, '', 'g') is distinct from regexp_replace(lower(d.signer_name), c, '', 'g') then
    raise exception 'Type your full name as it appears on the document: %.', d.signer_name using errcode = 'P0001'; end if;
  for f in select value from jsonb_array_elements(d.fields) where value ->> 'who' = 'signer' and value ->> 'kind' in ('text', 'check') loop
    t := btrim(left(coalesce(p #>> array['values', f ->> 'id'], ''), 500));
    if t = '' and coalesce((f ->> 'required')::boolean, false) then raise exception 'Fill in %.', coalesce(nullif(f ->> 'label', ''), 'every place that is marked as needed') using errcode = 'P0001'; end if;
    if t <> '' then v := v || jsonb_build_object(f ->> 'id', t); end if;
  end loop;
  -- what was filled in is part of the signed words, so the evidence chain covers it
  perform app.sign_complete(q.token_sha256, jsonb_build_object('method', p ->> 'method', 'signed_name', p ->> 'signed_name', 'drawn_key', p ->> 'drawn_key', 'consent', true,
    'consent_text', left(coalesce(p ->> 'consent_text', ''), 500) || ' The SHA-256 of what I filled in is ' || app.sha256_hex(v::text) || '.', 'content_sha256', q.content_sha256, 'ip', p ->> 'ip', 'user_agent', p ->> 'user_agent'));
  update app.sign_doc set status = 'signed', signed_at = now(), opened_at = coalesce(opened_at, now()), answers = v, updated_at = now() where id = d.id;
  if d.after_note is not null then
    perform app.todo_open('sign_doc', d.id, left(d.number || ' is signed: ' || d.after_note, 240), d.desk, '/staff/documents/' || d.id, (now() at time zone 'America/Toronto')::date + 1, 2);
  end if;
  perform app.sign_doc_said(d, 'signed', null);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the signed copy (the PDF job)
/* the places, the answers and the file behind a sign request; null for the other agreements */
create function app.sign_doc_job(p_request uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', d.id, 'number', d.number, 'title', d.title, 'sent_key', d.sent_key, 'sent_sha256', d.sent_sha256, 'fields', d.fields, 'answers', coalesce(d.answers, '{}'))
  from app.sign_doc d where d.sign_request_id = p_request and d.status = 'signed' $$;
/* once, when the copy is filed: the signer and the staff member who sent it hear of it */
create function app.sign_doc_filed(p_request uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.sign_doc; s app.staff; v_mail jsonb;
begin
  update app.sign_doc set filed_at = now() where sign_request_id = p_request and status = 'signed' and filed_at is null returning * into d;
  if d.id is null then return jsonb_build_object('mail', '[]'::jsonb); end if;
  v_mail := app.sign_doc_mail(d, 'document_signed');
  select * into s from app.staff where id = d.created_by and active;
  if s.id is not null then v_mail := v_mail || jsonb_build_array(jsonb_build_object('code', 'staff_document_signed', 'to', s.email, 'dedupe', 'staff_document_signed:' || d.id,
    'vars', jsonb_build_object('name', s.name, 'number', d.number, 'title', d.title, 'path', '/staff/documents/' || d.id))); end if;
  perform app.live_bump(array['sign_docs']);
  return jsonb_build_object('mail', v_mail);
end $$;

/* the PDFs of documents whose person deleted their account before signing: the minute tick deletes the files, then says so */
create function app.sign_doc_files_due() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'keys', array_remove(array[file_key, sent_key], null))), '[]') from (
    select * from app.sign_doc where status = 'withdrawn' and signer_email = 'deleted@example.invalid' and files_gone_at is null order by updated_at limit 20) d $$;
create function app.sign_doc_files_gone(p_ids uuid[]) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.sign_doc set files_gone_at = now() where id = any(p_ids) and status = 'withdrawn' and files_gone_at is null $$;

-- ------------------------------------------------------------------ search, merged and deleted accounts, the door
create function app.sign_doc_jump(p jsonb, p_role text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text := lower(btrim(left(coalesce(p ->> 'q', ''), 60)));
begin
  if length(v) < 2 then return '[]'::jsonb; end if;
  v := '%' || replace(replace(replace(v, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return (select coalesce(jsonb_agg(jsonb_build_object('kind', 'document', 'title', x.number || ', ' || x.title, 'detail', x.signer_name, 'url', '/staff/documents/' || x.id)), '[]') from (
    select * from app.sign_doc d where app.sign_doc_may(d.desk, p_role) and lower(concat_ws(' ', d.number, d.title, d.signer_name, d.signer_email)) like v order by d.created_at desc limit 4) x);
end $$;
select pg_temp.patch_fn('app.advertiser_merge(jsonb,uuid)'::regprocedure, 'update app.sign_request set party_id = b.id where party_id = a.id;', E'update app.sign_request set party_id = b.id where party_id = a.id;\n  update app.sign_doc set party_id = b.id where party_id = a.id;');
select pg_temp.patch_fn('app.account_delete(uuid,jsonb)'::regprocedure, 'update app.promo_code set active = false where advertiser_id = ad.id;', $n$update app.promo_code set active = false where advertiser_id = ad.id;
  update app.sign_request set status = 'void', closed_at = now(), closed_reason = 'account deleted' where status = 'open' and id in (select sign_request_id from app.sign_doc where party_id = ad.id and status = 'sent');
  update app.sign_doc set status = 'withdrawn', withdrawn_at = now(), withdrawn_why = 'The account was deleted', signer_name = 'Deleted account', signer_email = 'deleted@example.invalid', link_hashes = '{}', fields = '[]', after_note = null, updated_at = now()
    where party_id = ad.id and status <> 'signed';
  update app.sign_request set signer_name = 'Deleted account', signer_email = null, fields = '{}' where status = 'void' and party_id = ad.id;$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$then return app.staff_jump(p);$o$, $n$then return app.staff_jump(p) || app.sign_doc_jump(p, case when v_owner then 'admin' else v_role end);$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_read:runs_plan' then$o$,
  $n$when 'staff_read:sign_docs', 'staff_read:sign_doc', 'staff_read:sign_doc_files', 'staff_read:sign_people', 'staff_do:sign_doc_new', 'staff_do:sign_doc_save', 'staff_do:sign_doc_send', 'staff_do:sign_doc_act' then
      if v_role not in ('admin', 'sales', 'ops') and not v_owner then raise exception 'This is for Sales, Operations and administrators.' using errcode = '42501'; end if;
      if v_owner then v_role := 'admin'; end if;
      return case p_name when 'sign_docs' then app.sign_docs_list(p, v_role) when 'sign_doc' then app.sign_doc_view(p, v_role) when 'sign_doc_files' then app.sign_doc_files(p, v_role) when 'sign_people' then app.sign_people_find(p, v_role)
        when 'sign_doc_new' then app.sign_doc_new(p, p_staff, v_role) when 'sign_doc_save' then app.sign_doc_save(p, v_role) when 'sign_doc_send' then app.sign_doc_send(p, p_staff, v_role) else app.sign_doc_act(p, p_staff, v_role) end;
    when 'staff_read:runs_plan' then$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and (p.proname like 'sign\_doc%' or p.proname in ('sign_people', 'sign_people_find', 'sign_party', 'sign_fields_check', 'signed_file_guard')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.sign_doc_page(text), app.sign_doc_file(text), app.sign_doc_sign(text, jsonb), app.sign_doc_job(uuid), app.sign_doc_filed(uuid), app.sign_doc_files_due(), app.sign_doc_files_gone(uuid[]) to service_role;

update app.schema_marker set version = 111, applied_at = now();
