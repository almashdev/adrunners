# 0217: a problem has a status, notes and updates (REQ-150)

**Why.** A problem was open or settled, and nobody outside heard anything in between.

**What.** `incident.stage` (new, looking, waiting, fixing, settled) and `incident.distributor_id`. `app.incident_note` holds each dated step: the note of staff, and what was written to each side. `app.incident_step` is the one way to write one. New emails `advertiser_problem_update` and `distributor_problem_update`. The request page and the app show the status and the updates, never the note of staff, and never the text of a problem that staff recorded.

**Who.** Sales, Operations and Admins read it, Finance reads the list. Operations and Admins write. A route taken off later does not stop a new note.

**Old rows.** Open problems start at new, settled ones at settled. Nothing is sent for them.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql`, `tests/unit/supply-jan2.test.ts`, `tests/e2e/supply-jan2.spec.ts`.

**Undo.** A new migration. Drop the table and the two columns in a new migration and restore the patched functions.
