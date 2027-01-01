# 0187: an amount typed "12,50" is 12.50 (almash REQ-120)

- A phone set to French types a comma for the cents. Three functions took every comma out, so "12,50" was kept as 1,250: what one job is worth (`outcome_set`), an e-Transfer an advertiser says they sent (`etransfer_sent`) and a payment put right (`payment_fix`).
- `app._amount_text` reads a typed amount for all three: a comma with three digits after it parts the thousands, any other single comma is the point. It is the same rule as `amountText` in the kit, which the site and the app use.
- Every other money function already refuses a comma, and the site now reads the amount before it asks them.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzz_amount_comma.sql`, with 19 ways to type an amount.
