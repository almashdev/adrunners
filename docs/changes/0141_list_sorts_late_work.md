# 0141: lists you can find things in, late and unpaid work on Overview, calm pages (almash REQ-112)

Migration `db/migrations/0141_list_sorts_late_work.sql`, on the kit's `list` (`sql/list-sorts.sql.tmpl`). Tests: `db/tests/99_zzz_list_sorts_late.sql`, `db/tests/02_security.sql`, `tests/unit/staff-views.test.ts`, `tests/e2e/lists.spec.ts`.

- **Lists.** The staff `Table` has find, filter and sort from 8 rows on. `Records` gives find to lists drawn as cards or lines. The sort is kept per person in `app.list_sort` (`app.list_sorts`, `app.list_sort_save`, `POST /api/list-sort`). Accounting stays as it was, and so does the run list, which has its own filters. Advertisers keeps its own search, so its list has a filter and the order only.
- **Late or not paid.** `app.staff_desk` sends `late`: runs, routes and print orders for Operations, unpaid slots and overdue bills for Finance, all for Admins. A number above zero shows, and it is the length of the list it opens. New: `/staff/runs?show=late`, `/staff/print?show=late`, `/staff/bills?show=late`.
- **One rule each.** `app.run_is_late`: the day is over, a slot is booked and the run has not gone out. `app.slot_owed_cents`: what a booked slot still owes, with refunds taken off. Reconciliation used that rule already and now calls it.
- **Calm pages.** One short line under each heading. `npm run lint` runs the kit's density check with no baseline.
- **Jobs and errors.** The minute tick spreads its jobs by the business's name. A browser error says which part of the site failed.

Rollback: the previous image runs on this schema. The app ignores `late` until a build shows it.
