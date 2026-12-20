# 0073: A reminder that did not send no longer locks staff out (REQ-029)

Review fix on 0072. `app.data_check_remind` records the reminder (the 20 hour limit) before the server queues the email. When the email then failed to queue, staff could not try again for 20 hours. New `app.data_check_remind_undo` (door `staff_do:data_check_remind_undo`, the same roles as the reminder) clears the row the same staff member wrote in the last 10 minutes; `remindDetailsAs` in `src/server/choices.ts` calls it when the send fails, for advertisers and distributors. An email the dedupe key held back (already sent today) keeps the row.

Test: `db/tests/72_data_checks.sql` (another staff member cannot clear it, the owner of the row can and the reminder goes again at once, an older row is never cleared, a bad id is refused in plain words).
