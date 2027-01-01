-- 0184 e-Transfers are matched to what an advertiser owes (almash REQ-150): by the number in the message, then the site's AI, then a person.
-- It records by itself only when an owner turns that on. Also: Finance says when an e-Transfer did not work, and puts a payment right, moves it
-- or takes it back. Nothing is deleted and no money goes out. Kit template bank-receipts, then the parts that are AdRunners' own.
-- locks-ok: payment gains one empty column, a partial index and a wider check, over a few hundred rows; etransfer_report gains one empty column
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzz_etransfer_match.sql
-- Put at the top of any migration that changes a function in place. Migrations are history (spec section 4): an applied
-- migration is never edited, so a change to a function is a new migration that wraps or patches it. patch_fn stops the
-- migration when the old text is not found, so a change another migration made to the same function is noticed instead
-- of overwritten.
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

-- Bank receipts (REQ-112, REQ-1354): every Interac e-Transfer notice the business receives, paired with what a
-- customer owes. The reading and the matching are the kit's (sql/bank-receipts.sql.tmpl); what AdRunners owes and records is further down.
--
-- MONEY RULE. A payment is recorded by itself only when an owner switched it on AND the email carries Interac's own signature
-- AND the money is deposited AND it has a bank reference AND exactly one open amount fits: its number in the message and no more
-- than is owed, or (no number at all) the sender's full name and exactly the amount owed or one of its parts. A number we do not
-- know never falls back to a name. A payment a person recorded already is not recorded again. Up to $1 above what is owed counts as
-- what is owed, with the number or the full name, when no amount fits exactly: what is owed is recorded, the rest is kept in extra_cents.
-- WHO DECIDES (REQ-136, REQ-1468): the code first. After 4 minutes the site's AI may NAME an order (src/payments/
-- etransfer-judge.ts); app._bank_pick checks it and records or refuses. Then a To do for Finance: the finance agent takes it like any
-- other, reads the orders it names and leaves a note. An agent never records money. A person decides last.
create table app.bank_receipt (
  id             uuid primary key default gen_random_uuid(),
  ref            text not null unique check (length(ref) between 3 and 300),
  amount_cents   bigint not null check (amount_cents between 1 and 10000000),
  sender_name    text check (length(sender_name) <= 120),
  memo           text check (length(memo) <= 400),
  bank_reference text unique check (bank_reference ~ '^[A-Z0-9]{6,40}$'),
  sent_at        timestamptz not null,
  verified       boolean not null default false,
  sender_check   text check (length(sender_check) <= 200),
  deposited      boolean not null default false,
  received_at    timestamptz not null default now(),
  status         text not null default 'new' check (status in ('new', 'recorded', 'ignored')),
  item           text,
  payment_ref    text unique,
  how            text check (how in ('by itself', 'by the site''s AI', 'by a person', 'recorded before')),
  note           text check (length(note) <= 500),
  asked_at       timestamptz,
  extra_cents    bigint not null default 0 check (extra_cents between 0 and 100),
  payer_of       text, -- the customer it was for, as app._bank_name writes it: who paid for one customer before is known
  ai_at          timestamptz, -- when the site's AI was done with it: it named one, none, or did not answer
  ai_said        text check (length(ai_said) <= 500),
  settled_by     uuid,
  settled_at     timestamptz,
  check ((status = 'recorded') = (payment_ref is not null)),
  check ((status = 'new') = (settled_at is null))
);
create index bank_receipt_new on app.bank_receipt (received_at) where status = 'new';
create index bank_receipt_sender on app.bank_receipt (lower(sender_name)) where status = 'recorded';
create table app.bank_receipt_setting (
  only_one   boolean primary key default true check (only_one),
  by_itself  boolean not null default false,
  changed_by uuid,
  changed_at timestamptz
);
insert into app.bank_receipt_setting default values;
alter table app.bank_receipt enable row level security;
alter table app.bank_receipt_setting enable row level security;
revoke all on app.bank_receipt, app.bank_receipt_setting from public, anon, authenticated;

-- ---- the business writes these again with its own tables (same signatures)
-- what can be paid now: one row for each open amount. parts: the amounts it may be paid in, when it has parts.
create function app._bank_owed() returns table (item text, number text, names text[], owed_cents bigint, parts bigint[], url text)
language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text[], null::bigint, null::bigint[], null::text where false $$;
-- e-Transfers and bank payments people recorded by hand since that day
create function app._bank_paid(p_since date) returns table (item text, number text, names text[], amount_cents bigint, paid_on date, bank_ref text, payment_ref text)
language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text[], null::bigint, null::date, null::text, null::text where false $$;
-- Record it the way a person would and answer the payment's own id. It locks the item, checks again what is owed, and raises when
-- it does not fit. The payment keeps the bank reference, and _bank_paid gives it back. p_staff is null when it is recorded by itself.
create function app._bank_record(p_item text, p_amount_cents bigint, p_day date, p_bank_reference text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$ begin raise exception 'This business does not record bank payments here yet.' using errcode = 'P0001'; end $$;
-- What was written with the customer of one item between two moments: mine is true when WE wrote it. Facts to weigh, never proof by itself.
create function app._bank_words(p_item text, p_from timestamptz, p_to timestamptz) returns table (at timestamptz, mine boolean, body text)
language sql stable set search_path = app, pg_temp as $$ select null::timestamptz, null::boolean, null::text where false $$;
-- the items whose customer wrote to us between two moments
create function app._bank_wrote(p_from timestamptz, p_to timestamptz) returns setof text language sql stable set search_path = app, pg_temp as $$ select null::text where false $$;
create function app._bank_todo(p_ref text, p_title text, p_detail text) returns void
language sql set search_path = app, pg_temp as $$
  insert into app.todo (title, priority, source) select p_title || ' ' || p_detail, 1, 'bank_receipt:' || p_ref
   where not exists (select 1 from app.todo where source = 'bank_receipt:' || p_ref and done_at is null) $$;
create function app._bank_todo_close(p_ref text) returns void
language sql set search_path = app, pg_temp as $$ update app.todo set done_at = now() where source = 'bank_receipt:' || p_ref and done_at is null $$;

-- ---- reading a message and a name
-- the numbers in a message: written below with this site's tables
create function app._bank_numbers(p_text text) returns text[] language sql stable set search_path = pg_catalog, pg_temp as $$ select '{}'::text[] $$;
-- the words of a name in one order, without accents or marks; null when it is not a full name
create function app._bank_name(p_name text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when count(*) >= 2 then string_agg(w, ' ' order by w) end
    from regexp_split_to_table(regexp_replace(translate(lower(coalesce(p_name, '')), 'àâäáãéèêëíîïóôöõúùûüçñ''.', 'aaaaaeeeeiiioooouuuucn'), '[^a-z]+', ' ', 'g'), ' ') w where w <> '' $$;

-- payments a person recorded by hand that may be this one: the same amount for the same number or person, not tied to an email
create function app._bank_hand(r app.bank_receipt) returns table (item text, number text, bank_ref text, paid_on date, payment_ref text)
language sql stable set search_path = app, pg_temp as $$
  select p.item, p.number, p.bank_ref, p.paid_on, p.payment_ref from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 3) p
   where p.amount_cents = r.amount_cents
     and upper(regexp_replace(coalesce(p.bank_ref, ''), '[^A-Za-z0-9]', '', 'g')) is distinct from r.bank_reference
     and not exists (select 1 from app.bank_receipt b where b.payment_ref = p.payment_ref)
     and (regexp_replace(upper(p.number), '[^A-Z0-9]', '', 'g') = any (app._bank_numbers(r.memo)) or exists (select 1 from unnest(p.names) n where app._bank_name(n) = app._bank_name(r.sender_name))) $$;
create function app._bank_by_hand(r app.bank_receipt) returns int
language sql stable set search_path = app, pg_temp as $$ select count(*)::int from app._bank_hand(r) $$;

-- Written down by hand around that day or later for this customer, with no bank email of its own: it may be this money with another amount, day or
-- order. Then nothing is recorded without a person. Null when there is none.
create function app._bank_typed(r app.bank_receipt, p_number text, p_names text[]) returns text
language sql stable set search_path = app, pg_temp as $$
  select '$' || to_char(p.amount_cents / 100.0, 'FM999999990.00') || coalesce(' on ' || p.number, '') from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 5) p
   where (p.number = p_number or exists (select 1 from unnest(p.names) a join unnest(p_names) b on app._bank_name(a) = app._bank_name(b)))
     and not exists (select 1 from app.bank_receipt x where x.payment_ref = p.payment_ref or x.bank_reference = nullif(upper(regexp_replace(coalesce(p.bank_ref, ''), '[^A-Za-z0-9]', '', 'g')), ''))
   order by abs(p.amount_cents - r.amount_cents) limit 1 $$;
-- one of these customers, when the sender's earlier e-Transfers were for that one customer and nobody else
create function app._bank_payer(r app.bank_receipt, p_names text[]) returns boolean
language sql stable set search_path = app, pg_temp as $$
  select coalesce(count(distinct x.payer_of) = 1 and bool_and(x.payer_of = any (select app._bank_name(n) from unnest(p_names) n)), false)
    from app.bank_receipt x where x.status = 'recorded' and x.verified and x.payer_of is not null and x.id <> r.id
     and app._bank_name(r.sender_name) is not null and lower(x.sender_name) = lower(r.sender_name) $$;

-- Every open amount this receipt may be for, with the signs that tie it. over: what was sent above what is owed (0: exact, or a part).
-- quoted, said and timing come from the customer's OWN words (quoted: names the amount as money within three days; said: within a day;
-- timing: they wrote at all around then, which proves nothing and is only shown).
create function app._bank_candidates(r app.bank_receipt) returns table (item text, number text, url text, names text[], owed_cents bigint, by_number boolean, name_full boolean, name_part boolean, quoted boolean, said boolean, timing boolean, fits boolean, over bigint, signs int, why text)
language sql stable set search_path = app, pg_temp as $$
  with s as materialized (select app._bank_numbers(r.memo) as nums, app._bank_name(r.sender_name) as full_name, regexp_split_to_array(regexp_replace(lower(coalesce(r.sender_name, '')), '[^a-z]+', ' ', 'g'), ' ') as words,
      array(select app._bank_wrote(r.sent_at - interval '72 hours', r.sent_at + interval '2 hours')) as wrote),
  o as (
    select x.*, coalesce(regexp_replace(upper(x.number), '[^A-Z0-9]', '', 'g') = any (s.nums), false) as num, exists (select 1 from unnest(x.names) n where app._bank_name(n) = s.full_name) or r.amount_cents = x.owed_cents and app._bank_payer(r, x.names) as nf,
      exists (select 1 from unnest(x.names) n, regexp_split_to_table(regexp_replace(lower(n), '[^a-z]+', ' ', 'g'), ' ') w where length(w) >= 3 and w not in ('inc', 'ltd', 'corp', 'limited', 'company', 'group', 'services', 'the', 'and') and w = any (s.words)) as np,
      r.amount_cents = x.owed_cents or coalesce(r.amount_cents = any (x.parts) and r.amount_cents <= x.owed_cents, false) as ex,
      x.item = any (s.wrote) as wrote
      from s cross join app._bank_owed() x where x.owed_cents > 0),
  k as (
    select o.*, (r.amount_cents - o.owed_cents) as ov, w.quoted as q, w.said as sd, w.timing as t from o
      cross join lateral (select coalesce(bool_or(hit), false) as quoted, coalesce(bool_or(hit and z.at between r.sent_at - interval '24 hours' and r.sent_at + interval '2 hours'), false) as said, coalesce(bool_or(z.at between r.sent_at - interval '24 hours' and r.sent_at + interval '2 hours'), false) as timing
        from (select a.at, a.body ~* replace('(\$ ?AMT|(sent|send|sending|pay|paid|payment|transfer|transferred|transfered) [^0-9.]{0,30}AMT|(^|[^0-9.,])AMT ?(\$|dollars|bucks|cad))($|[^0-9.,]|[.,]($|[^0-9]))', 'AMT', regexp_replace((r.amount_cents / 100)::text, '(\d)(\d{3})$', '\1,?\2') || case when r.amount_cents % 100 = 0 then '(\.00)?' else '\.' || lpad((r.amount_cents % 100)::text, 2, '0') end) as hit
                from app._bank_words(o.item, r.sent_at - interval '72 hours', r.sent_at + interval '2 hours') a where o.wrote and not a.mine) z) w
     where o.num or o.nf or o.np or o.ex or w.quoted)
  select k.item, k.number, k.url, k.names, k.owed_cents, k.num, k.nf, k.np, k.q, k.sd, k.t, k.ex or k.ov between 1 and 100, greatest(k.ov, 0), k.np::int + k.q::int + k.ex::int,
    concat_ws(', ', case when k.num then 'its number is in the message' end, case when k.nf then 'the sender is known as this customer' when k.np then 'the sender shares a name with this customer' end,
      case when k.ex then 'the amount is what is owed' when k.ov between 1 and 100 then 'the amount is $' || to_char(k.ov / 100.0, 'FM0.00') || ' over what is owed' when k.ov > 0 then 'the amount is more than is owed' else 'the amount is less than is owed' end,
      case when k.q then 'the customer wrote this amount to us' when k.t then 'the customer wrote to us around that time' end) from k $$;

-- every candidate of one email, read once for all the questions about it
create function app._bank_all(r app.bank_receipt) returns jsonb
language sql stable set search_path = app, pg_temp as $$ select coalesce(jsonb_agg(to_jsonb(k)), '[]') from app._bank_candidates(r) k $$;
-- the sender is somebody else we know: the customer of another open amount that this fits
create function app._bank_someone_else(p_all jsonb, p_item text, p_names text[]) returns text
language sql stable set search_path = app, pg_temp as $$
  select coalesce(k.number, 'another order') from jsonb_to_recordset(p_all) as k(item text, number text, url text, names text[], owed_cents bigint, by_number boolean, name_full boolean, fits boolean, over bigint) where k.item <> p_item and k.name_full and k.fits and not coalesce(k.names && p_names, false) order by k.over limit 1 $$;

-- What fits this receipt: {do: record | already | ask, item, number, url, payment_ref, why}. Changes nothing.
create function app._bank_judge(r app.bank_receipt) returns jsonb
language plpgsql stable set search_path = app, pg_temp as $$
declare v_nums text[] := app._bank_numbers(r.memo); v_day date := (r.sent_at at time zone 'America/Toronto')::date; v_n int; v record; o record; v_fit jsonb; v_who text; v_all jsonb;
begin
  -- a person recorded it before the email was read
  if r.bank_reference is not null then
    select p.* into v from app._bank_paid(v_day - 60) p where upper(regexp_replace(p.bank_ref, '[^A-Za-z0-9]', '', 'g')) = r.bank_reference limit 1;
    if found then
      if v.amount_cents = r.amount_cents and not exists (select 1 from app.bank_receipt b where b.payment_ref = v.payment_ref) then
        return jsonb_build_object('do', 'already', 'item', v.item, 'number', v.number, 'payment_ref', v.payment_ref);
      end if;
      return jsonb_build_object('do', 'ask', 'why', 'A payment with this bank reference is recorded already, and it does not match this one.');
    end if;
  end if;
  if cardinality(v_nums) > 1 then return jsonb_build_object('do', 'ask', 'why', 'The message names more than one number.'); end if;
  v_all := app._bank_all(r);
  if cardinality(v_nums) = 1 then
    select count(*) over () as n, k.* into o from jsonb_to_recordset(v_all) as k(item text, number text, url text, names text[], owed_cents bigint, by_number boolean, name_full boolean, fits boolean, over bigint) where k.by_number limit 1;
  else
    -- an exact amount wins over one that is up to $1 below what was sent
    select count(*) over () as n, k.* into o from jsonb_to_recordset(v_all) as k(item text, number text, url text, names text[], owed_cents bigint, by_number boolean, name_full boolean, fits boolean, over bigint) where k.name_full and k.fits
       and (k.over = 0 or not exists (select 1 from jsonb_to_recordset(v_all) as e(name_full boolean, fits boolean, over bigint) where e.name_full and e.fits and e.over = 0)) limit 1;
  end if;
  if o.item is not null and o.n = 1 then v_fit := jsonb_build_object('item', o.item, 'number', o.number, 'url', o.url); end if;
  -- Recorded by hand, not tied to an email yet. It is this payment for certain only when it has no reference of its own, was
  -- recorded on the day it arrived or later, and nothing else is owed there. Every other likeness is a question for a person.
  v_n := app._bank_by_hand(r);
  if v_n = 1 and o.item is null then
    select p.* into v from app._bank_hand(r) p where nullif(btrim(p.bank_ref), '') is null and p.paid_on >= v_day;
    if v.payment_ref is not null then return jsonb_build_object('do', 'already', 'item', v.item, 'number', v.number, 'payment_ref', v.payment_ref); end if;
  end if;
  if v_n > 0 then
    return jsonb_build_object('do', 'ask', 'why', 'A person recorded the same amount by hand. It may be this payment.') || coalesce(v_fit, '{}');
  end if;
  if o.item is null then
    return jsonb_build_object('do', 'ask', 'why', case when cardinality(v_nums) = 1 then 'The number in the message is not waiting for a payment.' else 'No open amount fits the sender and the amount.' end);
  elsif o.n > 1 then
    return jsonb_build_object('do', 'ask', 'why', 'It fits more than one open amount.');
  elsif cardinality(v_nums) = 1 and r.amount_cents > o.owed_cents + 100 then
    return v_fit || jsonb_build_object('do', 'ask', 'why', 'It is more than what is owed.');
  elsif cardinality(v_nums) = 0 and r.memo ~ '[0-9]{3,}' then
    return v_fit || jsonb_build_object('do', 'ask', 'why', 'The message has a number we do not know.');
  end if;
  v_who := app._bank_typed(r, o.number, o.names);
  if v_who is not null then return v_fit || jsonb_build_object('do', 'ask', 'why', v_who || ' was written down by hand around that day, with no bank email of its own. It may be this payment.'); end if;
  if cardinality(v_nums) = 1 and not coalesce(o.name_full, false) then
    v_who := app._bank_someone_else(v_all, o.item, o.names);
    if v_who is not null then return v_fit || jsonb_build_object('do', 'ask', 'why', 'The sender is the customer of ' || v_who || ', which this amount fits too.'); end if;
  end if;
  return v_fit || jsonb_build_object('do', 'record');
end $$;

-- What stops it from being recorded without a person: null when nothing does. Once a person was asked, or five days after it was sent, only
-- a person records it: by then they may have written it down elsewhere, and a new order may fit old money.
create function app._bank_missing(r app.bank_receipt) returns text
language sql stable set search_path = app, pg_temp as $$
  select case when not r.verified then case when r.sender_check like 'The email is more than%' then r.sender_check else 'It is not proven that this email is from Interac.' end
    when not r.deposited then 'The e-Transfer still has to be accepted.'
    when r.bank_reference is null then case when r.sender_check like 'Its bank reference%' then r.sender_check || ' Look there first.' else 'The email has no bank reference.' end
    when not (select by_itself from app.bank_receipt_setting) then 'Recording by itself is off.'
    when r.asked_at is not null or r.sent_at < now() - interval '5 days' then 'A person decides this one.' end $$;

create function app._bank_unproven_close() returns void
language plpgsql set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.bank_receipt where status = 'new' and not verified) then perform app._bank_todo_close('unproven'); end if;
end $$;

-- Records one receipt on one item: never more than is owed, up to $1 above it is kept beside the payment.
create function app._bank_write(r app.bank_receipt, p_item text, p_how text, p_note text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare o record; v_pay text; v_extra bigint;
begin
  select x.* into o from app._bank_owed() x where x.item = p_item limit 1;
  if o.item is null then raise exception 'It is not owed any more.' using errcode = 'P0001'; end if;
  v_extra := greatest(r.amount_cents - o.owed_cents, 0);
  if v_extra > 100 then raise exception 'It is more than what is owed.' using errcode = 'P0001'; end if;
  v_pay := app._bank_record(p_item, r.amount_cents - v_extra, (r.sent_at at time zone 'America/Toronto')::date, r.bank_reference, p_staff);
  if v_pay is null then raise exception 'The payment was not recorded.' using errcode = 'P0001'; end if;
  update app.bank_receipt set status = 'recorded', item = p_item, payment_ref = v_pay, how = p_how, note = left(p_note, 500), extra_cents = v_extra, payer_of = app._bank_name(o.names[1]), settled_by = p_staff, settled_at = now() where id = r.id;
  return v_pay;
end $$;

-- Pair one receipt. One at a time in the whole business, so two emails can never both pay the same amount.
create function app._bank_pair(p_id uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare r app.bank_receipt; j jsonb; v_pay text;
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = p_id for update;
  if r.id is null or r.status <> 'new' then return r.status; end if;
  j := app._bank_judge(r);
  if j ->> 'do' = 'already' and r.verified then
    update app.bank_receipt set status = 'recorded', item = j ->> 'item', payment_ref = j ->> 'payment_ref', how = 'recorded before', note = null, settled_at = now() where id = r.id;
  elsif j ->> 'do' = 'record' and app._bank_missing(r) is null then
    begin
      v_pay := app._bank_write(r, j ->> 'item', 'by itself', null, null);
      -- a person may have recorded it between the look and the lock on the order
      if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount just now.' using errcode = 'P0001'; end if;
    exception when others then
      update app.bank_receipt set note = left('It could not be recorded: ' || sqlerrm, 500) where id = r.id;
      return 'new';
    end;
    insert into app.audit_log (actor, action, subject, detail) values ('system', 'bank_receipt.by_itself', r.id::text, jsonb_build_object('item', j ->> 'item', 'payment', v_pay, 'amount_cents', r.amount_cents));
  else
    update app.bank_receipt set note = concat_ws(' ', j ->> 'why', app._bank_missing(r)) where id = r.id;
    return 'new';
  end if;
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return 'recorded';
end $$;

-- The site's AI named an order. It decides nothing: recorded with these checks, or refused with the reason. A shared first name, an amount
-- alone, or words WE wrote are no proof.
create function app._bank_pick(p_id uuid, p_item text, p_why text) returns text
language plpgsql set search_path = app, pg_temp as $$
declare r app.bank_receipt; k record; v text; v_pay text; v_why text := left(btrim(regexp_replace(coalesce(p_why, ''), '\s+', ' ', 'g')), 160);
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = p_id for update;
  if r.id is null or r.status <> 'new' then raise exception 'It is settled already.' using errcode = 'P0001'; end if;
  v := app._bank_missing(r);
  if v is not null then raise exception '%', v using errcode = 'P0001'; end if;
  if length(v_why) < 10 then raise exception 'It gave no reason.' using errcode = 'P0001'; end if;
  select x.* into k from app._bank_candidates(r) x where x.item = p_item;
  if k.item is null then raise exception 'Nothing ties it to that order.' using errcode = 'P0001'; end if;
  if cardinality(app._bank_numbers(r.memo)) > 1 or not k.by_number and (cardinality(app._bank_numbers(r.memo)) = 1 or r.memo ~ '[0-9]{3,}') then raise exception 'The message names another number.' using errcode = 'P0001'; end if;
  if r.bank_reference is not null and exists (select 1 from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 60) p where upper(regexp_replace(p.bank_ref, '[^A-Za-z0-9]', '', 'g')) = r.bank_reference) then raise exception 'Its bank reference is on a payment already.' using errcode = 'P0001'; end if;
  if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount by hand.' using errcode = 'P0001'; end if;
  v := app._bank_typed(r, k.number, k.names);
  if v is not null then raise exception '% was written down by hand around that day, with no bank email of its own.', v using errcode = 'P0001'; end if;
  if k.over > 100 then raise exception 'It is more than what is owed.' using errcode = 'P0001'; end if;
  if not (k.by_number or k.name_full) then
    if k.over > 0 or not k.fits then raise exception 'Without the name or the number the amount must be exact.' using errcode = 'P0001'; end if;
    if not (k.name_part and k.quoted) then raise exception 'It needs a shared name and the customer''s own words about this amount (found: %).', k.why using errcode = 'P0001'; end if;
    select coalesce(x.number, 'Another order') into v from app._bank_candidates(r) x where x.item <> k.item and x.fits and x.over = 0 and not k.said limit 1;
    if v is not null then raise exception '% fits as well.', v using errcode = 'P0001'; end if;
  elsif not k.fits and not k.by_number and not k.said then raise exception 'It is not the amount owed, and the customer did not write that they send this much.' using errcode = 'P0001';
  end if;
  if not k.name_full then
    v := app._bank_someone_else(app._bank_all(r), k.item, k.names);
    if v is not null then raise exception 'The sender is the customer of %.', v using errcode = 'P0001'; end if;
  end if;
  select coalesce(x.number, 'Another order') into v from app._bank_candidates(r) x where x.item <> k.item and x.over <= 100 and (x.by_number, x.name_full, x.signs) >= (k.by_number, k.name_full, k.signs) limit 1;
  if v is not null then raise exception '% fits as well.', v using errcode = 'P0001'; end if;
  v_pay := app._bank_write(r, k.item, 'by the site''s AI', v_why || ' (' || k.why || ')', null);
  if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount just now.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values ('system', 'bank_receipt.by_ai', r.id::text, jsonb_build_object('item', k.item, 'payment', v_pay, 'amount_cents', r.amount_cents, 'why', v_why));
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return v_pay;
end $$;

-- What waits for the site's AI, with everything it may choose from. Proven ones only, between minute 4 and 20.
create function app.bank_receipt_ai_due() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'sender', r.sender_name, 'amount_cents', r.amount_cents, 'message', r.memo, 'sent', to_char(r.sent_at at time zone 'America/Toronto', 'Mon FMDD HH24:MI'), 'code', r.note, 'orders', c.list)), '[]')
    from (select * from app.bank_receipt b where b.status = 'new' and b.ai_at is null and b.asked_at is null and app._bank_missing(b) is null and b.received_at between now() - interval '20 minutes' and now() - interval '4 minutes' order by b.received_at limit 5) r
    cross join lateral (select jsonb_agg(jsonb_build_object('order', k.number, 'customer', k.names[1], 'owed_cents', k.owed_cents, 'found', k.why,
        'words', (select jsonb_agg(to_char(w.at at time zone 'America/Toronto', 'Mon FMDD HH24:MI') || case when w.mine then ' us: ' else ' customer: ' end || left(w.body, 240) order by w.at)
                    from (select * from app._bank_words(k.item, r.sent_at - interval '72 hours', r.sent_at + interval '2 hours') order by at desc limit 10) w)) order by k.by_number desc, k.name_full desc, k.signs desc) as list
      from (select * from app._bank_candidates(r::app.bank_receipt) x where x.over <= 100 order by x.by_number desc, x.name_full desc, x.signs desc limit 10) k) c
   where c.list is not null $$;
-- p: id, order (the number it named, or null), why.
create function app.bank_receipt_ai_said(p jsonb) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; v_items text[]; v_said text; v_ok boolean := false;
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = (p ->> 'id')::uuid for update;
  if r.id is null or r.status <> 'new' or r.ai_at is not null then return false; end if;
  select array_agg(x.item) into v_items from app._bank_owed() x where x.number = p ->> 'order';
  if cardinality(v_items) = 1 then
    begin perform app._bank_pick(r.id, v_items[1], p ->> 'why'); v_ok := true; v_said := p ->> 'order';
    exception when others then v_said := (p ->> 'order') || ' looked right to the site''s AI, and was not recorded: ' || sqlerrm; end;
  elsif v_items is not null then v_said := (p ->> 'order') || ' has more than one open amount.';
  else v_said := coalesce('The site''s AI: ' || nullif(btrim(p ->> 'why'), ''), 'The site''s AI found no clear order.');
  end if;
  update app.bank_receipt set ai_at = now(), ai_said = left(v_said, 500) where id = r.id;
  return v_ok;
end $$;

-- An email arrived. p: ref (its message id), amount_cents, sender_name, memo, bank_reference, sent_at, verified, sender_check, deposited.
create function app.bank_receipt_take(p jsonb) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; v app.bank_receipt; v_sent timestamptz := least(coalesce((p ->> 'sent_at')::timestamptz, now()), now());
begin
  v.ref := left(p ->> 'ref', 300); v.amount_cents := (p ->> 'amount_cents')::bigint; v.sender_name := nullif(left(btrim(p ->> 'sender_name'), 120), ''); v.memo := nullif(left(btrim(p ->> 'memo'), 400), '');
  v.bank_reference := nullif(left(regexp_replace(upper(coalesce(p ->> 'bank_reference', '')), '[^A-Z0-9]', '', 'g'), 40), ''); v.verified := coalesce((p ->> 'verified')::boolean, false); v.deposited := coalesce((p ->> 'deposited')::boolean, false);
  if length(v.bank_reference) < 6 then v.bank_reference := null; end if;
  v.sender_check := left(p ->> 'sender_check', 200);
  -- never by itself: a person looks at the date first
  if v_sent < now() - interval '30 days' then v.verified := false; v.sender_check := 'The email is more than 30 days old.'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where ref = v.ref;
  if r.id is not null then return 'repeat'; end if;
  -- Interac writes twice about one transfer (sent, then deposited). Only a proven email changes a receipt we have.
  select * into r from app.bank_receipt where bank_reference = v.bank_reference for update;
  if r.id is not null then
    -- closed by a person as not real: the real one opens it again
    if not v.verified or r.status = 'recorded' or (r.status = 'ignored' and r.verified and (r.deposited or not v.deposited)) then return 'repeat'; end if;
    if not r.verified then
      update app.bank_receipt set status = 'new', how = null, note = null, settled_by = null, settled_at = null, asked_at = null, received_at = now(), ref = v.ref, amount_cents = v.amount_cents, sender_name = v.sender_name, memo = v.memo, sent_at = v_sent, verified = true, sender_check = v.sender_check, deposited = v.deposited where id = r.id;
    elsif r.amount_cents = v.amount_cents then
      -- accepted now: looked at again from the start
      update app.bank_receipt set status = 'new', how = null, settled_by = null, settled_at = null, asked_at = case when v.deposited and not r.deposited then null else asked_at end, received_at = case when v.deposited and not r.deposited then now() else received_at end, deposited = r.deposited or v.deposited, memo = coalesce(r.memo, v.memo), sender_name = coalesce(r.sender_name, v.sender_name) where id = r.id;
    else -- the same reference with another amount: kept without it, for a person
      insert into app.bank_receipt (ref, amount_cents, sender_name, memo, sent_at, verified, sender_check, deposited) values (v.ref, v.amount_cents, v.sender_name, v.memo, v_sent, true, 'Its bank reference is on another receipt.', v.deposited) returning * into r;
    end if;
  else
    insert into app.bank_receipt (ref, amount_cents, sender_name, memo, bank_reference, sent_at, verified, sender_check, deposited)
    values (v.ref, v.amount_cents, v.sender_name, v.memo, v.bank_reference, v_sent, v.verified, v.sender_check, v.deposited) returning * into r;
  end if;
  return app._bank_pair(r.id);
end $$;

-- Every few minutes: pair again what waits, then ask a person about each one that waited ten minutes. Emails that are not proven
-- share one To do, so nobody can fill the list with false ones.
create function app.bank_receipt_tick() returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; j jsonb; v_done int := 0; v_asked int := 0; v_new int;
begin
  for r in select * from app.bank_receipt where status = 'new' order by asked_at is null desc, verified desc, received_at limit 200 loop
    if app._bank_pair(r.id) = 'recorded' then v_done := v_done + 1; continue; end if;
    -- asked again once a day: a To do that somebody closed without settling it comes back (app._bank_todo does nothing while one is open)
    if r.asked_at > now() - interval '1 day' or r.received_at > now() - interval '10 minutes' then continue; end if;
    select * into r from app.bank_receipt where id = r.id;
    -- the site's AI looks first, when there is an order to choose from
    if r.ai_at is null and app._bank_missing(r) is null and r.received_at > now() - interval '20 minutes' and exists (select 1 from app._bank_candidates(r) k where k.over <= 100) then continue; end if;
    if r.verified then
      j := app._bank_judge(r);
      perform app._bank_todo(r.id::text, case when r.deposited then 'Record' else 'Accept' end || ' the e-Transfer of $' || to_char(r.amount_cents / 100.0, 'FM999999990.00') || coalesce(' for ' || (j ->> 'number'), '') || '.',
        concat_ws(' ', r.note, r.ai_said, 'It may be: ' || (select string_agg(k.number || ' (' || k.why || ')', '; ' order by k.by_number desc, k.name_full desc, k.signs desc) from (select * from app._bank_candidates(r) x order by x.by_number desc, x.name_full desc, x.signs desc limit 3) k) || '.'));
    else
      perform app._bank_todo('unproven', 'Look at the e-Transfer emails that are not proven to be from Interac.', 'Check the bank account first. Record only money that is there.');
    end if;
    update app.bank_receipt set asked_at = now() where id = r.id;
    v_asked := v_asked + 1;
  end loop;
  select count(*) into v_new from app.bank_receipt where status = 'new';
  return jsonb_build_object('recorded', v_done, 'asked', v_asked, 'waiting', v_new);
end $$;

-- An owner, an Admin or Finance: a person, never an agent.
create function app._bank_may(p_staff uuid) returns boolean
language sql stable set search_path = app, pg_temp as $$
  select exists (select 1 from app.staff s where s.id = p_staff and s.active and (s.owner or exists (select 1 from app.manual_payment_limit l where l.role = s.role))) and not app._agent_is(p_staff) $$;

-- A person settles one. p: id, do = record (item, anyway), link (payment: one that is recorded already) or ignore (note).
create function app.bank_receipt_settle(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; o record; h record; v_item text := p ->> 'item'; v_pay text; v_note text := nullif(left(btrim(p ->> 'note'), 500), '');
begin
  if not app._bank_may(p_staff) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'There is no such e-Transfer.' using errcode = 'P0002'; end if;
  if r.status <> 'new' then raise exception 'This e-Transfer is settled already.' using errcode = '22023'; end if;
  if p ->> 'do' = 'record' then
    select x.* into o from app._bank_owed() x where x.item = p ->> 'item' limit 1;
    if o.item is null then raise exception 'Choose an amount that is still owed.' using errcode = '22023'; end if;
    if r.amount_cents > o.owed_cents + 100 then raise exception 'It is more than what is owed. Record it on its own page, then close this one with a note.' using errcode = '22023'; end if;
    select x.* into h from app._bank_hand(r) x order by x.paid_on desc limit 1;
    if h.payment_ref is not null and coalesce(p ->> 'anyway', '') not in ('true', 'on') then
      raise exception '% is on % already, recorded by hand on %. Say that this email is that payment, or choose "Record it anyway" when it is another one.', app.money_text(r.amount_cents), h.number, to_char(h.paid_on, 'FMMonth FMDD') using errcode = '22023'; end if;
    v_pay := app._bank_write(r, o.item, 'by a person', v_note, p_staff);
  elsif p ->> 'do' = 'link' then
    select x.* into h from app._bank_hand(r) x where x.payment_ref = p ->> 'payment';
    if h.payment_ref is null then raise exception 'That payment cannot be this e-Transfer any more. Reload the page.' using errcode = '22023'; end if;
    v_pay := h.payment_ref; v_item := h.item;
    update app.bank_receipt set status = 'recorded', item = h.item, payment_ref = v_pay, how = 'recorded before', note = v_note, settled_by = p_staff, settled_at = now() where id = r.id;
  elsif p ->> 'do' = 'ignore' then
    if coalesce(length(v_note), 0) < 3 then raise exception 'Write why it is closed.' using errcode = '22023'; end if;
    update app.bank_receipt set status = 'ignored', how = 'by a person', note = v_note, settled_by = p_staff, settled_at = now() where id = r.id;
  else raise exception 'Choose what to do.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'bank_receipt.' || (p ->> 'do'), r.id::text, jsonb_build_object('item', v_item, 'payment', v_pay, 'amount_cents', r.amount_cents));
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return jsonb_build_object('ok', true);
end $$;

create function app.bank_receipt_switch(p_on boolean, p_staff uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and owner) then raise exception 'Only an owner changes this.' using errcode = '42501'; end if;
  update app.bank_receipt_setting set by_itself = coalesce(p_on, false), changed_by = p_staff, changed_at = now();
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'bank_receipt.switch', 'by_itself', jsonb_build_object('on', coalesce(p_on, false)));
end $$;

create function app.bank_receipt_list(p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not app._bank_may(p_staff) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  return jsonb_build_object('by_itself', (select by_itself from app.bank_receipt_setting), 'owner', (select owner from app.staff where id = p_staff),
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'amount_cents', r.amount_cents, 'sender', r.sender_name, 'memo', r.memo, 'bank_reference', r.bank_reference, 'at', r.sent_at,
        'verified', r.verified, 'deposited', r.deposited, 'why', coalesce(nullif(concat_ws(' ', j ->> 'why', app._bank_missing(r), r.ai_said), ''), r.note), 'item', j ->> 'item', 'number', j ->> 'number', 'url', j ->> 'url',
        'hand', (select coalesce(jsonb_agg(jsonb_build_object('payment', h.payment_ref, 'number', h.number, 'on', h.paid_on) order by h.paid_on desc), '[]') from app._bank_hand(r::app.bank_receipt) h)) order by r.verified desc, r.received_at desc), '[]')
      from (select * from app.bank_receipt where status = 'new' order by verified desc, received_at desc limit 100) r cross join lateral app._bank_judge(r::app.bank_receipt) j),
    'open', (select coalesce(jsonb_agg(jsonb_build_object('item', x.item, 'number', x.number, 'name', x.names[1], 'owed_cents', x.owed_cents) order by x.number), '[]') from (select * from app._bank_owed() limit 500) x),
    'settled', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'amount_cents', r.amount_cents, 'sender', r.sender_name, 'item', r.item, 'status', r.status, 'how', r.how, 'note', r.note, 'extra_cents', r.extra_cents, 'at', r.settled_at) order by r.settled_at desc), '[]')
      from (select * from app.bank_receipt where status <> 'new' order by settled_at desc limit 50) r));
end $$;



-- ---- AdRunners' own tables
-- AR-10001 is a slot, AR-10001-TIP1 is a tip on it. "AR-10001 tip" names no record, so a person looks.
create or replace function app._bank_numbers(p_text text) returns text[]
language sql stable set search_path = pg_catalog, pg_temp as $$
  select coalesce(array_agg(distinct regexp_replace(m[1], '[^A-Z0-9]', '', 'g')), '{}')
    from regexp_matches(upper(left(coalesce(p_text, ''), 4000)), '(?:^|[^A-Z0-9])(AR[ -]?[0-9]{3,}(?:[ -]?TIP[ -]?[0-9]*)?)(?![A-Z0-9])', 'g') m $$;

alter table app.payment add column bank_reference text;
create unique index payment_bank_reference on app.payment (bank_reference) where bank_reference is not null and status = 'succeeded';
-- a payment from a proven bank email may have no person behind it; its bank reference says where it came from
alter table app.payment drop constraint payment_check3;
alter table app.payment add constraint payment_check3 check (kind <> 'manual' or method <> 'card' and (recorded_by is not null or bank_reference is not null));
-- what Finance wrote for the advertiser about an e-Transfer that did not work. note stays ours.
alter table app.etransfer_report add column told text check (length(told) <= 300);

-- every correction of a payment that was typed in or came from a bank email. Nothing is deleted: the old payment stays, marked taken back.
create table app.payment_fix (
  id               uuid primary key default gen_random_uuid(),
  at               timestamptz not null default now(),
  staff_id         uuid not null references app.staff(id),
  payment_id       uuid not null unique references app.payment(id),
  new_payment_id   uuid references app.payment(id),
  booking_id       uuid not null references app.slot_booking(id),
  to_booking_id    uuid references app.slot_booking(id),
  kind             text not null check (kind in ('take_back', 'amount', 'move')),
  amount_cents     bigint not null,
  new_amount_cents bigint,
  reason           text not null check (length(reason) between 5 and 300)
);
create index payment_fix_booking on app.payment_fix (booking_id);
create index payment_fix_to_booking on app.payment_fix (to_booking_id);
create index payment_fix_new on app.payment_fix (new_payment_id);
create index payment_fix_staff on app.payment_fix (staff_id);
alter table app.payment_fix enable row level security;
revoke all on app.payment_fix from public, anon, authenticated;

-- money that was on this slot was taken back, moved away or made smaller, at any time
create function app._was_fixed(p_booking uuid) returns boolean
language sql stable set search_path = app, pg_temp as $$ select exists (select 1 from app.payment_fix where booking_id = p_booking) $$;
-- and it is still open: the slot is not paid again
create function app._taken_back(p_booking uuid) returns boolean
language sql stable set search_path = app, pg_temp as $$ select app._was_fixed(p_booking) and app.booking_balance(p_booking) > 0 $$;
-- One word for every list while money is open. A slot staff booked with no payment on record shows it to staff only: the rest may have come another way.
create function app._money_word(b app.slot_booking, p_staff boolean) returns text
language sql stable set search_path = app, pg_temp as $$
  select case when b.status = 'cancelled' or b.quote_cents is null or b.status = 'requested' and app.booking_net_cents(b.id) <= 0 then null
    when case when p_staff and b.paid_at is null then app.booking_balance(b.id) else app.booking_due_cents(b.id) end <= 0 then null
    when app.booking_net_cents(b.id) > 0 then 'Part paid' else 'Waiting for payment' end $$;

-- Read in one go: the amounts of app.booking_balance for every slot together, not one by one (2,000 open slots took half a second a read).
create or replace function app._bank_owed() returns table (item text, number text, names text[], owed_cents bigint, parts bigint[], url text)
language sql stable set search_path = app, pg_temp as $$
  with y as materialized (select reference, sum(captured_cents) filter (where status = 'succeeded') as paid, sum(refunded_cents) as back from app.payment where kind in ('charge', 'manual') group by reference),
  c as materialized (select booking_id, sum(amount_cents) as cents from app.refund_ask where price_credit and status in ('approved', 'done') group by booking_id)
  select 'slot:' || x.id, x.number, array_remove(array[a.contact_name, a.business_name], null), x.cents, null::bigint[], '/staff/bookings/' || x.id || '?tab=money'
    from (select b.id, b.number, b.advertiser_id, (b.quote_cents + coalesce(b.tax_cents, 0) - case when b.settled_cents is not null then b.settled_cents - coalesce(c.cents, 0)
              else coalesce(y.paid, 0) - case when b.paid_at is null and b.status in ('requested', 'quoted') then coalesce(y.back, 0) else 0 end end)::bigint as cents
            from app.slot_booking b left join y on y.reference = b.number left join c on c.booking_id = b.id where b.status <> 'cancelled' and b.quote_cents > 0) x
    join app.advertiser a on a.id = x.advertiser_id where x.cents > 0
  union all
  select 'tip:' || t.id, t.reference, array_remove(array[a.contact_name, a.business_name], null), t.amount_cents, null, '/staff/bookings/' || b.id || '?tab=money'
    from app.tip t join app.slot_booking b on b.id = t.booking_id join app.advertiser a on a.id = b.advertiser_id where t.status = 'pending' and t.created_at > now() - interval '60 days' $$;

create or replace function app._bank_paid(p_since date) returns table (item text, number text, names text[], amount_cents bigint, paid_on date, bank_ref text, payment_ref text)
language sql stable set search_path = app, pg_temp as $$
  select case when t.id is null then 'slot:' || b.id else 'tip:' || t.id end, y.reference, array_remove(array[a.contact_name, a.business_name], null), y.captured_cents, (y.created_at at time zone 'America/Toronto')::date,
         coalesce(y.bank_reference, (select e.bank_reference from app.etransfer_report e where e.payment_id = y.id and e.bank_reference is not null limit 1),
           (select w from regexp_split_to_table(upper(coalesce(y.note, '')), '[^A-Z0-9]+') w where length(w) between 8 and 40 and w ~ '[0-9]' and w ~ '[A-Z]' limit 1)), y.id::text
    from app.payment y left join app.tip t on t.reference = y.reference join app.slot_booking b on b.number = y.reference or b.id = t.booking_id join app.advertiser a on a.id = b.advertiser_id
   where y.kind = 'manual' and y.method in ('etransfer', 'bank', 'other') and y.status = 'succeeded' and y.created_at >= p_since::timestamp at time zone 'America/Toronto' $$;

-- Why a person decides although the number or the name fits: money on a record that is not plainly waiting for it.
create function app._bank_stop(r app.bank_receipt, p_item text) returns text
language plpgsql stable set search_path = app, pg_temp as $$
declare b app.slot_booking;
begin
  if p_item like 'tip:%' then return 'It looks like a tip.'; end if;
  select * into b from app.slot_booking where id = split_part(p_item, ':', 2)::uuid;
  return case
    when exists (select 1 from app.tip where booking_id = b.id and status = 'pending' and amount_cents = r.amount_cents and created_at > now() - interval '60 days') then 'The same amount is open as a tip on this slot.'
    when b.status = 'requested' then 'The quote of ' || b.number || ' ran out or was taken back.'
    when b.status = 'quoted' and b.quote_expires_at <= now() and app.booking_net_cents(b.id) <= 0 then 'The quote of ' || b.number || ' ran out.'
    when b.status = 'quoted' and app.run_problem(b.id) is not null then b.number || ' cannot be booked: ' || app.run_problem(b.id)
    when b.status = 'quoted' and b.terms_accepted_at is null then 'The advertiser has not accepted the terms of ' || b.number || '.'
    when b.status not in ('requested', 'quoted') and b.settled_cents is null and b.paid_at is null then b.number || ' was booked by staff with no payment on record.'
    when app.price_untold(b.id) then 'The advertiser has not been told the new price of ' || b.number || '.'
    when app.held_cents(b.number) > 0 or exists (select 1 from app.payment y where y.reference = b.number and y.kind = 'charge' and y.status = 'pending' and y.updated_at > now() - interval '1 hour') then 'A card payment on ' || b.number || ' is being checked.'
    when exists (select 1 from app.refund_ask where booking_id = b.id and status in ('waiting', 'approved')) then 'A refund on ' || b.number || ' is not finished.'
    when (select blocked from app.advertiser where id = b.advertiser_id) then 'The account of this advertiser is closed.' end;
end $$;
-- a tip never looks like a payment for a slot written down with another amount
select pg_temp.patch_fn('app._bank_typed(app.bank_receipt, text, text[])'::regprocedure, $old$   where (p.number = p_number or$old$, $new$   where p.item not like 'tip:%' and (p.number = p_number or$new$);
select pg_temp.patch_fn('app._bank_judge(app.bank_receipt)'::regprocedure, $old$  return v_fit || jsonb_build_object('do', 'record');$old$, $new$  v_who := app._bank_stop(r, o.item);
  if v_who is not null then return v_fit || jsonb_build_object('do', 'ask', 'why', v_who || ' A person decides.'); end if;
  return v_fit || jsonb_build_object('do', 'record');$new$);
select pg_temp.patch_fn('app._bank_pick(uuid, text, text)'::regprocedure, $old$  v_pay := app._bank_write(r, k.item, 'by the site''s AI'$old$, $new$  v := app._bank_stop(r, k.item);
  if v is not null then raise exception '%', v using errcode = 'P0001'; end if;
  v_pay := app._bank_write(r, k.item, 'by the site''s AI'$new$);

-- The way a person records it: app.slot_manual_payment, with the same receipt. p_staff is null only when it is recorded by itself.
create or replace function app._bank_record(p_item text, p_amount_cents bigint, p_day date, p_bank_reference text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare v_id uuid := split_part(p_item, ':', 2)::uuid; v_was text := current_setting('app.staff_id', true); v jsonb;
begin
  perform set_config('app.bank_reference', coalesce(p_bank_reference, ''), true);
  perform set_config('app.staff_id', coalesce(p_staff::text, ''), true);
  v := jsonb_build_object('anyway', true, 'amount', to_char(p_amount_cents / 100.0, 'FM999999990.00'), 'method', 'etransfer', 'note', 'e-Transfer ' || coalesce(p_bank_reference, 'with no reference') || ', sent ' || p_day);
  if p_item like 'tip:%' then
    v := app.tip_manual(v || jsonb_build_object('id', (select booking_id from app.tip where id = v_id)), p_staff);
  else v := app.slot_manual_payment(v || jsonb_build_object('id', v_id));
  end if;
  perform set_config('app.staff_id', coalesce(v_was, ''), true);
  perform set_config('app.bank_reference', '', true);
  return v ->> 'id';
end $$;

create or replace function app._bank_words(p_item text, p_from timestamptz, p_to timestamptz) returns table (at timestamptz, mine boolean, body text)
language sql stable set search_path = app, pg_temp as $$
  with k as (select lower(a.email) as email, app.phone_e164(a.phone) as phone from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id
              where b.id = case when p_item like 'tip:%' then (select booking_id from app.tip where id = split_part(p_item, ':', 2)::uuid) else split_part(p_item, ':', 2)::uuid end)
  select m.at, m.sender <> 'visitor', m.body from k join app.chat_conversation t on lower(btrim(t.email)) = k.email join app.chat_message m on m.conversation_id = t.id where m.at between p_from and p_to
  union all
  select m.at, m.direction = 'out', m.body from k join app.phone_thread t on t.phone = k.phone join app.phone_message m on m.thread_id = t.id where m.at between p_from and p_to
  union all
  select i.received_at, false, concat_ws(': ', nullif(i.subject, ''), left(i.body, 1000)) from k join app.inbound_mail i on lower(i.from_address) = k.email and i.proven where i.received_at between p_from and p_to $$;

create or replace function app._bank_todo(p_ref text, p_title text, p_detail text) returns void
language sql set search_path = app, pg_temp as $$
  insert into app.todo (title, detail, priority, source, kind, role, due, url, subject)
  values (left(p_title, 300), left(p_detail, 1500), 1, 'auto', 'bank_receipt', 'finance', (now() at time zone 'America/Toronto')::date, '/staff/reconciliation#bank', 'bank_receipt:' || p_ref)
  on conflict (subject) where done_at is null do nothing $$;
create or replace function app._bank_todo_close(p_ref text) returns void
language sql set search_path = app, pg_temp as $$ update app.todo set done_at = now() where subject = 'bank_receipt:' || p_ref and done_at is null $$;

-- ---- recording by hand
-- app.bank_reference is set only by app._bank_record: nobody can send it
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$v_id uuid;
begin$old$, $new$v_id uuid; v_bank text := nullif(current_setting('app.bank_reference', true), '');
begin$new$);
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$  if v_role is null then$old$, $new$  if p_staff is null and v_bank is not null then v_owner := true; elsif v_role is null then$new$);
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$captured_cents, note, recorded_by)$old$, $new$captured_cents, note, recorded_by, bank_reference)$new$);
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$left(p ->> 'note', 500), p_staff)$old$, $new$left(p ->> 'note', 500), p_staff, v_bank)$new$);
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$values (p_staff::text, 'payment.manual'$old$, $new$values (coalesce(p_staff::text, 'system'), 'payment.manual'$new$);

-- The same money is not written down twice, unless the person says that this is another payment.
create function app._bank_hand_check(p jsonb, p_item text, p_number text, p_cents bigint) returns void
language plpgsql stable set search_path = app, pg_temp as $$
begin
  if coalesce(p ->> 'anyway', '') in ('true', 'on') or coalesce(p ->> 'method', '') not in ('etransfer', 'bank', 'other') then return; end if;
  if exists (select 1 from app.bank_receipt b join app.payment z on z.id::text = b.payment_ref where b.status = 'recorded' and z.reference = p_number and z.status = 'succeeded' and p_cents in (b.amount_cents, z.amount_cents)) then
    raise exception 'An e-Transfer of % is on % already, from its bank email. If this is another one, tick "Record it anyway".', app.money_text(p_cents), p_number using errcode = 'P0001'; end if;
  if exists (select 1 from app.bank_receipt b cross join lateral app._bank_candidates(b) k where b.status = 'new' and b.verified and b.amount_cents = p_cents and k.item = p_item) then
    raise exception 'A bank email about % that may be this money waits on Reconciliation. Record it there. If this is another one, tick "Record it anyway".', app.money_text(p_cents) using errcode = 'P0001'; end if;
end $$;
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $old$not in ('cash', 'etransfer', 'cheque', 'bank', 'other') then raise exception 'Choose how the payment was made.' using errcode = 'P0001'; end if;$old$, $new$not in ('cash', 'etransfer', 'cheque', 'bank', 'other') then raise exception 'Choose how the payment was made.' using errcode = 'P0001'; end if;
  perform app._bank_hand_check(p, 'slot:' || b.id, b.number, v_cents);$new$);
-- a receipt names the payment it is for, never the parts before it
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $old$perform app.notify('advertiser_booking_confirmed', b.id, jsonb_build_object('paid_cents', app.booking_paid_cents(b.number)),$old$, $new$perform app.notify('advertiser_booking_confirmed', b.id, jsonb_build_object('paid_cents', v_cents, 'method', p ->> 'method'),$new$);
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $old$'Payment recorded by hand for ' || b.number$old$, $new$case when v_staff is null then 'Payment recorded from its bank email for ' else 'Payment recorded by hand for ' end || b.number$new$);
select pg_temp.patch_fn('app.slot_manual_payment(jsonb)'::regprocedure, $old$return jsonb_build_object('ok', true, 'balance_cents'$old$, $new$return jsonb_build_object('ok', true, 'id', v_id, 'balance_cents'$new$);
select pg_temp.patch_fn('app.slot_settle(uuid)'::regprocedure, $old$perform app.notify('advertiser_booking_confirmed', b.id, jsonb_build_object('paid_cents', v_in),$old$, $new$perform app.notify('advertiser_booking_confirmed', b.id, jsonb_build_object('paid_cents', (select captured_cents - refunded_cents from app.payment where id = v_pay), 'method', (select method from app.payment where id = v_pay)),$new$);
select pg_temp.patch_fn('app.tip_manual(jsonb, uuid)'::regprocedure, $old$declare b app.slot_booking; t app.tip; v_cents bigint;$old$, $new$declare b app.slot_booking; t app.tip; v_cents bigint; v_id uuid;$new$);
select pg_temp.patch_fn('app.tip_manual(jsonb, uuid)'::regprocedure, $old$  t := app.tip_open(b, v_cents, null);$old$, $new$  t := app.tip_open(b, v_cents, null);
  perform app._bank_hand_check(p, 'tip:' || t.id, t.reference, v_cents);$new$);
select pg_temp.patch_fn('app.tip_manual(jsonb, uuid)'::regprocedure, $old$    perform app.manual_payment_record(p_staff,$old$, $new$    v_id := app.manual_payment_record(p_staff,$new$);
select pg_temp.patch_fn('app.tip_manual(jsonb, uuid)'::regprocedure, $old$  return jsonb_build_object('ok', true);$old$, $new$  return jsonb_build_object('ok', true, 'id', v_id);$new$);
-- a tip whose payment is taken back is a tip given back in full: what is still owed to the team goes down with it
select pg_temp.patch_fn('app.tip_sync(uuid)'::regprocedure, $old$  if v_paid = 0 then return; end if;$old$, $new$  if v_paid = 0 and t.status = 'paid' then v_paid := t.amount_cents; v_back := t.amount_cents; end if;
  if v_paid = 0 then return; end if;$new$);

-- "I sent it" is answered by any e-Transfer that is recorded on the same number, also when the amount is another one
-- While a payment is put right its own report follows it (app.payment_fix). One that still waits is about other money, unless a move brings exactly its amount.
select pg_temp.patch_fn('app.etransfer_settle()'::regprocedure, $old$begin
  update$old$, $new$begin
  if current_setting('app.payment_fix', true) = 'own' then return null; end if;
  update$new$);
select pg_temp.patch_fn('app.etransfer_settle()'::regprocedure, $old$(amount_cents = new.captured_cents and new.method in ('etransfer', 'bank'))$old$, $new$new.method = 'etransfer' and coalesce(current_setting('app.payment_fix', true), '') = '' or (amount_cents = new.captured_cents and (new.method = 'bank' or current_setting('app.payment_fix', true) = 'move' and new.method = 'etransfer'))$new$);
select pg_temp.patch_fn('app.etransfer_found(uuid, uuid, text)'::regprocedure, $old$jsonb_build_object('id', r.booking_id, 'method', 'etransfer',$old$, $new$jsonb_build_object('id', r.booking_id, 'method', 'etransfer', 'anyway', current_setting('app.anyway', true) = '1',$new$);
select pg_temp.patch_fn('app.etransfer_public(text)'::regprocedure, $old$'at', created_at)$old$, $new$'at', created_at, 'told', told)$new$);

-- ---- an e-Transfer that did not work. p: id (what they told us) or booking, and reason (the advertiser reads it)
create function app._etransfer_no(p jsonb, p_staff uuid) returns jsonb
language plpgsql set search_path = app, pg_temp as $$
declare r app.etransfer_report; b app.slot_booking; t app.tip; v_reason text := nullif(btrim(regexp_replace(coalesce(p ->> 'reason', p ->> 'note', ''), '\s+', ' ', 'g')), ''); v_ref text; v_due bigint;
begin
  if not app._bank_may(p_staff) then raise exception 'A person in Finance or an Admin answers an e-Transfer.' using errcode = '42501'; end if;
  if length(v_reason) > 300 then raise exception 'Keep what went wrong under 300 letters.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  if nullif(p ->> 'id', '') is not null then
    select * into r from app.etransfer_report where id = (p ->> 'id')::uuid for update;
    if r.id is null or r.status <> 'waiting' then raise exception 'That e-Transfer is already settled.' using errcode = 'P0001'; end if;
  else
    if coalesce(length(v_reason), 0) < 5 then raise exception 'Say what went wrong. The advertiser reads it.' using errcode = 'P0001'; end if;
    select e.* into r from app.etransfer_report e join app.slot_booking x on x.number = e.reference where x.id = (p ->> 'booking')::uuid and e.status = 'waiting' for update of e;
  end if;
  select * into b from app.slot_booking where id = coalesce(r.booking_id, (p ->> 'booking')::uuid) for update;
  if b.id is null then raise exception 'That slot booking was not found.' using errcode = 'P0001'; end if;
  select * into t from app.tip where reference = r.reference;
  v_ref := coalesce(t.reference, b.number); v_due := case when t.id is null then app.booking_due_cents(b.id) when t.status = 'pending' then t.amount_cents else 0 end;
  if b.status = 'cancelled' then raise exception '% is cancelled, so there is nothing to send again. Close it with a note.', b.number using errcode = 'P0001'; end if;
  if coalesce(v_due, 0) = 0 or t.id is null and b.quote_cents is null then raise exception 'Nothing is open to pay on %, so there is no e-Transfer to send again. Close it with a note.', v_ref using errcode = 'P0001'; end if;
  if r.id is null and b.status = 'requested' then raise exception 'The quote of % ran out. Send a fresh quote first, so they can pay it.', b.number using errcode = 'P0001'; end if;
  -- the money may be here: somebody told to send it again would pay twice. The number, the name, or the amount when no number is named
  if exists (select 1 from app.bank_receipt x cross join lateral app._bank_candidates(x) k where x.status = 'new' and k.item = case when t.id is null then 'slot:' || b.id else 'tip:' || t.id end and (k.by_number or k.name_full or k.fits and cardinality(app._bank_numbers(x.memo)) = 0)) then
    raise exception 'A bank email that may be for % waits on Reconciliation. Settle that one first, so the advertiser does not pay twice.', v_ref using errcode = 'P0001'; end if;
  if r.id is not null then
    update app.etransfer_report set status = 'not_found', decided_by = p_staff, decided_at = now(), told = v_reason where id = r.id;
    perform app.todo_close('etransfer_check', r.id);
  elsif not app.rate_check('etransfer_no:' || v_ref, 1, '10 minutes') then raise exception 'The advertiser was just told. Wait ten minutes before you tell them again.' using errcode = 'P0001';
  end if;
  -- two days to answer before the quote can expire
  if t.id is null then update app.slot_booking set quote_expires_at = greatest(quote_expires_at, now() + interval '2 days') where id = b.id and status = 'quoted' and paid_at is null; end if;
  perform app.notify('advertiser_etransfer_not_found', b.id, jsonb_strip_nulls(jsonb_build_object('paid_cents', r.amount_cents, 'reason', v_reason, 'balance_cents', v_due, 'tip', case when t.id is not null then 'yes' end)), true, 'advertiser',
    case when r.id is not null then 'etransfer:' || r.id else 'etransfer_no:' || b.id || ':' || extract(epoch from clock_timestamp())::bigint end);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'etransfer.not_found', v_ref, jsonb_strip_nulls(jsonb_build_object('reason', v_reason, 'left_cents', v_due)));
  insert into app.activity (kind, summary, url, actor) values ('payment', 'The e-Transfer for ' || v_ref || ' did not work: the advertiser was told', '/staff/bookings/' || b.id || '?tab=money', p_staff::text);
  perform app.live_bump(array['money', 'bookings', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'left_cents', v_due);
end $$;
select pg_temp.patch_fn('app.etransfer_act(jsonb, uuid)'::regprocedure, $old$    perform app.etransfer_found((p ->> 'id')::uuid, p_staff, p ->> 'amount');
  elsif p ->> 'what' in ('not_found', 'other') then$old$, $new$    perform set_config('app.anyway', case when p ->> 'anyway' in ('true', 'on') then '1' else '' end, true);
    perform app.etransfer_found((p ->> 'id')::uuid, p_staff, p ->> 'amount');
    perform set_config('app.anyway', '', true);
  elsif p ->> 'what' = 'not_found' then return app._etransfer_no(p, p_staff);
  elsif p ->> 'what' = 'other' then$new$);
select pg_temp.patch_fn('app.etransfer_act(jsonb, uuid)'::regprocedure, $old$status = case p ->> 'what' when 'other' then 'closed' else 'not_found' end,$old$, $new$status = 'closed',$new$);
select pg_temp.patch_fn('app.etransfer_act(jsonb, uuid)'::regprocedure, $old$    if p ->> 'what' = 'other' and coalesce$old$, $new$    if coalesce$new$);
select pg_temp.patch_fn('app.etransfer_act(jsonb, uuid)'::regprocedure, $old$
    if r.status = 'not_found' then
      -- two days to answer before the quote can expire
      update app.slot_booking set quote_expires_at = greatest(quote_expires_at, now() + interval '2 days') where id = r.booking_id and number = r.reference and status = 'quoted' and paid_at is null;
      perform app.notify('advertiser_etransfer_not_found', r.booking_id, jsonb_build_object('paid_cents', r.amount_cents), true, 'advertiser', 'etransfer:' || r.id);
    end if;$old$, '');

-- ---- a payment that was typed in, or came from a bank email, put right. Nothing is deleted and no money goes out.
-- p: payment_id, do = take_back | amount (amount) | move (to: the other number), reason (for our history, the advertiser does not read it)
create function app.payment_fix(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payment; n app.payment; b app.slot_booking; tb app.slot_booking; t app.tip; r app.bank_receipt; l app.journal; s app.staff;
  v_do text := coalesce(p ->> 'do', ''); v_reason text := btrim(regexp_replace(coalesce(p ->> 'reason', ''), '\s+', ' ', 'g')); v_to text := regexp_replace(upper(coalesce(p ->> 'to', '')), '[^A-Z0-9]', '', 'g');
  v_new bigint; v_limit bigint; v_left bigint; v_id uuid; v_same boolean := false; v_was text := coalesce(current_setting('app.quiet', true), ''); v_total bigint; v_status text; v_open boolean;
begin
  if not app._bank_may(p_staff) then raise exception 'This is for Finance and administrators.' using errcode = '42501'; end if;
  if length(v_reason) < 5 then raise exception 'Say why it is put right.' using errcode = 'P0001'; end if;
  if length(v_reason) > 300 then raise exception 'Keep the reason under 300 letters.' using errcode = 'P0001'; end if;
  if v_do not in ('take_back', 'amount', 'move') then raise exception 'Choose what to do.' using errcode = 'P0001'; end if;
  if v_do = 'amount' then
    begin v_new := round(nullif(regexp_replace(coalesce(p ->> 'amount', ''), '[$,[:space:]]', '', 'g'), '')::numeric * 100); exception when others then v_new := null; end;
    if coalesce(v_new, 0) <= 0 then raise exception 'Enter the right amount, in dollars.' using errcode = 'P0001'; end if;
  elsif v_do = 'move' then
    if v_to = '' then raise exception 'Write the number of the slot it belongs to.' using errcode = 'P0001'; end if;
    if v_to ~ '^[0-9]+$' then v_to := 'AR' || v_to; end if;
    select * into tb from app.slot_booking where regexp_replace(upper(number), '[^A-Z0-9]', '', 'g') = v_to;
    if tb.id is null then raise exception 'There is no slot %.', left(btrim(p ->> 'to'), 40) using errcode = 'P0001'; end if;
  end if;
  perform set_config('app.staff_id', p_staff::text, true);
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt')); -- before any booking, like the matching of bank emails
  select * into y from app.payment where id = (p ->> 'payment_id')::uuid;
  if y.id is null then raise exception 'That payment was not found.' using errcode = 'P0001'; end if;
  select * into t from app.tip where reference = y.reference;
  select id into v_id from app.slot_booking where number = y.reference or id = t.booking_id;
  perform 1 from app.slot_booking where id in (v_id, tb.id) order by id for update;
  select * into b from app.slot_booking where id = v_id; select * into tb from app.slot_booking where id = tb.id;
  select * into y from app.payment where id = y.id for update;
  if y.kind <> 'manual' or b.id is null then raise exception 'Only a payment that was recorded by hand or from a bank email is put right here. A card payment is refunded.' using errcode = 'P0001'; end if;
  if y.status <> 'succeeded' then raise exception 'This payment was taken back already.' using errcode = 'P0001'; end if;
  if y.refunded_cents > 0 or exists (select 1 from app.refund_ask where payment_id = y.id and status in ('waiting', 'approved')) then raise exception 'A refund was asked or made on this payment, so it stays as it is. Finish or decline the refund first.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.payment x where x.reference in (b.number, tb.number) and x.kind = 'charge' and x.status = 'pending' and x.updated_at > now() - interval '1 hour') or app.held_cents(b.number) > 0 or tb.id is not null and app.held_cents(tb.number) > 0 then
    raise exception 'A card payment on this slot is being checked. Try again when it is settled.' using errcode = 'P0001'; end if;
  select * into s from app.staff where id = p_staff;
  select max_cents into v_limit from app.manual_payment_limit where role = s.role;
  if not s.owner and greatest(y.amount_cents, coalesce(v_new, 0)) > coalesce(v_limit, 0) then raise exception 'Your role can put right up to % at a time. Ask an administrator.', app.money_text(coalesce(v_limit, 0)) using errcode = '42501'; end if;
  select * into r from app.bank_receipt where payment_ref = y.id::text for update;
  v_total := b.quote_cents + coalesce(b.tax_cents, 0); v_status := b.status;

  if t.id is not null and v_do <> 'take_back' then raise exception 'This is a tip. Take it back, then record the right one.' using errcode = 'P0001'; end if;
  if v_do = 'amount' then
    if r.id is not null then raise exception 'This amount comes from the bank email, so it is right. Take the payment back or move it.' using errcode = 'P0001'; end if;
    if v_new = y.amount_cents then raise exception 'That is the amount already.' using errcode = 'P0001'; end if;
    if b.status = 'cancelled' then raise exception '% is cancelled. Take the payment back or move it.', b.number using errcode = 'P0001'; end if;
    if v_new - y.amount_cents > app.booking_balance(b.id) then raise exception 'Only % more is open on %.', app.money_text(app.booking_balance(b.id)), b.number using errcode = 'P0001'; end if;
  elsif v_do = 'move' then
    if tb.id = b.id then raise exception 'It is on % already.', b.number using errcode = 'P0001'; end if;
    if tb.status = 'cancelled' then raise exception '% is cancelled, so no money can go on it.', tb.number using errcode = 'P0001'; end if;
    if tb.quote_cents is null then raise exception '% has no price yet. Send the quote first.', tb.number using errcode = 'P0001'; end if;
    if y.amount_cents > app.booking_balance(tb.id) then raise exception 'Only % is open on %.', app.money_text(app.booking_balance(tb.id)), tb.number using errcode = 'P0001'; end if;
    v_same := tb.advertiser_id = b.advertiser_id;
  end if;

  perform set_config('app.payment_fix', case when v_do = 'move' and not exists (select 1 from app.etransfer_report where payment_id = y.id) then 'move' else 'own' end, true);
  -- a receipt that did not go out yet says something that is not true any more
  update app.notice set state = 'done' where state = 'queued' and audience = 'advertiser' and booking_id = b.id and (dedupe = 'manual:' || y.id or dedupe = 'paid:' || b.id and b.payment_id = y.id);
  insert into app.payment_fix (staff_id, payment_id, booking_id, to_booking_id, kind, amount_cents, new_amount_cents, reason) values (p_staff, y.id, b.id, tb.id, v_do, y.amount_cents, v_new, v_reason);
  -- What is paid on the slot, before the payment itself changes: everything that follows the payment reads the end result, so a fee that stays earned is not undone in between.
  if t.id is null then
    if b.status in ('booked', 'artwork_ok', 'printed', 'delivered') then
      -- booked by staff and never paid in full here: what is paid is what is on record, and the rest is asked for only when staff say so. Nothing to write down.
      update app.slot_booking set settled_cents = case when settled_cents is null and paid_at is null then null else coalesce(settled_cents, v_total) - y.amount_cents + coalesce(v_new, 0) end, payment_id = case when payment_id = y.id then null else payment_id end where id = b.id;
      -- the days to pay, and the reminders, count from today
      update app.slot_booking set balance_due_on = (now() at time zone 'America/Toronto')::date + app.setting_int('balance_chase_days', 7), balance_chased_at = now() where id = b.id and app.booking_due_cents(b.id) > 0;
      if v_new is not null then
        insert into app.payment (reference, party_id, kind, method, status, amount_cents, captured_cents, currency, note, recorded_by, created_at)
        values (b.number, y.party_id, 'manual', y.method, 'succeeded', v_new, v_new, y.currency, left('Put right, it said ' || app.money_text(y.amount_cents) || ': ' || v_reason || coalesce('. ' || y.note, ''), 500), p_staff, y.created_at) returning * into n;
        update app.slot_booking set payment_id = coalesce(payment_id, n.id) where id = b.id;
      end if;
    elsif b.status in ('requested', 'quoted') then
      -- an open quote is a quote again, with time to pay it, and its reminder
      update app.slot_booking set paid_at = null, payment_id = null, settled_cents = null, balance_chased_at = now(), quote_reminded_at = case when status = 'quoted' then null else quote_reminded_at end,
        quote_expires_at = case when status = 'quoted' then greatest(quote_expires_at, now() + interval '5 days') else quote_expires_at end where id = b.id;
      update app.notice set dedupe = dedupe || ':' || y.id where dedupe in ('paid:' || b.id, 'staffpaid:' || b.id);
    else
      update app.slot_booking set settled_cents = settled_cents - y.amount_cents where id = b.id and settled_cents is not null;
    end if;
  end if;
  update app.payment set status = 'canceled', error = left(case v_do when 'move' then 'Moved to ' || tb.number when 'amount' then 'Put right to ' || app.money_text(v_new) else 'Taken back' end || ': ' || v_reason, 300), updated_at = now() where id = y.id;

  if v_do = 'move' or v_do = 'amount' and n.id is null then
    -- the way a person records it. One email: when it is the same advertiser, the correction says it all
    if v_do = 'amount' or v_same then perform set_config('app.quiet', '1', true); end if;
    v_id := (app.slot_manual_payment(jsonb_build_object('id', coalesce(tb.id, b.id), 'anyway', true, 'method', y.method, 'amount', to_char(coalesce(v_new, y.amount_cents) / 100.0, 'FM999999990.00'),
      'note', left(case v_do when 'move' then 'Moved from ' || b.number else 'Put right, it said ' || app.money_text(y.amount_cents) end || ': ' || v_reason || coalesce('. ' || y.note, ''), 500))) ->> 'id')::uuid;
    perform set_config('app.quiet', v_was, true);
    update app.payment set created_at = y.created_at, bank_reference = y.bank_reference where id = v_id returning * into n;
  end if;
  if n.id is not null then update app.payment_fix set new_payment_id = n.id where payment_id = y.id; end if;

  perform set_config('app.payment_fix', '', true);

  -- the books: what was posted is turned round today, in the next open month when this one is closed. Its own kind: the GST/HST return counts it, and leaves out what a person types (manual, reversal)
  select * into l from app.journal where source_key = 'pay:' || y.id;
  if l.id is not null then
    perform app.ledger_post('payback:' || y.id, 'payment_back', (now() at time zone 'America/Toronto')::date, l.ref, left('Payment put right on ' || y.reference || ': ' || v_reason, 300),
      (select jsonb_agg(jsonb_build_object('a', x.account_code, 'party', x.party_id, 'cents', x.credit_cents - x.debit_cents)) from app.journal_line x where x.journal_id = l.id), p_staff);
  end if;
  -- the bank email goes with the money, and so does who is known to pay for whom. Taken back, it stays closed: a person records it where it belongs
  if r.id is not null and n.id is not null then
    update app.bank_receipt set payment_ref = n.id::text, item = 'slot:' || tb.id, how = 'by a person', settled_by = p_staff, payer_of = (select app._bank_name(coalesce(a.contact_name, a.business_name)) from app.advertiser a where a.id = tb.advertiser_id) where id = r.id;
  elsif r.id is not null then
    update app.bank_receipt set status = 'ignored', payment_ref = null, payer_of = null, how = 'by a person', settled_by = p_staff, settled_at = now(), note = left('Taken back from ' || y.reference || ': ' || v_reason, 500) where id = r.id;
  end if;
  -- what they told us, and the line of the bank statement
  update app.etransfer_report e set status = case when n.id is null then 'closed' else 'confirmed' end, payment_id = n.id, note = case when n.id is null then left('The payment was taken back: ' || v_reason, 500) else e.note end where e.payment_id = y.id;
  if n.id is not null and n.amount_cents = y.amount_cents then
    update app.bank_line set match_id = n.id where match_kind = 'payment' and match_id = y.id;
  else
    update app.bank_line set status = 'open', match_kind = null, match_id = null, note = null, matched_at = null, matched_by = null where match_kind = 'payment' and match_id = y.id;
  end if;
  if t.id is null then
    perform app.pay_links_follow(b.id);
    perform app.price_credit_sync(b.id, p_staff);
    perform app.referral_sync(b.id);
  end if;

  select * into b from app.slot_booking where id = b.id;
  v_left := case when t.id is null and b.status <> 'cancelled' then app.booking_balance(b.id) else 0 end;
  -- the place on the run stays theirs until a person decides: it is never offered to somebody else by itself
  if v_left > 0 and v_do <> 'amount' and b.status in ('booked', 'artwork_ok', 'printed') then
    perform app.todo_open('taken_back_hold', b.id, 'Keep or cancel the slot ' || b.number || ': its payment was taken back, ' || app.money_text(v_left) || ' is open', 'finance', '/staff/bookings/' || b.id || '?tab=money', (now() at time zone 'America/Toronto')::date, 1);
  end if;
  -- a page to pay on only where it can really be paid
  v_open := jsonb_array_length(app.owed_rows(b.advertiser_id, b.id)) > 0 and v_left > 0;
  perform app.notify('advertiser_payment_corrected', b.id, jsonb_strip_nulls(jsonb_build_object('kind', v_do, 'paid_cents', y.amount_cents, 'new_cents', v_new, 'balance_cents', nullif(v_left, 0), 'due_on', case when v_open and b.status not in ('requested', 'quoted') then b.balance_due_on end,
      'can_pay', case when v_open then 'yes' end, 'tip', case when t.id is not null then 'yes' end, 'closed', case when b.status = 'cancelled' then 'yes' end, 'quoted', case when b.status in ('requested', 'quoted') then 'yes' end,
      'booked', case when v_status in ('requested', 'quoted') and b.status = 'booked' then 'yes' end)
      || case when v_same then jsonb_build_object('to_number', tb.number, 'to_balance_cents', nullif(app.booking_balance(tb.id), 0), 'to_booked', case when tb.status in ('requested', 'quoted') and (select status from app.slot_booking where id = tb.id) = 'booked' then 'yes' end) else '{}' end),
    false, 'advertiser', 'payfix:' || y.id);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payment.' || v_do, y.id::text, jsonb_strip_nulls(jsonb_build_object('reference', y.reference, 'to', tb.number, 'amount_cents', y.amount_cents, 'new_amount_cents', v_new, 'reason', v_reason)));
  insert into app.activity (kind, summary, url, actor) values ('payment', case v_do when 'move' then app.money_text(y.amount_cents) || ' moved from ' || y.reference || ' to ' || tb.number when 'amount' then 'A payment on ' || y.reference || ' put right from ' || app.money_text(y.amount_cents) || ' to ' || app.money_text(v_new)
    else app.money_text(y.amount_cents) || ' taken back on ' || y.reference end || ': ' || v_reason, '/staff/bookings/' || b.id || '?tab=money', p_staff::text);
  perform app.live_bump(array['money', 'bookings', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'kind', v_do, 'left_cents', v_left);
end $$;

-- ---- what follows from money that was taken back
-- a fee on a slot that owes again is not earned: paid out already, it comes off the next payout, and goes back on when the slot is paid again. Never twice.
select pg_temp.patch_fn('app.referral_sync(uuid)'::regprocedure, $old$  if c.status in ('void', 'reversed') then$old$, $new$  if c.status = 'paid' and not v_earned and app._taken_back(b.id) then v_amount := 0; end if;
  if c.status in ('void', 'reversed') then$new$);
select pg_temp.patch_fn('app.referral_sync(uuid)'::regprocedure, $old$'pending_approval', 'The price went up after payment', now());$old$, $new$'pending_approval', case when app._was_fixed(b.id) then 'The slot is paid again' else 'The price went up after payment' end, now());$new$);
select pg_temp.patch_fn('app.referral_sync(uuid)'::regprocedure, $old$'approved', 'Part refunded after payment', now());$old$, $new$'approved', case when app._taken_back(b.id) then 'The payment of the slot was taken back' else 'Part refunded after payment' end, now());$new$);
-- a slot whose whole payment was taken back is chased too, and its To do stays until it is paid or cancelled
select pg_temp.patch_fn('app.job_promo_balance()'::regprocedure, $old$and app.booking_net_cents(id) > 0 and app.booking_balance(id) > 0$old$, $new$and (app.booking_net_cents(id) > 0 or settled_cents is not null and app._taken_back(id)) and app.booking_balance(id) > 0$new$);
select pg_temp.patch_fn('app.booking_money_todos(uuid)'::regprocedure, $old$or app.booking_balance(b.id) = 0 or app.booking_net_cents(b.id) <= 0 then$old$, $new$or app.booking_balance(b.id) = 0 or app.booking_net_cents(b.id) <= 0 and not (b.settled_cents is not null and app._was_fixed(b.id)) then$new$);
select pg_temp.patch_fn('app.booking_money_todos(uuid)'::regprocedure, $old$  if b.status not in ('requested', 'quoted') or v_held = 0 then$old$, $new$  if b.status not in ('booked', 'artwork_ok', 'printed') or app.booking_balance(b.id) = 0 then perform app.todo_close('taken_back_hold', b.id); end if;
  if b.status not in ('requested', 'quoted') or b.paid_at is not null or app.booking_net_cents(b.id) <= 0 or b.status = 'quoted' and app.run_problem(b.id) is null then perform app.todo_close('part_paid_stuck', b.id); end if;
  if b.status not in ('requested', 'quoted') or v_held = 0 then$new$);
-- Part paid, and nobody can pay the rest: the quote was taken back, or the run closed or filled. It never runs out in silence: Finance and Sales settle it.
create function app._part_paid_watch() returns integer
language plpgsql set search_path = app, pg_temp as $$
declare b app.slot_booking; n integer := 0;
begin
  for b in select * from app.slot_booking where status in ('requested', 'quoted') and paid_at is null and quote_cents > 0 and app.booking_net_cents(id) > 0 and app.booking_balance(id) > 0 and (status = 'requested' or app.run_problem(id) is not null)
      and not exists (select 1 from app.todo t where t.kind = 'part_paid_stuck' and t.subject_id = slot_booking.id and t.done_at is null) order by created_at, id limit 200 loop
    perform app.todo_open('part_paid_stuck', b.id, b.number || ' is part paid (' || app.money_text(app.booking_net_cents(b.id)) || ') and cannot be booked: move its run, send a fresh quote, or refund it', 'finance', '/staff/bookings/' || b.id || '?tab=money', (now() at time zone 'America/Toronto')::date, 1);
    n := n + 1;
  end loop;
  return n;
end $$;
select pg_temp.patch_fn('app.job_promo_balance()'::regprocedure, $old$  return jsonb_build_object('reminders_3d', n3,$old$, $new$  perform app._part_paid_watch();
  return jsonb_build_object('reminders_3d', n3,$new$);
-- a quote that is open again after a correction is reminded again
select pg_temp.patch_fn('app.job_booking_followups()'::regprocedure, $old$'quoterem:' || b.id || ':' || b.quote_sent_at$old$, $new$'quoterem:' || b.id || ':' || b.quote_sent_at || case when app._was_fixed(b.id) then ':' || b.quote_expires_at else '' end$new$);
-- "Nothing was charged" is not said to somebody whose payment was on it
select pg_temp.patch_fn('app.slot_booking_notices()'::regprocedure, $old$'paid_cents', nullif(v_held, 0), 'reason', new.decline_reason)$old$, $new$'paid_cents', nullif(v_held, 0), 'reason', new.decline_reason, 'was_paid', app._was_fixed(new.id))$new$);
select pg_temp.patch_fn('app.slot_booking_notices()'::regprocedure, $old$case when v_held > 0 then 'advertiser_booking_cancelled_by_us'$old$, $new$case when v_held > 0 or old.status not in ('requested', 'quoted') and app._was_fixed(new.id) then 'advertiser_booking_cancelled_by_us'$new$);
select pg_temp.patch_fn('app.change_ask_create(text, jsonb)'::regprocedure, $old$'advertiser_cancellation_confirmed', b.id, jsonb_build_object('refund_cents', 0)$old$, $new$'advertiser_cancellation_confirmed', b.id, jsonb_build_object('refund_cents', 0, 'was_paid', app._was_fixed(b.id))$new$);
-- a slot with no money on it is not a run towards the repeat advertiser saving
select pg_temp.patch_fn('app.reward_runs(uuid)'::regprocedure, $old$and status <> 'cancelled'$old$, $new$and status <> 'cancelled' and not (app._was_fixed(id) and app.booking_net_cents(id) <= 0)$new$);

-- ---- every list says it while money is open
select pg_temp.patch_fn('app.run_ready(uuid)'::regprocedure, $old$from b where paid_at is null) as unpaid, (select id from b where paid_at is null order by$old$, $new$from b where paid_at is null or app.booking_due_cents(id) > 0) as unpaid, (select id from b where paid_at is null or app.booking_due_cents(id) > 0 order by$new$);
select pg_temp.patch_fn('app.run_ready(uuid)'::regprocedure, $old$'Not paid yet: '$old$, $new$'Money is open on: '$new$);
select pg_temp.patch_fn('app.staff_bookings(jsonb)'::regprocedure, $old$'own_prints', app.own_prints(b), 'industry'$old$, $new$'own_prints', app.own_prints(b), 'money', app._money_word(b, true), 'industry'$new$);
select pg_temp.patch_fn('app.staff_run(jsonb)'::regprocedure, $old$'own_prints', app.own_prints(b), 'ready'$old$, $new$'own_prints', app.own_prints(b), 'money', app._money_word(b, true), 'ready'$new$);
select pg_temp.patch_fn('app.staff_advertiser(jsonb)'::regprocedure, $old$'paid_cents', app.booking_paid_cents(b.number), 'campaign'$old$, $new$'paid_cents', app.booking_paid_cents(b.number), 'money', app._money_word(b, true), 'campaign'$new$);
select pg_temp.patch_fn('app.account_data(uuid)'::regprocedure, $old$'balance_cents', app.booking_due_cents(b.id)$old$, $new$'money', app._money_word(b, false), 'balance_cents', app.booking_due_cents(b.id)$new$);
select pg_temp.patch_fn('app.booking_money_public(uuid)'::regprocedure, $old$'cancel_refund_cents'$old$, $new$'money', app._money_word(b, false), 'cancel_refund_cents'$new$);
select pg_temp.patch_fn('app.campaign_of(uuid)'::regprocedure, $old$'status', o.status, 'area'$old$, $new$'status', o.status, 'money', app._money_word(o, false), 'area'$new$);
select pg_temp.patch_fn('app._inbox_card(text)'::regprocedure, $old$app.status_word(b.status), 'url'$old$, $new$concat_ws(', ', app.status_word(b.status), lower(app._money_word(b, true))), 'url'$new$);
select pg_temp.patch_fn('app.phone_person(text)'::regprocedure, $old$'Slot request ' || b.number, 'status'$old$, $new$concat_ws(', ', 'Slot request ' || b.number, lower(app._money_word(b, true))), 'status'$new$);
select pg_temp.patch_fn('app._agent_own(uuid, text, jsonb)'::regprocedure, $old$'paid', k.paid_at is not null)$old$, $new$'paid', k.paid_at is not null and app.booking_due_cents(k.id) = 0)$new$);
select pg_temp.patch_fn('app.export_rows(text)'::regprocedure, $old$'tax cents', 'paid cents')$old$, $new$'tax cents', 'paid cents', 'money')$new$);
select pg_temp.patch_fn('app.export_rows(text)'::regprocedure, $old$app.booking_paid_cents(b.number)) order by$old$, $new$app.booking_paid_cents(b.number), coalesce(app._money_word(b, true), '')) order by$new$);
select pg_temp.patch_fn('app.advertiser_export(uuid)'::regprocedure, $old$'paid_cents', app.booking_paid_cents(b.number), 'area'$old$, $new$'paid_cents', app.booking_paid_cents(b.number), 'left_to_pay_cents', app.booking_due_cents(b.id), 'area'$new$);
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $old$'created_at', y.created_at) order by y.created_at desc), '[]')
      from app.payment y$old$, $new$'created_at', y.created_at,
        'from_bank', y.bank_reference is not null or exists (select 1 from app.bank_receipt x where x.payment_ref = y.id::text), 'can_fix', y.kind = 'manual' and y.status = 'succeeded' and y.refunded_cents = 0) order by y.created_at desc, y.status = 'succeeded' desc), '[]')
      from app.payment y$new$);
select pg_temp.patch_fn('app.booking_money_staff(uuid)'::regprocedure, $old$    'held', app.held_payments(b.number),$old$, $new$    'due_cents', app.booking_due_cents(b.id), 'etransfer', app.etransfer_public(b.number), 'word', app._money_word(b, true),
    'held', app.held_payments(b.number),$new$);
select pg_temp.patch_fn('app.booking_tips(uuid)'::regprocedure, $old$'left_cents', y.captured_cents - y.refunded_cents)$old$, $new$'left_cents', y.captured_cents - y.refunded_cents, 'can_fix', y.kind = 'manual' and y.refunded_cents = 0)$new$);

-- ---- the emails, the door and the server
select pg_temp.patch_fn('app.notify_class(text)'::regprocedure, $old$'advertiser_payment_received', 'advertiser_price_changed',$old$, $new$'advertiser_payment_received', 'advertiser_payment_corrected', 'advertiser_price_changed',$new$);
-- locks-ok: one row by its key, and the rest of the file only makes functions
update app.setting set label = 'Interac e-Transfer email. It stands on the pay page with the request number to write in the message. Empty: e-Transfer is not offered.' where key = 'etransfer_email';

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$'bank_line_act', 'etransfer_act', $old$, $new$'bank_line_act', 'etransfer_act', 'payment_fix', 'bank_receipt_settle', 'bank_receipt_switch', $new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:etransfer_act' then$old$, $new$    when 'staff_read:bank_receipts' then return app.bank_receipt_list(p_staff);
    when 'staff_do:bank_receipt_settle' then return app.bank_receipt_settle(p, p_staff);
    when 'staff_do:bank_receipt_switch' then perform app.bank_receipt_switch(p ->> 'on' in ('true', 'on'), p_staff); return jsonb_build_object('ok', true);
    when 'staff_do:payment_fix' then return app.payment_fix(p, p_staff);
    when 'staff_do:etransfer_act' then$new$);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_bank\_%' or p.proname like 'bank\_receipt\_%' or p.proname in ('_was_fixed', '_taken_back', '_money_word', '_etransfer_no', '_part_paid_watch', 'payment_fix')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
-- the server calls these four. Everything else goes through the door
grant execute on function app.bank_receipt_take(jsonb), app.bank_receipt_tick(), app.bank_receipt_ai_due(), app.bank_receipt_ai_said(jsonb) to service_role;

update app.schema_marker set version = 184, applied_at = now() where true;
