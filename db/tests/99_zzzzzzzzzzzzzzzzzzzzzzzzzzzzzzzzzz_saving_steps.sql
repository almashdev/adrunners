-- 0208 Every saving step the public site lists is what a quote takes off, for usual steps and for steps above the cap.
select test.suite('saving steps');
create temp table kept as select key, value from app.setting where key in ('bundle_tiers', 'reward_tiers', 'discount_cap_bp', 'late_booking_on', 'reward_on');
update app.setting set value = 'false' where key = 'late_booking_on';
insert into app.advertiser (id, email, contact_name) values (test.id('ss:adv'), 'steps@example.test', 'Stella Steps');
insert into app.campaign (id, advertiser_id) values (test.id('ss:camp'), test.id('ss:adv'));
-- what a slot of $1,000 costs in a campaign of this many slots, at this repeat saving: the share taken off, in hundredths of a percent
create function pg_temp.takes(p_slots integer, p_reward integer default 0) returns numeric language plpgsql as $$
declare v uuid; c app.slot_booking;
begin
  delete from app.slot_booking where campaign_id = test.id('ss:camp');
  for i in 1..p_slots loop
    insert into app.slot_booking (number, public_token, advertiser_id, slot_type_id, status, quantity, campaign_id, base_cents, reward_bp)
    values ('AR-79' || lpad(i::text, 3, '0'), md5('ss' || i) || md5('st' || i), test.id('ss:adv'), 'door_hanger', 'requested', 2500, test.id('ss:camp'), 100000, p_reward) returning id into v;
  end loop;
  perform app.quote_reprice(v);
  select * into c from app.slot_booking where id = v;
  return (100000 - c.quote_cents) / 10.0;
end $$;
create function pg_temp.walk() returns text language sql as $$
  select coalesce(string_agg((e ->> 0) || ' slots: shown ' || (e ->> 1) || ', given ' || pg_temp.takes((e ->> 0)::integer), '; ') filter (where (e ->> 1)::numeric <> pg_temp.takes((e ->> 0)::integer)), 'the same')
  from jsonb_array_elements(app.site_data() -> 'settings' -> 'bundle_tiers') e $$;
create function pg_temp.walk_repeat() returns text language sql as $$
  select coalesce(string_agg(e::text, '; ') filter (where (e ->> 1)::numeric <> pg_temp.takes(1, (e ->> 1)::integer)), 'the same') from jsonb_array_elements(app.site_data() -> 'settings' -> 'reward_tiers') e $$;

update app.setting set value = '[[2, 500], [3, 1000], [6, 1500]]' where key = 'bundle_tiers';
update app.setting set value = '3000' where key = 'discount_cap_bp';
select test.eq('the usual steps are shown as they are', app.site_data() -> 'settings' ->> 'bundle_tiers', '[[2, 500], [3, 1000], [6, 1500]]');
select test.eq('and each is what the quote takes off', pg_temp.walk(), 'the same');
select test.eq('one slot saves nothing', pg_temp.takes(1), 0::numeric);
select test.eq('between two steps the lower one counts', pg_temp.takes(5), 1000::numeric);

update app.setting set value = '[[8, 4500], [2, 1000], [4, 3500], [3, 500], ["x", 9], [5]]' where key = 'bundle_tiers';
update app.setting set value = '[[3, 500], [6, 4000]]' where key = 'reward_tiers';
select test.eq('a step above the cap is shown at the cap, one that adds nothing is left out', app.site_data() -> 'settings' ->> 'bundle_tiers', '[[2, 1000], [4, 3000]]');
select test.eq('each is what the quote takes off, above the cap too', pg_temp.walk(), 'the same');
select test.eq('the repeat steps as well', pg_temp.walk_repeat(), 'the same');
update app.setting set value = '800' where key = 'discount_cap_bp';
select test.eq('a lower cap holds both lists', (app.site_data() -> 'settings' ->> 'bundle_tiers') || (app.site_data() -> 'settings' ->> 'reward_tiers'), '[[2, 800]][[3, 500], [6, 800]]');
select test.eq('and the quote', pg_temp.walk() || ', ' || pg_temp.walk_repeat(), 'the same, the same');
select test.eq('both savings together stop at the cap', pg_temp.takes(4, 500), 800::numeric);
update app.setting set value = '0' where key = 'discount_cap_bp';
select test.eq('a cap of nothing promises nothing', app.site_data() -> 'settings' ->> 'bundle_tiers', '[]');
select test.eq('and gives nothing', pg_temp.takes(4, 500), 0::numeric);
select test.ok('the helper is not for the browser or the server', not has_function_privilege('service_role', 'app.saving_steps(text)', 'execute') and not has_function_privilege('anon', 'app.saving_steps(text)', 'execute'));

delete from app.slot_booking where campaign_id = test.id('ss:camp');
delete from app.campaign where id = test.id('ss:camp');
delete from app.advertiser where id = test.id('ss:adv');
update app.setting s set value = k.value from kept k where k.key = s.key;
