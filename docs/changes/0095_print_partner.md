# 0095: Print partners, print orders and supplier bills

Tables `supplier`, `print_order`, `print_order_line` and `supplier_bill` (row security on, reached only by definer functions). A print order is made from the approved proofs of a run. The printer's link is a random token of 64 characters; only its hash is stored, and a new link ends the old one. `print_job_view`, `print_job_file` and `print_job_act` serve `/print-job/[token]` and never return an advertiser's price or contact. `job_print_late` raises one alert per late order. Agreeing a price makes a `supplier_bill` and an Admin To-do and posts to the ledger (cost and HST against account 2010); recording the payment posts the rest. The site never sends money.

Settings: `print_due_days`, `print_deliver_to`. Alert rules: `print_job`, `print_late`. Emails: `printer_job_sent`, `printer_job_update`.

Tests: `db/tests/91_runs_print_desk.sql`, `tests/unit/staff-views.test.ts`, `tests/e2e/desk.spec.ts`. Rollback: the tables can stay, the previous image does not read them.
