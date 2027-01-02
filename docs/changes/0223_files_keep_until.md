# 0223: how long order files are kept (REQ-150)

**Why.** Artwork, route photos and replaced documents stayed for ever.

**What.** Three settings in months, 0 (off) to start and 6 at the least. `app.files_past` lists what is past its date. The daily job counts and opens one To do. `app.files_past_remove` deletes only the files an Admin confirmed, and `app.file_removed` logs them. The storage deletes the bytes at once, or at the next tick. An open problem or card dispute keeps the files. A document of a kind with no end date (a signed form) is never listed. A photo used for two routes is still seen after the first one is gone.

**Who.** Admins only.

**Old rows.** Nothing changes until an Admin sets a number.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql`, `tests/unit/supply-jan2.test.ts`, `tests/e2e/supply-jan2.spec.ts`.

**Undo.** A new migration. Set the settings to 0. A deleted file cannot come back.
