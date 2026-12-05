# 0057 Reconciliation

REQ-068 parity, ported from the CarmaCars reconciliation job (0020).

- Table `app.bank_line`. Finance pastes bank lines on `/staff/reconciliation`; a repeat paste is skipped by fingerprint. A line with exactly one candidate (same amount within 10 days: a payment taken by hand, a refund, a distributor or referral payout) is matched at once; the rest are matched by hand, marked a card deposit or not platform money, or reopened.
- `app.recon_view()` also lists slots still owing, overpaid slots, money kept on cancelled slots, payments that name no slot, payouts not on the bank yet, payments not posted to the books, failed ledger posts and the distributor balance tie-out.
- Nothing here moves money.
- Tests: `db/tests/43_reconciliation.sql`.
