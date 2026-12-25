# 0097: Money on a closed payment link, and refunds sent by hand

**A closed link never books by itself.** When a card payment lands on a link that was cancelled, expired or replaced, the money is recorded and kept, the slot is not booked and Finance gets a To do. Finance presses **Book the slot with this money** (only when it is paid in full) or refunds it. The advertiser gets `advertiser_payment_review`, and the request page says the payment is here.

**A payment taken by hand can be refunded.** An e-Transfer, cheque, cash or bank payment goes through the same limit and approval as a card refund; then an Admin sends the money and presses **Record it as sent**. The books post it to the bank account, not to the card processor.

**A slot not booked yet counts what is held.** Money given back before a slot is booked can be asked for again. Once it is booked, a refund does not reopen the balance, as before.

Tests: `db/tests/95_closed_link_hand_refunds.sql`, `tests/unit/pay-webhook.test.ts`, `tests/e2e/money.spec.ts`. Rollback: the previous image still reads `payreq_status`, which stays for it; drop it in the next release.

**After the second review (Dec 25).** A refund the provider did not answer stays open as unsure, never as refused. Its confirmation is matched to the ask that made it. While the bank confirms, staff see "Sent, waiting for the bank" and no second button. Money left over after a booking is paid is shown and handed back whole.
