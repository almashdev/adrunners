# 0205: one next step and a forecast (REQ-150)

**Why.** A distributor with several routes had to work out what comes first and what it pays.

**What.** `app.distributor_forecast` sums the routes that are theirs and, apart, the offers. `app.distributor_doc_open_need` names a document that came back or ended. Both are in the read of their own page. The forecast uses the rate of the last day of each route.

**Who.** Distributors, website and app.

**Old rows.** None.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql`, `tests/unit/supply-jan2.test.ts`, `tests/e2e/supply-jan2.spec.ts`.

**Undo.** A new migration. Restore `app.distributor_routes` and drop the two functions.
