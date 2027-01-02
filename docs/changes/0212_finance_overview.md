# 0212 Money in, cost and margin

REQ-150. `/staff/finance` shows Finance and Admin the money in, the cost (printing, distributors, referral fees) and the margin, for each month and for each run.

- Every amount is read from the books, where it stands once, without HST. The months add up to the profit and loss in Accounting.
- A line goes to its run through the slot number, the print bill, the drop or the fee. What has no run is named in one line.
- Referral fees count when they are paid, as in the books. Tips are left out: the business keeps none of them.
- A cost that did not come in yet says "Not in yet", so a margin is not read as final.

Test: `db/tests/*_finance_overview.sql`, `tests/e2e/money-runs.spec.ts`.
