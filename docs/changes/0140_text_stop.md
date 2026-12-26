# 0140: a text STOP also stops marketing email (almash REQ-132)

SQL from kit 0.95.0 (`sql/text-stop.sql.tmpl`). **Not finished:** the route below waits for the tag `kit-v0.95.0` (kit pin, then `textStopsRoute` in `src/server/internal.ts`). Until then no list arrives. Test: `db/tests/99_zz_text_stop.sql`.

- **List:** the hub will post every number on STOP to `POST /internal/v1/comms/stops` (to be added); `app.text_stops_set` keeps the whole list. START takes a number off.
- **Who:** `app.text_stop_phones` finds the numbers held for an address: advertisers, leads, campaign page enquiries and the campaign page itself, the waitlist, chats, the game, consent records, distributors, referral partners and suppliers.
- **What stops:** every marketing email (`app.email_may_send`, the outbox guard, the holiday greetings). Email about a booking, a payment or the account still goes.
- **Offers filed as transactional:** the birthday credit email, the two game code reminders and the unfinished request reminder now follow the marketing rule too: none after an unsubscribe or a text STOP. The credit and the code stay on the account.
- **Greetings** wait until the list arrived, and wait again when the hub was silent for a day. They stay switched off.

After the release: `select app.text_stops_known()` is true within ten minutes. Rollback: the previous image runs on this schema; the hub's posts to it answer 404 until it is back.
