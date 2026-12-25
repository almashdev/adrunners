-- 0111: while the saved website address is the lost one, links and the content calendar wait; a new address brings all of it back.
select test.suite('own web address');
create function pg_temp.at(p text) returns text language plpgsql as $$ begin update app.setting set value = to_jsonb(p) where key = 'site_origin'; return app.own_address(); end $$;
select test.ok('the lost address, a name under it, and an empty one are not ours', pg_temp.at('https://adrunners.ca') is null and pg_temp.at('https://www.AdRunners.ca/') is null and pg_temp.at('http://adrunners.ca:443/x') is null and pg_temp.at('') is null and pg_temp.at('adrunners.ca') is null);
select test.eq('a look-alike is a new address, without the end slash', pg_temp.at('https://newadrunners.ca/'), 'https://newadrunners.ca');
select test.eq('and so is the old name inside another', pg_temp.at('https://adrunners.ca.example.test'), 'https://adrunners.ca.example.test');
select test.eq('the site reads it with its data', app.site_data() #>> '{settings,own_address}', 'https://adrunners.ca.example.test');
select pg_temp.at('https://adrunners.ca');
select test.eq('and reads an empty one while it is lost', app.site_data() #>> '{settings,own_address}', '');

insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-000001110001', 'own-admin@example.test', 'Own Admin', 'admin');
create function pg_temp.act(p jsonb) returns jsonb language sql as $$ select app.door('00000000-0000-4000-8000-000001110001', 'aal2', 'staff_do', 'social_act', p) $$;
create function pg_temp.row(p_n int) returns jsonb language sql as $$ select r from jsonb_array_elements(app.door('00000000-0000-4000-8000-000001110001', 'aal2', 'staff_read', 'social', '{"month": "2031-01-01"}') -> 'rows') r where r ->> 'id' = '00000000-0000-4000-8000-00000111b00' || p_n $$;
insert into app.social_plan_post (id, month, channel, day, pillar, format, caption, path) values
  ('00000000-0000-4000-8000-00000111b001', '2031-01-01', 'facebook', '2031-01-02', 'Area spotlight', 'photo', 'One business per industry on each shared run: https://adrunners.ca/areas', '/areas'),
  ('00000000-0000-4000-8000-00000111b002', '2031-01-01', 'facebook', '2031-01-03', 'Offer', 'photo', 'Book two and save: https://www.adrunners.ca/request', '/request'),
  ('00000000-0000-4000-8000-00000111b003', '2031-01-01', 'facebook', '2031-01-04', 'Tip', 'photo', 'See my-adrunners.ca and write to a@adrunners.ca today', null);
select test.eq('a caption shows without the lost address', pg_temp.row(1) ->> 'caption', 'One business per industry on each shared run');
select test.ok('and without the page it links to', pg_temp.row(1) ->> 'path' is null);
select test.eq('another name and an email are not our address', (select caption from app.social_plan_post where id = '00000000-0000-4000-8000-00000111b003'), 'See my-adrunners.ca and write to a@adrunners.ca today');
select test.ok('the hub reads it without the address too', not exists (select 1 from jsonb_array_elements(app.internal_approvals()) a where a ->> 'detail' ~ 'https?://'));
select test.throws('approving waits', $$select pg_temp.act('{"what": "approve", "id": "00000000-0000-4000-8000-00000111b001"}')$$, 'being set up');
select test.throws('approving all waits', $$select pg_temp.act('{"what": "approve_all", "id": "00000000-0000-4000-8000-00000111b001"}')$$, 'being set up');
select test.throws('the hub cannot approve either', $$select app.internal_approval_decide('00000000-0000-4000-8000-000001110001', 'social_post:00000000-0000-4000-8000-00000111b001', true, null)$$, 'being set up');
select test.throws('the table refuses an approved post', $$insert into app.social_plan_post (month, channel, day, pillar, format, caption, status) values ('2031-01-01', 'facebook', '2031-01-09', 'Tip', 'photo', 'Straight in as approved', 'approved')$$, 'being set up');
select pg_temp.act('{"what": "save", "id": "00000000-0000-4000-8000-00000111b001", "caption": "One business per industry on each shared run"}');
select pg_temp.act('{"what": "save", "id": "00000000-0000-4000-8000-00000111b002", "caption": "Book three slots and save more."}');
select pg_temp.act('{"what": "reject", "id": "00000000-0000-4000-8000-00000111b003", "note": "Not now"}');
select test.eq('setting a post aside still works', pg_temp.row(3) ->> 'status', 'rejected');

-- the address changes: nothing else is needed
select pg_temp.at('https://new-name.example.test');
select test.eq('the caption has the new address', pg_temp.row(1) ->> 'caption', 'One business per industry on each shared run: https://new-name.example.test/areas');
select test.eq('an edit made meanwhile kept its link', pg_temp.row(2) ->> 'caption', 'Book three slots and save more. https://new-name.example.test/request');
select test.eq('and the page it links to is back', pg_temp.row(1) ->> 'path', '/areas');
select test.eq('approving works', pg_temp.act('{"what": "approve", "id": "00000000-0000-4000-8000-00000111b001"}') ->> 'ok', 'true');
select pg_temp.act('{"what": "save", "id": "00000000-0000-4000-8000-00000111b002", "caption": "Now with no link at all."}');
select test.eq('with an address, an edit that takes the link out is kept', pg_temp.row(2) ->> 'caption', 'Now with no link at all.');
select pg_temp.act('{"what": "regenerate", "id": "00000000-0000-4000-8000-00000111b002"}');
select test.ok('a post written again never names the lost address', (select caption !~* 'adrunners\.ca' from app.social_plan_post where id = '00000000-0000-4000-8000-00000111b002'));

-- approved, then the address is lost again: it cannot go out
select pg_temp.at('https://adrunners.ca');
select test.throws('marking as posted waits', $$select pg_temp.act('{"what": "posted", "id": "00000000-0000-4000-8000-00000111b001"}')$$, 'being set up');

-- a referral partner's link
insert into app.referral_partner (id, kind, business_name, code) values ('00000000-0000-4000-8000-00000111c001', 'agency', 'Own Address Agency', 'OWNAD2');
create function pg_temp.link() returns text language sql as $$ select app.door('00000000-0000-4000-8000-000001110001', 'aal2', 'staff_read', 'referral_partner', '{"id": "00000000-0000-4000-8000-00000111c001"}') #>> '{partner,link}' $$;
select test.ok('a partner has no link while the address is lost', pg_temp.link() is null);
select pg_temp.at('https://new-name.example.test');
select test.eq('and has it again after', pg_temp.link(), 'https://new-name.example.test/r/OWNAD2');
delete from app.social_plan_post where month = '2031-01-01';
select pg_temp.at('https://adrunners.ca');
