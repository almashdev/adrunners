-- 0125: an address of ours on the lost name reads as empty, any other address reads as saved.
select test.suite('own mail');
select test.eq('the lost name, a name under it, and one with a display name', concat_ws('|', app.own_mail('sales@adrunners.ca'), app.own_mail('Hi@Mail.AdRunners.ca '), app.own_mail('AdRunners <hello@adrunners.ca>')), '||');
select test.eq('another name is ours', app.own_mail('sales@newadrunners.ca') || ' ' || app.own_mail('adrunners.ca@example.test'), 'sales@newadrunners.ca adrunners.ca@example.test');
create temp table mail_was as select key, value from app.setting where key in ('support_email', 'etransfer_email', 'staff_alert_email');
update app.setting set value = '"sales@adrunners.ca"' where key in ('support_email', 'etransfer_email', 'staff_alert_email');
select test.eq('nobody is sent there', concat_ws('|', app.setting_text('support_email'), app.setting_text('etransfer_email'), app.setting_text('staff_alert_email'), app.site_data() #>> '{settings,support_email}', app.site_data() #>> '{settings,etransfer_email}'), '||||');
update app.setting set value = '"sales@example.test"' where key in ('support_email', 'etransfer_email', 'staff_alert_email');
select test.eq('a new address works at once', concat_ws('|', app.setting_text('staff_alert_email'), app.site_data() #>> '{settings,support_email}', app.site_data() #>> '{settings,etransfer_email}'), 'sales@example.test|sales@example.test|sales@example.test');
update app.setting s set value = w.value from mail_was w where w.key = s.key;
