-- 0063 Distributor payouts through Airwallex (REQ-088, from @almash/kit 0.16). The kit's
-- sql/airwallex-payout.sql.tmpl as it is (on the kit payments ledger of 0025, unused until now), then AdRunners's parts:
-- a distributor gives a Canadian bank account on their private statement page (the number is encrypted by the server with
-- the kit's field-crypto), an Admin verifies it, and an Admin's approval of a prepared distributor payout queues it in
-- app.payout and approves it; the tick sends it through Airwallex and records the distributor payout as paid (bank, the
-- transfer id). The hand payment stays: until Airwallex sends it, the prepared payout keeps its Admin To do, and recording it
-- as paid by hand cancels the Airwallex payout unless it is already on its way.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- Payouts through Airwallex (kit 0.15.0, Almash REQ-088). After payments.sql.tmpl, alerts.sql.tmpl and
-- manual-payout.sql.tmpl. A payout is sent to the payee's verified Canadian bank account only after an Admin approves it:
--   1. app.payout_bank: the payee's bank account (account number encrypted by the app). An Admin verifies it.
--   2. app.payout_approve: an Admin approves one payout, tied to the bank account that was current and verified then.
--   3. The server job (kit payments runAirwallexPayouts) asks app.payout_awx_due for approved payouts whose hold has passed,
--      claims each under a row lock (app.payout_awx_claim checks everything again and sets the request id once), makes the
--      beneficiary once per account, makes the transfer and records the answer (app.payout_awx_result). A retry reuses the
--      payout's request id, so Airwallex never makes a second transfer.
--   4. A payee with no verified bank account, or the switch off, keeps the manual path (an Admin To do to send an e-Transfer).
-- Money moves only on an approval: nothing here sends a payout nobody approved.

create table app.payout_switch (
  one boolean primary key default true check (one),
  on_ boolean not null default true
);
insert into app.payout_switch default values;

create table app.payout_bank (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  party_id       uuid not null,
  account_holder text not null check (length(btrim(account_holder)) between 2 and 120),
  institution_no text not null check (institution_no ~ '^\d{3}$'),
  transit_no     text not null check (transit_no ~ '^\d{5}$'),
  account_no     text not null,            -- encrypted by the app before it is stored
  account_last4  text not null check (account_last4 ~ '^\d{4}$'),
  beneficiary_id text,
  is_current     boolean not null default true,
  verified_at    timestamptz,
  verified_by    uuid references app.staff (id)
);
create unique index payout_bank_current on app.payout_bank (party_id) where is_current;

alter table app.payout
  add column approved_by uuid references app.staff (id),
  add column approved_at timestamptz,
  add column bank_id uuid references app.payout_bank (id),
  add column request_id text unique,
  add column awx_status text,
  add column checked_at timestamptz;
create index payout_bank_ref on app.payout (bank_id);
create index payout_approved_by on app.payout (approved_by);
create index payout_bank_party on app.payout_bank (party_id);
create index payout_bank_verified_by on app.payout_bank (verified_by);

-- The payee gives a bank account: it becomes the current one, unverified; the one before stops being current.
create function app.payout_bank_submit(p_party uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid;
begin
  update app.payout_bank set is_current = false where party_id = p_party and is_current;
  insert into app.payout_bank (party_id, account_holder, institution_no, transit_no, account_no, account_last4)
  values (p_party, p ->> 'account_holder', p ->> 'institution_no', p ->> 'transit_no', p ->> 'account_no', p ->> 'account_last4') returning id into v_id;
  return v_id;
end $$;

create function app.payout_bank_verify(p_staff uuid, p_id uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role = 'admin')) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  update app.payout_bank set verified_at = now(), verified_by = p_staff where id = p_id and is_current and verified_at is null;
  if not found then raise exception 'This bank account is not the current one, or is already verified.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payout.bank_verify', p_id::text, '{}'::jsonb);
end $$;

-- The bank account a payout would use: the party's current, verified one.
create function app.payout_bank_of(p_party uuid) returns uuid
language sql stable security definer set search_path = app, pg_temp as $$
  select id from app.payout_bank where party_id = p_party and is_current and verified_at is not null
$$;

-- An Admin approves one payout (another Admin than none: any Admin). The account is fixed at approval.
create function app.payout_approve(p_staff uuid, p_id uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout; v_bank uuid;
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role = 'admin')) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  select * into r from app.payout where id = p_id for update;
  if r.id is null or r.status <> 'pending' or r.transfer_id is not null then raise exception 'Only a payout that is waiting can be approved.' using errcode = '22023'; end if;
  v_bank := app.payout_bank_of(r.party_id);
  if v_bank is null then raise exception 'The payee has no verified Canadian bank account.' using errcode = '22023'; end if;
  update app.payout set approved_by = p_staff, approved_at = now(), bank_id = v_bank, updated_at = now() where id = p_id;
  update app.todo set done_at = now() where source = 'payout_approve:' || p_id::text and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payout.approve', p_id::text, jsonb_build_object('amount_cents', r.amount_cents));
end $$;

-- A payout that stops waiting (held, canceled) loses its approval, so a later release needs a new one.
create function app.payout_approval_clear() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  new.approved_by := null; new.approved_at := null; new.bank_id := null;
  return new;
end $$;
create trigger payout_approval_clear before update of status on app.payout for each row
  when (new.status in ('held', 'canceled', 'failed', 'reversed') and old.status is distinct from new.status and old.approved_at is not null) execute function app.payout_approval_clear();

-- The payouts waiting for an approval (the hub approval queue reads this).
create function app.payouts_awaiting_approval() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'party_id', o.party_id, 'reference', o.reference, 'amount_cents', o.amount_cents, 'currency', o.currency,
      'eligible_at', o.eligible_at, 'bank_verified', app.payout_bank_of(o.party_id) is not null) order by o.eligible_at), '[]'::jsonb)
    from app.payout o where o.status = 'pending' and o.approved_at is null and o.transfer_id is null
$$;

-- The manual path (manual-payout.sql.tmpl) stays for a payee with no verified bank account or with the switch off. A payout
-- that Airwallex will send waits for an Admin to approve it: that is its one To do.
create or replace function app.payouts_manual_todos(p_limit integer default 50) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_n integer := 0; r record; v_awx boolean := (select on_ from app.payout_switch);
begin
  for r in
    select o.id, o.reference, o.amount_cents, o.currency, app.payout_bank_of(o.party_id) is not null and v_awx as awx from app.payout o
     where o.status in ('pending', 'failed') and o.eligible_at <= now() and o.transfer_id is null
       and not exists (select 1 from app.todo t where t.source in ('payout:' || o.id::text, 'payout_approve:' || o.id::text))
       and not (o.approved_at is not null and v_awx)
       and not exists (select 1 from app.distributor_payout dpo where dpo.payout_id = o.id)
       and not exists (select 1 from app.payment s where s.id = o.source_payment and (s.disputed or s.status <> 'succeeded' or s.refunded_cents >= s.captured_cents))
     order by o.eligible_at limit greatest(1, least(coalesce(p_limit, 50), 500))
  loop
    if r.awx then
      insert into app.todo (title, due, priority, source)
      values (format('Approve the payout of $%s %s for %s', to_char(r.amount_cents / 100.0, 'FM999999990.00'), upper(r.currency), r.reference), current_date, 1, 'payout_approve:' || r.id::text);
    else
      insert into app.todo (title, due, priority, source)
      values (format('Pay out $%s %s by e-Transfer for %s, then mark this done', to_char(r.amount_cents / 100.0, 'FM999999990.00'), upper(r.currency), r.reference), current_date, 1, 'payout:' || r.id::text);
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- What the job must do now: approved payouts to send, and sent ones whose Airwallex status to read.
create function app.payout_awx_due() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'on', (select on_ from app.payout_switch),
    'send', coalesce((select jsonb_agg(o.id order by o.approved_at) from app.payout o
       where (select on_ from app.payout_switch) and o.approved_at is not null and o.transfer_id is null and o.eligible_at <= now() and o.attempts < 5
         and (o.status = 'pending' or (o.status = 'sending' and o.claimed_at < now() - interval '10 minutes'))), '[]'::jsonb),
    'check', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'transfer_id', o.transfer_id)) from app.payout o
       where o.request_id is not null and o.status = 'sent' and o.transfer_id not like 'manual:%' and o.sent_at > now() - interval '10 days'
         and (o.checked_at is null or o.checked_at < now() - interval '15 minutes')), '[]'::jsonb))
$$;

-- Everything checked again under the row lock; then claimed: the request id is set once and the try is counted.
create function app.payout_awx_claim(p_id uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout; b app.payout_bank;
begin
  select * into r from app.payout where id = p_id for update;
  if r.id is null then return jsonb_build_object('ok', false, 'reason', 'Payout not found'); end if;
  if not (select on_ from app.payout_switch) then return jsonb_build_object('ok', false, 'reason', 'Airwallex payouts are switched off'); end if;
  if r.approved_at is null then return jsonb_build_object('ok', false, 'reason', 'Not approved'); end if;
  if r.transfer_id is not null then return jsonb_build_object('ok', false, 'reason', 'Already sent'); end if;
  if r.status not in ('pending', 'sending') then return jsonb_build_object('ok', false, 'reason', 'The payout is ' || r.status); end if;
  if r.status = 'sending' and r.claimed_at > now() - interval '10 minutes' then return jsonb_build_object('ok', false, 'reason', 'Another run is sending it'); end if;
  if r.attempts >= 5 then return jsonb_build_object('ok', false, 'reason', 'Five tries failed'); end if;
  if r.eligible_at > now() then return jsonb_build_object('ok', false, 'reason', 'Not due yet'); end if;
  if exists (select 1 from app.payment s where s.id = r.source_payment and (s.disputed or s.status <> 'succeeded' or s.refunded_cents >= s.captured_cents)) then
    return jsonb_build_object('ok', false, 'reason', 'The payment behind it was refunded or is disputed');
  end if;
  select * into b from app.payout_bank where id = r.bank_id;
  if b.id is null or not b.is_current or b.verified_at is null then
    -- the account changed after the approval: never sent to an account nobody approved
    return jsonb_build_object('ok', false, 'reason', 'The bank account changed after approval: cancel this payout and queue it again');
  end if;
  update app.payout set status = 'sending', claimed_at = now(), attempts = attempts + 1, request_id = coalesce(request_id, 'payout_' || replace(id::text, '-', '')), updated_at = now()
   where id = r.id returning * into r;
  return jsonb_build_object('ok', true, 'payout_id', r.id, 'request_id', r.request_id, 'recover', r.attempts > 1, 'amount_cents', r.amount_cents, 'currency', r.currency,
    'reference', 'PAYOUT ' || upper(left(replace(r.id::text, '-', ''), 8)), 'party_id', r.party_id,
    'bank', jsonb_build_object('id', b.id, 'account_holder', b.account_holder, 'institution_no', b.institution_no, 'transit_no', b.transit_no, 'account_no', b.account_no,
      'account_last4', b.account_last4, 'beneficiary_id', b.beneficiary_id));
end $$;

create function app.payout_awx_beneficiary(p_id uuid, p_beneficiary text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if nullif(btrim(coalesce(p_beneficiary, '')), '') is null then raise exception 'No beneficiary' using errcode = '23514'; end if;
  update app.payout_bank set beneficiary_id = btrim(p_beneficiary) where id = (select bank_id from app.payout where id = p_id) and beneficiary_id is null;
end $$;

-- What Airwallex answered. p: {transfer_id, status, error, final}.
--   transfer_id: the transfer exists, the payout is sent. status FAILED or CANCELLED after that: back to failed, approval cleared,
--     a new request id for the next try, an Admin To do. PAID and the other statuses are only recorded.
--   error with final (first try only): the payout fails. Without final: tried again later, five tries at most.
create function app.payout_awx_result(p_id uuid, p jsonb) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.payout; v_st text := upper(nullif(p ->> 'status', '')); v_err text := left(nullif(btrim(coalesce(p ->> 'error', '')), ''), 300);
begin
  select * into r from app.payout where id = p_id for update;
  if r.id is null then raise exception 'Payout not found' using errcode = 'P0002'; end if;
  if nullif(p ->> 'transfer_id', '') is not null and r.transfer_id is null then
    if r.status <> 'sending' then raise exception 'The payout is %: a transfer is not recorded on it', r.status using errcode = '23514'; end if;
    update app.payout set status = 'sent', transfer_id = p ->> 'transfer_id', sent_at = now(), error = null, updated_at = now() where id = r.id returning * into r;
  end if;
  if v_err is not null and r.transfer_id is null then
    if coalesce((p ->> 'final')::boolean, false) and r.attempts <= 1 then
      update app.payout set status = 'failed', error = v_err, claimed_at = null, updated_at = now() where id = r.id returning * into r;
      insert into app.todo (title, due, priority, source) values (format('Payout not sent for %s: Airwallex refused it (%s). Check the bank details, then release it.', r.reference, v_err), current_date, 1, 'payout_failed:' || r.id::text || ':' || r.attempts::text);
    else
      perform app.payout_failed(r.id, v_err);
      select * into r from app.payout where id = p_id;
      if r.status = 'failed' then
        insert into app.todo (title, due, priority, source) values (format('Payout stuck for %s: five tries through Airwallex failed (%s). Nothing was sent twice.', r.reference, v_err), current_date, 1, 'payout_failed:' || r.id::text || ':' || r.attempts::text);
      end if;
    end if;
    return r.status;
  end if;
  if v_st is null or r.transfer_id is null then return r.status; end if;
  update app.payout set awx_status = v_st, checked_at = now(), updated_at = now() where id = r.id;
  if v_st in ('FAILED', 'CANCELLED') and r.status = 'sent' then
    update app.payout set status = 'failed', transfer_id = null, request_id = null, attempts = 0, sent_at = null,
        error = left(format('Airwallex %s transfer %s%s', lower(v_st), r.transfer_id, coalesce(': ' || v_err, '')), 300), updated_at = now() where id = r.id;
    insert into app.todo (title, due, priority, source) values (format('Payout failed at Airwallex for %s (%s). Release it to send again after approval.', r.reference, lower(v_st)), current_date, 1, 'payout_failed:' || r.id::text || ':' || r.transfer_id);
  end if;
  return (select status from app.payout where id = p_id);
end $$;

-- A switch the Admins turn off (nothing is sent) or on again.
create function app.payout_switch_set(p_staff uuid, p_on boolean) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role = 'admin')) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  update app.payout_switch set on_ = p_on where one;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payout.switch', 'airwallex', jsonb_build_object('on', p_on));
end $$;

do $$
declare t text; f regprocedure;
begin
  foreach t in array array['payout_switch', 'payout_bank'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on app.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.proname = any (array['payout_bank_submit', 'payout_bank_verify', 'payout_bank_of', 'payout_approve', 'payouts_awaiting_approval', 'payouts_manual_todos',
              'payout_awx_due', 'payout_awx_claim', 'payout_awx_beneficiary', 'payout_awx_result', 'payout_switch_set']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
  revoke all on function app.payout_approval_clear() from public, anon, authenticated;
end $$;

-- ================================================================ AdRunners parts
-- Guards on top of the kit template: a new bank account takes the approval off payouts tied to the old one.
select pg_temp.patch_fn('app.payout_bank_submit(uuid, jsonb)'::regprocedure,
  $old$  update app.payout_bank set is_current = false where party_id = p_party and is_current;$old$,
  $new$  update app.payout set approved_by = null, approved_at = null, bank_id = null, updated_at = now()
   where bank_id in (select id from app.payout_bank where party_id = p_party and is_current) and status in ('pending', 'failed') and transfer_id is null;
  update app.payout_bank set is_current = false where party_id = p_party and is_current;$new$);

-- With no Airwallex key on the server the tick turns the switch off: nothing can be sent, and the hand payment stays open.
create function app.payout_awx_no_key() returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.payout_switch set on_ = false where one and on_;
  if found then insert into app.audit_log (actor, action, subject, detail) values ('tick', 'payout.switch', 'airwallex', '{"on": false, "why": "no key"}'::jsonb); end if;
end $$;

alter table app.distributor_payout add column payout_id uuid references app.payout (id);
create index distributor_payout_payout on app.distributor_payout (payout_id);
comment on column app.distributor_payout.payout_id is 'The Airwallex payout an Admin approved for it (0063); null while it is paid by hand';

-- The distributor's bank account as they see it on their statement page: the last four digits only.
create function app.distributor_bank(p_token text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.distributor;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into d from app.distributor where link_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and status in ('active', 'paused');
  if d.id is null then return null; end if;
  return coalesce((select jsonb_build_object('holder', b.account_holder, 'last4', b.account_last4, 'verified', b.verified_at is not null)
                     from app.payout_bank b where b.party_id = d.id and b.is_current), 'null'::jsonb);
end $$;

-- The distributor gives a bank account from their statement link: the number arrives already encrypted by the server. It is
-- the current account, unverified, and the Admins get a To do to verify it.
create function app.distributor_bank_save(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.distributor; v_id uuid;
begin
  if coalesce(p_token, '') ~ '^[0-9a-f]{64}$' then
    select * into d from app.distributor where link_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and status in ('active', 'paused');
  end if;
  if d.id is null then raise exception 'This link has expired. Ask us for a new statement link.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'account_holder', ''))) < 2 then raise exception 'Type the name on the bank account.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'institution_no', '') !~ '^\d{3}$' then raise exception 'The institution number is 3 digits.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'transit_no', '') !~ '^\d{5}$' then raise exception 'The transit number is 5 digits.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'account_last4', '') !~ '^\d{4}$' or coalesce(p ->> 'account_no', '') = '' then raise exception 'Type the account number (7 to 12 digits).' using errcode = 'P0001'; end if;
  v_id := app.payout_bank_submit(d.id, jsonb_build_object('account_holder', btrim(p ->> 'account_holder'), 'institution_no', p ->> 'institution_no', 'transit_no', p ->> 'transit_no',
    'account_no', p ->> 'account_no', 'account_last4', p ->> 'account_last4'));
  insert into app.audit_log (actor, action, subject, detail) values ('distributor:' || d.id::text, 'distributor.bank_save', d.id::text, '{}'::jsonb);
  perform app.todo_open('payout_bank', v_id, 'Verify the bank account of distributor ' || d.name || ' (ending ' || (p ->> 'account_last4') || ')', 'admin', '/staff/distributors/' || d.id, current_date, 1);
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;

-- An Admin verifies the bank account (after a call to the distributor); its To do closes.
create function app.distributor_bank_verify(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.payout_bank_verify(p_staff, (p ->> 'id')::uuid);
  perform app.todo_close('payout_bank', (p ->> 'id')::uuid);
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;

-- An Admin approves a prepared distributor payout for Airwallex: it is queued in app.payout for the distributor's verified
-- bank account (due now) and approved at once; the tick sends it.
create function app.distributor_payout_approve(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.distributor_payout; v_po uuid;
begin
  select * into o from app.distributor_payout where id = (p ->> 'id')::uuid for update;
  if o.id is null or o.status <> 'prepared' then raise exception 'Only a prepared payout can be sent.' using errcode = 'P0001'; end if;
  if not (select on_ from app.payout_switch) then raise exception 'Airwallex payouts are switched off. Pay it by hand, or turn them on first.' using errcode = 'P0001'; end if;
  if app.payout_bank_of(o.distributor_id) is null then raise exception 'The distributor has no verified bank account. Pay it by hand, or verify the account first.' using errcode = 'P0001'; end if;
  if o.amount_cents <> (select coalesce(sum(amount_cents), 0) from app.distributor_drop where payout_id = o.id and status = 'confirmed') then raise exception 'The drops in this payout changed. Cancel it and prepare it again.' using errcode = 'P0001'; end if;
  if o.payout_id is not null then
    perform 1 from app.payout where id = o.payout_id for update;
    if exists (select 1 from app.payout where id = o.payout_id and (status in ('sending', 'sent') or (status = 'pending' and approved_at is not null))) then
      raise exception 'This payout is already on its way through Airwallex.' using errcode = 'P0001';
    end if;
    update app.payout set status = 'canceled', updated_at = now() where id = o.payout_id and status in ('pending', 'failed', 'held') and transfer_id is null;
  end if;
  insert into app.payout (party_id, reference, amount_cents, currency, eligible_at)
  values (o.distributor_id, 'DP-' || upper(left(replace(o.id::text, '-', ''), 8)) || case when o.payout_id is null then '' else '-' || to_char(now(), 'YYYYMMDDHH24MISS') end, o.amount_cents, 'cad', now())
  returning id into v_po;
  update app.distributor_payout set payout_id = v_po where id = o.id;
  perform app.payout_approve(p_staff, v_po);
  insert into app.activity (kind, summary, url) values ('payout', 'Distributor payout approved for Airwallex', '/staff/distributors/' || o.distributor_id);
  perform app.live_bump(array['money', 'activity']);
  return jsonb_build_object('ok', true);
end $$;

-- Recording a payout as paid by hand: refused while Airwallex has it (approved with the switch on, or sending, or sent);
-- otherwise its Airwallex payout is cancelled first, so the money goes out once. The tick's settle is the one exception.
select pg_temp.patch_fn('app.distributor_payout_paid(jsonb, uuid)'::regprocedure,
  $old$  update app.distributor_payout set status = 'paid', method = p ->> 'method',$old$,
  $new$  if current_setting('app.awx_settle', true) is distinct from 'on' then
    perform 1 from app.payout where id = (select payout_id from app.distributor_payout where id = (p ->> 'id')::uuid) for update;
    if exists (select 1 from app.distributor_payout dpo join app.payout y on y.id = dpo.payout_id where dpo.id = (p ->> 'id')::uuid
                and (y.status in ('sending', 'sent') or (y.status = 'pending' and y.approved_at is not null and (select on_ from app.payout_switch)))) then
      raise exception 'This payout is being sent through Airwallex. Do not pay it by hand.' using errcode = 'P0001';
    end if;
    update app.payout set status = 'canceled', updated_at = now() where id = (select payout_id from app.distributor_payout where id = (p ->> 'id')::uuid) and status in ('pending', 'failed', 'held') and transfer_id is null;
  end if;
  update app.distributor_payout set status = 'paid', method = p ->> 'method',$new$);

-- Cancelling a prepared payout cancels its Airwallex payout too, unless Airwallex already has it.
select pg_temp.patch_fn('app.distributor_payout_cancel_(uuid, text)'::regprocedure,
  $old$  update app.distributor_payout set status = 'cancelled',$old$,
  $new$  perform 1 from app.payout where id = (select payout_id from app.distributor_payout where id = p_payout) for update;
  if exists (select 1 from app.distributor_payout dpo join app.payout y on y.id = dpo.payout_id where dpo.id = p_payout and y.status in ('sending', 'sent')) then
    raise exception 'This payout is already on its way through Airwallex and cannot be cancelled.' using errcode = 'P0001';
  end if;
  update app.payout set status = 'canceled', updated_at = now() where id = (select payout_id from app.distributor_payout where id = p_payout) and status in ('pending', 'failed', 'held') and transfer_id is null;
  update app.distributor_payout set status = 'cancelled',$new$);

-- The tick, after the Airwallex run: every prepared distributor payout whose Airwallex payout is sent is recorded as paid
-- (bank, the transfer id, by the Admin who approved it); the distributor emails come back for the server to queue.
create function app.distributor_payouts_awx_settle() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v_mail jsonb := '[]'::jsonb; v jsonb;
begin
  perform set_config('app.awx_settle', 'on', true);
  for r in select o.id, y.transfer_id, y.approved_by from app.distributor_payout o join app.payout y on y.id = o.payout_id
            where o.status = 'prepared' and y.status = 'sent' and y.awx_status = 'PAID' and y.transfer_id not like 'manual:%' order by o.created_at loop
    begin
      v := app.distributor_payout_paid(jsonb_build_object('id', r.id, 'method', 'bank', 'reference', left('Airwallex ' || r.transfer_id, 120)), r.approved_by);
      v_mail := v_mail || coalesce(v -> 'mail', '[]'::jsonb);
    exception when others then
      insert into app.todo (title, due, priority, source)
      values (format('Distributor payout paid through Airwallex (%s) but not recorded: %s. Record it as sent by bank.', r.transfer_id, left(sqlerrm, 200)), current_date, 1, 'payout_settle:' || r.id::text)
      on conflict do nothing;
    end;
  end loop;
  perform set_config('app.awx_settle', 'off', true);
  return jsonb_build_object('mail', v_mail);
end $$;

-- The distributor page: the bank account (for an Admin to verify), whether Airwallex sends, and each payout's Airwallex state.
create function app.distributor_bank_view(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', (select on_ from app.payout_switch),
    'bank', (select jsonb_build_object('id', b.id, 'holder', b.account_holder, 'institution_no', b.institution_no, 'transit_no', b.transit_no, 'last4', b.account_last4, 'verified', b.verified_at is not null)
               from app.payout_bank b where b.party_id = (p ->> 'id')::uuid and b.is_current),
    'airwallex', coalesce((select jsonb_object_agg(o.id, jsonb_build_object('status', y.status, 'approved', y.approved_at is not null, 'error', y.error))
               from app.distributor_payout o join app.payout y on y.id = o.payout_id where o.distributor_id = (p ->> 'id')::uuid), '{}'::jsonb)) $$;
create function app.payout_switch_do(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin perform app.payout_switch_set(p_staff, coalesce((p ->> 'on')::boolean, false)); perform app.live_bump(array['money']); return jsonb_build_object('ok', true); end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'admin_do:distributor_payout_paid' then return app.distributor_payout_paid(p, p_staff);$o$,
  $n$    when 'admin_do:distributor_payout_paid' then return app.distributor_payout_paid(p, p_staff);
    when 'staff_read:distributor_bank' then
      if v_role not in ('admin', 'ops', 'finance') and not v_owner then raise exception 'This is for Operations, Finance and administrators.' using errcode = '42501'; end if;
      return app.distributor_bank_view(p);
    when 'admin_do:distributor_bank_verify' then return app.distributor_bank_verify(p, p_staff);
    when 'admin_do:distributor_payout_approve' then return app.distributor_payout_approve(p, p_staff);
    when 'admin_do:payout_switch' then return app.payout_switch_do(p, p_staff);$n$);

revoke all on function app.payout_awx_no_key(), app.distributor_bank(text), app.distributor_bank_save(text, jsonb), app.distributor_bank_verify(jsonb, uuid), app.distributor_payout_approve(jsonb, uuid),
  app.distributor_payouts_awx_settle(), app.distributor_bank_view(jsonb), app.payout_switch_do(jsonb, uuid) from public, anon, authenticated;
grant execute on function app.payout_awx_no_key(), app.distributor_bank(text), app.distributor_bank_save(text, jsonb), app.distributor_payouts_awx_settle() to service_role;
-- The web server calls only what the tick and the statement page need; approvals, verifying and the switch go through the door.
revoke all on app.payout_switch, app.payout_bank from service_role;
revoke all on function app.payout_bank_submit(uuid, jsonb), app.payout_bank_verify(uuid, uuid), app.payout_bank_of(uuid), app.payout_approve(uuid, uuid), app.payouts_awaiting_approval(),
  app.payouts_manual_todos(integer), app.payout_switch_set(uuid, boolean) from service_role;

update app.schema_marker set version = 63, applied_at = now();
