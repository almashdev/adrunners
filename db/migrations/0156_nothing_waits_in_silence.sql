-- 0156 Nobody waits in silence, and nothing goes out late (REQ-135).
-- 1. A visitor waiting in the chat: after 3 minutes with no person they are asked for an email address or a phone number, once; what
--    they type is kept as their contact; Admin and Sales hear again after 1, 4 and 24 hours while nobody has answered, also when the
--    chat closed itself for a follow-up. Before: one To do after 10 minutes and then nothing.
-- 2. An email that names a day or holds a short link is dropped once it is out of date, instead of going out late.
-- 3. The text of an urgent notice waits for the morning (after 8, Toronto time) like every other automatic text.
-- 4. An agent never promises a refund, a credit or that nothing will be charged.
-- Tests: db/tests/99_zz_no_silence.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.chat_conversation add column wait_from timestamptz, add column wait_alerts smallint not null default 0;
comment on column app.chat_conversation.wait_alerts is 'How many of the later alerts (1, 4 and 24 hours) went out for the wait that began at wait_from.';

-- Since when a visitor waits for a person: their first message after the last real answer. "A person is coming" and a fact the chat
-- gives meanwhile are no answer, and somebody who pressed "Talk to a person" and typed nothing waits from that press.
create function app.chat_wait_since(p_id uuid) returns timestamptz language sql stable security definer set search_path to 'app', 'pg_temp' as $$
  with told as (select coalesce(max(x.id), 0) as id, max(x.at) filter (where x.sender = 'staff') as staff_at from app.chat_message x
                 where x.conversation_id = p_id and not coalesce((x.meta ->> 'staff_only')::boolean, false)
                   and (x.sender = 'staff' or (x.sender = 'ai' and not coalesce((x.meta ->> 'handoff')::boolean, false) and not coalesce((x.meta ->> 'waiting')::boolean, false))))
  select coalesce((select min(m.at) from app.chat_message m, told where m.conversation_id = p_id and m.sender = 'visitor' and m.id > told.id),
    (select c.human_requested_at from app.chat_conversation c, told where c.id = p_id and c.human_requested_at > coalesce(told.staff_at, '-infinity')
        and (c.status = 'waiting' or (c.status = 'closed' and c.closed_reason = 'follow_up')))) $$;
revoke all on function app.chat_wait_since(uuid) from public, anon, authenticated, service_role;

create function app.chat_waits(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path to 'app', 'pg_temp' as $$
declare c record; v_last text; v_said text; v_email text; v_phone text; v_due integer; n integer := 0;
begin
  for c in select x.id, x.number, x.status, x.email, x.phone, x.visitor_seen_at, x.wait_from, x.wait_alerts, w.since
             from app.chat_conversation x cross join lateral (select app.chat_wait_since(x.id) as since) w
            where w.since is not null and x.last_visitor_at > p_now - interval '3 days'
              and (x.status in ('waiting', 'human') or (x.status = 'closed' and x.closed_reason = 'follow_up')) for update of x skip locked loop
    v_email := null; v_phone := null;
    if c.status <> 'closed' and c.email is null and c.phone is null then
      -- the contact they typed as a message counts
      select string_agg(m.body, ' ' order by m.id) into v_said from app.chat_message m where m.conversation_id = c.id and m.sender = 'visitor' and m.at >= c.since;
      v_email := lower(left(substring(v_said from '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}'), 254));
      v_phone := app.phone_e164(substring(v_said from '(?:^|[^0-9])((?:\+?1[ .-]?)?\(?[2-9][0-9]{2}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4})(?:$|[^0-9])'));
      if v_email is not null or v_phone is not null then
        update app.chat_conversation set email = v_email, phone = v_phone where id = c.id;
        if c.status = 'waiting' then
          insert into app.chat_message (conversation_id, sender, body, meta) values (c.id, 'ai', 'Thank you. A person from our team answers you here, or there if you close this page.', '{"handoff": true, "ask": "kept"}');
        end if;
        n := n + 1;
      elsif c.status = 'waiting' and c.since < p_now - interval '3 minutes' and c.visitor_seen_at > p_now - interval '5 minutes'
            and not exists (select 1 from app.chat_message m where m.conversation_id = c.id and m.meta ->> 'ask' = 'contact' and m.at >= c.since) then
        insert into app.chat_message (conversation_id, sender, body, meta) values (c.id, 'ai',
          'Nobody on the team is free right this minute. Type your ' || case when nullif(app.setting_text('phone'), '') is null then 'email address' else 'email address or phone number' end || ' here and we answer you there, also when you close this page.', '{"handoff": true, "ask": "contact"}');
        n := n + 1;
      end if;
    end if;
    if c.wait_from is distinct from c.since then
      update app.chat_conversation set wait_from = c.since, wait_alerts = 0 where id = c.id;
      c.wait_alerts := 0;
    end if;
    v_due := case when c.since <= p_now - interval '24 hours' then 3 when c.since <= p_now - interval '4 hours' then 2 when c.since <= p_now - interval '1 hour' then 1 else 0 end;
    continue when v_due <= c.wait_alerts;
    select m.body into v_last from app.chat_message m where m.conversation_id = c.id and m.sender = 'visitor' order by m.id desc limit 1;
    continue when app.message_is_closing(v_last);
    update app.chat_conversation set wait_alerts = v_due where id = c.id;
    perform app.alert_raise('chat_waiting', 'Nobody has answered this chat yet', 'LC-' || c.number || ' has waited ' || (array['1 hour', '4 hours', 'a day'])[v_due] || '. '
      || case when coalesce(c.email, v_email) is not null then 'Your answer goes to their email.' when coalesce(c.phone, v_phone) is not null then 'They left a phone number.' else 'They left no contact, so answer while they are here.' end, '/staff/chat?c=' || c.id);
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['messages']); end if;
  return n;
end $$;
revoke all on function app.chat_waits(timestamptz) from public, anon, authenticated;
grant execute on function app.chat_waits(timestamptz) to service_role;

-- How long an email still says something true. The sign-in, password and confirm links work for 60 minutes and say so.
create table app.email_life (code text primary key, hours integer not null check (hours between 1 and 720));
alter table app.email_life enable row level security;
comment on table app.email_life is 'An email with one of these codes that waited longer than this many hours is dropped, never sent late.';
insert into app.email_life (code, hours) values
  ('account_sign_in_link', 1), ('account_password_reset', 1), ('account_confirm_email', 1),
  ('distributor_route_tomorrow', 16), ('advertiser_promo_last_day', 14), ('staff_digest_morning', 10), ('staff_digest_eod_admin', 14), ('admin_digest', 24), ('staff_request_waiting', 10),
  ('advertiser_holiday_greeting', 24), ('advertiser_birthday_credit', 48), ('advertiser_game_code_reminder', 24), ('advertiser_quote_reminder', 48), ('advertiser_artwork_reminder', 48),
  ('advertiser_waitlist_open', 24), ('advertiser_run_started', 48), ('advertiser_continue_request', 72), ('distributor_step', 72), ('document_reminder', 72);

create function app.outbox_expire(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path to 'app', 'pg_temp' as $$
declare n integer;
begin
  update app.notification_outbox o set status = 'suppressed', last_error = 'Not sent: it waited too long and was out of date.'
    from app.email_life l where l.code = o.code and o.status = 'queued' and o.created_at < p_now - make_interval(hours => l.hours);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function app.outbox_expire(timestamptz) from public, anon, authenticated;
grant execute on function app.outbox_expire(timestamptz) to service_role;

select pg_temp.patch_fn('app.notices_sent(jsonb)', $$insert into app.text_outbox (thread_id, to_phone, body, kind) values (v_thread, v_phone, left(r ->> 'text', 600), 'transactional');$$,
  $$insert into app.text_outbox (thread_id, to_phone, body, kind, send_after, due_at) values (v_thread, v_phone, left(r ->> 'text', 600), 'transactional', app.text_hours(now()), app.text_hours(now()));$$);

select pg_temp.patch_fn('app._agent_figure_error(uuid, text)', $$  select coalesce(array_agg(distinct f), '{}') into v_ok from app.agent_call c, unnest(c.figures) f$$,
  $$  if t ~ '\m(we|i)(''ll| will| can| shall|''re going to| are going to)( (?!not\M|never\M)\w+){0,2} (refund|credit|reimburse|compensate)\M' or t ~ '\m(refund|credit) (will be|is) (issued|sent|on its way|given|added)\M' or t ~ '\myou (will not|won''t|will never) be (charged|billed)\M(?!( \w+){0,2} (until|before|unless|without)\M)' then
    return 'An agent never promises a refund, a credit or that nothing will be charged. A person decides that: leave the sentence out, and hand back when it is what they ask.'; end if;
  select coalesce(array_agg(distinct f), '{}') into v_ok from app.agent_call c, unnest(c.figures) f$$);

update app.schema_marker set version = 156, applied_at = now();
