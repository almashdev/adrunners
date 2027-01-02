# 0222: program terms distributors sign (REQ-150)

**Why.** Distributors worked without signed terms.

**What.** `app.program_terms` holds the versions, and version 1 is a seeded draft. `app.program_terms_doc` ties each distributor and version to one document to sign. Publishing makes one PDF. The tick then sends it, reminds after 3 and 7 days, and opens a To do for Operations. New terms withdraw copies of the older version that are not signed. Nothing goes out while the site has no address of its own: an email that did not leave goes again later.

**Who.** An Admin writes and publishes. Operations see who signed under Documents to sign.

**Old rows.** Nobody is asked anything until an Admin publishes.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql`, `tests/unit/supply-jan2.test.ts`, `tests/e2e/supply-jan2.spec.ts`.

**Undo.** A new migration. Withdraw the open documents, then drop the job and the functions. Keep what was signed.
