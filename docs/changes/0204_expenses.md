# 0204 Expenses and subscriptions with a receipt

REQ-150. Finance and Admin record a cost on `/staff/expenses`: who was paid, what for, the amount, the HST in it, the day, who paid and whether that person is paid back.

- Each expense posts to the books once (account 5200 to 5290, HST to 1300). The company's money comes from the bank account. What a person paid is owed to them (2020), or is their own money in the company (3000) when they are not paid back.
- An expense never changes. A mistake is taken back with a reason, which reverses the entry, and is recorded again.
- A subscription records one expense on its day each month, by the night job. In the new month Finance gets one To do when subscriptions of the month before have no receipt.
- An Admin gets a To do for money to pay back, sends it by hand and records it. Nothing is paid by the site.
- The receipt is a PDF or a picture in the private storage. It is sent in the background and opens for Finance and Admins only.

Default: amounts are in Canadian dollars as they stand on the card statement.

Test: `db/tests/*_expenses.sql`, `tests/e2e/money-runs.spec.ts`.
