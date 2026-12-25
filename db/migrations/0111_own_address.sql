-- 0111: our own web address (almash REQ-008).
--   adrunners.ca was lost in July: links, codes and captions with it would send people to a stranger. While the saved
--   website address (setting site_origin) still is that name, every link and code we hand out waits, and so does the
--   content calendar. The day an Admin saves a new address, all of it works again: nothing else changes.
--   app.own_address() is the one test. It lives here, not in the code, because scripts/set-domain.mjs rewrites the old
--   name everywhere except in db/.
--   1. app.own_address(): our address, or null while it is the lost one. The site reads it from app.site_data().
--   2. The content calendar keeps the place of our address in a caption as {site}: written as the address of the day
--      when read, left out while it is lost. Approving and marking as posted are refused until then, for every writer.
--   3. A referral partner's link comes with the partner, or null while it waits.
-- Backward compatible with the 0110 image: every reader keeps its shape and gains keys.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ 1. the address
create function app.own_address() returns text language sql stable security definer set search_path = '', pg_temp as $$
  select case when lower(v) ~ '^https?://[^/]' and lower(v) !~ '^https?://([^/:]+\.)?adrunners\.ca\.?([/:]|$)' then v end
    from (select regexp_replace(btrim(coalesce(app.setting_text('site_origin'), '')), '/+$', '') v) s $$;
revoke all on function app.own_address() from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.site_data()'::regprocedure, $o$from app.setting where is_public),$o$,
  $n$from app.setting where is_public) || jsonb_build_object('own_address', coalesce(app.own_address(), '')),$n$);

-- ------------------------------------------------------------------ 2. the content calendar
-- a caption as people read it: {site} is our address, or gone with the page behind it while we have none
create function app.social_words(p_caption text) returns text language sql stable security definer set search_path = '', pg_temp as $$
  select case when position('{site}' in p_caption) = 0 then p_caption
    when app.own_address() is null then btrim(regexp_replace(p_caption, '[ :,]*\{site\}[^[:space:]]*', '', 'g'))
    else replace(p_caption, '{site}', app.own_address()) end $$;

-- the caption to keep: our address (the lost one and the one of today) becomes {site}. An edit made while the link is
-- not shown keeps the link.
create function app.social_keep(p_new text, p_old text) returns text language plpgsql stable security definer set search_path = '', pg_temp as $$
declare v text := p_new; h text; v_link text := substring(p_old from '\{site\}[^[:space:]]*');
begin
  foreach h in array array_remove(array['adrunners.ca', regexp_replace(lower(app.own_address()), '^https?://(www\.)?|/.*$', '', 'g')], null) loop
    v := regexp_replace(v, '(https?://(www\.)?|(?<![[:alnum:]@.-])(www\.)?)' || replace(h, '.', '\.') || '(?![[:alnum:]-]|\.[[:alnum:]])', '{site}', 'gi');
  end loop;
  if v_link is null or position('{site}' in v) > 0 or app.own_address() is not null then return v; end if;
  if btrim(v) = app.social_words(p_old) then return p_old; end if;
  return left(btrim(v), 2190 - length(v_link)) || case when btrim(v) ~ '[[:punct:]]$' then ' ' else ': ' end || v_link;
end $$;

create function app.social_address_guard() returns trigger language plpgsql security definer set search_path = '', pg_temp as $$
begin
  if new.status in ('approved', 'posted') and (tg_op = 'INSERT' or old.status is distinct from new.status) and app.own_address() is null then
    raise exception 'Our web address is being set up. Posts can be approved and marked as posted when it is ready.' using errcode = 'P0001'; end if;
  -- a post that is written again (another seed) brings its own link
  new.caption := app.social_keep(new.caption, case when tg_op = 'UPDATE' and new.seed = old.seed then old.caption end);
  return new;
end $$;
revoke all on function app.social_words(text), app.social_keep(text, text), app.social_address_guard() from public, anon, authenticated, service_role;
create trigger social_address_guard before insert or update on app.social_plan_post for each row execute function app.social_address_guard();

select pg_temp.patch_fn('app.social_compose(integer, text, date)'::regprocedure, $o$v_origin text := coalesce(app.setting_text('site_origin'), '');$o$, $n$v_origin text := '{site}';$n$);
select pg_temp.patch_fn('app.social_plan(jsonb)'::regprocedure, $o$'caption', s.caption, 'path', s.path,$o$,
  $n$'caption', app.social_words(s.caption), 'path', case when s.path like '/%' and app.own_address() is null then null else s.path end,$n$);
select pg_temp.patch_fn('app.social_plan(jsonb)'::regprocedure, $o$jsonb_build_object('month', v_month,$o$, $n$jsonb_build_object('month', v_month, 'address', app.own_address(),$n$);
select pg_temp.patch_fn('app.social_approvals()'::regprocedure, $o$left(s.caption, 280)$o$, $n$left(app.social_words(s.caption), 280)$n$);

-- posts of today: the address becomes {site}, and what was approved with the lost address waits again
update app.social_plan_post set caption = caption where caption ~* 'adrunners\.ca';
update app.social_plan_post set status = 'draft', decided_by = null, decided_at = null where status = 'approved' and app.own_address() is null;

-- ------------------------------------------------------------------ 3. a referral partner's link
select pg_temp.patch_fn('app.referral_partner_view(jsonb)'::regprocedure, $o$'has_link', r.link_hash is not null,$o$, $n$'has_link', r.link_hash is not null, 'link', app.own_address() || '/r/' || r.code,$n$);

update app.schema_marker set version = 111, applied_at = now();
