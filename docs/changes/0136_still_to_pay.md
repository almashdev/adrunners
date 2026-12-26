# 0136: what the advertiser still owes (almash REQ-112)

Migration `db/migrations/0136_still_to_pay.sql`. Tests: `db/tests/99_zz_still_to_pay.sql`, `tests/unit/owed.test.ts`, `tests/e2e/owed.spec.ts`.

- **One list.** `app.owed_rows` gives every open amount of one advertiser or one slot: an open quote, the rest of a quote paid in part, and the balance of a booked slot. It feeds the account, the request page and the phone app.
- **A price that changes after booking.** Door action `booking_price` (Sales, Operations, Admin) sets a new slot price with a reason. The savings, the code and the late extra stay. `slot_booking.settled_cents` keeps the money that counts toward the slot from then on. Dearer: a balance, paid with `app.balance_begin` (a new pay link replaces the earlier one). Cheaper: one refund waits in `app.refund_ask` (`price_credit`) and follows later changes.
- **Booked by staff with a part on record.** Nothing more is owed and nothing is emailed, because the rest may have come another way. Only the tick "The rest is still to be paid" (`rest_owed` on `booking_move`) makes it a balance.
- **One cut, one refund.** The refund form refuses while the refund of a lower price waits on the slot. Approvals shows what was refunded on it before. A refund the bank refuses waits again; on a cancelled slot it joins the To do of the cancellation.
- **Money on a closed link** of a booked slot: the list says the payment is being checked, a second payment is refused, nobody is chased, and Finance counts it toward the slot (`held_payment_book`) or sends it back.
- **One rule for held money.** `app.held_over_cents` says what still waits for a person: what came in, less what the slot uses (`used_cents`), less what went back or is asked back. The refund of a lower price comes from the part the slot uses, so it does not make held money smaller. The first time the money of a slot is counted (paid, booked with the rest open, or a price change), the trigger `slot_booking_held_count` marks the held money in that count as used. The To do `closed_link_paid` opens, closes and shows its amount from the same rule, also when a refund fails. The migration marks it once for paid slots of before this release.
- **The invoice** of a slot booked by staff with a part on record names no balance.
- **A refund of a lower price that failed and went through later** takes back the second refund that was prepared.
- **An e-Transfer reported before the price came down** can still be recorded. What is too much waits as a refund.
- **A referral fee that was paid out** follows the price both ways: `referral_earning.kind` `top_up` waits for approval, a take-back comes off the next payout.
- **Locks.** Every function that moves money of a slot locks the slot first.
- **Approval.** Whoever changed the price of a slot (a first quote is no change) cannot approve the refund that comes from it. It never goes out by itself, whatever the amount. The approval names the amount the Admin saw, and is refused when it changed since.
- **An open quote.** A new price, another run or a change in the campaign sends the next version, with the total before. The late booking extra is worked out once and kept (`late_bp`). Another run starts the days to pay again. The pay-by time is always before the run date. A lower quote that is covered by what was paid books the slot.
- **Quiet changes.** `tell: false` on `booking_quote`, `booking_price` and `booking_set` emails the advertiser nothing (`app.quiet`, read by `app.notify`). `app.price_change` keeps each change with `told_at`; `booking_tell` sends it later. An untold price is not reminded, chased or called expired by email.
- **A fresh quote in one tap.** `change_ask` kind `new_quote`. Sending the next quote answers it.
- **Closed links.** A quote taken back or a cancelled slot closes its open pay link. A closed link of a paid slot says that it is paid.

Existing rows: `settled_cents` is empty on every slot of before this release, so no booked slot starts to show as owed and no email goes out. Open quotes keep the late extra they were sent with.

Staff phone apps from before this release: they send no amount with an approval, so they cannot approve the refund of a lower price. They get "The refund is now $113.00. Open Approvals again and check it." each time. Approve it on the website or update the app. They show no box for the rest when a slot is booked, so nothing is owed.

Rollback: the previous image runs on this schema. It does not show the new list or a balance after a price change; payments, refunds and To-dos keep working.
