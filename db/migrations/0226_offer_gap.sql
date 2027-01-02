-- 0226_offer_gap: nobody gets two emails with offers within two days (platform REQ-150). See docs/changes/0226_offer_gap.md.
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

/* An email with an offer or news went to this address, or waits to go, in the two days before. The same kinds as the guard of the outbox. */
create function app.offer_mail_recent(p_email text, p_now timestamptz default now()) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.notification_outbox o where o.to_address = lower(btrim(p_email)) and o.created_at > p_now - interval '2 days' and o.created_at <= p_now and o.status in ('queued', 'sent')
    and (o.category = 'marketing' or o.code in ('advertiser_birthday_credit', 'advertiser_game_code_reminder', 'advertiser_promo_last_day', 'advertiser_continue_request'))) $$;
revoke all on function app.offer_mail_recent(text, timestamptz) from public, anon, authenticated, service_role;
create index if not exists notification_outbox_to_idx on app.notification_outbox (to_address, created_at);

-- a greeting or a sale email is about its day, so it does not wait: that person gets the next one
select pg_temp.patch_fn('app.greeting_next(integer, timestamptz)'::regprocedure, $o$    if w.points is null then$o$, $n$    if app.offer_mail_recent(w.email, p_now) then
      update app.greeting_send set status = 'skipped', reason = 'another offer email went out within two days', at = p_now where run_id = w.run_id and email = w.email;
      continue;
    end if;
    if w.points is null then$n$);
select pg_temp.patch_fn('app.promo_event_next(integer, timestamptz)'::regprocedure, $o$if not app.greeting_may(w.email) then$o$, $n$if not app.greeting_may(w.email) or app.offer_mail_recent(w.email, p_now) then$n$);

update app.schema_marker set version = 226, applied_at = now();
