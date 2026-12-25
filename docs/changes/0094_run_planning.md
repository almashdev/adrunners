# 0094: Run planning

Runs can be added (`ops_do:run_add`), moved to another date (`run_date_set`) and skipped (`run_skip`, status `skipped`). A second run of an area in one month is refused unless staff say it is right. A skipped run moves every business on it to another run of the area, or changes nothing. Each business gets `advertiser_change_run_moved`. `run.plan_date` keeps the planned date, so the nightly planner does not put a moved or skipped month back. `run_move` to printing is refused with nothing booked, and names the proofs that are not approved unless staff go on without them.

Tests: `db/tests/91_runs_print_desk.sql`, `tests/e2e/desk.spec.ts`. Rollback: the previous image does not know `skipped`; set such runs back to `planned` first.
