-- Four alerts were raised under a name that had no rule, so nobody ever got them: a missed call, a text that comes in, artwork
-- that arrives, and Search Console that must be connected again. A fifth had a rule and was never raised: a lead nobody took.
insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) values
  ('missed_call',      'A missed call from someone we know', 'leads',    array['admin', 'sales'],        'urgent', 'leads',    true, false, 'Call back from the thread.'),
  ('text_in',          'A new text came in',                 'leads',    array['admin', 'sales'],        'normal', 'leads',    true, false, 'Answer it in the thread.'),
  ('artwork_received', 'Artwork arrived for a slot',         'bookings', array['admin', 'sales', 'ops'], 'normal', 'bookings', true, false, 'Check it, then send the proof.'),
  ('gsc_reconnect',    'Google Search Console needs to be connected again', 'site', array['admin'],      'normal', 'site',     true, false, 'Press Connect on Search pages.')
on conflict (rule) do nothing;

-- once per lead, after the minutes in Settings (lead_unassigned_minutes)
create function app.leads_waiting() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare l record; n integer := 0;
begin
  for l in select x.id from app.lead x
    where x.status = 'new' and x.owner_id is null and x.last_contact_at is null
      and x.created_at between now() - interval '2 days' and now() - make_interval(mins => greatest(1, app.setting_int('lead_unassigned_minutes', 10)))
      and not exists (select 1 from app.alert a where a.code = 'lead_unassigned' and a.url = '/staff/leads?lead=' || x.id)
    order by x.created_at limit 20 loop
    perform app.alert_raise('lead_unassigned', 'A lead still waits for a first answer', null, '/staff/leads?lead=' || l.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function app.leads_waiting() from public, anon, authenticated;
grant execute on function app.leads_waiting() to service_role;

update app.schema_marker set version = 115, applied_at = now();
