-- REQ-035: the notification matrix. Every email in the catalogue (src/emails/catalogue.ts, read here as it is in the repo)
-- names who gets it and leaves on a channel the outbox sends, so a new event with no recipient or channel fails here.
-- docs/notifications/registry.md is checked against the same catalogue by almash-check-notification-registry (CI).
select test.suite('73_notification_matrix');
\set cat `cat src/emails/catalogue.ts`
create temp table cat as
  select substring(c from '^([a-z][a-z0-9_]+): \{') as code, substring(c from '\mto: ''([a-z]+)''') as rcpt, substring(c from '\mcategory: ''([a-z]+)''') as category
    from regexp_split_to_table(split_part(:'cat', 'export const CATALOGUE = {', 2), E'\n  (?=[a-z][a-z0-9_]+: \\{)') c
   where c ~ '^[a-z][a-z0-9_]+: \{';
select test.ok('the catalogue is read', (select count(*) from cat) >= 60);
select test.eq('every catalogued email names its recipient', (select string_agg(code, ', ') from cat where rcpt is null), null::text);
-- a recipient is a person the database keeps: an advertiser (and their account), a staff member, a distributor, a referral partner, a print partner, the signer of a document, or who pays an invoice or a gift card (and who it is for)
select test.eq('every recipient is a person the database knows', (select string_agg(code || ' (' || rcpt || ')', ', ') from cat
  where to_regclass(case rcpt when 'advertiser' then 'app.advertiser' when 'account' then 'app.advertiser' when 'staff' then 'app.staff'
    when 'distributor' then 'app.distributor' when 'partner' then 'app.referral_partner' when 'supplier' then 'app.supplier' when 'signer' then 'app.sign_doc' when 'payer' then 'app.invoice' when 'gift' then 'app.gift_card' end) is null), null::text);
select test.eq('every email leaves on a channel the outbox sends', (select string_agg(code || ' (' || coalesce(category, 'none') || ')', ', ') from cat
  where category is null or position(quote_literal(category) in (select pg_get_constraintdef(oid) from pg_constraint where conname = 'notification_outbox_category_check')) = 0), null::text);
select test.eq('staff emails are only staff mail', (select string_agg(code, ', ') from cat where (rcpt = 'staff') <> (category = 'staff')), null::text);
select test.eq('each code is listed once', (select (count(*) - count(distinct code))::int from cat), 0);
select test.ok('the data check reminders are catalogued', (select count(*) from cat where code in ('advertiser_data_check', 'distributor_data_check')) = 2);
