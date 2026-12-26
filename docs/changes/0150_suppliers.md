# 0150: guided steps, supplier prices and a first choice of distributor (almash REQ-112)

From the reference platform (REQ-1340, REQ-1360, REQ-1374) through kit 0.98.0 (`steps`, `supplier-quotes`). Tests: `db/tests/99_zzz_suppliers.sql`, `tests/e2e/suppliers.spec.ts`, `tests/unit/suppliers.test.ts`.

- **Steps of a new distributor** (`app.step_*`, flow `distributor`): email and phone, private link, bank account, bank account checked, first route offered, first route accepted. The link and bank steps are only for a distributor paid by bank transfer. A distributor with an accepted route or a drop is not a new one and has no steps, except one paid by bank transfer who never had a confirmed account: those steps stay until the account is confirmed. An offer whose last day has passed does not count.
- The email `distributor_step` goes out after 1, 3 and 6 days while a step waits for the distributor. After the last one Operations gets a To do to call. An Admin gets a To do to send the private link. Each closes when the step is done. **Remind them of this step** by hand: Operations and Admins, once a day.
- **Supplier prices** (`app.sourcing_*`, `/staff/supplier-prices`; Operations, Finance, Admins): prices for one thing side by side, with the print partners in the list. The page reads an email or a PDF with plain code; a person confirms. Nothing is ordered or paid here.
- **First choice** (`app.distributor.first_choice`, one at most, set by an Admin): a route nobody has is offered to them 15 minutes after its last change. `app.route_ask` keeps who was asked for which days, so nobody is asked twice for the same days. A route given by hand stays. Nobody is the first choice until an Admin picks one.
- **Money first**: the page of routes opens with being checked, to be paid and paid, the same amounts as the statement.
- The phone app has the same: the money, the step, Getting started, the first choice, and the prices to read.
- A signing link that is wrong, cut off or withdrawn says so and how to get a new one (it was a plain page not found).
- Jobs: `distributor_steps` every hour, `first_distributor` every 5 minutes.

Rollback: put the previous image back. It does not use the new tables. Migration 0151 brings the guide content.
