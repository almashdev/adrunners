# 0217: today and tomorrow (REQ-150)

**Why.** Nobody saw on one screen what starts and ends, and who does it.

**What.** `app.day_schedule(day)` gives two days: starts, ends, under way. It is part of the Overview read. No new table.

**Who.** Operations and Admins, website and app.

**Old rows.** None.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql`, `tests/unit/supply-jan2.test.ts`, `tests/e2e/supply-jan2.spec.ts`.

**Undo.** A new migration. Restore `app.staff_desk` and drop the function.
