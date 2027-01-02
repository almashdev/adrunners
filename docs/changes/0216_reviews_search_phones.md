# 0216: reviews on the site, a search of your own records, phone numbers by role (REQ-150)

**What.**

- `app.reviews_public`: null while no review is published. No name of a person or a business. Words with an address, a number or a link in them stay out. The average counts every review, also the ones that are not shown.
- `app.account_search`: an advertiser's own requests, invoices, proofs and runs. The account comes from the sign-in only. An invoice sent to an address counts only when that address is proven (`app.advertiser_proven`).
- `app._phone_for`: Admin and Sales read a number. Finance and Operations read its last four digits, unless they own the record or it is a booked slot on a run that Operations work on now. It covers requests, leads, advertisers, the waitlist, texts, calls, the chat and the inbox.
- `staff_do:phone_show` answers one number and writes `phone.show` in the log with the record, never the number. 60 an hour for one person.

**Who.** Every staff role. The exports of leads and advertisers were for Sales and Admins already.

**Old rows.** Nothing is changed.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_site_round.sql`, `tests/unit/site-round.test.ts`, `tests/e2e/site-round.spec.ts`.

**Undo.** A new migration restores the patched functions.

**Second reading.** Every review waits for an Admin to publish it, also four and five stars, and those published by themselves before are private again. Unanswered, its dry run and the text way in the inbox hide numbers by role too.
