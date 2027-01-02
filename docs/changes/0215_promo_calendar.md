# 0215: the promo calendar (REQ-150)

**Why.** Greetings go out by themselves, but a sale or an event had no place where it is planned, read and approved.

**What.**

- `app.promo_event`: the plan. `app.promo_event_send`: who gets it, once each.
- The discount is at most `discount_cap_bp` and never over 20 percent, checked at the save, at the approval and on the day.
- An Admin approves one version. A change makes a new version and asks again. Nobody approved in time: it is closed as missed.
- On its day, in the hours of the greetings, it goes to the same people as a greeting and shares their half of the day's email limit. Nothing goes without our own web address and our mailing address.
- The code is made as for a greeting: once for each advertiser, never added to another saving.
- One email a day: a day with a greeting that is switched on, or with another event, is refused.

**Who.** Sales plan and cancel their own. Admins approve and cancel. Operations and Finance do not see it.

**Emails.** New: `advertiser_promo_event` (marketing). To do `promo_event`, alert `promo_event_waiting`.

**Old rows.** None.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_site_round.sql`, `tests/unit/site-round.test.ts`, `tests/e2e/site-round.spec.ts`.

**Undo.** Cancel what is planned. The tables can stay.

**Second reading.** Sales and event emails wait for the list of numbers that texted STOP, as the greetings do.
