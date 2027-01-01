# 0184: e-Transfers are matched, and a payment is put right (REQ-150)

**Why.** An e-Transfer was found by hand in the bank. A payment typed on the wrong slot could not be corrected, and a slot could not say that it owes again.

**What.** The kit template `bank-receipts` (0.121.4) with the parts that are ours, and one function that puts a payment right.

- `bank_receipt`, `bank_receipt_setting`: every e-Transfer email of the bank and what it paid. Ships off: nothing is recorded by itself until an owner presses the button on Reconciliation.
- `payment_fix`: each correction (take back, amount, move), who did it and why. `payment.bank_reference`: where a payment from a bank email came from. `etransfer_report.told`: what the advertiser reads about an e-Transfer that did not work.
- Recorded by itself only with the bank's own signature, a bank reference, and one slot that fits by number, or by full name and exact amount. `app._bank_stop` sends the rest to a person: tips, a quote that ran out, terms that are not accepted, a run that closed, a card payment or refund that is not finished, a slot staff booked with no payment on record.
- A slot with a payment taken back owes again everywhere: request page, account, pay list, bank match, reminders (counted from that day), run check, exports. `app._money_word` gives the lists one word: Part paid or Waiting for payment.
- Its place on the run stays. A To do asks Finance to collect the money or cancel the slot. A part-paid quote that can no longer be booked opens a To do too.
- A referral fee follows the payment: not earned while the slot owes, taken off the next payout when it was paid out, and given once when the slot is paid again. Shares of a tip that is taken back are not owed any more. What a distributor earns is for doors delivered and does not change.
- The books turn the old entry round in the open month, or the next open one, as its own kind `payment_back`. The GST/HST return counts it on line 104, so HST counts once.
- A slot staff booked with a part on record keeps that: after a correction what is paid is what is on record, and the rest is asked for only when staff say so.
- Correcting one payment leaves another "I sent it" waiting. A move answers the one on the new slot only when the amount is the same.
- A bank email for money that somebody typed already is linked to that payment, or recorded only after "Record it anyway".
- The open amounts are read in one query and the words of an advertiser only for those who wrote: with 2,000 open slots one email takes under 0.1 seconds (it took 7 to 13).

**Who.** Finance and Admin, within the limit of their role, with the second sign-in step. Sales and Operations read the word in their lists. Agents never touch money.

**Emails.** New: `advertiser_payment_corrected`, one for each correction. Changed: `advertiser_etransfer_not_found` has the reason and what is still to pay. "Nothing was charged" is not said to somebody whose payment was on the slot.
