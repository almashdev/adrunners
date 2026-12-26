-- 0156 "Only a person writes to them" (REQ-135): a mark on an advertiser. No reminder, digest, greeting, promotion or automatic text goes to
-- them and no agent writes to them; a person on the team gets a To do instead of the reminder. What answers something they did themselves
-- (a sign-in link, a receipt, a quote, a proof, a document to sign) still goes. Tests: db/tests/99_zz_only_a_person.sql.
-- And the captions of the content calendar open with the words people search for.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.advertiser add column person_only boolean not null default false;

-- An email the clock sends, not an answer to what the person did.
create function app.mail_unasked(p_code text) returns boolean language sql immutable set search_path to '' as $$
  select coalesce(p_code, '') in ('advertiser_quote_reminder', 'advertiser_quote_expired', 'advertiser_artwork_reminder', 'advertiser_balance_overdue', 'advertiser_run_started', 'advertiser_run_done', 'advertiser_results_first',
    'advertiser_results_second', 'advertiser_continue_request', 'advertiser_game_code_reminder', 'advertiser_promo_last_day', 'advertiser_holiday_greeting', 'advertiser_birthday_credit', 'advertiser_digest', 'document_reminder') $$;
create function app.person_only(p_email text, p_phone text default null) returns uuid language sql stable security definer set search_path to 'app', 'pg_temp' as $$
  select a.id from app.advertiser a where a.person_only and (a.email = lower(btrim(p_email)) or app.phone_e164(a.phone) = p_phone) limit 1 $$;
revoke all on function app.mail_unasked(text), app.person_only(text, text) from public, anon, authenticated, service_role;

create function app.mail_person_only() returns trigger language plpgsql security definer set search_path to 'app', 'pg_temp' as $$
declare v uuid;
begin
  if new.status <> 'queued' or not (new.category = 'marketing' or app.mail_unasked(new.code)) then return new; end if;
  v := app.person_only(new.to_address);
  if v is null then return new; end if;
  new.status := 'suppressed'; new.last_error := 'Not sent: only a person writes to them.';
  -- what they would have been reminded of is now for a person; a greeting or a promotion is not
  if new.code in ('advertiser_quote_reminder', 'advertiser_quote_expired', 'advertiser_artwork_reminder', 'advertiser_balance_overdue', 'advertiser_continue_request', 'document_reminder') then
    perform app.todo_open('write_yourself', v, left('Write to ' || (select coalesce(business_name, contact_name, 'an advertiser') from app.advertiser where id = v) || ' yourself: ' || new.subject, 200), 'sales', '/staff/advertisers/' || v);
  end if;
  return new;
end $$;
create trigger notification_outbox_person before insert on app.notification_outbox for each row execute function app.mail_person_only();

create function app.text_person_only() returns trigger language plpgsql security definer set search_path to 'app', 'pg_temp' as $$
begin
  if new.sent_by is not null and not app._agent_is(new.sent_by) or app.person_only(null, new.to_phone) is null then return new; end if;
  if new.sent_by is not null then raise exception 'Only a person writes to this advertiser. Hand back.' using errcode = 'P0001'; end if;
  new.status := 'dropped'; new.last_error := 'Not sent: only a person writes to them.';
  return new;
end $$;
create trigger text_outbox_person before insert on app.text_outbox for each row execute function app.text_person_only();
revoke all on function app.mail_person_only(), app.text_person_only() from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.push_on_notice()', $$and not a.blocked$$, $$and not a.blocked and not (a.person_only and app.mail_unasked(new.code))$$);
select pg_temp.patch_fn('app._agent_email_ok(text)', $$  if not app.email_may_send(p_to, 'transactional')$$, $$  if app.person_only(p_to) is not null then raise exception 'Only a person writes to this advertiser. Hand back.' using errcode = 'P0001'; end if;
  if not app.email_may_send(p_to, 'transactional')$$);
select pg_temp.patch_fn('app._agent_own(uuid, text, jsonb)', $$      perform app._agent_prices(p ->> 'body', null);
      if c.email is not null$$, $$      if app.person_only(c.email, app.phone_e164(c.phone)) is not null then raise exception 'Only a person writes to this advertiser. Hand back.' using errcode = 'P0001'; end if;
      perform app._agent_prices(p ->> 'body', null);
      if c.email is not null$$);

create function app.advertiser_person(p_id uuid, p_on boolean, p_staff uuid) returns jsonb language plpgsql security definer set search_path to 'app', 'pg_temp' as $$
declare a app.advertiser;
begin
  update app.advertiser set person_only = p_on, updated_at = now() where id = p_id returning * into a;
  if a.id is null then raise exception 'That advertiser was not found.' using errcode = 'P0001'; end if;
  insert into app.activity (kind, summary, url, actor) values ('advertiser', coalesce(a.business_name, a.contact_name, 'An advertiser') || case when p_on then ': only a person writes to them' else ': reminders go out again' end, '/staff/advertisers/' || a.id, p_staff::text);
  perform app.live_bump(array['activity']);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.advertiser_person(uuid, boolean, uuid) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)', $$when 'staff_do:lead_outcome' then$$, $$when 'staff_do:advertiser_person' then return app.advertiser_person((p ->> 'id')::uuid, coalesce((p ->> 'on')::boolean, false), p_staff);
    when 'staff_do:lead_outcome' then$$);
select pg_temp.patch_fn('app.staff_advertiser(jsonb)', $$'created_at', a.created_at,$$, $$'person_only', a.person_only, 'created_at', a.created_at,$$);

-- Captions open with the words people search for (REQ-135): the first line is what a search and a feed show.
select pg_temp.patch_fn('app.social_compose(integer, text, date)', v.o, v.n) from (values
  ('From artwork to doorstep: we print,', 'Door hanger printing and delivery in the GTA, from artwork to doorstep: we print,'),
  ('A recent run in '' || v_a || ''. (Staff', 'Door hanger advertising in '' || v_a || '': a recent run. (Staff'),
  ('Tip: a clear offer', 'Door hanger design tip: a clear offer'),
  ('Behind the scenes: door hangers counted, bundled and ready for the run in '' || v_a || ''.', 'Flyer and door hanger delivery in '' || v_a || '', behind the scenes: counted, bundled and ready for the run.'),
  ('Book two or more slots in one campaign and save.', 'Flyer and door hanger delivery for less: book two or more slots in one campaign and save.')) v(o, n);

update app.schema_marker set version = 156, applied_at = now();
