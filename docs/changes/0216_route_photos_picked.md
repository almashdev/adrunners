# 0216: photos from the gallery (REQ-150)

**Why.** A distributor could only send photos one by one from the camera.

**What.** `route_photo.picked`. A picked photo taken more than an hour before the route started is refused (`early`). The time and place come from the photo itself and are a claim, so staff see which photos came from the gallery.

**Who.** Distributors on the website and in the app. Operations and Admins see the mark.

**Old rows.** Older photos count as taken with the camera.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql`, `tests/unit/supply-jan2.test.ts`, `tests/e2e/supply-jan2.spec.ts`.

**Undo.** A new migration. Restore `app.route_photo_add` and `app.route_view`, then drop the column.
