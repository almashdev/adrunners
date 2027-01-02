-- 0222 The program terms of distributors, signed (almash REQ-150). See docs/changes/0222_program_terms.md.
--   1. An Admin writes the terms as a draft and publishes them. Until then nothing is sent and nobody is asked for anything.
--   2. Published terms go to each distributor as a document to sign: the same page, signature record and signed copy as any other document.
--   3. Not signed: a reminder after 3 and 7 days, then a To do for Operations.
--   4. New terms are a new version: everybody signs again, and an older one still waiting is withdrawn. A new distributor gets the version that counts.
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


create table app.program_terms (
  version      integer primary key check (version >= 1),
  status       text not null default 'draft' check (status in ('draft', 'published')),
  body         text not null check (length(btrim(body)) between 50 and 20000),
  updated_at   timestamptz not null default now(),
  published_at timestamptz,
  published_by uuid references app.staff(id) on delete set null,
  file_key     text,
  file_sha256  text,
  bytes        bigint,
  pages        integer,
  fields       jsonb,
  check (status = 'draft' or (published_at is not null and file_key is not null and file_sha256 is not null and bytes is not null and pages is not null and fields is not null))
);
create unique index program_terms_one_draft on app.program_terms (status) where status = 'draft';
create index program_terms_by on app.program_terms (published_by);
create table app.program_terms_doc (
  distributor_id uuid not null references app.distributor(id) on delete cascade,
  version        integer not null references app.program_terms(version),
  doc_id         uuid not null unique references app.sign_doc(id) on delete cascade,
  primary key (distributor_id, version)
);
create index program_terms_doc_version on app.program_terms_doc (version);
alter table app.program_terms enable row level security;
alter table app.program_terms_doc enable row level security;
revoke all on app.program_terms, app.program_terms_doc from public, anon, authenticated;

insert into app.program_terms (version, body) values (1, $t$## The work
You deliver door hangers and flyers for us. You are your own boss: you choose which routes you accept, and you may say no to any of them.
Each route shows the map, the doors, the days and the pay before you accept it.

## At the door
Skip every door with a no flyers, no junk mail or no soliciting sign. Never open a mailbox.
Stay on the walkway, and skip a door that does not feel safe.

## Photos and your place
You take photos on the route, without faces or licence plates. Our office sees when and where a photo was taken. Advertisers see rounded dots and the photos we pick, never your name.

## Pay
You are paid for each door you deliver, at the rate on your page on the day you finish. We check each route, and then it goes on your pay statement.
A route we cannot confirm goes back to you with the reason, so you can put it right.

## A new rate or new terms
We tell you before a new rate starts. When these terms change, we ask you to sign the new ones.

## Stopping
You can stop at any time. Finish the routes you accepted or give them back on your page, so we can find somebody else. Doors you delivered and we confirmed are still paid.
We can stop offering routes too. We write to you and say why.

## Taxes and insurance
You work for yourself, so you look after your own taxes, insurance and permits. We may ask for a document that shows them.$t$);

/* For the page of an Admin: the draft, what counts now, and who signed it. */
create function app.program_terms_state() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with cur as (select * from app.program_terms where status = 'published' order by version desc limit 1)
  select jsonb_build_object('draft', (select jsonb_build_object('version', version, 'body', body, 'updated_at', updated_at) from app.program_terms where status = 'draft'),
    'current', (select jsonb_build_object('version', version, 'body', body, 'published_at', published_at) from cur),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'doc_id', s.id, 'state', case when coalesce(btrim(d.email), '') = '' and s.id is null then 'no_email' when s.id is null then 'next' else app.sign_doc_state(s) end, 'signed_at', s.signed_at, 'sent_at', s.sent_at) order by (s.signed_at is not null), d.name)
      from app.distributor d left join (app.program_terms_doc t join app.sign_doc s on s.id = t.doc_id) on t.distributor_id = d.id and t.version = (select version from cur) where d.status in ('active', 'paused') and exists (select 1 from cur)), '[]')) $$;

create function app.program_terms_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_body text := btrim(replace(coalesce(p ->> 'body', ''), E'\r', ''));
begin
  if length(v_body) not between 50 and 20000 then raise exception 'Write the terms: 50 to 20,000 letters.' using errcode = 'P0001'; end if;
  update app.program_terms set body = v_body, updated_at = now() where status = 'draft';
  if not found then insert into app.program_terms (version, body) select coalesce(max(version), 0) + 1, v_body from app.program_terms; end if;
  return jsonb_build_object('ok', true, 'message', 'The draft is saved. Nobody is asked to sign until you publish it.');
end $$;

/* `p` holds the PDF the server made from the draft. `body` is the text it was made from, so a draft changed meanwhile is not published. */
create function app.program_terms_publish(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare t app.program_terms; n integer;
begin
  select * into t from app.program_terms where status = 'draft' for update;
  if t.version is null then raise exception 'There is no draft to publish. Save your changes first.' using errcode = 'P0001'; end if;
  if t.body is distinct from p ->> 'body' then raise exception 'The draft changed just now. Read it again, then publish it.' using errcode = 'P0001'; end if;
  if t.body = (select body from app.program_terms where status = 'published' order by version desc limit 1) then raise exception 'These are the terms that count now. Change the text first.' using errcode = 'P0001'; end if;
  perform app.sign_fields_check(p -> 'fields', (p ->> 'pages')::integer, 1);
  update app.program_terms set status = 'published', published_at = now(), published_by = p_staff, file_key = p ->> 'file_key', file_sha256 = p ->> 'file_sha256', bytes = (p ->> 'bytes')::bigint, pages = (p ->> 'pages')::integer, fields = p -> 'fields' where version = t.version;
  select count(*) into n from app.distributor where status in ('active', 'paused') and coalesce(btrim(email), '') <> '';
  insert into app.activity (kind, summary, url, actor) values ('program_terms', 'Program terms for distributors published, version ' || t.version, '/staff/terms', p_staff::text);
  perform app.live_bump(array['runs', 'activity']);
  return jsonb_build_object('ok', true, 'message', 'Published. ' || n || case when n = 1 then ' distributor gets' else ' distributors get' end || ' an email to sign in the next minutes.');
end $$;

/* The tick: gives each distributor the version that counts, withdraws an older one still waiting, reminds, then asks Operations to call. Returns the emails with their link. */
create function app.job_program_terms(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare t app.program_terms; d app.distributor; r record; v_doc uuid; v_mail jsonb := '[]';
begin
  select * into t from app.program_terms where status = 'published' order by version desc limit 1;
  -- a To do stays while their copy waits, or could not be made yet
  for r in select x.subject_id from app.todo x where x.kind = 'program_terms_unsigned' and x.done_at is null and not exists (
      select 1 from app.program_terms_doc q join app.sign_doc s on s.id = q.doc_id join app.distributor w on w.id = q.distributor_id where q.distributor_id = x.subject_id and s.status = 'sent' and w.status in ('active', 'paused'))
      and not exists (select 1 from app.distributor w where w.id = x.subject_id and w.status in ('active', 'paused') and not exists (select 1 from app.program_terms_doc q where q.distributor_id = w.id and q.version = t.version)) loop
    perform app.todo_close('program_terms_unsigned', r.subject_id);
  end loop;
  if t.version is null then return '[]'; end if;
  for r in select s.id from app.program_terms_doc q join app.sign_doc s on s.id = q.doc_id where q.version < t.version and s.status = 'sent' limit 50 loop
    perform app.sign_doc_act(jsonb_build_object('id', r.id, 'what', 'withdraw', 'note', 'New terms take its place.'), t.published_by, 'admin');
  end loop;
  for d in select w.* from app.distributor w where w.status in ('active', 'paused') and coalesce(btrim(w.email), '') <> '' and length(btrim(w.name)) >= 2
      and not exists (select 1 from app.program_terms_doc q where q.distributor_id = w.id and q.version = t.version) order by w.created_at limit 20 for update skip locked loop
    begin
      insert into app.sign_doc (created_by, title, desk, file_key, file_sha256, bytes, pages, fields) values (t.published_by, 'Program terms for distributors', 'ops', t.file_key, t.file_sha256, t.bytes, t.pages, t.fields) returning id into v_doc;
      perform app.sign_signers_set(v_doc, jsonb_build_array(jsonb_build_object('name', d.name, 'email', d.email, 'party_kind', 'distributor', 'party_id', d.id)), 'admin', 'ops');
      v_mail := v_mail || (app.sign_doc_send(jsonb_build_object('id', v_doc, 'updated_at', (select updated_at from app.sign_doc where id = v_doc), 'sent_key', t.file_key, 'sent_sha256', t.file_sha256), t.published_by, 'admin') -> 'mail');
      insert into app.program_terms_doc (distributor_id, version, doc_id) values (d.id, t.version, v_doc);
      perform app.todo_close('program_terms_unsigned', d.id);
    exception when sqlstate 'P0001' then   -- a name or an address a document cannot carry: a person looks
      perform app.todo_open('program_terms_unsigned', d.id, 'The program terms could not go to ' || d.name || ': check the name and the email', 'ops', '/staff/distributors/' || d.id, app.today(), 2);
    end;
  end loop;
  for r in select s.id, g.id as signer, g.told_count, g.told_at, g.link_until, w.id as who, w.name from app.program_terms_doc q join app.sign_doc s on s.id = q.doc_id join app.sign_doc_signer g on g.doc_id = s.id join app.distributor w on w.id = q.distributor_id
      where q.version = t.version and s.status = 'sent' and g.signed_at is null and w.status in ('active', 'paused') and (g.told_at < p_now - interval '3 days' or g.told_at is null and app.own_address() is not null) limit 50 loop
    -- an email that did not leave (no address of our own yet, or the queue refused it) goes again
    if r.told_at is null then
      v_mail := v_mail || app.sign_doc_tell((select x from app.sign_doc x where x.id = r.id), array[r.signer], 'document_to_sign', t.published_by, 'admin');
    elsif r.told_count = 1 or (r.told_count = 2 and r.told_at < p_now - interval '4 days') then
      v_mail := v_mail || app.sign_doc_tell((select x from app.sign_doc x where x.id = r.id), array[r.signer], 'document_reminder', t.published_by, 'admin');
    elsif r.told_count >= 3 then
      perform app.todo_open('program_terms_unsigned', r.who, 'Call ' || r.name || ': the program terms are not signed yet', 'ops', '/staff/distributors/' || r.who, app.today(), 2);
    end if;
  end loop;
  return v_mail;
end $$;

/* The distributor opens their own copy to sign from their page. */
create function app.program_terms_link(p_token text) returns text language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor := app.distributor_by_token(p_token); v_signer uuid; v_ended boolean;
begin
  if d.id is null then return null; end if;
  select g.id, g.link_until <= now() into v_signer, v_ended from app.program_terms_doc q join app.sign_doc s on s.id = q.doc_id join app.sign_doc_signer g on g.doc_id = s.id where q.distributor_id = d.id and s.status = 'sent' and g.signed_at is null order by q.version desc limit 1 for update of g;
  if v_signer is null then return null; end if;
  -- an ended link of an earlier email stays dead: the old ones go before the end moves
  if v_ended then update app.sign_doc_signer set link_hashes = '{}', link_until = now() + interval '14 days' where id = v_signer; end if;
  return '/sign/' || app.sign_signer_link(v_signer);
end $$;
revoke all on function app.program_terms_state(), app.program_terms_save(jsonb), app.program_terms_publish(jsonb, uuid), app.job_program_terms(timestamptz), app.program_terms_link(text) from public, anon, authenticated;
grant execute on function app.job_program_terms(timestamptz), app.program_terms_link(text) to service_role;

select pg_temp.patch_fn('app.distributor_routes(text)'::regprocedure, $o$'document_need', app$o$, $n$'terms_to_sign', exists (select 1 from app.program_terms_doc q join app.sign_doc s on s.id = q.doc_id where q.distributor_id = d.id and s.status = 'sent'), 'document_need', app$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'ops_do:incident_step' then$o$, $n$when 'admin_read:program_terms' then return app.program_terms_state();
    when 'admin_do:program_terms_save' then return app.program_terms_save(p);
    when 'admin_do:program_terms_publish' then return app.program_terms_publish(p, p_staff);
    when 'ops_do:incident_step' then$n$);

update app.schema_marker set version = 222, applied_at = now();
