-- 0128 Files sent in the background, several at once (almash REQ-112, Dec 25 2026). See docs/changes/0128_uploads.md
-- Uploads sent in the background (kit uploads): what was already stored for a key the device made, so a retry stores nothing
-- twice. After platform. One table behind the server role; storeOnce in @almash/kit/uploads/server calls the functions.
--   upload_claim(owner, place, key)          {"state":"new","try":n}, {"state":"busy"} or {"state":"done","answer":{...}}
--   upload_done(owner, place, key, answer)   keeps the answer; the first one kept wins and is given back
--   upload_release(owner, place, key, try)   the try failed: the next one starts clean
-- Owner is the account's id. A device keeps a file for 7 days, so a key is kept for 14. A try with no answer after 5 minutes
-- (the server stopped) may be taken over.
create table app.upload_receipt (
  owner      text not null check (length(owner) between 1 and 160 and owner !~ '[@[:space:]]'),
  place      text not null check (place ~ '^[a-z0-9][a-z0-9_-]{0,59}$'),
  key        uuid not null,
  tries      int not null default 1,
  claimed_at timestamptz not null default now(),
  answer     jsonb check (pg_column_size(answer) <= 8192),
  created_at timestamptz not null default now(),
  primary key (owner, place, key)
);
create index upload_receipt_created on app.upload_receipt (created_at);
alter table app.upload_receipt enable row level security;
revoke all on app.upload_receipt from public, anon, authenticated, service_role;

create function app.upload_claim(p_owner text, p_place text, p_key uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.upload_receipt;
begin
  delete from app.upload_receipt where created_at < now() - interval '14 days';
  insert into app.upload_receipt as u (owner, place, key) values (p_owner, p_place, p_key)
    on conflict (owner, place, key) do update set tries = u.tries + 1, claimed_at = now()
      where u.answer is null and u.claimed_at < now() - interval '5 minutes'
    returning * into r;
  if found then return jsonb_build_object('state', 'new', 'try', r.tries); end if;
  select * into r from app.upload_receipt where owner = p_owner and place = p_place and key = p_key;
  if r.answer is null then return jsonb_build_object('state', 'busy'); end if;
  return jsonb_build_object('state', 'done', 'answer', r.answer);
end $$;
create function app.upload_done(p_owner text, p_place text, p_key uuid, p_answer jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb;
begin
  update app.upload_receipt set answer = coalesce(answer, p_answer) where owner = p_owner and place = p_place and key = p_key returning answer into v;
  return coalesce(v, p_answer);
end $$;
create function app.upload_release(p_owner text, p_place text, p_key uuid, p_try int) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  delete from app.upload_receipt where owner = p_owner and place = p_place and key = p_key and answer is null and tries = p_try
$$;
revoke all on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) from public, anon, authenticated;
grant execute on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) to service_role;

-- Several artwork files from one pick are one piece of news: one alert and one line in the activity in ten minutes, not one a file.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.artwork_add(jsonb,uuid,uuid,text)'::regprocedure, $o$  if p_staff is null then
$o$, $n$  if p_staff is null and not exists (select 1 from app.artwork_file f where f.booking_id = b.id and f.id <> v_id and f.by_staff is null and f.created_at > now() - interval '10 minutes') then
$n$);

update app.schema_marker set version = 128, applied_at = now();
