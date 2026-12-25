-- 0125 (almash REQ-008): our email addresses on the name we lost.
--   0112 holds back links while the saved website address is adrunners.ca. The support, e-Transfer and staff alert addresses still read
--   sales@adrunners.ca: mail, and an e-Transfer, sent there would reach a stranger. They now read as empty until an Admin saves
--   an address on another name: the site points to the contact page, the pay page asks people to write to us, no staff mail goes there.
--   Admin, Settings still shows what is saved.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.own_mail(p_value text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when lower(btrim(p_value)) ~ '@([^@]+[.])?adrunners[.]ca[.]?>?$' then '' else p_value end $$;
revoke all on function app.own_mail(text) from public, anon, authenticated, service_role;

create or replace function app.setting_text(p_key text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when key in ('support_email', 'etransfer_email', 'staff_alert_email') then app.own_mail(value #>> '{}') else value #>> '{}' end from app.setting where key = p_key $$;
select pg_temp.patch_fn('app.site_data()'::regprocedure, $o$jsonb_build_object('own_address', coalesce(app.own_address(), '')),$o$,
  $n$jsonb_build_object('own_address', coalesce(app.own_address(), ''), 'support_email', coalesce(app.setting_text('support_email'), ''), 'etransfer_email', coalesce(app.setting_text('etransfer_email'), '')),$n$);
update app.schema_marker set version = 125, applied_at = now();
