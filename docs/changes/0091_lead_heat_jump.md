# 0091: Hottest leads first, and the staff search

`app.lead_heat` scores a lead from facts on its record (what was asked, how fresh it is, a phone number, a quote to pay, how soon the run goes) and returns the reasons in words. `staff_read:leads` sorts by it and sends `heat` and `why`. `staff_read:jump` finds a booking number, a business, a person or an area for the search box.

Tests: `db/tests/91_runs_print_desk.sql`, `tests/unit/staff-views.test.ts`. Rollback: the previous image ignores the new fields.
