# 0118: our mailing address in every email (almash REQ-130)

Migration `db/migrations/0118_mail_address.sql`. Tests: `tests/unit/emails.test.ts`, `apps/adrunners-native/src/routing.test.ts`.

Settings has a new line, "Mailing address". Emails to advertisers, partners, distributors and suppliers show it at the foot. Staff emails do not. The value lives in the database only. No email waits for it: AdRunners has no email of the marketing kind, and nothing reads this setting to decide whether to send.

The parts of an email that say who we are came from ten copies of the same line. They now come from one, `emailSite` in `src/lib/site-types.ts`.

In the app, a link to the home page now goes back to the start when another page is open.

Rollback: the previous image runs on this schema and does not show the address.
