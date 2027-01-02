# 0209 A statement for each distributor and month

REQ-150. A distributor gets one statement for a month with work or a payment in it.

- `app.job_distributor_statements` drafts the statement of the month that ended, once a day at 06:30. It opens one To do for Finance with the exact row. It sends nothing.
- Each drop, tip, payment and returned payment is one line, and its own id is the key. So nothing can stand on two statements.
- What was open before the first statement is the amount carried forward. A correction after approval stands on the next statement.
- Finance or an Admin approves on `/staff/statements`. That emails the distributor's private page with the month and its PDF. Without an email address the statement is approved and staff give the PDF.
- The distributor sees each month on their statement page, on the website and in the app.

Test: `db/tests/*_distributor_statements.sql`, `tests/unit/statements.test.ts`, `tests/e2e/money-runs.spec.ts`.
