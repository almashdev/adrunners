# 0121: an Admin's To dos go to Admins (almash REQ-116)

Migration `db/migrations/0121_todo_admin.sql`, from the kit's `todo-admin.sql.tmpl` (0.70.4). Test: `db/tests/99_todo_admin.sql`.

To dos about bug reports, crashes, self-healing and AI spend had no role, so Sales, Operations and Finance saw them with a link that answered "not found". They now show to Admins and to the person an Admin gave one to. The count on Overview follows the same rule.

Rollback: the previous image runs on this schema.
