# 0130: what the advertiser still owes (almash REQ-112)

Migration `db/migrations/0130_still_to_pay.sql`. Tests: `db/tests/99_zz_still_to_pay.sql`, `tests/unit/owed.test.ts`, `tests/e2e/owed.spec.ts`.

- **One list.** `app.owed_rows` gives every open amount of one advertiser or one slot: an open quote, the rest of a quote paid in part, and the balance of a booked slot. It feeds the account, the request page and the phone app.
- **A price that changes after booking.** Door action `booking_price` (Sales, Operations, Admin) sets a new slot price with a reason. The savings, the code and the late extra stay. `slot_booking.settled_cents` keeps the money that counts toward the slot from then on. Dearer: a balance, paid with `app.balance_begin` (a new pay link replaces the earlier one). Cheaper: one refund waits in `app.refund_ask` (`price_credit`) and follows later changes.
- **Approval.** Whoever changed the price of a slot cannot approve the refund that comes from it. It never goes out by itself, whatever the amount. The approval names the amount the Admin saw, and is refused when it changed since.
- **An open quote.** A new price, another run or a change in the campaign sends the next version, with the total before. The late booking extra is worked out once and kept (`late_bp`). The pay-by time is always before the run date. A lower quote that is covered by what was paid books the slot.
- **Quiet changes.** `tell: false` on `booking_quote`, `booking_price` and `booking_set` emails the advertiser nothing (`app.quiet`, read by `app.notify`). `app.price_change` keeps each change with `told_at`; `booking_tell` sends it later. An untold price is not reminded, chased or called expired by email.
- **A fresh quote in one tap.** `change_ask` kind `new_quote`. Sending the next quote answers it.
- **Closed links.** A quote taken back or a cancelled slot closes its open pay link. A closed link of a paid slot says that it is paid.

Existing rows: `settled_cents` is empty on every slot of before this release, so no booked slot starts to show as owed and no email goes out. Open quotes keep the late extra they were sent with.

Rollback: the previous image runs on this schema. It does not show the new list or a balance after a price change; payments, refunds and To-dos keep working.
