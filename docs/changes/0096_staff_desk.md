# 0096: The staff desk

`staff_read:desk` returns what a role should do next (most urgent first), the coming runs and the numbers of the last 30 days beside the 30 before. `staff_read:nav_counts` returns what waits behind each menu page.

Tests: `db/tests/91_runs_print_desk.sql`, `tests/unit/staff-nav.test.ts`, `tests/unit/staff-views.test.ts`. Rollback: none needed.
