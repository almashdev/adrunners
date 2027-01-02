# 0192: repairs come back by themselves (REQ-158, REQ-150)

**Why.** A repair that failed four times switched itself off and stayed off until an Admin saw it. The count of failures in a day started again at zero with each good run. The To do for a month's content plan stayed open when the month was over.

**What.** The kit file `sql/heal-back-on.sql.tmpl` (0.124.0), unchanged:

- A repair that switched itself off is on again after seven days, and its To do closes. One more failure switches it off again. What an Admin switched off stays off.
- Failures are counted one by one in `app.heal_tick_fail` and leave the count after 24 hours.
- A content plan of a month that is over closes its To do.
- A notice about errors after a deploy closes once a later build has run for an hour.

That a failed job stays on the list until its next good run is 0189, and the full list of jobs comes with the inbox repairs.

**Who.** Admins, on Self-healing.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_heal_back_on.sql`: the kit's own test, on this database.

**Undo.** A new migration that restores `app.job_heal` and drops the three triggers. The table can stay.
