# 0055 Distributor payouts

REQ-068 parity, ported from the CarmaCars payouts desk (0196, 0238).

- Tables `app.distributor`, `app.distributor_drop` (doors, rate, generated amount, proof), `app.distributor_payout`. Setting `distributor_rate_per_1000_cents`. Ledger account 5120 Referral fees.
- Operations records a drop; someone other than the recorder confirms it (an Admin may confirm their own). A confirmed drop cannot change; a wrong one is voided with a reason, which cancels a prepared payout that holds it.
- Finance prepares a payout of every confirmed drop: an Admin To-do. An Admin records it as sent; the distributor gets an email with their statement link (`/my-statement/<token>`).
- Books: a confirmed drop posts 5110 against 2000 (by distributor), a void reverses it, a paid payout posts 2000 against 1010, a paid referral payout posts 5120 against 1010.
- Tests: `db/tests/42_distributor_payouts.sql`.
