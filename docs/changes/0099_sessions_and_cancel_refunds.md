# 0099: Sign out everywhere, and money after we cancel

**Sessions.** The account carries a session number and the signed cookie the number it was made with. A new password or **Sign out everywhere** raises it, so every other browser and phone is signed out at its next page. Cookies made before this release go on working.

**We cancel a slot that has money on it.** Finance gets the To do to send it back and the email says what was paid. A refund by the cancellation terms is never more than what is still held.

Tests: `db/tests/97_sessions_and_cancel_refunds.sql`, `tests/unit/security-audit.test.ts`, `tests/e2e/money.spec.ts`. Rollback: none needed, the previous image ignores the number.

**Staff, as the hub knows them.** `POST /internal/v1/staff/sync` sets role, name and active or ended at once; `POST /internal/v1/staff/revoke` also takes `staff_id` and ends every session of that person, website and app (`staff.sessions_from`). A person an Admin suspended here stays suspended.

**The cancellation refund** counts on the price of the slot. Money above the price goes back whole.
