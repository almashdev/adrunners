# 0128: files sent in the background, several at once (almash REQ-112)

Migration `db/migrations/0128_uploads.sql`. Tests: `db/tests/99_zz_uploads.sql`, `scripts/smoke.ts` (artwork), `tests/e2e/account.spec.ts`.

- `app.upload_receipt` keeps what was stored for a key the device made, for 14 days, so a retry after a lost answer stores nothing twice. `app.upload_claim`, `app.upload_done` and `app.upload_release` are the kit's template without the table grant: here the server reaches tables only through functions. The owner is the signed-in person, so nobody gets an answer kept for somebody else.
- `app.artwork_add` raises one alert and one line in the activity for the files an advertiser sends within ten minutes for one slot booking. It was one a file.
- The hourly limit for one person on artwork went from 30 to 60 files.

Rollback: the previous image runs on this schema.
