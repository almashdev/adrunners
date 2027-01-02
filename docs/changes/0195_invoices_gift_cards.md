# 0195: invoices to anyone and gift cards (REQ-150)

**Why.** Finance could bill a slot and nothing else. `app.payreq_create` (0025) could make a payment link for a typed amount, but no screen called it, and there was no invoice table. Gift cards did not exist.

**What.**

- **One idea for both.** An invoice and a gift card are known by their reference (`INV-1001`, `GIFT-1001`), which each payment carries. `app.side_item` reads one, `app.side_sync` reacts to its money. All money still goes through `app.payment`, the one ledger, so nothing is counted twice: Accounting, Reconciliation and the bank's e-Transfer emails read the same rows as before.
- **Invoice.** Up to 30 lines, HST by the rate in Settings when it is saved, a due day, a private page and a PDF. A draft can change. A sent invoice stays as it is: void it, or copy it. It can be paid in parts. HST for each part adds up to the HST of the invoice to the cent. The same lines to the same address within ten minutes are refused, so a second press sends nothing twice. Void is refused while there is money on it, an e-Transfer waits or a card payment is being checked.
- **Money nothing asked for** (late money on a void or paid invoice, or a second payment) goes to account 2400 and opens a To do. It is never income and never lost.
- **Gift card.** A card works only when all of its money is in. It pays for a slot on the payment page, in full or in part, and has no last day. The slot is locked first and the card second, so a code pressed twice at the same moment pays once. The code has 16 letters and digits from a random source and is limited to 10 tries an hour for each address. Staff see its last four only.
- **Books.** A sold card is owed: account 2300, no income and no HST. Income and HST are booked when it pays for a slot. An invoice is income on account 4030.
- **Refunds.** A card goes back only when nothing of it was used, and whole. Finance asks and an Admin decides. A card that only part of the money came in for gives it back the same way. Extra money that is already asked back is not free a second time. A card that closes or loses its money drops its waiting gift email. A slot that a gift card paid for goes back on the card. A refund or a dispute that is open puts the card on hold.
- **Off.** `gift_cards_on` is off. Then the page answers 404 and no menu, sitemap or search file names it. A card sold before keeps working, and its holder can still see what is left.

**Who.** Invoices and Gift cards: Finance and Admins. Sales and Operations see neither. Advertisers read their own in their account. Website and app both.

**Bank emails.** An e-Transfer reaches a gift card by itself only when it names the number (GIFT-1001), because anyone can order a card under any name. An invoice is paid when the money that is still here covers it: money given back on an open invoice is owed again.

**Emails.** New: `payer_invoice`, `payer_invoice_reminder`, `payer_invoice_void`, `payer_payment_received`, `payer_refund`, `payer_payment_corrected`, `payer_etransfer_not_found`, `gift_bought`, `gift_delivered` and `gift_used`. New alerts: `invoice_paid` and `gift_card_sold`, to Finance and Admins.

**Not built.** Reminders by themselves for an invoice: a person presses **Send a reminder**, once a day at most. A gift card on an invoice: a card is for slots.

**Old rows.** None changed.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_invoices_gift_cards.sql`, `tests/unit/invoices-gift-cards.test.ts`, `tests/e2e/invoices-gift-cards.spec.ts`.

**Undo.** Turn `gift_cards_on` off. A new migration restores the patched functions. The tables stay: they hold money.
