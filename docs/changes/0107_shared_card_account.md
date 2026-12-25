# 0107: card messages from a shared Airwallex account, and kit 0.61.1 (almash REQ-057, REQ-064, REQ-078)

Migration `db/migrations/0107_shared_card_account.sql`. Tests: `tests/db/airwallex-webhook.test.ts` (signed messages through the real route), `db/tests/95_closed_link_hand_refunds.sql`, `db/tests/96_tips.sql`.

- A dispute of a payment AdRunners does not know is ignored: the Airwallex account is shared.
- Refund and dispute messages are read by the kit's `airwallexRecordCalls`. The copy here is gone. It stored a new dispute as `requires_response`, a word the Disputes desk, its To do and its deadline reminder do not look for, so a dispute from Airwallex would have stayed off the desk. It is now stored as `needs_response`.
- A refund the bank returns keeps this site's own To do for Finance.
- A page of an older release no longer reloads by itself every minute: only the error page reloads, once in 10 minutes. Anywhere else a line offers a Refresh button.
- Over about 2300 px wide the text and the page column grow with the screen, up to 1.5 times.

Rollback: the previous image runs on this schema.
