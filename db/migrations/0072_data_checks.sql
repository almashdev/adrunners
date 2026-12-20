-- 0072: Data checks as a registry (REQ-029, REQ-035; kit 0.42.0 sql/data-checks.sql.tmpl filled with app.staff). The
-- advertiser pop-up (0035) already told an advertiser what to fix and staff could email a reminder; staff could not answer
-- a warning and distributors had no checks. Now each advertiser check is a row in app.data_check with its app.dc_<key>(uuid)
-- reading the same rule (app.advertiser_checks stays the one implementation), and three distributor checks are new: phone,
-- payout details (blocking: an active distributor with no way to be paid) and a bank account in another name. Staff see the
-- kit pop-up on the advertiser and distributor pages, put a warning off or mark it correct with a reason (the advertiser's own
-- pop-up closes it too), and email the person what to fix from /staff/data-checks (once in 20 hours at most;
-- distributor_data_check is new). New tables: row-level security on, no policy, no grant (the door reaches them).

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

-- ------------------------------------------------------------------ the kit template (data-checks.sql.tmpl, kit 0.42.0)
create table app.data_check (
  key      text primary key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  subject  text not null check (subject ~ '^[a-z][a-z_]{1,30}$'),
  severity text not null check (severity in ('blocking', 'warning')),
  label    text not null check (char_length(label) between 3 and 120),
  sort     integer not null default 0,
  active   boolean not null default true
);
create table app.data_check_answer (
  key         text not null references app.data_check (key) on delete cascade,
  subject_id  uuid not null,
  answer      text not null check (answer in ('later', 'correct')),
  reason      text check (char_length(reason) <= 300),
  fingerprint text not null,
  until       timestamptz,
  by_staff    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (key, subject_id)
);
create index data_check_answer_by on app.data_check_answer (by_staff);
create table app.data_check_reminder (
  subject     text not null,
  subject_id  uuid not null,
  sent_at     timestamptz not null default now(),
  by_staff    uuid references app.staff (id) on delete set null,
  primary key (subject, subject_id)
);
create index data_check_reminder_by on app.data_check_reminder (by_staff);
alter table app.data_check enable row level security;
alter table app.data_check_answer enable row level security;
alter table app.data_check_reminder enable row level security;
revoke all on app.data_check, app.data_check_answer, app.data_check_reminder from public, anon, authenticated, service_role;

create function app.dc_issue(p_message text, p_fix text, p_value text) returns jsonb language sql immutable set search_path = app, pg_temp as $$
  select jsonb_build_object('message', p_message, 'fix', p_fix, 'fingerprint', md5(coalesce(p_value, '')))
$$;
create function app.dc_postal_province(p_postal text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when upper(regexp_replace(coalesce(p_postal, ''), '\s', '', 'g')) ~ '^[ABCEGHJ-NPRSTVXY][0-9][A-Z][0-9][A-Z][0-9]$' then
    case left(upper(btrim(p_postal)), 1)
      when 'A' then 'NL' when 'B' then 'NS' when 'C' then 'PE' when 'E' then 'NB' when 'G' then 'QC' when 'H' then 'QC' when 'J' then 'QC'
      when 'K' then 'ON' when 'L' then 'ON' when 'M' then 'ON' when 'N' then 'ON' when 'P' then 'ON' when 'R' then 'MB' when 'S' then 'SK'
      when 'T' then 'AB' when 'V' then 'BC' when 'X' then 'NT' when 'Y' then 'YT' end end
$$;
create function app.dc_phone_ok(p_phone text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select coalesce(regexp_replace(regexp_replace(p_phone, '[^0-9]', '', 'g'), '^1(?=[0-9]{10}$)', '') ~ '^[2-9][0-9]{2}[2-9][0-9]{6}$', false)
$$;
create function app.dc_same_name(p_a text, p_b text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select exists (
    select 1 from regexp_split_to_table(lower(regexp_replace(coalesce(p_a, ''), '[^[:alpha:] ]', ' ', 'g')), '\s+') a
     where char_length(a) >= 2
       and a in (select b from regexp_split_to_table(lower(regexp_replace(coalesce(p_b, ''), '[^[:alpha:] ]', ' ', 'g')), '\s+') b))
$$;

create function app.data_issues_of(p_subject text, p_id uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare k app.data_check; v jsonb; out jsonb := '[]'::jsonb; a app.data_check_answer;
begin
  if p_id is null then return out; end if;
  for k in select * from app.data_check where subject = p_subject and active order by sort, key loop
    continue when to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null;
    execute format('select app.%I($1)', 'dc_' || k.key) into v using p_id;
    continue when v is null;
    a := null;
    select * into a from app.data_check_answer where key = k.key and subject_id = p_id;
    continue when a.key is not null and k.severity = 'warning' and a.fingerprint = v ->> 'fingerprint' and (a.answer = 'correct' or a.until > now());
    out := out || jsonb_build_object('key', k.key, 'severity', k.severity, 'label', k.label, 'message', v ->> 'message', 'fix', v ->> 'fix', 'fingerprint', v ->> 'fingerprint');
  end loop;
  return out;
end $$;

create function app.data_check_unwired() returns setof text language sql stable security definer set search_path = app, pg_temp as $$
  select k.key from app.data_check k where to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null order by k.key
$$;

create function app.data_check_answer_do(p_key text, p_subject uuid, p_answer text, p_reason text, p_staff uuid, p_later_hours integer default 24)
returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.data_check; v jsonb;
begin
  select * into k from app.data_check where key = p_key and active;
  if k.key is null then raise exception 'That check was not found.' using errcode = 'P0001'; end if;
  if k.severity = 'blocking' then raise exception 'This one cannot be put off: it has to be fixed.' using errcode = 'P0001'; end if;
  if p_answer is null or p_answer not in ('later', 'correct') then raise exception 'Choose Remind me later or It is correct.' using errcode = 'P0001'; end if;
  if p_answer = 'correct' and p_staff is null then raise exception 'Only staff can confirm a detail is correct.' using errcode = 'P0001'; end if;
  if p_answer = 'correct' and char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Say why it is correct, in a few words.' using errcode = 'P0001'; end if;
  if to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null then return; end if;
  execute format('select app.%I($1)', 'dc_' || k.key) into v using p_subject;
  if v is null then return; end if;
  insert into app.data_check_answer (key, subject_id, answer, reason, fingerprint, until, by_staff)
  values (k.key, p_subject, p_answer, nullif(left(btrim(coalesce(p_reason, '')), 300), ''), v ->> 'fingerprint',
          case when p_answer = 'later' then now() + make_interval(hours => greatest(coalesce(p_later_hours, 24), 1)) end, p_staff)
  on conflict (key, subject_id) do update set answer = excluded.answer, reason = excluded.reason, fingerprint = excluded.fingerprint,
    until = excluded.until, by_staff = excluded.by_staff, created_at = now();
end $$;

create function app.data_check_reminder_ok(p_subject text, p_id uuid, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; last timestamptz;
begin
  select sent_at into last from app.data_check_reminder where subject = p_subject and subject_id = p_id;
  if last > now() - interval '20 hours' then raise exception 'A reminder went out in the last day. Try again tomorrow.' using errcode = 'P0001'; end if;
  delete from app.data_check_answer a using app.data_check k where a.key = k.key and k.subject = p_subject and a.subject_id = p_id and a.answer = 'later';
  v := app.data_issues_of(p_subject, p_id);
  if jsonb_array_length(v) = 0 then raise exception 'Nothing is open on this record.' using errcode = 'P0001'; end if;
  insert into app.data_check_reminder (subject, subject_id, sent_at, by_staff) values (p_subject, p_id, now(), p_staff)
  on conflict (subject, subject_id) do update set sent_at = excluded.sent_at, by_staff = excluded.by_staff;
  return v;
end $$;

insert into app.setting (key, value, label, section) values ('data_check_later_hours', '24', 'How long Remind me later closes a data check (hours)', 'general') on conflict (key) do nothing;

-- ------------------------------------------------------------------ advertiser checks: the pop-up's rules, one row each
-- app.dc_advertiser_pick reads one check of app.advertiser_checks at one level, so the rule lives once. The value the
-- advertiser gave is the fingerprint, as in their own pop-up (data_check_seen).
create function app.dc_advertiser_pick(p_id uuid, p_code text, p_level text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue(coalesce(c ->> 'title', '') || '. ' || coalesce(c ->> 'text', ''), 'The advertiser fixes it in the pop-up in their account (' || coalesce(c ->> 'label', 'the detail') || ').', coalesce(c ->> 'value', ''))
    from jsonb_array_elements(app.advertiser_checks(p_id)) c where c ->> 'code' = p_code and c ->> 'level' = p_level limit 1 $$;
create function app.dc_advertiser_name_block(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_advertiser_pick(p, 'advertiser_name', 'blocking') $$;
create function app.dc_advertiser_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_advertiser_pick(p, 'advertiser_name', 'warning') $$;
create function app.dc_advertiser_phone(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_advertiser_pick(p, 'advertiser_phone', 'warning') $$;
create function app.dc_advertiser_postal(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_advertiser_pick(p, 'advertiser_postal', 'warning') $$;
create function app.dc_advertiser_name_mismatch(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select app.dc_advertiser_pick(p, 'advertiser_name_mismatch', 'warning') $$;

-- ------------------------------------------------------------------ distributor checks (new)
create function app.dc_distributor_phone(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue(case when d.phone is null then 'No phone number for this distributor.' else 'The distributor''s phone (' || d.phone || ') is not a Canadian or US number.' end,
      'Ask the distributor for a mobile number with the area code and save it on their page. Operations call it on a run day.', d.phone)
    from app.distributor d where d.id = p and d.status <> 'ended' and not app.dc_phone_ok(d.phone) $$;
create function app.dc_distributor_payout(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue(case d.payout_method when 'bank' then 'Paid by bank transfer, but no bank account is saved, so this distributor cannot be paid.'
      else 'Paid by e-Transfer, but no e-Transfer email is saved, so this distributor cannot be paid.' end,
      case d.payout_method when 'bank' then 'Email the distributor a new private link: they add their bank account on their statement page.' else 'Add the e-Transfer email on the distributor''s page.' end,
      d.payout_method)
    from app.distributor d where d.id = p and d.status = 'active'
     and ((d.payout_method = 'etransfer' and coalesce(d.payout_email, d.email) is null)
       or (d.payout_method = 'bank' and not exists (select 1 from app.payout_bank b where b.party_id = d.id and b.is_current))) $$;
create function app.dc_distributor_payout_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('The bank account is in the name "' || b.account_holder || '", which is not the distributor (' || d.name || ').',
      'Check the account belongs to the distributor. If it is correct (a spouse or their company), say why.', b.account_holder || '|' || d.name)
    from app.distributor d join app.payout_bank b on b.party_id = d.id and b.is_current
   where d.id = p and d.status <> 'ended' and not app.dc_same_name(b.account_holder, d.name) $$;

insert into app.data_check (key, subject, severity, label, sort) values
  ('advertiser_name_block', 'advertiser', 'blocking', 'Name missing with a slot booked', 1),
  ('advertiser_name', 'advertiser', 'warning', 'Name missing', 2),
  ('advertiser_phone', 'advertiser', 'warning', 'Phone missing or not valid', 3),
  ('advertiser_postal', 'advertiser', 'warning', 'Postal code outside the area we serve', 4),
  ('advertiser_name_mismatch', 'advertiser', 'warning', 'Name differs from the signed terms', 5),
  ('distributor_payout', 'distributor', 'blocking', 'No way to pay this distributor', 10),
  ('distributor_payout_name', 'distributor', 'warning', 'Bank account in another name', 11),
  ('distributor_phone', 'distributor', 'warning', 'Phone missing or not valid', 12);

-- the advertiser's own pop-up leaves out a warning staff marked correct (same value)
select pg_temp.patch_fn('app.advertiser_data_checks(uuid)'::regprocedure,
  $o$and d.until > now() and d.fingerprint = coalesce(e ->> 'value', ''))$o$,
  $n$and d.until > now() and d.fingerprint = coalesce(e ->> 'value', ''))
     and not exists (select 1 from app.data_check_answer x where x.subject_id = me.id and x.answer = 'correct' and x.key = e ->> 'code' and x.fingerprint = md5(coalesce(e ->> 'value', '')))$n$);

-- ------------------------------------------------------------------ staff: the list, the record pages, the answers, the reminder
create or replace function app.data_checks_view() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'advertisers', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', coalesce(a.business_name, a.contact_name, a.email), 'email', a.email, 'checks', app.advertiser_checks(a.id), 'issues', x.i,
        'reminded_at', (select r.sent_at from app.data_check_reminder r where r.subject = 'advertiser' and r.subject_id = a.id)) order by a.created_at desc), '[]'::jsonb)
      from app.advertiser a cross join lateral (select app.data_issues_of('advertiser', a.id) i) x
     where a.blocked = false and a.deleted_at is null and jsonb_array_length(x.i) > 0),
    'distributors', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'email', coalesce(d.email, d.payout_email), 'status', d.status, 'issues', x.i,
        'reminded_at', (select r.sent_at from app.data_check_reminder r where r.subject = 'distributor' and r.subject_id = d.id)) order by d.created_at desc), '[]'::jsonb)
      from app.distributor d cross join lateral (select app.data_issues_of('distributor', d.id) i) x
     where d.status <> 'ended' and jsonb_array_length(x.i) > 0)) $$;

create function app.data_check_answer_staff(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.data_check; v_id uuid;
begin
  select * into k from app.data_check where key = p ->> 'key';
  if k.key is null then raise exception 'That check was not found.' using errcode = 'P0001'; end if;
  begin v_id := (p ->> 'subject_id')::uuid; exception when invalid_text_representation then v_id := null; end;
  if v_id is null or (k.subject = 'advertiser' and not exists (select 1 from app.advertiser where id = v_id))
     or (k.subject = 'distributor' and not exists (select 1 from app.distributor where id = v_id)) then
    raise exception 'That record was not found.' using errcode = 'P0001'; end if;
  perform app.data_check_answer_do(k.key, v_id, p ->> 'answer', p ->> 'reason', p_staff, coalesce(app.setting_int('data_check_later_hours'), 24));
  perform app.live_bump(array['bookings']);
  return jsonb_build_object('ok', true);
end $$;

-- An advertiser: the facts the server writes the email from (advertiser_data_check). A distributor: the email to queue
-- (distributor_data_check). Both once in 20 hours at most, and a Remind me later answer comes back with the reminder.
create or replace function app.data_check_remind(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.advertiser; d app.distributor; v jsonb;
begin
  if coalesce(p ->> 'subject', 'advertiser') = 'distributor' then
    select * into d from app.distributor where id = (p ->> 'id')::uuid and status <> 'ended';
    if d.id is null then raise exception 'That distributor was not found.' using errcode = 'P0001'; end if;
    if coalesce(d.email, d.payout_email) is null then raise exception 'This distributor has no email address. Call them instead.' using errcode = 'P0001'; end if;
    v := app.data_check_reminder_ok('distributor', d.id, p_staff);
    return jsonb_build_object('ok', true, 'n', jsonb_array_length(v), 'mail', app.distributor_mail(d, 'distributor_data_check',
      jsonb_build_object('items', (select string_agg(e ->> 'message', E'\n') from jsonb_array_elements(v) e)), 'dcheck:' || d.id || ':' || current_date));
  end if;
  select * into a from app.advertiser where id = (p ->> 'id')::uuid and email is not null;
  if a.id is null then raise exception 'That advertiser was not found.' using errcode = 'P0001'; end if;
  v := app.data_check_reminder_ok('advertiser', a.id, p_staff);
  return jsonb_build_object('ok', true, 'to', a.email, 'name', coalesce(a.contact_name, a.business_name, ''), 'items', (select jsonb_agg(e ->> 'label') from jsonb_array_elements(v) e), 'day', current_date);
end $$;

select pg_temp.patch_fn('app.staff_advertiser(jsonb)'::regprocedure, $o$'checks', app.advertiser_checks(a.id),$o$,
  $n$'checks', app.advertiser_checks(a.id), 'data_checks', app.data_issues_of('advertiser', a.id),$n$);
select pg_temp.patch_fn('app.distributor_view(jsonb)'::regprocedure, $o$'drops', app.distributor_drops_json(d.id),$o$,
  $n$'drops', app.distributor_drops_json(d.id), 'data_checks', app.data_issues_of('distributor', d.id),$n$);
-- Finance answers payout checks and reminds too.
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'bank_lines_add', 'bank_line_act')$o$,
  $n$'bank_lines_add', 'bank_line_act', 'data_check_answer', 'data_check_remind')$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:data_check_remind' then return app.data_check_remind(p, p_staff);$o$,
  $n$when 'staff_do:data_check_remind' then return app.data_check_remind(p, p_staff);
    when 'staff_do:data_check_answer' then return app.data_check_answer_staff(p, p_staff);$n$);

do $$ declare f text; begin
  foreach f in array array['app.dc_issue(text, text, text)', 'app.dc_postal_province(text)', 'app.dc_phone_ok(text)', 'app.dc_same_name(text, text)',
    'app.data_issues_of(text, uuid)', 'app.data_check_unwired()', 'app.data_check_answer_do(text, uuid, text, text, uuid, integer)', 'app.data_check_reminder_ok(text, uuid, uuid)',
    'app.dc_advertiser_pick(uuid, text, text)', 'app.dc_advertiser_name_block(uuid)', 'app.dc_advertiser_name(uuid)', 'app.dc_advertiser_phone(uuid)', 'app.dc_advertiser_postal(uuid)',
    'app.dc_advertiser_name_mismatch(uuid)', 'app.dc_distributor_phone(uuid)', 'app.dc_distributor_payout(uuid)', 'app.dc_distributor_payout_name(uuid)',
    'app.data_check_answer_staff(jsonb, uuid)', 'app.data_checks_view()', 'app.data_check_remind(jsonb, uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 72, applied_at = now();
