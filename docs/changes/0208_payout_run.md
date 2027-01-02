# 0208 One payout run

REQ-150. Everybody who is due money stands on `/staff/payout-run`: distributors with their tips, referral partners, and the sales share of tips.

- The page is a live view. Nothing is saved until an Admin approves the run with the total that is on the page. When an amount changed in between, the approval is refused and says the new total.
- A person can be left for a later run. Finance can ask an Admin with one press, which opens a To do.
- Approving prepares each payout with the functions that were there (0055, 0056, 0098). It pays nothing. Each payout is then sent by hand, or through the bank payout when it is on, by its own rules.
- A run shows how each of its payouts stands now. A cancelled payout goes back into the next run.

Test: `db/tests/*_payout_run.sql`, `tests/e2e/money-runs.spec.ts`.
