# 0072: Data checks as a registry, distributor checks and the notification matrix (REQ-029, REQ-035)

From the kit (kit 0.42.0, `sql/data-checks.sql.tmpl`, `@almash/kit/data-checks`). The advertiser pop-up (0035) already named what to fix and staff could email a reminder. Staff could not answer a warning, and distributors had no checks.

**Checks.** Each advertiser check of the pop-up is now a row in `app.data_check` with its `app.dc_<key>(uuid)`, read through `app.dc_advertiser_pick`, so `app.advertiser_checks` stays the one rule: name missing (blocking with a slot booked, a warning otherwise), phone, postal code outside the area we serve, a name that differs from the signed terms. New for distributors: no way to pay (blocking: e-Transfer with no email, or bank with no account), a bank account in another name, phone missing or not valid.

**Where.** The kit pop-up is on the staff advertiser and distributor pages and in the native app's screens for both. A warning takes Remind me later (setting `data_check_later_hours`, 24) or It is correct with the reason, which holds until the value changes; a warning staff marked correct leaves the advertiser's own pop-up too. `/staff/data-checks` lists advertisers and distributors with a reminder button (once in 20 hours; `distributor_data_check` is new). Admin, Sales, Operations and Finance answer and remind (Finance was added to the door's write list for these two).

**Door.** `staff_do:data_check_answer` (`app.data_check_answer_staff`); `staff_do:data_check_remind` takes `subject: 'distributor'`; `staff_read:data_checks` returns `issues` per person and a `distributors` list (the old `checks` stay for older app builds). `staff_read:advertiser` and `staff_read:distributor` carry `data_checks`.

**Notifications.** `distributor_data_check` is in the catalogue and in `docs/notifications/registry.md`. `db/tests/73_notification_matrix.sql` reads `src/emails/catalogue.ts` and fails when an email names no recipient the database keeps or no channel the outbox sends.

Tests: `db/tests/72_data_checks.sql` (every check for a test advertiser and distributor, answers, reminder, record pages), `db/tests/73_notification_matrix.sql`. Schema marker 0072.
