-- A text STOP also stops marketing email (REQ-132). The kit tests its own SQL; here: the numbers we hold for an address,
-- and what still goes.
select test.suite('99_zz_text_stop');
delete from app.notification_outbox;
insert into app.advertiser (email, contact_name, phone) values ('stopper@stop.example.ca', 'Sam Stopper', '(416) 555-0141'), ('other@stop.example.ca', 'Ola Other', '416-555-0142');
insert into app.lead (name, email, phone) values ('Lee Lead', ' Lead@stop.example.ca ', '+1 647 555 0143 ext. 7');
insert into app.contact_consent (email, brand_id, channel, status, basis) select e, 'adrunners', 'email', 'granted', 'express' from unnest(array['stopper@stop.example.ca', 'lead@stop.example.ca', 'other@stop.example.ca']) e;
create function pg_temp.may() returns text language sql as $$
  select string_agg(app.email_may_send(e, 'marketing')::text || ' ' || app.greeting_may(e)::text, ', ' order by o) from unnest(array['stopper@stop.example.ca', 'lead@stop.example.ca', 'other@stop.example.ca']) with ordinality x(e, o) $$;
create function pg_temp.mail(p_to text, p_code text, p_category text) returns text language sql as $$
  insert into app.notification_outbox (to_address, code, template, subject, html, body_text, category, unsubscribe_url)
  values (p_to, p_code, p_code, 's', 'h', 't', p_category, case when p_category = 'marketing' then 'https://ads.example.test/u' end) returning status $$;

select test.eq('before a STOP all three may be written', pg_temp.may(), 'true true, true true, true true');
select pg_temp.mail('stopper@stop.example.ca', 'waiting_offer', 'marketing');
select app.text_stops_set('["+14165550141", "+16475550143"]');
select test.eq('an advertiser and a person with an enquiry only get no marketing email and no greeting', pg_temp.may(), 'false false, false false, true true');
select test.eq('marketing email already waiting is held', (select status from app.notification_outbox where code = 'waiting_offer'), 'suppressed');
select test.eq('email about a booking still goes', pg_temp.mail('stopper@stop.example.ca', 'advertiser_booking_confirmed', 'transactional'), 'queued');
select test.eq('offers filed under another category do not: ' || c, pg_temp.mail('lead@stop.example.ca', c, 'transactional'), 'suppressed')
  from unnest(array['advertiser_birthday_credit', 'advertiser_game_code_reminder', 'advertiser_promo_last_day', 'advertiser_continue_request']) c;
select app.text_stops_set('[]');
select test.eq('START ends it', pg_temp.may(), 'true true, true true, true true');
select test.eq('and offers go again', pg_temp.mail('lead@stop.example.ca', 'advertiser_birthday_credit', 'transactional'), 'queued');

delete from app.notification_outbox;
delete from app.text_stop_sync where singleton;
delete from app.contact_consent where email like '%@stop.example.ca';
delete from app.lead where name = 'Lee Lead';
delete from app.advertiser where email like '%@stop.example.ca';
