-- Functions: fixed search path, closed to browser roles, and the list the web server may call is pinned.
select test.suite('02_security');
select test.ok('search_path is fixed on ' || p.proname, exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prosecdef;
select test.eq('no app function is callable by public, anon or authenticated', (
  select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
-- The pinned list. A new server call must be added here on purpose.
select test.eq('the functions service_role may call', (
  select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app' and has_function_privilege('service_role', p.oid, 'execute')),
  'account_data,account_delete,account_extras,account_update,advertiser_data_checks,advertiser_data_fix,advertiser_export,advertiser_link,advertiser_notify,advertiser_rewards,advertiser_terms,agreement_current,agreement_publish,alert_raise,api_ledger_sweep,area_map_for,artwork_add,artwork_file_for,capture,card_forget,change_ask_create,client_error_add,connect_account_sync,digest_due,dispute_event,disputes_tick,document_add,document_for,document_verify,door,email_may_send,email_queue,email_suppress,game_claim,gsc_connect,gsc_sync_begin,gsc_sync_finish,gsc_token,gsc_token_set,guide_me_do,guide_me_report,guide_me_state,health,helcim_call_get,helcim_call_put,helcim_intent_find,helcim_intent_open,helcim_intent_put,hold_captured,hold_released,holds_expiring,hub_action,hub_catalog,hub_door,hub_line_set,indexnow_done,indexnow_due,internal_approval_decide,internal_approvals,internal_counts,internal_customer,internal_list,investor,job_booking_followups,job_promo_balance,job_run_due,job_runs_plan,job_visitor_purge,learn_admin,learn_admin_save,learn_attempt,learn_check_scenes,learn_gate,learn_guide_public,learn_guides,learn_home,learn_is_admin,learn_lesson_seen,learn_role,learn_section,learn_section_status,learn_seed,learn_status,live_bump,manual_payment_limit_set,manual_payment_record,may_market,mobile_purge,mobile_session_auth,mobile_session_create,mobile_session_end,mobile_sessions_end_all,my_request,notice_gate,notices_due,notices_sent,notify_allows,notify_by_token,notify_digest_take,notify_token,outbox_due,outbox_result,pay_begin,pay_view,payment_customer_set,payment_event_claim,payment_event_done,payment_event_once,payment_event_release,payment_intent_event,payment_record,payment_status_of,payment_unlinked_list,payment_unlinked_resolve,payout_cancel,payout_claim,payout_failed,payout_hold,payout_queue,payout_sent,payout_transfer_event,payreq_attach,payreq_cancel,payreq_create,payreq_facts,payreq_settle,pdf_job_claim,pdf_job_done,pdf_job_enqueue,pdf_job_failed,phone_event,phone_keyword,phone_thread_for,promo_apply,proof_answer,push_device_remove,push_device_save,rate_check,rate_limit,rate_limit_purge,receipt_for,refund_event,refund_result,requests_waiting,rewards_job,seo_indexable_json,seo_page,seo_terms_json,session_revoke,session_revoked,setting_int,setting_text,sha256_hex,sign_certificate,sign_complete,sign_request_close,sign_request_create,sign_request_facts,signature_chain_check,site_data,social_job,sso_jti_remember,staff_upsert,texts_due,texts_result,track,unsubscribe');
insert into app.audit_log (actor, action) values ('test', 'probe');
select test.throws('the audit log cannot be changed', $$update app.audit_log set action = 'x' where actor = 'test'$$, 'cannot be changed');
select test.throws('an audit row cannot be deleted', $$delete from app.audit_log where actor = 'test'$$, 'cannot be changed');
grant usage on schema test to service_role;
grant execute on all functions in schema test to service_role;
set role service_role;
select test.throws('the web role cannot read a table', 'select * from app.setting', 'permission denied');
select test.eq('the web role sees no outbox row directly', (select count(*) from app.notification_outbox), 0::bigint);
select test.throws('the web role cannot change the audit log', $$delete from app.audit_log where actor = 'test'$$, null);
reset role;
