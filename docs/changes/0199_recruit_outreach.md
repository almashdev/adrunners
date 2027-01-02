# 0199: outreach to possible distributors and partners (REQ-150)

**Why.** Finding new distributors and local partners happened outside the platform, with no list and no proof of where an address came from.

**What.**

- `app.recruit_prospect`: a person, a delivery company or a business partner, with the place the address is published. The source and the promise that it is there for business contact are needed for every row.
- The message is made from our template. An Admin reads, changes and approves the exact words. Without that nothing goes.
- `recruit_mail_on`, false: nothing leaves until an Admin switches it on. `recruit_mail_daily`, 10: the most in one day, the reminders counted, never over 50. `recruit_follow_days`, 7: one reminder, 0 for none. Switching it off also holds what already waits in the outbox. Nobody who answered once gets a reminder.
- `app.recruit_next` and `app.recruit_queue` decide who gets what, on weekdays from 9 to 17 Toronto time. Everything is asked again under a lock before an email joins the outbox. The tick job is `recruit` (`src/server/recruit.ts`). It waits for our own web address and our mailing address.
- The stop lists of email and of text both count. One click stops it. "Stop" as an answer counts too.
- An answer marks the row, ends the reminder, raises `recruit_reply` and opens one To do. Somebody who could deliver does not become an enquiry for Sales.

**Who.** Operations keep the list. Admins approve, hold and switch. Sales and Finance do not see it.

**Emails.** New: `recruit_outreach` (marketing).

**Old rows.** None. Nobody is added and nothing is sent by this change.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzz_recruit_outreach.sql`, `tests/unit/supply.test.ts`, `tests/e2e/supply.spec.ts`.

**Undo.** Set `recruit_mail_on` to false. A new migration restores the patched functions. The table can stay.
