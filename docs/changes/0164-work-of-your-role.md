# 0164 Everybody sees the work they can do (REQ-136)

Before: To do showed Sales the work of Finance with no way to close it, while the menu counted something else. Finance saw six forms that were always refused. A To do about a distributor's email went to a role that does not exist. The check for late email missed mail that was tried again, because each try moves its time.

Now:
- `app.todo_seen` is the one rule: no role, the own role, or given to the person. Admins see all. The list, the Overview and the menu use it, and one put off to a later day waits until then.
- `app.staff_nav_counts` counts only what the role can act on.
- Finance may add a To do and a booking note. The status, the artwork and the run of a booking are words for Finance, not forms. A repeated lead has no Merge for Finance, and in the app a lead has no Take it and no status either.
- `app.heal_signals` has `outbox_retrying`: five emails tried for over an hour. A person looks at it, the site is not restarted for it. Marketing rests at night and is not late.
- A To do with an unknown role fails the tests.
- Next.js 16.5.3 (a page kept its title after a quick tap in 300 of 300 tries) and kit 0.108.0 (words typed in a list before the page was ready filter too). The search at the top does the same.

Undo: put the previous site version back. The migration can stay.

Tests: `db/tests/99_zz_work_of_your_role.sql`, `tests/e2e/role-buttons.spec.ts`.
