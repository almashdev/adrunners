# 0220: undo the last step or give it its real day (REQ-150)

**Why.** A step pressed by mistake could not be taken back.

**What.** `app.booking_step_fix` takes back artwork approved, printed or delivered, or sets the real day. `app.step_fix` logs who, what, when and why. Refused for a quote, a payment, a cancelled slot, and a delivered slot whose referral fee was approved or paid. An undo is also refused when the prints came in with a print order, or a tip was paid. An undo to booked works also after the run went out. An email that says delivered and still waits is dropped. New email `advertiser_step_corrected`, only when staff tick the box.

**Who.** Operations and Admins.

**Old rows.** None.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supply_jan2.sql`, `tests/unit/supply-jan2.test.ts`, `tests/e2e/supply-jan2.spec.ts`.

**Undo.** A new migration. Restore the flow guard and drop the functions. Keep the log.
