-- 0159 An address that email does not reach (REQ-135). An address that bounced, or that marked us as spam, gets nothing more, and
-- nobody was told: a quote, a proof or a receipt just did not go. Now Sales gets a To do for an advertiser and Operations for a
-- distributor, once while it is open, and Details to fix lists it on their page. A new address closes the To do.
-- Tests: db/tests/99_zz_dead_address.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.email_dead_todo(p_address text, p_subject text) returns void language plpgsql security definer set search_path to 'app', 'pg_temp' as $$
declare r record; v_what text := case when p_subject is null then 'email to them does not arrive' else 'they did not get the email "' || left(p_subject, 90) || '"' end;
begin
  for r in select a.id, coalesce(a.business_name, a.contact_name, 'an advertiser') as who, 'sales' as role, '/staff/advertisers/' || a.id as url from app.advertiser a
            where app.email_norm(a.email, false) = app.email_norm(p_address, false) and not a.blocked and a.deleted_at is null
           union all select d.id, d.name, 'operations', '/staff/distributors/' || d.id from app.distributor d where app.email_norm(d.email, false) = app.email_norm(p_address, false) and d.status <> 'ended' loop
    perform app.todo_open('email_dead', r.id, 'Call or text ' || left(r.who, 60) || ': ' || v_what, r.role, r.url, null, 1);
  end loop;
end $$;

create function app.email_dead_mail() returns trigger language plpgsql security definer set search_path to 'app', 'pg_temp' as $$
begin
  if new.status = 'suppressed' and new.last_error is null and new.category <> 'marketing' and not app.email_may_send(new.to_address, 'transactional') then perform app.email_dead_todo(new.to_address, new.subject); end if;
  return null;
end $$;
create trigger notification_outbox_dead after insert on app.notification_outbox for each row execute function app.email_dead_mail();

create function app.email_dead_address() returns trigger language plpgsql security definer set search_path to 'app', 'pg_temp' as $$
begin
  if new.reason in ('bounce', 'complaint') then perform app.email_dead_todo(new.address, null); end if;
  return null;
end $$;
create trigger email_suppression_dead after insert or update of reason on app.email_suppression for each row execute function app.email_dead_address();

create function app.email_dead_over() returns trigger language plpgsql security definer set search_path to 'app', 'pg_temp' as $$
begin
  if new.email is null or app.email_may_send(new.email, 'transactional') then update app.todo set done_at = now() where kind = 'email_dead' and subject_id = new.id and done_at is null; end if;
  return null;
end $$;
create trigger advertiser_email_new after update of email on app.advertiser for each row when (old.email is distinct from new.email) execute function app.email_dead_over();
create trigger distributor_email_new after update of email on app.distributor for each row when (old.email is distinct from new.email) execute function app.email_dead_over();

-- Details to fix, on the page of the person and in the list, on the website and in the app
create function app.dc_email_dead(p_email text) returns jsonb language sql stable security definer set search_path to 'app', 'pg_temp' as $$
  select app.dc_issue('Email to ' || p_email || ' does not arrive. A quote, a proof or a receipt does not reach them.', 'Call or text them and ask for another address.', p_email)
   where p_email is not null and not app.email_may_send(p_email, 'transactional') $$;
create function app.dc_advertiser_email(p uuid) returns jsonb language sql stable security definer set search_path to 'app', 'pg_temp' as $$ select app.dc_email_dead(a.email) from app.advertiser a where a.id = p $$;
create function app.dc_distributor_email(p uuid) returns jsonb language sql stable security definer set search_path to 'app', 'pg_temp' as $$ select app.dc_email_dead(d.email) from app.distributor d where d.id = p and d.status <> 'ended' $$;
insert into app.data_check (key, subject, severity, label, sort) values
  ('advertiser_email', 'advertiser', 'warning', 'Email does not arrive', 6), ('distributor_email', 'distributor', 'warning', 'Email does not arrive', 13);
-- a reminder by email does not reach them either
select pg_temp.patch_fn('app.data_check_remind(jsonb, uuid)', $$    v := app.data_check_reminder_ok('distributor'$$, $$    if not app.email_may_send(coalesce(d.email, d.payout_email), 'transactional') then raise exception 'Email to this address does not arrive. Call or text them.' using errcode = 'P0001'; end if;
    v := app.data_check_reminder_ok('distributor'$$);
select pg_temp.patch_fn('app.data_check_remind(jsonb, uuid)', $$  v := app.data_check_reminder_ok('advertiser'$$, $$  if not app.email_may_send(a.email, 'transactional') then raise exception 'Email to this address does not arrive. Call or text them.' using errcode = 'P0001'; end if;
  v := app.data_check_reminder_ok('advertiser'$$);
revoke all on function app.email_dead_todo(text, text), app.email_dead_mail(), app.email_dead_address(), app.email_dead_over(), app.dc_email_dead(text), app.dc_advertiser_email(uuid), app.dc_distributor_email(uuid) from public, anon, authenticated, service_role;

-- who bounced before today
select app.email_dead_todo(s.address, null) from app.email_suppression s where s.reason in ('bounce', 'complaint');

update app.schema_marker set version = 159, applied_at = now();
