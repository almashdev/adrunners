# 0136: a greeting on every holiday (almash REQ-132)

Needs kit 0.85.0 (`greetings`, `sql/holiday-greetings.sql.tmpl`). Test: `db/tests/99_zz_greetings.sql`, `tests/unit/emails.test.ts`.

- **Who:** advertisers who agreed to marketing email. Not the team, a test address, a blocked or deleted account, anyone who turned off "Offers and rewards", owes us, disputes a card payment or has an open incident (`app.greeting_people`).
- **Code:** a promo code with a new most-it-takes-off (`app.promo_code.max_off_cents`, source `greeting`). A paid slot uses it up for that advertiser. Until then the one unpaid slot whose price it lowers holds it, quoted or booked by the desk (`app.greeting_code_held`), so two are never sold with it. A request without an open quote holds nothing: an expired quote lets the code go, and is priced again when it comes back.
- **Never added to another saving:** `app.quote_reprice` takes the code or the bundle and repeat savings together, whichever is larger. A code that another saving beat is not used up and does not stop paying. This last rule now also covers a code of any kind when it took nothing off, for example because the bundle saving already fills the discount cap.
- **Points:** none. There is no points ledger here: repeat advertisers save by paid slots (0080).
- **When:** the tick job `greetings`, each minute. Nothing opens, and what waits is dropped, without our own web address and mailing address (`app.greeting_hold`). Greetings stop once half of `email_daily_cap` is used (`app.greeting_room`).
- **Email:** `advertiser_holiday_greeting`, the first marketing email here: signed one-click unsubscribe on `/api/unsubscribe`, the page `/unsubscribe` for the link.
- **Page:** Promo codes, tab Holiday greetings. An Admin saves (audit log `greeting.save`), other roles read. The phone app does not show this tab yet.
- **Off as shipped:** `app.greeting_settings.enabled` is false, because a STOP text to our line does not reach this database yet. A later migration turns it on. The switch is "Send a greeting on each holiday" under Change the gift.

Migration 0137 brings the guide content. Rollback: switch it off first, then the previous image runs on this schema.
