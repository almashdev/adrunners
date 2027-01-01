-- 0186_alerts_clear: every alert opens the page it is about and reads clearly (platform REQ-156). See docs/changes/2027-01-01-0186_alerts_clear.md.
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

-- staff links to pages that do not exist
select pg_temp.patch_fn('app.heal_alert_admins(text, text, text)'::regprocedure, $o$'/admin/self-healing'$o$, $n$'/staff/self-healing'$n$);
select pg_temp.patch_fn('app.heal_escalate(uuid, text, timestamptz)'::regprocedure, $o$'/admin/self-healing'$o$, $n$'/staff/self-healing'$n$);
select pg_temp.patch_fn('app.staff_desk(uuid, text)'::regprocedure, $o$'/staff/disputes/' || d.dispute_id$o$, $n$'/staff/disputes'$n$);
update app.alert set url = '/staff/self-healing' where url = '/admin/self-healing';

-- what a phone says for each notice: fixed words, no name, number or amount (a Lock Screen is public)
create function app.push_words(p_code text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case p_code
    when 'advertiser_quote_ready' then 'Your quote is ready'
    when 'advertiser_quote_reminder' then 'Your quote ends soon'
    when 'advertiser_quote_unfinished' then 'Your slot is not booked yet'
    when 'advertiser_quote_expired' then 'Your quote has ended'
    when 'advertiser_quote_withdrawn' then 'We withdrew your quote'
    when 'advertiser_request_needs_info' then 'We have a question about your request'
    when 'advertiser_request_declined' then 'About your slot request'
    when 'advertiser_booking_confirmed' then 'Your slot is paid and booked'
    when 'advertiser_booking_cancelled_by_us' then 'We had to cancel your slot'
    when 'advertiser_cancellation_confirmed' then 'Your slot is cancelled'
    when 'advertiser_payment_failed' then 'Your payment did not go through'
    when 'advertiser_payment_received' then 'We have your payment'
    when 'advertiser_payment_corrected' then 'We corrected your payment'
    when 'advertiser_payment_review' then 'We have your payment and check it'
    when 'advertiser_etransfer_not_found' then 'We did not find your e-Transfer'
    when 'advertiser_refund_issued' then 'Your refund is on its way'
    when 'advertiser_balance_overdue' then 'A balance is still owed'
    when 'advertiser_price_changed' then 'The price of your slot changed'
    when 'advertiser_proof_ready' then 'Your proof is ready to check'
    when 'advertiser_artwork_reminder' then 'We still need your artwork'
    when 'advertiser_terms_signed' then 'Your signed terms are filed'
    when 'advertiser_run_soon' then 'Your run is soon'
    when 'advertiser_run_started' then 'Your ads are going out now'
    when 'advertiser_run_done' then 'Your ads are delivered'
    when 'advertiser_results_first' then 'Your first results are in'
    when 'advertiser_results_second' then 'Your results are in'
    when 'advertiser_landing_live' then 'Your campaign page is live'
    when 'advertiser_landing_changes' then 'Your campaign page needs one change'
    when 'advertiser_landing_enquiry' then 'Somebody wrote to you on your page'
    when 'advertiser_waitlist_open' then 'A place opened for you'
    when 'advertiser_change_proposed' then 'A new run date waits for your answer'
    when 'advertiser_change_proposal_expired' then 'Your slot keeps its run date'
    when 'advertiser_change_request_received' then 'We got your change request'
    when 'advertiser_change_request_approved' then 'Your change is done'
    when 'advertiser_change_request_declined' then 'About your change request'
    when 'advertiser_change_run_moved' then 'Your run has a new date'
    when 'advertiser_extension_approved' then 'Your extra run is ready to book'
    when 'advertiser_tip_received' then 'Thank you for your tip'
    when 'advertiser_birthday_credit' then 'A birthday gift from AdRunners'
    when 'advertiser_game_code' then 'You won a code'
    when 'advertiser_game_code_reminder' then 'Your code ends soon'
    when 'advertiser_promo_last_day' then 'Last day for your code'
    else 'An update on your slot' end $$;
revoke all on function app.push_words(text) from public, anon, authenticated, service_role;
-- and the page it opens: the slot it is about
select pg_temp.patch_fn('app.push_on_notice()'::regprocedure, $o$'title', 'An update on your slot', 'body', 'Open AdRunners to see it.', 'url', '/account'$o$,
  $n$'title', app.push_words(new.code), 'body', 'Open AdRunners to see it.', 'url', case
      when new.code in ('advertiser_birthday_credit', 'advertiser_terms_signed', 'advertiser_game_code', 'advertiser_game_code_reminder', 'advertiser_promo_last_day') then '/account'
      else coalesce((select '/my-request/' || b.public_token from app.slot_booking b where b.id = new.booking_id), '/account') end$n$);

-- every date and time a person reads: "January 2, 2:05 pm", never "Jan 02 14:05"
select pg_temp.patch_fn('app.heal_signals(timestamp with time zone)'::regprocedure, $o$'Mon DD HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.heal_escalate(uuid,text,timestamp with time zone)'::regprocedure, $o$'Mon DD HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);

update app.schema_marker set version = 186, applied_at = now();
