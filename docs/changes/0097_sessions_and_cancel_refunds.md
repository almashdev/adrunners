# 0097: Sign out everywhere, and money after we cancel

**Sessions.** The account carries a session number and the signed cookie the number it was made with. A new password or **Sign out everywhere** raises it, so every other browser and phone is signed out at its next page. Cookies made before this release go on working.

**We cancel a slot that has money on it.** Finance gets the To do to send it back and the email says what was paid. A refund by the cancellation terms is never more than what is still held.

Tests: `db/tests/97_sessions_and_cancel_refunds.sql`, `tests/unit/security-audit.test.ts`, `tests/e2e/money.spec.ts`. Rollback: none needed, the previous image ignores the number.
