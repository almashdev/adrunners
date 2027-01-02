-- the hub's admin bridge (0039): catalogue, door calls, approvals
select test.suite('27_hub_bridge');
insert into app.staff (id, email, name, role, owner) values (test.id('staff:hubowner'), 'hubowner@example.test', 'Hana Owner', 'admin', true) on conflict (id) do nothing;

select test.ok('the catalogue lists what the hub may call', jsonb_array_length(app.hub_catalog()) > 0);
select test.eq('no money, price, message or consent writes are on the list', (select count(*) from app.hub_door_allow
  where call like '%\_do' and name ~ '(refund|payout|payment|ledger|price|rate_set|promo|charge|commission|invoice|text_send|email_send|consent|unsubscribe|setting_set|staff_active|pay_)'), 0::bigint);
select test.eq('no bulk export read is on the list', (select count(*) from app.hub_door_allow where name ~ 'export'), 0::bigint);
select test.throws('a name off the list is refused', $$select app.hub_door(test.id('staff:hubowner'), 'admin_do', 'setting_set', '{}')$$, 'portal');
select test.throws('a stranger cannot call the door', $$select app.hub_door('00000000-0000-0000-0000-00000000dead', (select call from app.hub_door_allow where call like '%\_read' limit 1), (select name from app.hub_door_allow where call like '%\_read' limit 1), '{}')$$);

-- every read on the list answers the owner, or refuses in words (a detail read without an id); never a broken name
do $$
declare r record; v_state text; v_msg text; v_bad text := '';
begin
  for r in select call, name from app.hub_door_allow where call like '%\_read' order by name loop
    begin
      perform app.hub_door(test.id('staff:hubowner'), r.call, r.name, '{}');
    exception when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
      if v_state in ('42883', '42703', '42P01', '42804', '42725', 'XX000') or v_msg like 'That action is not available%' then v_bad := v_bad || r.name || ' (' || v_state || ': ' || left(v_msg, 80) || '); '; end if;
    end;
  end loop;
  perform test.eq('every catalogued read is wired', v_bad, '');
end $$;

select test.ok('every approval has the bridge shape', not exists (select 1 from jsonb_array_elements(app.internal_approvals()) a
  where not (a ? 'id' and a ? 'kind' and a ? 'title' and a ? 'url' and a ? 'raised_at' and a ? 'money' and a ? 'decide')));
select test.ok('a money approval is never decided in the hub', not exists (select 1 from jsonb_array_elements(app.internal_approvals()) a
  where (a ->> 'money')::boolean and a ->> 'decide' <> 'portal'));
select test.throws('an unknown approval is refused', $$select app.internal_approval_decide(test.id('staff:hubowner'), 'nothing:00000000-0000-0000-0000-000000000000', true, null)$$, 'not found');

update app.setting set value = '"https://own.example.test"' where key = 'site_origin';   -- without an address of our own nothing is approved (99_own_address)
-- AdRunners: social posts and change requests are decided in the hub; refunds and cancellations stay in the portal
insert into app.social_plan_post (month, channel, day, pillar, format, caption) values (date_trunc('month', current_date)::date, 'instagram', current_date, 'Local tips', 'photo', 'Ten doors a minute, every week.');
select test.ok('a draft post waits for approval', exists (select 1 from jsonb_array_elements(app.internal_approvals()) a where a ->> 'kind' = 'social_post' and a ->> 'decide' = 'hub'));
select test.throws('a decline needs a reason', $$select app.internal_approval_decide(test.id('staff:hubowner'), 'social_post:' || (select id from app.social_plan_post where pillar = 'Local tips'), false, null)$$, 'why');
select test.eq('approving from the hub approves it', (select app.internal_approval_decide(test.id('staff:hubowner'), 'social_post:' || (select id from app.social_plan_post where pillar = 'Local tips'), true, null) ->> 'ok'), 'true');
select test.eq('the post is approved', (select status from app.social_plan_post where pillar = 'Local tips'), 'approved');
select test.ok('the decision is in the audit log as from the hub', exists (select 1 from app.audit_log where action = 'hub_approve' and detail ->> 'via' = 'hub'));
update app.setting set value = '"https://adrunners.ca"' where key = 'site_origin';
select test.ok('the approved post left the queue', not exists (select 1 from jsonb_array_elements(app.internal_approvals()) a where a ->> 'id' = 'social_post:' || (select id from app.social_plan_post where pillar = 'Local tips')));
select test.throws('a refund is decided in the portal', $$select app.internal_approval_decide(test.id('staff:hubowner'), 'refund:' || gen_random_uuid(), true, null)$$, 'portal');
select test.ok('a hub read is not an audit row', (app.hub_door(test.id('staff:hubowner'), 'staff_read', 'social', '{}') ->> 'audit_id') is null);
select test.ok('a hub door write is audited with via hub', (app.hub_door(test.id('staff:hubowner'), 'staff_do', 'social_act', '{"what": "plan"}', 'req-1') ->> 'audit_id') is not null);

-- 0192: pages the hub could not show yet
select test.eq('the hub lists the pages of 0192', (select count(*)::int from app.hub_door_allow where call like '%\_read' and name in ('distributors', 'incidents', 'reviews', 'tips')), 4);
