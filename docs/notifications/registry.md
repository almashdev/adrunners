# AdRunners: notification registry (generated Dec 5 2026)

Source: this repo's email catalogue plus the kit investor emails. Reference: the CarmaCars alert matrix. Email goes through the notification outbox (Amazon SES).

- Portals: public site, advertiser account, staff, investor, native app
- Push: FCM (kit push/fcm.ts, native app push.ts)
- SMS: text_outbox through the hub gateway (src/integrations/hub-comms; notices_due, staff_calls)
- In-app: account and staff notifications pages; staff alerts follow the rules of app.alert_rule (who, tier, on or off)
- On the phone: widget, Lock Screen card and icon menu (0114). What each notification shows and opens: `map.json`, checked by `npm run check:notifications`

## Emails

| Code | Goes to | Category | Moment | Wired in code |
| --- | --- | --- | --- | --- |
| `advertiser_request_received` | advertiser | transactional | A slot request or an estimate is sent from the site | yes |
| `advertiser_enquiry_received` | advertiser | transactional | The contact form is sent | yes |
| `call_link` | lead | transactional | Sales or Operations send a lead the link to pick a time for a call (0197) | yes (db/migrations/0197_calls_and_calendar.sql) |
| `call_booked` | lead | transactional | A call is booked or moved from a private link, with the calendar file (0197) | yes (db/migrations/0197_calls_and_calendar.sql) |
| `call_reminder` | lead | transactional | A day before a booked call, once; none when it was booked less than a day before (0197, tick job call_reminders) | yes (db/migrations/0197_calls_and_calendar.sql) |
| `call_cancelled` | lead | transactional | A booked call is cancelled by them or by staff; it leaves the calendar (0197) | yes (db/migrations/0197_calls_and_calendar.sql) |
| `staff_call_booked` | staff | staff | A call is booked or moved: the owner of the lead, or the team address, with the calendar file (0197) | yes (db/migrations/0197_calls_and_calendar.sql) |
| `staff_call_cancelled` | staff | staff | A booked call is cancelled: the same person; it leaves the calendar (0197) | yes (db/migrations/0197_calls_and_calendar.sql) |
| `advertiser_chat_reply` | advertiser | transactional | Staff answer a live chat after the visitor left the page and left an email (once per ten minutes, src/server/chat.ts) | yes |
| `advertiser_answer` | advertiser | transactional | An agent of the team answers a slot request or an enquiry, at most one a day for each (0084, src/server/agents.ts) | yes |
| `advertiser_continue_request` | advertiser | transactional | A slot request form is left unfinished for 30 minutes after the email was typed (0050, src/server/request-draft.ts, tick job request_drafts) | yes |
| `advertiser_account_created` | account | transactional | An advertiser account is made  | yes |
| `account_confirm_email` | account | transactional | An advertiser signs up with an email address and a password (one email per sign-up) | yes |
| `account_password_reset` | account | transactional | A password reset is asked for  | yes |
| `account_sign_in_link` | account | transactional | A sign-in link is asked for  | yes |
| `account_security_notice` | account | transactional | A password changes, or a sign-in from a device the account never used (0189, src/server/account.ts noteDevice; the first device says nothing) | yes |
| `account_joined` | account | transactional | Staff join two accounts of one advertiser; to each address that signs in (0189) | yes (db/migrations/0189_gaps_jan1.sql) |
| `staff_slot_request_new` | staff | staff | A slot request or an estimate is sent from the site | yes |
| `staff_lead_new` | staff | staff | The contact form is sent | yes |
| `staff_page_message` | staff | staff | Someone sends the form of a sales person's page; the email goes to that person (0088, src/server/staff-pages.ts) | yes |
| `staff_plan_started` | staff | staff | A sales person pays the first month of a page plan: the receipt (0088, tick job page_plans) | yes |
| `staff_plan_renewed` | staff | staff | A page plan renews from the card on file, or an overdue month is paid: the receipt (0088) | yes |
| `staff_plan_payment_failed` | staff | staff | The card refuses a renewal: the plan stays on for the days of grace (0088) | yes |
| `staff_plan_last_days` | staff | staff | The days of grace are almost over (0088) | yes |
| `staff_plan_canceling` | staff | staff | A page plan is set to stop at the end of the paid month: by its owner, or because the person left Sales or is suspended (0088) | yes |
| `staff_plan_resumed` | staff | staff | A page plan that was set to stop goes on (0088) | yes |
| `staff_plan_granted` | staff | staff | An Admin includes Pro for a sales person (0088) | yes |
| `staff_plan_ended` | staff | staff | A page plan ends: the page stays on its free address (0088) | yes |
| `advertiser_quote_ready` | advertiser | transactional | Staff send the price of a slot request (R2), or its next version when the price or the run changes | yes |
| `advertiser_quote_reminder` | advertiser | transactional | A quote is close to its pay-by date and is not paid (daily job, once per quote) | yes |
| `advertiser_quote_unfinished` | advertiser | transactional | A quote is not paid an hour after they started to pay, or a set number of hours after it was sent (once per quote, by day) (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `advertiser_request_needs_info` | advertiser | transactional | Staff ask an advertiser for more information on an open request (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `advertiser_request_declined` | advertiser | transactional | Staff decline a slot request, with the reason (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `advertiser_quote_withdrawn` | advertiser | transactional | Staff withdraw a quote that is not paid (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `advertiser_run_soon` | advertiser | transactional | A set number of days before the run of a booked slot (daily job, once per run date) (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `advertiser_change_proposed` | advertiser | transactional | Staff propose another run date for a booked slot, with one reminder before it ends (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `advertiser_problem_received` | advertiser | transactional | An advertiser reports a problem on a booked slot; says what to do now (0189) | yes (db/migrations/0189_gaps_jan1.sql) |
| `advertiser_step_corrected` | advertiser | transactional | Operations or an Admin undo the last step of a booking or give it its real day, and choose to tell the advertiser (0220) | yes (db/migrations/0220_step_fix.sql) |
| `advertiser_problem_update` | advertiser | transactional | Operations or an Admin write an update for the advertiser on an open problem (0217) | yes (db/migrations/0217_incident_steps.sql) |
| `advertiser_problem_settled` | advertiser | transactional | That problem is settled, with the answer the advertiser reads (0189) | yes (db/migrations/0189_gaps_jan1.sql) |
| `advertiser_change_proposal_expired` | advertiser | transactional | A new run date that staff proposed passed its day without an answer (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `advertiser_quote_expired` | advertiser | transactional | A quote passes its pay-by date unpaid (daily job) | yes |
| `advertiser_booking_confirmed` | advertiser | transactional | An advertiser pays a quote (the pay page or the payment webhook), or a lower quote is covered by what they already paid | yes |
| `advertiser_payment_failed` | advertiser | transactional | A card payment for a quote or a balance does not go through (urgent: also a text) | yes |
| `advertiser_refund_issued` | advertiser | transactional | Money is given back on a payment: by card, by hand (0097) or on a tip (0098) | yes |
| `advertiser_booking_cancelled_by_us` | advertiser | transactional | Staff cancel a slot request or a booked slot | yes |
| `advertiser_proof_ready` | advertiser | transactional | Staff send the proof of the artwork for approval | yes |
| `advertiser_artwork_reminder` | advertiser | transactional | A booked slot has no artwork and its due date is near (daily job, once; urgent: also a text) | yes |
| `advertiser_run_started` | advertiser | transactional | Operations mark the run as out for delivery | yes |
| `advertiser_run_done` | advertiser | transactional | Staff mark a slot as delivered (with links to the delivery proof, the review page /review/<token>, and to leave a tip when tips are on, 0098) | yes |
| `advertiser_landing_live` | advertiser | transactional | Staff check a campaign page and it goes live (once) | yes |
| `advertiser_landing_changes` | advertiser | transactional | Staff send a campaign page back with a note | yes |
| `advertiser_landing_enquiry` | advertiser | transactional | Someone sends the form on an advertiser's campaign page (/c/<name>) | yes |
| `advertiser_results_first` | advertiser | transactional | A set number of days after delivery (Settings, 7 at the start), once, when the QR code or campaign page was in use | yes |
| `advertiser_results_second` | advertiser | transactional | A set number of days after delivery (Settings, 21 at the start), once, when the QR code or campaign page was in use | yes |
| `advertiser_waitlist_open` | advertiser | transactional | A place opens on a run and this business is next on the waitlist (one email per place held) | yes |
| `advertiser_payment_review` | advertiser | transactional | A card payment comes in on a payment link that had closed (0097, `app.payreq_held`): the money is safe and Finance decides | yes |
| `advertiser_etransfer_not_found` | advertiser | transactional | Finance did not find an e-Transfer, or says it did not work, with the reason and what is still owed (0108, 0184, `app.etransfer_act`; urgent: also a text) | yes |
| `advertiser_payment_corrected` | advertiser | transactional | Finance puts right a payment recorded by hand or from a bank email: taken back, another amount, or moved (0184, `app.payment_fix`) | yes (db/migrations/0184_etransfer_match.sql) |
| `advertiser_tip_received` | advertiser | transactional | An advertiser leaves a tip after delivery (0098, `app.tip_sync`): a thank-you that is also the receipt | yes |
| `payer_invoice` | payer | transactional | Finance sends an invoice (0198) | yes |
| `payer_invoice_reminder` | payer | transactional | Finance sends a reminder about an open invoice (0198) | yes |
| `payer_invoice_void` | payer | transactional | Finance voids an invoice that was sent (0198) | yes |
| `payer_payment_received` | payer | transactional | Money comes in for an invoice, or a part of the money for a gift card (0198) | yes |
| `payer_refund` | payer | transactional | Money goes back on an invoice or a gift card (0198) | yes |
| `payer_payment_corrected` | payer | transactional | A payment that was recorded by mistake is taken back from an invoice or a gift card (0198) | yes |
| `payer_etransfer_not_found` | payer | transactional | Finance looked for an e-Transfer for an invoice or a gift card and it is not there (0198) | yes |
| `gift_bought` | payer | transactional | The money for a gift card is in (0198) | yes |
| `gift_delivered` | gift | transactional | A paid gift card goes to the person it is for, at once or on the chosen day (0198) | yes |
| `gift_used` | gift | transactional | A gift card pays for a slot, or for a part of one (0198) | yes |
| `advertiser_payment_received` | advertiser | transactional | Finance records part of a payment made another way (e-Transfer, cheque, cash), or a payment on a booked slot whose price changed | yes |
| `advertiser_balance_overdue` | advertiser | transactional | A quote with part paid, or a booked slot with a balance after a change, passes its pay-by date (daily job, once a week; urgent: also a text) | yes |
| `advertiser_price_changed` | advertiser | transactional | Staff change the price of a booked slot: once for each change, with what is left to pay or what comes back (REQ-112) | yes |
| `advertiser_terms_signed` | advertiser | transactional | The signed copy of the advertising terms is filed (after the advertiser signs and pays) | yes |
| `advertiser_change_request_received` | advertiser | transactional | An advertiser asks to move a slot, add an extra run, cancel, or change something | yes |
| `advertiser_change_request_approved` | advertiser | transactional | Staff approve a change (a new run date or another change) | yes |
| `advertiser_change_run_moved` | advertiser | transactional | Staff move a run to another date, or skip it and move its slots to another run (0094) | yes |
| `advertiser_change_request_declined` | advertiser | transactional | Staff cannot make a change an advertiser asked for (with the reason) | yes |
| `advertiser_extension_approved` | advertiser | transactional | Staff approve an extra run: a new slot in the campaign with its own quote | yes |
| `advertiser_cancellation_confirmed` | advertiser | transactional | A slot is cancelled at the advertiser's request (at once when nothing was paid, or when staff approve it) | yes |
| `advertiser_game_code` | advertiser | transactional | A visitor wins a code in the discount game on the site | yes |
| `advertiser_game_code_reminder` | advertiser | transactional | A code won in the game ends in 3 days and is not used (daily job, once, when the player asked for reminders) | yes |
| `advertiser_promo_last_day` | advertiser | transactional | A code won in the game ends within a day and is not used (daily job, once) | yes |
| `advertiser_run_news_confirm` | advertiser | transactional | Somebody asks on the site or in the app to hear about new run dates; nothing else goes out before they confirm (0214, src/server/run-news.ts) | yes |
| `advertiser_run_news` | advertiser | marketing | New run dates or new areas open that a person asked for and confirmed: one email for all of them, at most one a day, each run once (0214, tick job run_news) | yes |
| `advertiser_promo_event` | advertiser | marketing | The day of a sale or an event that an Admin approved, once each, to advertisers who agreed to tips and offers (0215, src/server/greetings.ts, tick job greetings) | yes |
| `account_deleted` | account | transactional | An advertiser deletes their own account | yes |
| `staff_quote_paid` | staff | staff | An advertiser pays a quote or what was left on a booked slot | yes |
| `staff_payment_failed` | staff | staff | A card payment for a quote does not go through | yes |
| `staff_approval_needed` | staff | staff | A refund above the Finance limit is asked for | yes |
| `staff_problem_reported` | staff | staff | An advertiser reports a problem on a booked slot (0189) | yes (db/migrations/0189_gaps_jan1.sql, with the To do and the alert) |
| `staff_proof_answered` | staff | staff | An advertiser approves a proof or asks for a change | yes |
| `staff_change_request_received` | staff | staff | An advertiser asks to move a slot, add an extra run or change something | yes |
| `staff_cancellation_received` | staff | staff | An advertiser asks to cancel a paid slot | yes |
| `staff_digest_morning` | staff | staff | Every morning at 7:40 for each staff member with something waiting for their role (setting digests_on) | yes |
| `staff_digest_weekly` | staff | staff | Monday at 7:30 for each staff member: last week for their role (setting digests_on) | yes |
| `staff_digest_eod_admin` | staff | staff | Weekdays at 5:40 PM for Admins (setting digests_on) | yes |
| `staff_request_waiting` | staff | staff | A slot request has no reply after the set time (minute tick) | yes |
| `staff_ledger_statement` | staff | staff | The 1st of the month, for Finance (the ledger sweep on the minute tick) | yes |
| `advertiser_terms_updated` | account | transactional | An Admin publishes new terms for advertisers (one email each, with the pop-up in the account) | yes |
| `advertiser_holiday_greeting` | advertiser | marketing | The day of a holiday, once each, to advertisers who agreed to tips and offers (0138, src/server/greetings.ts, tick job greetings) | yes |
| `partner_holiday_greeting` | partner | marketing | The day of a holiday, once each, to distributors, referral partners and suppliers who work with us now (0227, src/server/greetings.ts, tick job greetings) | yes |
| `advertiser_birthday_credit` | advertiser | transactional | An advertiser who gave their birthday has it today (daily job, once a year) | yes |
| `advertiser_digest` | advertiser | transactional | An advertiser chose a daily or weekly digest: what was held, in one email (minute tick, from 8 AM, weekly on Monday) | yes |
| `advertiser_data_check` | advertiser | transactional | Staff send a reminder naming what to fix on an advertiser account (once a day at most) | yes |
| `staff_terms_updated` | staff | staff | An Admin publishes new staff rules (one email each, with the pop-up in the portal) | yes |
| `admin_digest` | staff | staff | From 07:00, when staff emails were held for an Admin since the last summary | yes |
| `partner_signup_received` | partner | transactional | A business sends the sign-up on /partners (0055) | yes |
| `staff_partner_signup` | staff | staff | A business sends the referral partner sign-up (0055) | yes |
| `partner_approved` | partner | transactional | An Admin approves a referral partner, or adds one as active (0055) | yes |
| `partner_declined` | partner | transactional | An Admin declines a referral partner sign-up (0055) | yes |
| `partner_link` | partner | transactional | An Admin sends a referral partner a new private page link (0055) | yes |
| `partner_payout_sent` | partner | transactional | An Admin records a referral payout as sent (0055) | yes |
| `distributor_statement_link` | distributor | transactional | An Admin sends a distributor the link to their statement (0056) | yes |
| `distributor_statement_ready` | distributor | transactional | Finance or an Admin approve the monthly statement of a distributor (0209) | yes (db/migrations/0209_distributor_statements.sql) |
| `distributor_payout_sent` | distributor | transactional | An Admin records a distributor payout as sent (0056) | yes |
| `distributor_route_offered` | distributor | transactional | Operations offer a distributor a route (0086) | yes (db/migrations/0086_routes.sql, with a phone alert) |
| `distributor_route_changed` | distributor | transactional | Operations change, cancel or take back a route (0086) | yes (db/migrations/0086_routes.sql, with a phone alert) |
| `distributor_route_tomorrow` | distributor | transactional | The day before a route starts (0086) | yes (db/migrations/0086_routes.sql, with a phone alert) |
| `distributor_route_back` | distributor | transactional | Operations send a finished route back with the reason (0086) | yes (db/migrations/0086_routes.sql, with a phone alert) |
| `distributor_problem_update` | distributor | transactional | Operations or an Admin write to the distributor a problem concerns (0217) | yes (db/migrations/0217_incident_steps.sql, with a phone alert) |
| `distributor_route_problem` | distributor | transactional | A problem is reported on a run they worked on in the last 30 days; once a day for a route, without the words or the name of the advertiser (0189) | yes (db/migrations/0189_gaps_jan1.sql, with a phone alert) |
| `distributor_step` | distributor | transactional | A step of a new distributor waits for them: after 1, 3 and 6 days, or when staff press Remind them of this step (0150) | yes (db/migrations/0150_suppliers.sql) |
| `distributor_document_approved` | distributor | transactional | Operations or an Admin approve a document (0200) | yes (db/migrations/0200_distributor_documents.sql, with a phone alert) |
| `distributor_document_returned` | distributor | transactional | Operations or an Admin send a document back with the reason (0200) | yes (db/migrations/0200_distributor_documents.sql, with a phone alert) |
| `distributor_document_ending` | distributor | transactional | A document is close to its end date, once for each document (0200, tick job distributor_documents) | yes (db/migrations/0200_distributor_documents.sql, with a phone alert) |
| `recruit_outreach` | possible distributor or referral partner | marketing | A message an Admin approved, then one reminder at most; off until `recruit_mail_on` (0201, src/server/recruit.ts, tick job recruit) | yes |
| `distributor_data_check` | distributor | transactional | Staff send a distributor the details to fix on their record (data checks, once a day at most) | yes (db/migrations/0072_data_checks.sql) |
| `distributor_application_received` | distributor | transactional | Somebody writes on the contact form that they want to deliver for us (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `distributor_declined` | distributor | transactional | Operations say no to somebody who wants to deliver for us (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `distributor_approved` | distributor | transactional | Staff add a distributor, or accept somebody who wants to deliver (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `distributor_first_live` | distributor | transactional | The first route of a distributor is on today (once) (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `distributor_route_approved` | distributor | transactional | Staff confirm a finished route (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `distributor_week` | distributor | transactional | Monday morning, when a distributor worked last week or has a route this week (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `distributor_rate_changed` | distributor | transactional | An Admin sets a new rate for a distributor, plans one, or takes a planned one back (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `distributor_terms_updated` | distributor | transactional | An Admin publishes new terms for distributors, days before they start (0176) | yes (db/migrations/0176_emails_and_leads.sql) |
| `printer_job_sent` | supplier | transactional | Staff send a print order to the printer, or send its link again (0095) | yes |
| `printer_job_update` | supplier | transactional | Staff agree the price of a print order, ask for another price, or cancel it (0095) | yes |
| `document_to_sign` | signer | transactional | Staff send a document to be signed (0111) | yes |
| `document_reminder` | signer | transactional | Staff remind the signer of a document (once a day at most, 0111) | yes |
| `document_signed` | signer | transactional | Everyone has signed and the signed PDF is ready: sent to each person who signed (0111) | yes |
| `document_withdrawn` | signer | transactional | Staff withdraw a document that somebody had signed: sent to the people who signed (0147) | yes |
| `staff_document_signed` | staff | staff | Everyone has signed and the signed PDF is ready: sent to the staff member who made it (0111) | yes |
| `investor_sign_in` | investor | account | An investor asks to sign in | yes (kit investor/email.ts) |
| `investor_invite` | investor | account | Staff invite an investor | yes (kit investor/email.ts) |
| `investor_document_updated` | investor | transactional | An investor document is updated | yes (kit investor/email.ts) |

## Gaps against the CarmaCars standard

- Fixed Dec 5 (0050): unfinished slot request capture and one reminder per address every 14 days.
- Review request after a run is done: built (0048), the delivered email links to /review/<token>; a 3 star or lower review raises the staff alert `review_low`.
- The start of a run (0134), staff alerts that open a To do and come back until it is done: `booking_unsigned` (Admin and Sales, once a day from 14 days before the run), `run_not_ready` (Admin and Operations, every four hours from 2 days before) and `run_photos_missing` (Admin and Operations, once a day for 14 days after). Between 20:00 and 8:00 the To do stands and nobody is called. The days are in Settings.
- Live chat (0052): a chat waiting for a person raises the urgent staff alert `chat_waiting` (Admin and Sales) and shows in the Unanswered desk (0053).
- Verified Dec 5: the contact form and the chat both queue advertiser_enquiry_received (src/server/capture.ts:94, src/server/chat.ts:81). Not a gap.
- Guarded: tests/unit/notification-registry.test.ts fails the build when a catalogue email has no registry row, a row has no template, or nothing queues a template (REQ-030).
- Verified: Every brand vendors kit 0.2.1 (cleanguys 0.1.7). Kit 0.3.0 (almash packages/kit, SES for every category, no Resend) is not in any brand. PiggyBank still sends marketing through Resend only (piggybank/src/integrations/mail/index.ts:17). Fix: re-vendor 0.3.0 and apply sql/upgrade-email-ses-only.sql.tmpl per brand.
- Verified: Texts leave through the hub gateway on the shared line in six brands (AdRunners, BuyBack, CleanGuys, Boook, Ajar, Zillions). TokenRocket and PiggyBank have no text queue. The shared Quo/Twilio line itself is REQ-065, not started: it needs the Quo key and a Twilio account from the owner, so texts cannot reach phones yet.
- Verified: Investor portal emails (sign_in, invite, document_updated, kit investor/email.ts) are sent in every brand but are in no brand catalogue, so no registry lists them.
- Done Dec 20: CI runs almash-check-notification-registry (REQ-030, kit 0.42.0): an email in the catalogue with no row here fails the build.
