# 0134: the start of a run (almash REQ-112)

Migration `db/migrations/0134_run_start.sql`, on Kit 0.80.0 (`sql/start-watch.sql.tmpl`, `@almash/kit/ready`). Tests: `db/tests/99_zz_run_start.sql`, `tests/unit/staff-views.test.ts`, `tests/unit/routes.test.ts`, `tests/e2e/run-start.spec.ts`.

- **Nearest available dates.** `app.run_near_free` finds up to three planned runs of the area with room for the industry, nearest first. `app.run_check` names them in its refusal, so the request form, a change, a payment and a staff page all say them. `staff_booking` gives `no_room` and `free_runs`; the advertiser's list of dates leaves out runs where the industry is taken. The waitlist form already offered other dates.
- **Good to go or Not yet.** `app.run_ready` is the one list: slots, signed or paid and payment (neither stops a run: the terms are accepted by paying online, and a slot staff booked cannot be signed later), proofs, prints, routes (needed only once somebody made one). `app.run_move` refuses "out" while something is missing, unless staff tick "Send it out anyway". An agent cannot. The distributor's page shows the first day and whether the flyers are ready.
- **The watch.** `app.run_start_watch`, every five minutes: `booking_unsigned` (Sales, 14 days before, once a day), `run_not_ready` (Operations, 2 days before, every four hours), `run_photos_missing` (Operations, 14 days after, once a day). Nobody is called between 20:00 and 8:00. A To do closes by itself; one a person closes is not opened again while the thing lasts.
- **Delivery photos.** A route cannot be finished without its photos, but doors typed by hand had none. `app.run_photo` holds the photos staff add; they count in the advertiser's delivery proof, and show there once staff pick them. A picture is drawn again on the server, so no place or phone name stays in the file.

New settings: `run_sign_watch_days`, `run_ready_watch_days`, `run_photo_watch_days`, `run_photo_watch_from` (the day of the release, so older runs are not asked for), `run_photo_max`.

Rollback: the previous image runs on this schema. Its "Out for delivery" button is refused in plain words while something is missing.
